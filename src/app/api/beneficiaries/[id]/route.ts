import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { cbsLookupAccount } from "@/lib/cbs";

const patchSchema = z
  .object({
    nickname: z.string().trim().min(2).max(60).optional(),
    accountNumber: z.string().trim().min(8).max(40).optional(),
  })
  .refine((d) => d.nickname !== undefined || d.accountNumber !== undefined, {
    message: "Provide a nickname or account number to update.",
  });

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Only customers can manage beneficiaries." }, { status: 403 });

  const { id } = await params;
  const existing = await prisma.beneficiary.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: "Beneficiary not found." }, { status: 404 });

  try {
    const body = patchSchema.parse(await req.json());
    const data: { nickname?: string; accountNumber?: string; accountTitle?: string; bankName?: string; cbsAccountId?: string } = {};

    if (body.nickname !== undefined) data.nickname = body.nickname;

    if (body.accountNumber !== undefined) {
      const acct = await cbsLookupAccount(body.accountNumber);
      if (!acct) return NextResponse.json({ error: "Account not found in this bank." }, { status: 404 });
      if (acct.status !== "ACTIVE") return NextResponse.json({ error: "Beneficiary account is not active." }, { status: 400 });
      if (acct.userId === user.id) return NextResponse.json({ error: "You cannot add your own account as beneficiary." }, { status: 400 });

      if (acct.accountNumber !== existing.accountNumber) {
        const duplicate = await prisma.beneficiary.findFirst({
          where: { userId: user.id, accountNumber: acct.accountNumber, NOT: { id: existing.id } },
        });
        if (duplicate) return NextResponse.json({ error: "Beneficiary already exists." }, { status: 409 });

        const owner = acct.userId
          ? await prisma.user.findUnique({ where: { id: acct.userId }, select: { fullName: true } })
          : null;
        data.accountNumber = acct.accountNumber;
        data.accountTitle = owner?.fullName || existing.accountTitle;
        data.bankName = "DBS Bank (Same Bank)";
        data.cbsAccountId = acct.id;
      }
    }

    const updated = await prisma.beneficiary.update({ where: { id: existing.id }, data });
    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: "BENEFICIARY_UPDATED",
      entityType: "Beneficiary",
      entityId: updated.id,
      details: {
        previous: { nickname: existing.nickname, accountNumber: existing.accountNumber },
        updated: { nickname: updated.nickname, accountNumber: updated.accountNumber },
      },
    });
    return NextResponse.json({ beneficiary: updated });
  } catch (e: unknown) {
    const err = e as { name?: string };
    if (err?.name === "ZodError") return NextResponse.json({ error: "Invalid input." }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Could not update beneficiary." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Only customers can manage beneficiaries." }, { status: 403 });

  const { id } = await params;
  const existing = await prisma.beneficiary.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: "Beneficiary not found." }, { status: 404 });

  await prisma.beneficiary.delete({ where: { id: existing.id } });
  await audit({
    actorId: user.id,
    actorRole: user.role,
    action: "BENEFICIARY_DELETED",
    entityType: "Beneficiary",
    entityId: existing.id,
    details: { nickname: existing.nickname, accountNumber: existing.accountNumber },
  });
  return NextResponse.json({ ok: true });
}
