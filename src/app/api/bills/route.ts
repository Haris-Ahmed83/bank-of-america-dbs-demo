import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { BILLERS, BILL_PAYMENT_LIMIT_PAISA, billerName } from "@/lib/billers";
import { makeRef } from "@/lib/cbs";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { z } from "zod";

const schema = z.object({
  fromAccountId: z.string().min(1),
  billerCode: z.string().min(1),
  consumerNumber: z.string().trim().regex(/^[0-9A-Za-z+\-]{5,30}$/, "Enter a valid consumer or mobile number."),
  amount: z.number().positive(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const accounts = await prisma.cbsAccount.findMany({ where: { userId: user.id }, select: { id: true } });
  const ids = accounts.map((a) => a.id);
  if (ids.length === 0) return NextResponse.json({ items: [] });

  const rows = await prisma.cbsTransaction.findMany({
    where: { type: "BILL_PAYMENT", fromAccountId: { in: ids } },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { fromAccount: { select: { accountNumber: true } } },
  });

  const items = rows.map((r) => ({
    reference: r.reference,
    description: r.description ?? "",
    amount: r.amount,
    status: r.status,
    createdAt: r.createdAt,
    fromAccountNumber: r.fromAccount?.accountNumber ?? "",
  }));
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "CUSTOMER") return NextResponse.json({ error: "Only customers can pay bills." }, { status: 403 });

  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid bill payment details." }, { status: 400 });
  }

  const biller = billerName(body.billerCode);
  if (!biller || !BILLERS.some((b) => b.code === body.billerCode)) {
    return NextResponse.json({ error: "Unknown biller." }, { status: 400 });
  }

  const amountPaisa = Math.round(body.amount * 100);
  if (amountPaisa <= 0) return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
  if (amountPaisa > BILL_PAYMENT_LIMIT_PAISA) {
    return NextResponse.json({ error: "Amount exceeds per-payment limit (PKR 200,000 demo limit)." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const acct = await tx.cbsAccount.findUnique({ where: { id: body.fromAccountId } });
      if (!acct || acct.userId !== user.id) throw new Error("ACCOUNT_NOT_FOUND");
      if (acct.status !== "ACTIVE") throw new Error("ACCOUNT_NOT_ACTIVE");
      if (acct.availableBalance < amountPaisa) throw new Error("INSUFFICIENT_FUNDS");

      await tx.cbsAccount.update({
        where: { id: acct.id },
        data: { balance: { decrement: amountPaisa }, availableBalance: { decrement: amountPaisa } },
      });
      const reference = makeRef("BILL");
      const txn = await tx.cbsTransaction.create({
        data: {
          reference,
          type: "BILL_PAYMENT",
          fromAccountId: acct.id,
          amount: amountPaisa,
          currency: "PKR",
          status: "POSTED",
          description: `${biller} - ${body.consumerNumber}`,
        },
      });
      return { txn, accountNumber: acct.accountNumber };
    });

    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: "BILL_PAYMENT_COMPLETED",
      entityType: "CbsTransaction",
      entityId: result.txn.id,
      details: { reference: result.txn.reference, biller: body.billerCode, consumerNumber: body.consumerNumber, amountPaisa, accountNumber: result.accountNumber },
    });
    await notify(
      user.id,
      "BILL_PAYMENT",
      "Bill payment successful",
      `PKR ${(amountPaisa / 100).toFixed(2)} paid for ${biller} (${body.consumerNumber}) from account ${result.accountNumber}. Reference: ${result.txn.reference}.`,
    );

    return NextResponse.json({
      payment: {
        reference: result.txn.reference,
        billerName: biller,
        consumerNumber: body.consumerNumber,
        amount: amountPaisa,
        fromAccountNumber: result.accountNumber,
        status: result.txn.status,
        createdAt: result.txn.createdAt,
      },
      message: `Bill payment successful. Reference: ${result.txn.reference}.`,
    });
  } catch (e: unknown) {
    const msg = (e as Error)?.message;
    if (msg === "ACCOUNT_NOT_FOUND") return NextResponse.json({ error: "Source account not found." }, { status: 404 });
    if (msg === "ACCOUNT_NOT_ACTIVE") return NextResponse.json({ error: "Source account is not active." }, { status: 400 });
    if (msg === "INSUFFICIENT_FUNDS") return NextResponse.json({ error: "Insufficient available balance." }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Bill payment failed. Please try again." }, { status: 500 });
  }
}
