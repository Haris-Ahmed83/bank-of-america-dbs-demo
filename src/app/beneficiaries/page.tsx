"use client";
import DashboardShell from "@/components/DashboardShell";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; email: string; fullName: string; role: string };
type Ben = { id: string; nickname: string; accountNumber: string; accountTitle: string; bankName: string; status: string };

export default function BeneficiariesPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Ben[]>([]);
  const [form, setForm] = useState({ nickname: "", accountNumber: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);
  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    setUser(me.user);
    const d = await fetch('/api/beneficiaries').then(r=>r.json());
    setItems(d.items || []);
  }
  useEffect(()=>{ load(); }, []);
  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg(""); setLoading(true);
    const res = await fetch('/api/beneficiaries', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) });
    const data = await res.json(); setLoading(false);
    if (!res.ok) { setErr(data.error || 'Failed'); return; }
    setMsg('Beneficiary added successfully.'); setForm({ nickname:'', accountNumber:'' }); load();
  }
  if (!user) return <div className="p-8 text-[#5F6B76]">Loading...</div>;
  return (
    <DashboardShell user={user} title="Beneficiaries" subtitle="Manage same-bank beneficiaries for faster, safer transfers.">
      <div className="grid xl:grid-cols-[420px_1fr] gap-6">
        <div className="card overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D9DEE5]">
            <h2 className="section-title">Add beneficiary</h2>
            <p className="text-sm text-[#5F6B76] mt-1">Same-bank accounts only. The account is verified before saving.</p>
          </div>
          <div className="p-4 sm:p-6">
            {err && <div className="mb-4 alert alert-error">{err}</div>}
            {msg && <div className="mb-4 alert alert-success">{msg}</div>}
            <form onSubmit={add} className="space-y-5">
              <div>
                <label className="label">Nickname</label>
                <input className="input" value={form.nickname} onChange={e=>setForm({...form,nickname:e.target.value})} placeholder="e.g. Sara Ahmed" required />
              </div>
              <div>
                <label className="label">Bank account number</label>
                <input className="input font-mono" value={form.accountNumber} onChange={e=>setForm({...form,accountNumber:e.target.value})} placeholder="PKDBS..." required />
                <p className="helper">Enter the recipient’s bank account ID.</p>
              </div>
              <button className="btn btn-primary w-full" disabled={loading}>{loading?'Adding beneficiary...':'Add beneficiary'}</button>
            </form>
          </div>
          <div className="px-4 sm:px-6 py-4 bg-[#F7F9FB] border-t border-[#D9DEE5] text-sm text-[#5F6B76] leading-6">
            <div className="font-semibold text-[#101820] mb-1">Demo account IDs</div>
            <div>Ali: <span className="font-mono text-[#101820]">PKDBS1000000001</span></div>
            <div>Sara: <span className="font-mono text-[#101820]">PKDBS2000000001</span></div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D9DEE5]">
            <h2 className="section-title">Saved beneficiaries</h2>
            <p className="text-sm text-[#5F6B76] mt-1">People and accounts you can send money to.</p>
          </div>
          <div className="p-2 md:p-3">
            {items.length === 0 ? <div className="text-sm text-[#5F6B76] p-4 sm:p-6">No beneficiaries yet.</div> : (
              <div className="overflow-x-auto"><table className="table"><thead><tr><th>Nickname</th><th>Account title</th><th>Account number</th><th>Bank</th><th>Status</th></tr></thead><tbody>
                {items.map(b => (<tr key={b.id}><td className="font-medium text-[#101820]">{b.nickname}</td><td>{b.accountTitle}</td><td className="font-mono text-[13px] break-all">{b.accountNumber}</td><td>{b.bankName}</td><td><span className="badge badge-green">{b.status}</span></td></tr>))}
              </tbody></table></div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}