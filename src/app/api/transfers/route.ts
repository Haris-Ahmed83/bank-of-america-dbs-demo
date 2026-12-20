import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { createOtp } from "@/lib/otp";
import { cbsLookupAccount } from "@/lib/cbs";
import { z } from "zod";
import crypto from "crypto";

const schema = z.object({
  fromAccountId: z.string().min(1),
  toAccountNumber: z.string().min(8),
  amount: z.number().positive(),
  note: z.string().max(100).optional(),
  idempotencyKey: z.string().min(8).max(100),
});

function transferMetaHash(payload: { fromAccountId: string; toAccountNumber: string; amountPaisa: number; idempotencyKey: string }) {
  // Must stay identical to the hash recomputed in the confirm route.
  return crypto.createHash("sha256").update(`${payload.fromAccountId}|${payload.toAccountNumber}|${payload.amountPaisa}|${payload.idempotencyKey}`).digest("hex");
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const items = await prisma.transferRequest.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Only customers can transfer funds." }, { status: 403 });
  const body = schema.parse(await req.json());
  const amountPaisa = Math.round(body.amount * 100);
  if (amountPaisa <= 0) return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
  if (amountPaisa > 20000000) return NextResponse.json({ error: "Amount exceeds per-transaction limit (PKR 200,000 demo limit)." }, { status: 400 });

  // Idempotency: return existing request for same key
  const existing = await prisma.transferRequest.findUnique({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: body.idempotencyKey } } });
  if (existing) {
    return NextResponse.json({ transfer: existing, idempotent: true, message: "Existing transfer request returned for this idempotency key." });
  }

  const from = await prisma.cbsAccount.findUnique({ where: { id: body.fromAccountId } });
  if (!from || from.userId !== user.id) return NextResponse.json({ error: "Source account not found." }, { status: 404 });
  if (from.status !== "ACTIVE") return NextResponse.json({ error: "Source account is not active." }, { status: 400 });

  const toAcct = await cbsLookupAccount(body.toAccountNumber.trim());
  if (!toAcct) return NextResponse.json({ error: "Beneficiary account was not found in this bank (same-bank transfers only)." }, { status: 404 });
  if (toAcct.status !== "ACTIVE") return NextResponse.json({ error: "Destination account is not active." }, { status: 400 });
  if (toAcct.id === from.id) return NextResponse.json({ error: "Source and destination accounts cannot be the same." }, { status: 400 });
  if (from.availableBalance < amountPaisa) return NextResponse.json({ error: "Insufficient available balance (per CBS)." }, { status: 400 });

  // Transfers to another of the customer's own accounts do not need a beneficiary.
  // Any other destination must be a saved, active beneficiary (SRS FR-TRF-003).
  const isOwnAccount = toAcct.userId === user.id;
  let toTitle: string;
  if (isOwnAccount) {
    toTitle = user.fullName;
  } else {
    const ben = await prisma.beneficiary.findFirst({ where: { userId: user.id, accountNumber: toAcct.accountNumber, status: "ACTIVE" } });
    if (!ben) return NextResponse.json({ error: "Please add this account as a beneficiary first (same-bank beneficiary required)." }, { status: 400 });
    toTitle = ben.accountTitle;
  }
  const transfer = await prisma.transferRequest.create({
    data: {
      idempotencyKey: body.idempotencyKey,
      userId: user.id,
      fromAccountId: from.id,
      toAccountNumber: toAcct.accountNumber,
      toAccountTitle: toTitle,
      amount: amountPaisa,
      currency: "PKR",
      note: body.note || null,
      status: "OTP_PENDING",
    },
  });
  await prisma.transferStatusHistory.create({ data: { transferId: transfer.id, fromStatus: null, toStatus: "CREATED", note: "Transfer request created" } });
  await prisma.transferStatusHistory.create({ data: { transferId: transfer.id, fromStatus: "CREATED", toStatus: "OTP_PENDING", note: "OTP issued for transfer authorization (demo)" } });

  const meta = transferMetaHash({ fromAccountId: from.id, toAccountNumber: toAcct.accountNumber, amountPaisa, idempotencyKey: body.idempotencyKey });
  const otp = await createOtp(user.id, "TRANSFER", { transferId: transfer.id, meta });
  await audit({ actorId: user.id, actorRole: user.role, action: "TRANSFER_INITIATED", entityType: "TransferRequest", entityId: transfer.id, details: { from: from.accountNumber, to: toAcct.accountNumber, amountPaisa, idempotencyKey: body.idempotencyKey } });
  await notify(user.id, "TRANSFER_OTP", "Transfer OTP (Demo)", `Your OTP for transfer of PKR ${(amountPaisa/100).toFixed(2)} to ${toAcct.accountNumber} is ${otp.code}. It expires in 5 minutes. (Demo: no real SMS sent.)`);

  return NextResponse.json({
    transfer,
    demoOtp: otp.code, // shown for uni demo because no real SMS gateway
    otpExpiresAt: otp.expiresAt,
    message: "OTP generated. Enter OTP to authorize this transfer.",
  });
}