import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { verifyOtp } from "@/lib/otp";
import { cbsPostTransfer } from "@/lib/cbs";
import { z } from "zod";
import crypto from "crypto";

const schema = z.object({ otp: z.string().length(6) });

function transferMetaHash(t: { fromAccountId: string; toAccountNumber: string; amountPaisa: number; idempotencyKey: string }) {
  return crypto.createHash("sha256").update(`${t.fromAccountId}|${t.toAccountNumber}|${t.amountPaisa}|${t.idempotencyKey}`).digest("hex");
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = schema.parse(await req.json());

  const transfer = await prisma.transferRequest.findUnique({ where: { id } });
  if (!transfer || transfer.userId !== user.id) return NextResponse.json({ error: "Transfer not found." }, { status: 404 });
  if (transfer.status === "COMPLETED") return NextResponse.json({ transfer, message: "Transfer already completed." });
  if (transfer.status !== "OTP_PENDING") return NextResponse.json({ error: `Transfer cannot be confirmed in status ${transfer.status}.` }, { status: 400 });

  const meta = transferMetaHash({ fromAccountId: transfer.fromAccountId, toAccountNumber: transfer.toAccountNumber, amountPaisa: transfer.amount, idempotencyKey: transfer.idempotencyKey });
  const otpResult = await verifyOtp(user.id, "TRANSFER", body.otp, JSON.stringify({ transferId: transfer.id, meta }));
  if (!otpResult.ok) {
    await audit({ actorId: user.id, actorRole: user.role, action: "TRANSFER_OTP_FAILED", entityType: "TransferRequest", entityId: transfer.id, details: { reason: otpResult.reason } });
    return NextResponse.json({ error: `OTP verification failed: ${otpResult.reason}` }, { status: 400 });
  }

  await prisma.transferRequest.update({ where: { id }, data: { status: "AUTHORIZED", otpVerifiedAt: new Date() } });
  await prisma.transferStatusHistory.create({ data: { transferId: id, fromStatus: "OTP_PENDING", toStatus: "AUTHORIZED", note: "OTP verified; customer authorized transfer" } });

  await prisma.transferRequest.update({ where: { id }, data: { status: "SUBMITTED_TO_CBS", submittedAt: new Date() } });
  await prisma.transferStatusHistory.create({ data: { transferId: id, fromStatus: "AUTHORIZED", toStatus: "SUBMITTED_TO_CBS", note: "Submitted to mock CBS" } });

  const fromAcct = await prisma.cbsAccount.findUnique({ where: { id: transfer.fromAccountId } });
  if (!fromAcct) {
    const updated = await prisma.transferRequest.update({ where: { id }, data: { status: "FAILED", failureReason: "Source account not found" } });
    return NextResponse.json({ error: "Source account not found", transfer: updated }, { status: 400 });
  }

  const toAcct = await prisma.cbsAccount.findUnique({ where: { accountNumber: transfer.toAccountNumber } });
  const isOwnAccount = Boolean(toAcct && toAcct.userId === user.id);

  const result = await cbsPostTransfer({
    fromAccountNumber: fromAcct.accountNumber,
    toAccountNumber: transfer.toAccountNumber,
    amountPaisa: transfer.amount,
    description: transfer.note || (isOwnAccount ? "Transfer between own accounts" : "Same-bank transfer"),
  });

  if (!result.ok) {
    const reason = result.reason;
    const updated = await prisma.transferRequest.update({ where: { id }, data: { status: "FAILED", failureReason: reason } });
    await prisma.transferStatusHistory.create({ data: { transferId: id, fromStatus: "SUBMITTED_TO_CBS", toStatus: "FAILED", note: `CBS error: ${reason}` } });
    await audit({ actorId: user.id, actorRole: user.role, action: "TRANSFER_FAILED", entityType: "TransferRequest", entityId: id, details: { reason } });
    await notify(user.id, "TRANSFER", "Transfer failed", `Your transfer to ${transfer.toAccountNumber} failed: ${reason}.`);
    return NextResponse.json({ error: `Transfer failed: ${reason}`, transfer: updated }, { status: 400 });
  }

  const updated = await prisma.transferRequest.update({
    where: { id },
    data: { status: "COMPLETED", cbsTransactionId: result.reference, completedAt: new Date(), failureReason: null },
  });
  await prisma.transferStatusHistory.create({ data: { transferId: id, fromStatus: "SUBMITTED_TO_CBS", toStatus: "COMPLETED", note: `CBS posted (${result.reference})` } });
  await audit({ actorId: user.id, actorRole: user.role, action: "TRANSFER_COMPLETED", entityType: "TransferRequest", entityId: id, details: { cbsRef: result.reference, amountPaisa: transfer.amount } });
  await notify(user.id, "TRANSFER", "Transfer successful", `PKR ${(transfer.amount/100).toFixed(2)} was transferred to ${transfer.toAccountNumber}. Reference: ${result.reference}.`);

  if (toAcct?.userId) {
    await notify(toAcct.userId, "TRANSFER_RECEIVED", "Funds received", `You received PKR ${(transfer.amount/100).toFixed(2)} from a same-bank transfer. Reference: ${result.reference}.`);
  }
  return NextResponse.json({ transfer: updated, cbsReference: result.reference, message: "Transfer completed successfully." });
}