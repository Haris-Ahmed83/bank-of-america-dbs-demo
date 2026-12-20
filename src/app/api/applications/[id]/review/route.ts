import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { cbsCreateAccount } from "@/lib/cbs";
import { z } from "zod";

const schema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_INFO"]),
  remarks: z.string().optional(),
  initialDepositPkr: z.number().min(0).max(10000000).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OPERATIONS", "ADMIN"].includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const body = schema.parse(await req.json());
  const app = await prisma.accountApplication.findUnique({ where: { id } });
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!["UNDER_REVIEW", "SUBMITTED"].includes(app.status)) {
    return NextResponse.json({ error: `Application cannot be decided from status ${app.status}` }, { status: 400 });
  }

  if (body.action === "APPROVE") {
    if (app.kycStatus !== "VERIFIED") return NextResponse.json({ error: "KYC must be VERIFIED before approval." }, { status: 400 });
    const existing = await prisma.cbsAccount.findFirst({ where: { userId: app.userId, status: "ACTIVE" } });
    const initialDepositPaisa = body.initialDepositPkr == null ? undefined : Math.round(body.initialDepositPkr * 100);
    const cbs = existing || await cbsCreateAccount({ userId: app.userId, customerId: app.cnic, accountType: app.accountType, initialDepositPaisa });
    await prisma.$transaction([
      prisma.applicationReview.create({ data: { applicationId: app.id, reviewerId: user.id, action: "APPROVE", remarks: body.remarks } }),
      prisma.accountApplication.update({ where: { id: app.id }, data: { status: "ACCOUNT_CREATED", accountNumber: cbs.accountNumber, cbsAccountId: cbs.id } }),
      prisma.applicationStatusHistory.create({ data: { applicationId: app.id, fromStatus: app.status, toStatus: "ACCOUNT_CREATED", note: body.remarks || `Approved and CBS account ${existing ? "linked" : "created"} (${cbs.accountNumber}) with initial balance PKR ${(cbs.availableBalance/100).toFixed(2)}` } }),
    ]);
    await audit({ actorId: user.id, actorRole: user.role, action: "APPLICATION_APPROVED", entityType: "AccountApplication", entityId: app.id, details: { accountNumber: cbs.accountNumber, initialDepositPkr: body.initialDepositPkr ?? null } });
    await notify(app.userId, "ACCOUNT", "Account approved", `Your ${app.accountType} account is active. Account number: ${cbs.accountNumber}. Available balance: PKR ${(cbs.availableBalance/100).toFixed(2)}.`);
    return NextResponse.json({ ok: true, accountNumber: cbs.accountNumber });
  }

  const newStatus = body.action === "REJECT" ? "REJECTED" : "INFO_REQUESTED";
  await prisma.$transaction([
    prisma.applicationReview.create({ data: { applicationId: app.id, reviewerId: user.id, action: body.action, remarks: body.remarks } }),
    prisma.accountApplication.update({ where: { id: app.id }, data: { status: newStatus, remarks: body.remarks || app.remarks } }),
    prisma.applicationStatusHistory.create({ data: { applicationId: app.id, fromStatus: app.status, toStatus: newStatus, note: body.remarks } }),
  ]);
  await audit({ actorId: user.id, actorRole: user.role, action: `APPLICATION_${body.action}`, entityType: "AccountApplication", entityId: app.id, details: { remarks: body.remarks } });
  await notify(app.userId, "APPLICATION", body.action === "REJECT" ? "Application rejected" : "More information required", body.remarks || "Please review your application status.");
  return NextResponse.json({ ok: true, status: newStatus });
}