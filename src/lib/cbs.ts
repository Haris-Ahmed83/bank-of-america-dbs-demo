import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

export function makeAccountNumber() {
  const n = Math.floor(10000000 + Math.random() * 90000000);
  return `PKDBS${n}`;
}
export function makeRef(prefix = "TXN") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
}
export function pkrToPaisa(amount: number) { return Math.round(amount * 100); }
export function paisaToPkr(paisa: number) { return (paisa / 100).toFixed(2); }

export async function getMyCbsAccounts(userId: string) {
  return prisma.cbsAccount.findMany({ where: { userId, status: "ACTIVE" }, orderBy: { createdAt: "desc" } });
}

// Mock CBS: create account after approval
export async function cbsCreateAccount(input: { userId: string; customerId: string; accountType?: string; initialDepositPaisa?: number }, db: DbClient = prisma) {
  const accountNumber = makeAccountNumber();
  const initial = input.initialDepositPaisa ?? 5000000; // default PKR 50,000 for demo
  const account = await db.cbsAccount.create({
    data: {
      accountNumber,
      customerId: input.customerId,
      userId: input.userId,
      accountType: input.accountType || "SAVINGS",
      currency: "PKR",
      balance: initial,
      availableBalance: initial,
      status: "ACTIVE",
    },
  });
  await db.cbsTransaction.create({
    data: {
      reference: makeRef("OPEN"),
      type: "ADJUSTMENT",
      toAccountId: account.id,
      amount: initial,
      currency: "PKR",
      status: "POSTED",
      description: "Initial account funding (mock CBS)",
    },
  });
  return account;
}

export async function cbsLookupAccount(accountNumber: string) {
  return prisma.cbsAccount.findUnique({ where: { accountNumber } });
}

export type CbsTransferResult = { ok: true; reference: string } | { ok: false; reason: string };

export async function cbsPostTransfer(input: {
  fromAccountNumber: string;
  toAccountNumber: string;
  amountPaisa: number;
  description?: string;
}) : Promise<CbsTransferResult> {
  if (input.amountPaisa <= 0) return { ok: false, reason: "Invalid amount" };
  return prisma.$transaction(async (tx) => {
    const from = await tx.cbsAccount.findUnique({ where: { accountNumber: input.fromAccountNumber } });
    const to = await tx.cbsAccount.findUnique({ where: { accountNumber: input.toAccountNumber } });
    if (!from) return { ok: false, reason: "Source account not found" };
    if (!to) return { ok: false, reason: "Destination account not found" };
    if (from.status !== "ACTIVE") return { ok: false, reason: "Source account not active" };
    if (to.status !== "ACTIVE") return { ok: false, reason: "Destination account not active" };
    if (from.availableBalance < input.amountPaisa) return { ok: false, reason: "INSUFFICIENT_FUNDS" };

    await tx.cbsAccount.update({
      where: { id: from.id },
      data: { balance: { decrement: input.amountPaisa }, availableBalance: { decrement: input.amountPaisa } },
    });
    await tx.cbsAccount.update({
      where: { id: to.id },
      data: { balance: { increment: input.amountPaisa }, availableBalance: { increment: input.amountPaisa } },
    });
    const reference = makeRef("TRF");
    await tx.cbsTransaction.create({
      data: {
        reference,
        type: "TRANSFER_DEBIT",
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: input.amountPaisa,
        currency: "PKR",
        status: "POSTED",
        description: input.description || "Same-bank transfer",
      },
    });
    return { ok: true, reference };
  });
}