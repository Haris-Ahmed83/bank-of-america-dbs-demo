import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import UserActions from "./UserActions";
import { requireRolePage } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";

export default async function AdminUsersPage() {
  const me = await requireRolePage(["ADMIN"]);

  const [users, accountCounts] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        frozenReason: true,
        emailVerifiedAt: true,
        failedLogins: true,
        createdAt: true,
        _count: { select: { applications: true, beneficiaries: true } },
      },
    }),
    prisma.cbsAccount.groupBy({ by: ["userId"], _count: { _all: true } }),
  ]);
  const accountCountMap = new Map(accountCounts.map((c) => [c.userId, c._count._all]));

  return (
    <DashboardShell user={me} title="User management" subtitle="View all registered users and block or restore their online banking access (admin only).">
      <div className="card overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 bg-white/60 flex items-center justify-between gap-4">
          <div>
            <h2 className="section-title">All users</h2>
            <p className="text-sm text-slate-500 mt-1">Total: {users.length}</p>
          </div>
        </div>
        <div className="p-2 md:p-3">
          <div className="overflow-x-auto">
            <table className="table">
              <caption className="sr-only">Registered users</caption>
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Email verified</th>
                  <th scope="col">Accounts</th>
                  <th scope="col">Applications</th>
                  <th scope="col">Failed logins</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="font-medium text-slate-900 break-words">{u.fullName}</div>
                      <div className="text-xs text-slate-500 break-all">{u.email}</div>
                      {u.phone && <div className="text-xs text-slate-500">{u.phone}</div>}
                    </td>
                    <td>{u.role}</td>
                    <td>
                      <StatusBadge status={u.status} />
                      {u.status !== "ACTIVE" && u.frozenReason && (
                        <div className="text-xs text-rose-700 mt-1 max-w-[180px] break-words">Reason: {u.frozenReason}</div>
                      )}
                    </td>
                    <td>{u.emailVerifiedAt ? "Yes" : "No"}</td>
                    <td>{accountCountMap.get(u.id) ?? 0}</td>
                    <td>{u._count.applications}</td>
                    <td>{u.failedLogins}</td>
                    <td className="text-xs text-slate-500 whitespace-nowrap">{formatDate(u.createdAt)}</td>
                    <td>
                      <UserActions userId={u.id} status={u.status} frozenReason={u.frozenReason} isSelf={u.id === me.id} name={u.fullName} />
                    </td>
                  </tr>
                ))}
                {users.length === 0 && <tr><td colSpan={9} className="text-center text-slate-500 py-8">No users found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-500 mt-4">Blocking a user immediately disables sign-in and every active session, and fails all banking API requests until an admin unblocks them. The blocked user sees the reason on the login screen and receives an in-app notification; a password reset does not lift an admin block.</p>
    </DashboardShell>
  );
}
