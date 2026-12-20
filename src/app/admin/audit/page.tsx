import DashboardShell from "@/components/DashboardShell";
import { requireRolePage } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";

export default async function AuditPage() {
  const user = await requireRolePage(["ADMIN"]);
  const items = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { actor: { select: { fullName: true, email: true } } } });
  return (
    <DashboardShell user={user} title="Audit logs" subtitle="Record of important security, application, and financial actions (demo).">
      <div className="card p-2 sm:p-5">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
            <tbody>
              {items.map((l) => (
                <tr key={l.id}>
                  <td className="text-xs text-[#5F6B76] whitespace-nowrap">{formatDate(l.createdAt)}</td>
                  <td><div className="font-medium">{l.actor?.fullName || 'System/Unknown'}</div><div className="text-xs text-[#5F6B76] break-all">{l.actor?.email || '-'}</div></td>
                  <td>{l.actorRole || '-'}</td>
                  <td className="font-medium text-[#101820]">{l.action}</td>
                  <td className="text-xs text-[#5F6B76]">{l.entityType}{l.entityId ? ` (${l.entityId.slice(-8)})` : ''}</td>
                  <td className="text-xs text-[#5F6B76] max-w-[220px] sm:max-w-[360px] truncate" title={l.details || ''}>{l.details || '-'}</td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={6} className="text-center text-[#5F6B76] py-8">No audit events yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}