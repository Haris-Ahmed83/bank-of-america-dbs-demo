import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  formatDateTimePkt,
  getAccountTransactions,
  parseDateOnly,
  toCsv,
  txKindLabel,
} from "@/lib/transactions";
import { buildStatementPdf } from "@/lib/statements";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const account = await prisma.cbsAccount.findUnique({ where: { id } });
  if (!account || (account.userId !== user.id && user.role !== "ADMIN")) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const sp = new URL(req.url).searchParams;
  const format = (sp.get("format") || "pdf").toLowerCase() === "csv" ? "csv" : "pdf";
  const to = parseDateOnly(sp.get("to"), true) ?? new Date();
  const from = parseDateOnly(sp.get("from")) ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  if (from.getTime() > to.getTime()) {
    return NextResponse.json({ error: "Start date must be before end date." }, { status: 400 });
  }

  const customer = account.userId
    ? await prisma.user.findUnique({ where: { id: account.userId }, select: { fullName: true } })
    : null;
  const customerName = customer?.fullName || "Account holder";
  const rows = await getAccountTransactions(account.id, { from, to, ascending: true });

  const safeAcc = account.accountNumber.replace(/[^A-Za-z0-9_-]/g, "");
  const period = `${from.toISOString().slice(0, 10)}_to_${to.toISOString().slice(0, 10)}`;

  if (format === "csv") {
    const csvRows: (string | number)[][] = [
      ["Bank of America - Account Statement (Demo)"],
      ["Account number", account.accountNumber],
      ["Account type", account.accountType],
      ["Customer", customerName],
      ["Period", `${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`],
      ["Available balance (PKR)", (account.availableBalance / 100).toFixed(2)],
      [],
      ["Date & time (PKT)", "Transaction ID", "Type", "Description", "Counterparty account", "Debit (PKR)", "Credit (PKR)", "Status"],
      ...rows.map((r) => [
        formatDateTimePkt(r.createdAt),
        r.reference,
        txKindLabel(r.rawType),
        r.description,
        r.counterparty ?? "",
        r.direction === "DEBIT" ? (r.amount / 100).toFixed(2) : "",
        r.direction === "CREDIT" ? (r.amount / 100).toFixed(2) : "",
        r.status,
      ]),
    ];
    return new Response(toCsv(csvRows), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="statement-${safeAcc}-${period}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const pdf = buildStatementPdf(
    {
      accountNumber: account.accountNumber,
      accountType: account.accountType,
      status: account.status,
      currency: account.currency,
      balance: account.balance,
      availableBalance: account.availableBalance,
      customerId: account.customerId,
      customerName,
      from,
      to,
    },
    rows.map((r) => ({
      createdAt: r.createdAt,
      reference: r.reference,
      typeLabel: txKindLabel(r.rawType),
      description: r.description,
      direction: r.direction,
      amount: r.amount,
    })),
  );

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="statement-${safeAcc}-${period}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
