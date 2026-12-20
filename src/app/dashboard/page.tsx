import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { requireUserPage } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { formatPKR } from "@/lib/format";
import Link from "next/link";
import { seedDemoData } from "@/lib/seed";
import { getUserTransactions, txKindLabel } from "@/lib/transactions";

export default async function DashboardPage() {
  await seedDemoData().catch(() => null);
  const user = await requireUserPage();

  if (user.role === "CUSTOMER") {
    const [accounts, applications, recentTxns, notifications] = await Promise.all([
      prisma.cbsAccount.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
      prisma.accountApplication.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 }),
      getUserTransactions(user.id, { limit: 6 }),
      prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);
    const total = accounts.reduce((s, a) => s + a.availableBalance, 0);
    return (
      <DashboardShell
        user={user}
        title={`Good day, ${user.fullName.split(" ")[0]}`}
        subtitle="Here’s a summary of your accounts and recent activity."
        actions={<><Link href="/transfers" className="btn btn-primary">Transfer money</Link><Link href="/applications/new" className="btn btn-secondary">Open an account</Link></>}
      >
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          <div className="card p-4 sm:p-5">
            <div className="stat-label">Available balance</div>
            <div className="stat-value">{formatPKR(total)}</div>
            <div className="text-xs text-slate-500 mt-3">Across all active accounts</div>
          </div>
          <div className="card p-5">
            <div className="stat-label">Active accounts</div>
            <div className="stat-value">{accounts.length}</div>
            <div className="text-xs text-slate-500 mt-3">Same-bank digital accounts</div>
          </div>
          <div className="card p-5">
            <div className="stat-label">Applications</div>
            <div className="stat-value">{applications.length}</div>
            <div className="text-xs text-slate-500 mt-3">Account opening requests</div>
          </div>
          <div className="card p-5">
            <div className="stat-label">Unread notifications</div>
            <div className="stat-value">{notifications}</div>
            <div className="text-xs text-slate-500 mt-3">Updates and activity alerts</div>
          </div>
        </div>

        <div className="grid xl:grid-cols-[1.2fr_.8fr] gap-6">
          <div className="card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 bg-white/60">
              <div>
                <h2 className="section-title">Your accounts</h2>
                <p className="text-sm text-slate-500 mt-1">Balances shown from the mock core banking system.</p>
              </div>
              <Link href="/applications/new" className="text-sm font-bold text-[#0047AB] hover:text-[#E31837]">Open new account</Link>
            </div>
            <div className="p-5">
              {accounts.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-2xl p-8 bg-slate-50/70">
                  <div className="text-[18px] font-bold text-slate-900">No active account yet</div>
                  <p className="text-sm text-slate-500 mt-2 max-w-xl">Start by applying for a Savings or Current account. Once operations approves it, your account number and balance will appear here.</p>
                  <Link href="/applications/new" className="btn btn-primary mt-5">Apply for an account</Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {accounts.map((a) => (
                    <div key={a.id} className="border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white hover:shadow-sm transition-shadow">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center shadow-sm shrink-0">
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7h18v10H3V7Zm3 3h4m4 4h2"/></svg>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-3 flex-wrap">
                            <div className="text-[17px] sm:text-[18px] font-bold text-slate-900">{a.accountType === 'CURRENT' ? 'Current' : 'Savings'} Account</div>
                            <StatusBadge status={a.status} />
                          </div>
                          <div className="text-sm text-slate-500 mt-1">Account number</div>
                          <div className="font-mono text-[14px] sm:text-[15px] text-slate-800 mt-0.5 break-all">{a.accountNumber}</div>
                        </div>
                      </div>
                      <div className="md:text-right min-w-0">
                        <div className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500">Available balance</div>
                        <div className="text-[22px] sm:text-[28px] font-extrabold text-[#012169] mt-1 tracking-tight break-words">{formatPKR(a.availableBalance)}</div>
                        <Link href={`/accounts/${a.id}`} className="inline-block text-sm font-bold mt-2">View details &amp; statement</Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 bg-white/60">
              <div>
                <h2 className="section-title">Recent transactions</h2>
                <p className="text-sm text-slate-500 mt-1">Your latest account activity.</p>
              </div>
              <Link href="/transactions" className="text-sm font-bold text-[#0047AB] hover:text-[#E31837]">View all</Link>
            </div>
            <div className="p-5">
              {recentTxns.length === 0 ? <div className="text-sm text-slate-500 py-6">No transactions yet.</div> : (
                <div className="space-y-0">
                  {recentTxns.map((t) => (
                    <Link key={t.reference} href={`/transactions/${encodeURIComponent(t.reference)}`} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 py-4 border-b border-slate-100 last:border-0 last:pb-0 first:pt-0 no-underline hover:no-underline text-inherit">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 break-words">{txKindLabel(t.rawType, t.ownTransfer)}{t.description ? ` - ${t.description}` : ""}</div>
                        <div className="text-xs text-slate-500 mt-1 break-all">{new Date(t.createdAt).toLocaleString("en-PK")} - {t.reference}</div>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <div className={`font-bold ${t.direction === "CREDIT" && !t.ownTransfer ? "text-[#047857]" : "text-slate-900"}`}>
                          {t.direction === "CREDIT" && !t.ownTransfer ? "+" : t.ownTransfer ? "" : "-"}{formatPKR(t.amount)}
                        </div>
                        <div className="mt-1"><StatusBadge status={t.status} /></div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="card overflow-hidden mt-6">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 bg-white/60">
            <div>
              <h2 className="section-title">Account applications</h2>
              <p className="text-sm text-slate-500 mt-1">Track your account opening requests and approval status.</p>
            </div>
            <Link href="/applications/new" className="text-sm font-bold text-[#0047AB] hover:text-[#E31837]">New application</Link>
          </div>
          <div className="p-2 md:p-3">
            {applications.length === 0 ? <div className="text-sm text-slate-500 p-6">No applications yet.</div> : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Application</th><th>Type</th><th>Status</th><th>Bank Account ID</th><th></th></tr></thead>
                  <tbody>
                    {applications.map((a) => (
                      <tr key={a.id}>
                        <td className="font-semibold text-slate-900">{a.applicationNo}</td>
                        <td>{a.accountType}</td>
                        <td><StatusBadge status={a.status} /></td>
                        <td className="font-mono text-[13px]">{a.accountNumber || "—"}</td>
                        <td className="text-right"><Link className="text-[#0047AB] font-bold text-sm hover:text-[#E31837]" href={`/applications/${a.id}`}>View details</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DashboardShell>
    );
  }

  const [pendingApps, totalApps, activeAccounts, auditCount] = await Promise.all([
    prisma.accountApplication.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW", "KYC_PENDING"] } } }),
    prisma.accountApplication.count(),
    prisma.cbsAccount.count({ where: { status: "ACTIVE" } }),
    prisma.auditLog.count(),
  ]);
  const recentApps = await prisma.accountApplication.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { fullName: true } } } });
  return (
    <DashboardShell user={user} title={user.role === "ADMIN" ? "Administration overview" : "Operations overview"} subtitle="Monitor applications, account activity, and system records." actions={<Link href="/ops" className="btn btn-primary">Review applications</Link>}>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <div className="card p-5"><div className="stat-label">Pending review</div><div className="stat-value">{pendingApps}</div><div className="text-xs text-slate-500 mt-3">Needs staff action</div></div>
        <div className="card p-5"><div className="stat-label">Total applications</div><div className="stat-value">{totalApps}</div><div className="text-xs text-slate-500 mt-3">All account requests</div></div>
        <div className="card p-5"><div className="stat-label">Active accounts</div><div className="stat-value">{activeAccounts}</div><div className="text-xs text-slate-500 mt-3">Created in mock CBS</div></div>
        <div className="card p-5"><div className="stat-label">Audit events</div><div className="stat-value">{auditCount}</div><div className="text-xs text-slate-500 mt-3">Recorded system actions</div></div>
      </div>
      <div className="card overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200/80 bg-white/60">
          <h2 className="section-title">Recent applications</h2>
          <p className="text-sm text-slate-500 mt-1">Latest customer account opening requests.</p>
        </div>
        <div className="p-2 md:p-3 overflow-x-auto">
          <table className="table">
            <thead><tr><th>Application</th><th>Customer</th><th>CNIC</th><th>KYC</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {recentApps.map((a) => (
                <tr key={a.id}>
                  <td className="font-semibold text-slate-900">{a.applicationNo}</td>
                  <td>{a.fullName}</td>
                  <td className="font-mono text-[13px]">{a.cnic}</td>
                  <td><StatusBadge status={a.kycStatus} /></td>
                  <td><StatusBadge status={a.status} /></td>
                  <td className="text-right"><Link className="text-[#0047AB] font-bold text-sm hover:text-[#E31837]" href={`/ops/applications/${a.id}`}>Review</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}