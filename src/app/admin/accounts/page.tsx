"use client";
import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { formatPKR } from "@/lib/format";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; email: string; fullName: string; role: string };
type Account = { id: string; accountNumber: string; accountType: string; currency: string; balance: number; availableBalance: number; status: string; createdAt: string; user?: { fullName: string; email: string; cnic?: string | null; avatarUrl?: string | null } | null };

export default function AdminAccountsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");

  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    if (me.user.role !== 'ADMIN') { router.push('/dashboard'); return; }
    setUser(me.user);
    const res = await fetch('/api/admin/accounts');
    const data = await res.json();
    if (res.ok) setAccounts(data.accounts || []);
    else setErr(data.error || 'Failed to load accounts');
  }
  useEffect(()=>{ load(); }, []);

  async function act(id: string, action: string, amount?: number, reason?: string) {
    setErr(""); setMsg(""); setBusy(id+action);
    const res = await fetch(`/api/admin/accounts/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, amount, reason }) });
    const data = await res.json(); setBusy("");
    if (!res.ok) { setErr(data.error || 'Action failed'); return; }
    setMsg(action === 'FREEZE' ? 'Account frozen. The customer has been notified and can no longer transfer or pay bills from it.' : action === 'CLOSE' ? 'Account closed. The customer has been notified.' : action === 'UNFREEZE' ? 'Account restored. The customer can use it again.' : 'Account updated successfully.'); load();
  }
  function freezeOrClose(id: string, action: 'FREEZE' | 'CLOSE') {
    const reason = window.prompt(`${action === 'FREEZE' ? 'Reason for freezing this account' : 'Reason for closing this account'} (optional, shown to the customer):`, '');
    if (reason === null) return;
    act(id, action, undefined, reason.trim() || undefined);
  }
  async function remove(id: string) {
    if (!confirm('Delete this account? This is only allowed for accounts with no transfer history and zero balance.')) return;
    setErr(""); setMsg(""); setBusy(id+'DELETE');
    const res = await fetch(`/api/admin/accounts/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(()=>({})); setBusy("");
    if (!res.ok) { setErr((data as any).error || 'Delete failed'); return; }
    setMsg('Account deleted.'); load();
  }

  if (!user) return <div className="p-8 text-slate-500">Loading...</div>;
  return (
    <DashboardShell user={user} title="Account management" subtitle="View all customer accounts, adjust balances, freeze/close accounts, and manage records (admin only).">
      {err && <div className="mb-4 alert alert-error">{err}</div>}
      {msg && <div className="mb-4 alert alert-success">{msg}</div>}
      <div className="card overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 bg-white/60 flex items-center justify-between gap-4">
          <div>
            <h2 className="section-title">All accounts</h2>
            <p className="text-sm text-slate-500 mt-1">Total: {accounts.length}</p>
          </div>
        </div>
        <div className="p-2 md:p-3 overflow-x-auto">
          <table className="table">
            <thead><tr><th>Account</th><th>Customer</th><th>Type</th><th>Balance</th><th>Status</th><th>Adjust balance (PKR)</th><th>Actions</th></tr></thead>
            <tbody>
              {accounts.map(a => (
                <tr key={a.id}>
                  <td>
                    <div className="font-mono text-[13px] font-semibold text-slate-900 break-all">{a.accountNumber}</div>
                    <div className="text-xs text-slate-500 mt-1">{new Date(a.createdAt).toLocaleDateString('en-PK')}</div>
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      {a.user?.avatarUrl ? (
                        <img src={a.user.avatarUrl} alt={a.user.fullName} className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center font-bold text-[11px] shrink-0">
                          {(a.user?.fullName || '—').split(' ').map(p=>p[0]).slice(0,2).join('').toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 break-words">{a.user?.fullName || '—'}</div>
                        <div className="text-xs text-slate-500 break-all">{a.user?.email || '—'}</div>
                        <div className="text-xs text-slate-400 break-all">{a.user?.cnic || ''}</div>
                      </div>
                    </div>
                  </td>
                  <td>{a.accountType}</td>
                  <td className="font-semibold text-slate-900">{formatPKR(a.availableBalance)}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>
                    <div className="flex items-center gap-2 w-[200px] sm:w-auto sm:min-w-[220px]">
                      <input className="input min-h-[38px] min-w-0 flex-1" placeholder="Amount" value={amounts[a.id] || ''} onChange={e=>setAmounts(p=>({...p,[a.id]:e.target.value}))} />
                      <button className="btn btn-secondary min-h-[38px] px-3 shrink-0" disabled={busy===a.id+'ADJUST_BALANCE'} onClick={()=>act(a.id,'ADJUST_BALANCE', Number(amounts[a.id]||0))}>{busy===a.id+'ADJUST_BALANCE'?'...':'Add'}</button>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2 w-[200px] sm:w-auto sm:min-w-[220px]">
                      {a.status !== 'BLOCKED' ? (
                        <button className="btn btn-secondary min-h-[34px] px-3 text-xs" disabled={busy===a.id+'FREEZE'} onClick={()=>freezeOrClose(a.id,'FREEZE')}>Freeze</button>
                      ) : (
                        <button className="btn btn-secondary min-h-[34px] px-3 text-xs" disabled={busy===a.id+'UNFREEZE'} onClick={()=>act(a.id,'UNFREEZE')}>Unfreeze</button>
                      )}
                      {a.status !== 'CLOSED' && <button className="btn btn-secondary min-h-[34px] px-3 text-xs" disabled={busy===a.id+'CLOSE'} onClick={()=>freezeOrClose(a.id,'CLOSE')}>Close</button>}
                      <button className="btn btn-danger min-h-[34px] px-3 text-xs" disabled={busy===a.id+'DELETE'} onClick={()=>remove(a.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {accounts.length === 0 && <tr><td colSpan={7} className="text-center text-slate-500 py-8">No accounts found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500 mt-4">Freezing or closing an account notifies the customer and immediately blocks transfers and bill payments from that account. Deleting is blocked for accounts with transfer history (for audit safety).</p>
    </DashboardShell>
  );
}