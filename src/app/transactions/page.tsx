import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { requireUserPage } from "@/lib/guards";
import { formatDate, formatPKR } from "@/lib/format";
import {
  getUserTransactions,
  parseAmountInput,
  parseDateOnly,
  txKindLabel,
  TX_TYPE_FILTERS,
} from "@/lib/transactions";
import Link from "next/link";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(sp: Record<string, string | string[] | undefined>, key: string): string {
  const v = sp[key];
  return typeof v === "string" ? v : "";
}

export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUserPage();
  const sp = await searchParams;

  const fromStr = first(sp, "from");
  const toStr = first(sp, "to");
  const typeRaw = first(sp, "type") || "ALL";
  const type = TX_TYPE_FILTERS.some((f) => f.value === typeRaw) ? typeRaw : "ALL";
  const q = first(sp, "q");
  const minStr = first(sp, "minAmount");
  const maxStr = first(sp, "maxAmount");

  const items = await getUserTransactions(user.id, {
    from: parseDateOnly(fromStr),
    to: parseDateOnly(toStr, true),
    minPaisa: parseAmountInput(minStr),
    maxPaisa: parseAmountInput(maxStr),
    type,
    q,
  });

  return (
    <DashboardShell user={user} title="Transactions" subtitle="Search and filter your account transaction history. Open any transaction to view or download its receipt.">
      <div className="card p-4 sm:p-6 mb-6">
        <form method="GET" action="/transactions" className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="label" htmlFor="tx-from">From date</label>
            <input id="tx-from" name="from" type="date" defaultValue={fromStr} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="tx-to">To date</label>
            <input id="tx-to" name="to" type="date" defaultValue={toStr} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="tx-type">Type</label>
            <select id="tx-type" name="type" defaultValue={type} className="input">
              {TX_TYPE_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="tx-min">Min amount (PKR)</label>
            <input id="tx-min" name="minAmount" type="number" min="0" step="0.01" defaultValue={minStr} placeholder="0.00" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="tx-max">Max amount (PKR)</label>
            <input id="tx-max" name="maxAmount" type="number" min="0" step="0.01" defaultValue={maxStr} placeholder="Any" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="tx-q">Search</label>
            <input id="tx-q" name="q" type="search" defaultValue={q} placeholder="ID, description, account" className="input" />
          </div>
          <div className="sm:col-span-2 lg:col-span-6 flex flex-col sm:flex-row gap-3 sm:justify-end">
            <button type="submit" className="btn btn-primary w-full sm:w-auto">Apply filters</button>
            <Link href="/transactions" className="btn btn-secondary w-full sm:w-auto">Reset</Link>
          </div>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
          <div>
            <h2 className="section-title">Transaction history</h2>
            <p className="text-sm text-slate-500 mt-1">{items.length} transaction{items.length === 1 ? "" : "s"} found.</p>
          </div>
        </div>
        <div className="p-2 md:p-3">
          <div className="overflow-x-auto">
            <table className="table">
              <caption className="sr-only">Transaction history</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Transaction ID</th>
                  <th scope="col">Type</th>
                  <th scope="col">Description</th>
                  <th scope="col">Account</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => {
                  const isCredit = t.direction === "CREDIT" && !t.ownTransfer;
                  return (
                    <tr key={t.reference}>
                      <td className="text-slate-500 whitespace-nowrap text-[13px]">{formatDate(t.createdAt)}</td>
                      <td className="font-mono text-[12px] break-all">{t.reference}</td>
                      <td>{txKindLabel(t.rawType, t.ownTransfer)}</td>
                      <td className="text-sm text-slate-600 break-words max-w-[260px]">{t.description || "-"}</td>
                      <td className="text-sm">
                        {t.ownTransfer ? (
                          <>
                            <div className="font-mono text-[12px] break-all">{t.fromAccountNumber} &rarr; {t.toAccountNumber}</div>
                            <div className="text-xs text-slate-500">Between own accounts</div>
                          </>
                        ) : (
                          <>
                            <div className="font-mono text-[12px] break-all">{t.accountNumber}</div>
                            <div className="text-xs text-slate-500 break-all">{isCredit ? "From" : "To"}: {t.counterparty || "-"}</div>
                          </>
                        )}
                      </td>
                      <td className={`font-semibold whitespace-nowrap ${isCredit ? "text-[#047857]" : "text-slate-900"}`}>
                        {t.ownTransfer ? "" : isCredit ? "+" : "-"}{formatPKR(t.amount)}
                      </td>
                      <td><StatusBadge status={t.status} /></td>
                      <td><Link href={`/transactions/${encodeURIComponent(t.reference)}`} className="text-sm font-bold">View receipt</Link></td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr><td colSpan={8} className="text-center text-slate-500 py-8">No transactions match your filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
