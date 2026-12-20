import { buildPdf, type PdfTextOp } from "./pdf";
import { formatDateOnlyPkt, formatDateTimePkt, formatPkrPlain, type TxDirection } from "./transactions";

export type StatementMeta = {
  accountNumber: string;
  accountType: string;
  status: string;
  currency: string;
  balance: number;
  availableBalance: number;
  customerId: string;
  customerName: string;
  from: Date;
  to: Date;
};

export type StatementRow = {
  createdAt: Date;
  reference: string;
  typeLabel: string;
  description: string;
  direction: TxDirection;
  amount: number; // paisa
};

export type ReceiptData = {
  reference: string;
  date: Date;
  typeLabel: string;
  status: string;
  amount: number; // paisa
  direction?: TxDirection | null;
  fromAccount?: string | null;
  toAccount?: string | null;
  description?: string | null;
  customerName?: string | null;
};

const COLS = { date: 40, ref: 126, type: 240, desc: 318, amount: 555 };
const ROWS_FIRST = 40;
const ROWS_NEXT = 46;

export function buildStatementPdf(meta: StatementMeta, rows: StatementRow[]): Uint8Array {
  const chunks: StatementRow[][] = [];
  if (rows.length === 0) {
    chunks.push([]);
  } else {
    chunks.push(rows.slice(0, ROWS_FIRST));
    for (let i = ROWS_FIRST; i < rows.length; i += ROWS_NEXT) {
      chunks.push(rows.slice(i, i + ROWS_NEXT));
    }
  }
  const totalPages = chunks.length;
  const totalDebits = rows.filter((r) => r.direction === "DEBIT").reduce((s, r) => s + r.amount, 0);
  const totalCredits = rows.filter((r) => r.direction === "CREDIT").reduce((s, r) => s + r.amount, 0);

  const pages = chunks.map((chunk, idx) => {
    const ops: PdfTextOp[] = [];
    let rowsStartY: number;

    if (idx === 0) {
      ops.push({ text: "Bank of America", x: 40, y: 44, size: 16, bold: true });
      ops.push({ text: "Account Statement", x: 555, y: 47, size: 12, bold: true, align: "right" });
      ops.push({ text: `Account: ${meta.accountNumber} (${meta.accountType})`, x: 40, y: 74, size: 10, bold: true });
      ops.push({ text: `Customer: ${meta.customerName} (${meta.customerId})`, x: 40, y: 88, size: 9 });
      ops.push({ text: `Statement period: ${formatDateOnlyPkt(meta.from)} to ${formatDateOnlyPkt(meta.to)}`, x: 40, y: 102, size: 9 });
      ops.push({ text: `Account status: ${meta.status}    Currency: ${meta.currency}`, x: 40, y: 116, size: 9 });
      ops.push({ text: `Available balance: ${formatPkrPlain(meta.availableBalance)}`, x: 40, y: 130, size: 9, bold: true });
      ops.push({ text: `Total debits: ${formatPkrPlain(totalDebits)}`, x: 40, y: 144, size: 9 });
      ops.push({ text: `Total credits: ${formatPkrPlain(totalCredits)}`, x: 230, y: 144, size: 9 });
      ops.push({ text: `Transactions: ${rows.length}`, x: 430, y: 144, size: 9 });
      ops.push({ text: "Date & time (PKT)", x: COLS.date, y: 168, size: 8, bold: true });
      ops.push({ text: "Transaction ID", x: COLS.ref, y: 168, size: 8, bold: true });
      ops.push({ text: "Type", x: COLS.type, y: 168, size: 8, bold: true });
      ops.push({ text: "Description", x: COLS.desc, y: 168, size: 8, bold: true });
      ops.push({ text: "Amount", x: COLS.amount, y: 168, size: 8, bold: true, align: "right" });
      rowsStartY = 184;
    } else {
      ops.push({ text: `Account Statement - ${meta.accountNumber} (continued)`, x: 40, y: 44, size: 10, bold: true });
      ops.push({ text: "Date & time (PKT)", x: COLS.date, y: 68, size: 8, bold: true });
      ops.push({ text: "Transaction ID", x: COLS.ref, y: 68, size: 8, bold: true });
      ops.push({ text: "Type", x: COLS.type, y: 68, size: 8, bold: true });
      ops.push({ text: "Description", x: COLS.desc, y: 68, size: 8, bold: true });
      ops.push({ text: "Amount", x: COLS.amount, y: 68, size: 8, bold: true, align: "right" });
      rowsStartY = 84;
    }

    if (chunk.length === 0) {
      ops.push({ text: "No transactions in this period.", x: 40, y: rowsStartY + 4, size: 9 });
    }

    chunk.forEach((r, i) => {
      const y = rowsStartY + i * 15;
      ops.push({ text: formatDateTimePkt(r.createdAt), x: COLS.date, y, size: 8, maxChars: 16 });
      ops.push({ text: r.reference, x: COLS.ref, y, size: 8, maxChars: 22 });
      ops.push({ text: r.typeLabel, x: COLS.type, y, size: 8, maxChars: 15 });
      ops.push({ text: r.description || "-", x: COLS.desc, y, size: 8, maxChars: 32 });
      ops.push({
        text: `${r.direction === "CREDIT" ? "+" : "-"}${formatPkrPlain(r.amount)}`,
        x: COLS.amount,
        y,
        size: 8,
        align: "right",
      });
    });

    ops.push({ text: "Bank of America - Demo account statement (not a real bank document).", x: 40, y: 812, size: 7 });
    ops.push({ text: `Page ${idx + 1} of ${totalPages}`, x: 555, y: 812, size: 7, align: "right" });
    return ops;
  });

  return buildPdf(pages);
}

export function buildReceiptPdf(r: ReceiptData): Uint8Array {
  const ops: PdfTextOp[] = [];
  ops.push({ text: "Bank of America", x: 40, y: 44, size: 16, bold: true });
  ops.push({ text: "Transaction Receipt", x: 555, y: 47, size: 13, bold: true, align: "right" });

  let y = 88;
  const row = (label: string, value: string) => {
    ops.push({ text: label, x: 40, y, size: 9, bold: true });
    ops.push({ text: value, x: 180, y, size: 9, maxChars: 72 });
    y += 20;
  };

  row("Receipt / Transaction ID", r.reference);
  row("Date & time (PKT)", formatDateTimePkt(r.date));
  row("Type", r.typeLabel);
  row("Status", r.status);
  const amountText = r.direction
    ? `${formatPkrPlain(r.amount)} (${r.direction === "CREDIT" ? "Credit" : "Debit"})`
    : formatPkrPlain(r.amount);
  row("Amount", amountText);
  row("From account", r.fromAccount || "-");
  row("To account", r.toAccount || "-");
  row("Description", r.description || "-");
  if (r.customerName) row("Customer", r.customerName);

  y += 18;
  ops.push({ text: "This is a computer-generated demo receipt. No real banking service is connected.", x: 40, y, size: 8, maxChars: 108 });
  ops.push({ text: "Bank of America - Digital Banking (Demo)", x: 40, y: 812, size: 7 });
  return buildPdf([ops]);
}
