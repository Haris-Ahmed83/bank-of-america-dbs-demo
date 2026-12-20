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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    setUser(me.user);
    const d = await fetch('/api/beneficiaries').then(r=>r.json());
    setItems(d.items || []);
  }
  useEffect(()=>{ load(); }, []);

  function resetForm() {
    setForm({ nickname: "", accountNumber: "" });
    setEditingId(null);
  }

  function startEdit(b: Ben) {
    setEditingId(b.id);
    setForm({ nickname: b.nickname, accountNumber: b.accountNumber });
    setErr(""); setMsg("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg(""); setLoading(true);
    const url = editingId ? `/api/beneficiaries/${editingId}` : '/api/beneficiaries';
    const res = await fetch(url, {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) { setErr(data.error || (editingId ? 'Could not update beneficiary.' : 'Failed to add beneficiary.')); return; }
    setMsg(editingId ? 'Beneficiary updated successfully.' : 'Beneficiary added successfully.');
    resetForm();
    load();
  }

  async function remove(b: Ben) {
    if (!confirm(`Delete beneficiary "${b.nickname}" (${b.accountNumber})?`)) return;
    setErr(""); setMsg("");
    const res = await fetch(`/api/beneficiaries/${b.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(data.error || 'Could not delete beneficiary.'); return; }
    if (editingId === b.id) resetForm();
    setMsg('Beneficiary deleted.');
    load();
  }

  if (!user) return <div className="p-8 text-[#5F6B76]" role="status">Loading...</div>;
  return (
    <DashboardShell user={user} title="Beneficiaries" subtitle="Manage same-bank beneficiaries for faster, safer transfers.">
      <div className="grid xl:grid-cols-[420px_1fr] gap-6">
        <div className="card overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D9DEE5]">
            <h2 className="section-title">{editingId ? 'Edit beneficiary' : 'Add beneficiary'}</h2>
            <p className="text-sm text-[#5F6B76] mt-1">Same-bank accounts only. The account is verified before saving.</p>
          </div>
          <div className="p-4 sm:p-6">
            {err && <div className="mb-4 alert alert-error" role="alert">{err}</div>}
            {msg && <div className="mb-4 alert alert-success" role="status" aria-live="polite">{msg}</div>}
            <form onSubmit={submit} className="space-y-5">
              <div>
                <label className="label" htmlFor="ben-nickname">Nickname</label>
                <input id="ben-nickname" className="input" value={form.nickname} onChange={e=>setForm({...form,nickname:e.target.value})} placeholder="e.g. Sara Ahmed" required minLength={2} maxLength={60} />
              </div>
              <div>
                <label className="label" htmlFor="ben-account">Bank account number</label>
                <input id="ben-account" className="input font-mono" value={form.accountNumber} onChange={e=>setForm({...form,accountNumber:e.target.value})} placeholder="PKDBS..." required minLength={8} />
                <p className="helper">Enter the recipient&apos;s bank account ID.</p>
              </div>
              {editingId ? (
                <div className="flex flex-col sm:flex-row gap-3">
                  <button type="submit" className="btn btn-primary w-full sm:flex-1" disabled={loading}>{loading ? 'Saving...' : 'Save changes'}</button>
                  <button type="button" className="btn btn-secondary w-full sm:w-auto justify-center" onClick={resetForm} disabled={loading}>Cancel</button>
                </div>
              ) : (
                <button type="submit" className="btn btn-primary w-full" disabled={loading}>{loading ? 'Adding beneficiary...' : 'Add beneficiary'}</button>
              )}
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
              <div className="overflow-x-auto">
                <table className="table">
                  <caption className="sr-only">Saved beneficiaries</caption>
                  <thead>
                    <tr>
                      <th scope="col">Nickname</th>
                      <th scope="col">Account title</th>
                      <th scope="col">Account number</th>
                      <th scope="col">Bank</th>
                      <th scope="col">Status</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(b => (
                      <tr key={b.id}>
                        <td className="font-medium text-[#101820]">{b.nickname}</td>
                        <td>{b.accountTitle}</td>
                        <td className="font-mono text-[13px] break-all">{b.accountNumber}</td>
                        <td>{b.bankName}</td>
                        <td><span className="badge badge-green">{b.status}</span></td>
                        <td>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className="btn btn-secondary min-h-[34px] px-3 text-xs" onClick={() => startEdit(b)} aria-label={`Edit beneficiary ${b.nickname}`}>Edit</button>
                            <button type="button" className="btn btn-danger min-h-[34px] px-3 text-xs" onClick={() => remove(b)} aria-label={`Delete beneficiary ${b.nickname}`}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
