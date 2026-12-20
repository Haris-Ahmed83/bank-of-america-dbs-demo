import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { requireRolePage } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

export default async function OpsApplicationsPage() {
  const user = await requireRolePage(["OPERATIONS", "ADMIN"]);
  const items = await prisma.accountApplication.findMany({ orderBy: { createdAt: "desc" }, include: { user: { select: { fullName: true, email: true } } } });
  return (
    <DashboardShell user={user} title="Account applications" subtitle="Review submitted applications, verify KYC status, and approve or reject.">
      <div className="card p-2 sm:p-5">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Application</th><th>Customer</th><th>CNIC</th><th>Submitted</th><th>KYC</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td className="font-medium">{a.applicationNo}</td>
                  <td><div>{a.fullName}</div><div className="text-xs text-[#5F6B76] break-all">{a.email}</div></td>
                  <td className="break-all">{a.cnic}</td>
                  <td>{a.submittedAt ? new Date(a.submittedAt).toLocaleDateString("en-PK") : "-"}</td>
                  <td><StatusBadge status={a.kycStatus} /></td>
                  <td><StatusBadge status={a.status} /></td>
                  <td><Link href={`/ops/applications/${a.id}`} className="text-[#005EB8] font-semibold text-sm">Review</Link></td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={7} className="text-[#5F6B76] py-8 text-center">No applications found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}