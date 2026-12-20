import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { cbsLookupAccount } from "@/lib/cbs";

const schema = z.object({
  nickname: z.string().min(2),
  accountNumber: z.string().min(8),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const items = await prisma.beneficiary.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Only customers can manage beneficiaries." }, { status: 403 });
  const body = schema.parse(await req.json());
  const acct = await cbsLookupAccount(body.accountNumber.trim());
  if (!acct) return NextResponse.json({ error: "Account not found in this bank." }, { status: 404 });
  if (acct.status !== "ACTIVE") return NextResponse.json({ error: "Beneficiary account is not active." }, { status: 400 });
  if (acct.userId === user.id) return NextResponse.json({ error: "You cannot add your own account as beneficiary." }, { status: 400 });

  const existing = await prisma.beneficiary.findFirst({ where: { userId: user.id, accountNumber: acct.accountNumber } });
  if (existing) return NextResponse.json({ error: "Beneficiary already exists." }, { status: 409 });

  const owner = acct.userId ? await prisma.user.findUnique({ where: { id: acct.userId }, select: { fullName: true } }) : null;
  const accountTitle = owner?.fullName || "DBS Bank Account Holder";
  const ben = await prisma.beneficiary.create({
    data: { userId: user.id, nickname: body.nickname.trim(), accountNumber: acct.accountNumber, accountTitle, bankName: "DBS Bank (Same Bank)", cbsAccountId: acct.id, status: "ACTIVE" },
  });
  await audit({ actorId: user.id, actorRole: user.role, action: "BENEFICIARY_ADDED", entityType: "Beneficiary", entityId: ben.id, details: { accountNumber: acct.accountNumber, nickname: ben.nickname } });
  return NextResponse.json({ beneficiary: ben });
}