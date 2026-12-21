import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { z } from "zod";
import { makeRef } from "@/lib/cbs";

const schema = z.object({
  action: z.enum(["ADJUST_BALANCE", "FREEZE", "UNFREEZE", "CLOSE"]),
  amount: z.number().positive().optional(), // PKR
  reason: z.string().min(2).max(300).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const body = schema.parse(await req.json());
  const account = await prisma.cbsAccount.findUnique({ where: { id } });
  if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  if (body.action === "ADJUST_BALANCE") {
    if (!body.amount) return NextResponse.json({ error: "Amount is required" }, { status: 400 });
    const amountPaisa = Math.round(body.amount * 100);
    const updated = await prisma.$transaction(async (tx) => {
      const a = await tx.cbsAccount.update({
        where: { id },
        data: { balance: { increment: amountPaisa }, availableBalance: { increment: amountPaisa } },
      });
      await tx.cbsTransaction.create({
        data: {
          reference: makeRef("ADJ"),
          type: "ADJUSTMENT",
          toAccountId: id,
          amount: amountPaisa,
          currency: "PKR",
          status: "POSTED",
          description: body.reason || `Admin balance adjustment by ${user.email}`,
        },
      });
      return a;
    });
    await audit({ actorId: user.id, actorRole: user.role, action: "ADMIN_BALANCE_ADJUSTED", entityType: "CbsAccount", entityId: id, details: { accountNumber: account.accountNumber, amountPkr: body.amount, reason: body.reason } });
    if (account.userId) await notify(account.userId, "ACCOUNT", "Balance updated", `An admin adjustment of PKR ${body.amount?.toFixed(2)} was posted to account ${account.accountNumber}.`);
    return NextResponse.json({ account: updated });
  }

  if (body.action === "FREEZE" || body.action === "UNFREEZE" || body.action === "CLOSE") {
    const status = body.action === "FREEZE" ? "BLOCKED" : body.action === "UNFREEZE" ? "ACTIVE" : "CLOSED";
    const updated = await prisma.cbsAccount.update({ where: { id }, data: { status } });
    const reason = body.reason?.trim();
    await audit({ actorId: user.id, actorRole: user.role, action: `ADMIN_ACCOUNT_${body.action}`, entityType: "CbsAccount", entityId: id, details: { accountNumber: account.accountNumber, status, reason: reason || undefined } });
    if (account.userId) {
      if (body.action === "FREEZE") {
        await notify(
          account.userId,
          "ACCOUNT",
          "Account frozen",
          `Your account ${account.accountNumber} has been frozen by an administrator.${reason ? ` Reason: ${reason}.` : ""} Transfers, bill payments and other debits are blocked on this account until it is restored.`,
        );
      } else if (body.action === "UNFREEZE") {
        await notify(
          account.userId,
          "ACCOUNT",
          "Account restored",
          `Your account ${account.accountNumber} has been restored by an administrator. You can use it for transfers, bill payments and other transactions again.`,
        );
      } else {
        await notify(
          account.userId,
          "ACCOUNT",
          "Account closed",
          `Your account ${account.accountNumber} has been closed by an administrator.${reason ? ` Reason: ${reason}.` : ""} No further transfers, bill payments or debits are allowed on this account.`,
        );
      }
    }
    return NextResponse.json({ account: updated });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const account = await prisma.cbsAccount.findUnique({ where: { id } });
  if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (account.balance !== 0) return NextResponse.json({ error: "Account balance must be 0 before delete. Adjust/transfer funds first." }, { status: 400 });

  const [txCount, transferCount] = await Promise.all([
    prisma.cbsTransaction.count({ where: { OR: [{ fromAccountId: id }, { toAccountId: id }] } }),
    prisma.transferRequest.count({ where: { fromAccountId: id } }),
  ]);
  if (transferCount > 0) {
    return NextResponse.json({ error: "Cannot delete account with transfer history. Use Close/Freeze instead." }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.cbsTransaction.deleteMany({ where: { OR: [{ fromAccountId: id }, { toAccountId: id }] } });
    await tx.beneficiary.deleteMany({ where: { cbsAccountId: id } });
    await tx.accountApplication.updateMany({ where: { cbsAccountId: id }, data: { cbsAccountId: null, accountNumber: null, status: "APPROVED" } });
    await tx.cbsAccount.delete({ where: { id } });
  });
  await audit({ actorId: user.id, actorRole: user.role, action: "ADMIN_ACCOUNT_DELETED", entityType: "CbsAccount", entityId: id, details: { accountNumber: account.accountNumber, deletedTransactions: txCount } });
  return NextResponse.json({ ok: true });
}