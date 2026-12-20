import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { requireUserPage } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { formatDate, formatPKR } from "@/lib/format";
import { getAccountTransactions, txKindLabel } from "@/lib/transactions";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function AccountDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUserPage();
  const { id } = await params;

  const account = await prisma.cbsAccount.findUnique({ where: { id } });
  if (!account || (account.userId !== user.id && user.role !== "ADMIN")) notFound();

  const [customer, transactions] = await Promise.all([
    account.userId ? prisma.user.findUnique({ where: { id: account.userId }, select: { fullName: true, email: true } }) : Promise.resolve(null),
    getAccountTransactions(account.id, { limit: 10 }),
  ]);

  const today = new Date();
  const toStr = today.toISOString().slice(0, 10);
  const fromStr = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const details: { label: string; value: React.ReactNode }[] = [
    { label: "Account number", value: <span className="font-mono">{account.accountNumber}</span> },
    { label: "Account type", value: account.accountType === "CURRENT" ? "Current account" : "Savings account" },
    { label: "Status", value: <StatusBadge status={account.status} /> },
    { label: "Currency", value: account.currency },
    { label: "Customer ID", value: <span className="font-mono">{account.customerId}</span> },
    { label: "Account holder", value: customer ? `${customer.fullName} (${customer.email})` : "Unlinked account" },
    { label: "Opened on", value: formatDate(account.createdAt) },
    { label: "Last updated", value: formatDate(account.updatedAt) },
  ];

  return (
    <DashboardShell
      user={user}
      title="Account details"
      subtitle="Account information, recent transactions and statement downloads."
      actions={<Link href="/dashboard" className="btn btn-secondary">Back to dashboard</Link>}
    >
      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="card p-5">
              <div className="stat-label">Ledger balance</div>
              <div className="stat-value">{formatPKR(account.balance)}</div>
            </div>
            <div className="card p-5">
              <div className="stat-label">Available balance</div>
              <div className="stat-value">{formatPKR(account.availableBalance)}</div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80">
              <h2 className="section-title">Account information</h2>
            </div>
            <div className="p-4 sm:p-6 grid sm:grid-cols-2 gap-x-6 gap-y-5">
              {details.map((d) => (
                <div key={d.label} className="min-w-0">
                  <div className="stat-label">{d.label}</div>
                  <div className="text-[15px] font-semibold text-slate-900 mt-1 break-words">{d.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
              <div>
                <h2 className="section-title">Recent transactions</h2>
                <p className="text-sm text-slate-500 mt-1">Latest 10 entries for this account.</p>
              </div>
              <Link href={`/transactions?q=${encodeURIComponent(account.accountNumber)}`} className="text-sm font-bold">View all</Link>
            </div>
            <div className="p-2 md:p-3">
              {transactions.length === 0 ? <div className="text-sm text-slate-500 p-4 sm:p-6">No transactions for this account yet.</div> : (
                <div className="overflow-x-auto">
                  <table className="table">
                    <caption className="sr-only">Recent transactions for account {account.accountNumber}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Transaction ID</th>
                        <th scope="col">Type</th>
                        <th scope="col">Description</th>
                        <th scope="col">Amount</th>
                        <th scope="col">Status</th>
                        <th scope="col">Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((t) => (
                        <tr key={t.reference}>
                          <td className="text-slate-500 whitespace-nowrap text-[13px]">{formatDate(t.createdAt)}</td>
                          <td className="font-mono text-[12px] break-all">{t.reference}</td>
                          <td>{txKindLabel(t.rawType)}</td>
                          <td className="text-sm text-slate-600 break-words">{t.description || "-"}</td>
                          <td className={`font-semibold whitespace-nowrap ${t.direction === "CREDIT" ? "text-[#047857]" : "text-slate-900"}`}>
                            {t.direction === "CREDIT" ? "+" : "-"}{formatPKR(t.amount)}
                          </td>
                          <td><StatusBadge status={t.status} /></td>
                          <td><Link href={`/transactions/${encodeURIComponent(t.reference)}`} className="text-sm font-bold">View</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6 min-w-0">
          <div className="card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80">
              <h2 className="section-title">Download statement</h2>
              <p className="text-sm text-slate-500 mt-1">Choose a date range and format (PDF or CSV).</p>
            </div>
            <form action={`/api/accounts/${account.id}/statement`} method="GET" className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="label" htmlFor="stmt-from">From date</label>
                <input id="stmt-from" name="from" type="date" defaultValue={fromStr} className="input" required />
              </div>
              <div>
                <label className="label" htmlFor="stmt-to">To date</label>
                <input id="stmt-to" name="to" type="date" defaultValue={toStr} className="input" required />
              </div>
              <div>
                <label className="label" htmlFor="stmt-format">Format</label>
                <select id="stmt-format" name="format" className="input" defaultValue="pdf">
                  <option value="pdf">PDF statement</option>
                  <option value="csv">CSV (spreadsheet)</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary w-full">Download statement</button>
            </form>
          </div>

          <div className="card p-4 sm:p-6">
            <h2 className="section-title mb-3">Quick actions</h2>
            <div className="flex flex-col gap-3">
              <Link href="/transfers" className="btn btn-secondary w-full">Transfer money</Link>
              <Link href="/transactions" className="btn btn-secondary w-full">All transactions</Link>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
