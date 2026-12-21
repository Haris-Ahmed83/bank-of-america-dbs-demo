import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { cbsCreateAccount } from "@/lib/cbs";
import { z } from "zod";

const schema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_INFO"]),
  remarks: z.string().max(1000).optional(),
  initialDepositPkr: z.number().finite().min(0).max(10000000).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OPERATIONS", "ADMIN"].includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid review request." }, { status: 400 });
  }

  try {
    const app = await prisma.accountApplication.findUnique({ where: { id } });
    if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!["UNDER_REVIEW", "SUBMITTED"].includes(app.status)) {
      return NextResponse.json({ error: `Application cannot be decided from status ${app.status}` }, { status: 400 });
    }

    if (body.action === "APPROVE") {
      if (app.kycStatus !== "VERIFIED") {
        return NextResponse.json({ error: "KYC must be VERIFIED before approval. Click Run identity verification (Mock KYC) first." }, { status: 400 });
      }
      const initialDepositPaisa = body.initialDepositPkr == null ? undefined : Math.round(body.initialDepositPkr * 100);

      // Create/link the mock CBS account and activate the application atomically,
      // so the customer never sees an approved application without an active account
      // and concurrent clicks cannot create duplicate accounts.
      const result = await prisma.$transaction(async (tx) => {
        const fresh = await tx.accountApplication.findUnique({ where: { id: app.id } });
        if (!fresh || !["UNDER_REVIEW", "SUBMITTED"].includes(fresh.status)) throw new Error("ALREADY_DECIDED");
        const existing = await tx.cbsAccount.findFirst({ where: { userId: fresh.userId, status: "ACTIVE", accountType: fresh.accountType } });
        const cbs = existing || await cbsCreateAccount({ userId: fresh.userId, customerId: fresh.cnic, accountType: fresh.accountType, initialDepositPaisa }, tx);
        const now = new Date();
        await tx.applicationReview.create({ data: { applicationId: fresh.id, reviewerId: user.id, action: "APPROVE", remarks: body.remarks } });
        await tx.accountApplication.update({
          where: { id: fresh.id },
          data: {
            status: "ACTIVE",
            accountNumber: cbs.accountNumber,
            cbsAccountId: cbs.id,
            cbsCustomerId: cbs.customerId,
            decidedAt: now,
            activatedAt: now,
          },
        });
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: fresh.id,
            fromStatus: fresh.status,
            toStatus: "ACTIVE",
            note: body.remarks?.trim() || `Approved and CBS account ${existing ? "linked" : "created"} (${cbs.accountNumber}) with initial balance PKR ${(cbs.availableBalance / 100).toFixed(2)}`,
          },
        });
        return { cbs, linkedExisting: Boolean(existing) };
      });

      await audit({ actorId: user.id, actorRole: user.role, action: "APPLICATION_APPROVED", entityType: "AccountApplication", entityId: app.id, details: { accountNumber: result.cbs.accountNumber, accountStatus: result.cbs.status, linkedExisting: result.linkedExisting, initialDepositPkr: body.initialDepositPkr ?? null } });
      await notify(
        app.userId,
        "ACCOUNT",
        "Account approved",
        `Your ${app.accountType} account is active. Account number: ${result.cbs.accountNumber}. Available balance: PKR ${(result.cbs.availableBalance / 100).toFixed(2)}.`,
      );
      return NextResponse.json({
        ok: true,
        status: "ACTIVE",
        accountNumber: result.cbs.accountNumber,
        accountId: result.cbs.id,
        accountStatus: result.cbs.status,
        accountType: result.cbs.accountType,
        message: `Application approved and account ${result.cbs.accountNumber} is active.`,
      });
    }

    const newStatus = body.action === "REJECT" ? "REJECTED" : "INFO_REQUESTED";
    const updated = await prisma.$transaction(async (tx) => {
      const fresh = await tx.accountApplication.findUnique({ where: { id: app.id } });
      if (!fresh || !["UNDER_REVIEW", "SUBMITTED"].includes(fresh.status)) throw new Error("ALREADY_DECIDED");
      await tx.applicationReview.create({ data: { applicationId: fresh.id, reviewerId: user.id, action: body.action, remarks: body.remarks } });
      const row = await tx.accountApplication.update({
        where: { id: fresh.id },
        data: { status: newStatus, remarks: body.remarks || fresh.remarks, ...(body.action === "REJECT" ? { decidedAt: new Date() } : {}) },
      });
      await tx.applicationStatusHistory.create({ data: { applicationId: fresh.id, fromStatus: fresh.status, toStatus: newStatus, note: body.remarks } });
      return row;
    });
    await audit({ actorId: user.id, actorRole: user.role, action: `APPLICATION_${body.action}`, entityType: "AccountApplication", entityId: app.id, details: { remarks: body.remarks } });
    await notify(app.userId, "APPLICATION", body.action === "REJECT" ? "Application rejected" : "More information required", body.remarks || "Please review your application status.");
    return NextResponse.json({ ok: true, status: updated.status });
  } catch (e: unknown) {
    const msg = (e as Error)?.message;
    if (msg === "ALREADY_DECIDED") {
      return NextResponse.json({ error: "This application has already been decided. Refresh the page to see its latest status." }, { status: 409 });
    }
    console.error("Application review failed:", e);
    return NextResponse.json({ error: "Could not complete the review action. Please try again." }, { status: 500 });
  }
}
