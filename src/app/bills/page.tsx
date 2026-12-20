"use client";
import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { formatPKR } from "@/lib/format";
import { BILLERS } from "@/lib/billers";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; email: string; fullName: string; role: string };
type Account = { id: string; accountNumber: string; accountType: string; availableBalance: number; status: string };
type BillPayment = { reference: string; description: string; amount: number; status: string; createdAt: string; fromAccountNumber: string };

export default function BillsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [items, setItems] = useState<BillPayment[]>([]);
  const [form, setForm] = useState({ fromAccountId: "", billerCode: BILLERS[0].code as string, consumerNumber: "", amount: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  async function load() {
    const me = await fetch('/api/auth/me').then(r => r.json());
    if (!me.user) { router.push('/login'); return; }
    setUser(me.user);
    const [a, b] = await Promise.all([
      fetch('/api/accounts/me').then(r => r.json()),
      fetch('/api/bills').then(r => r.json()),
    ]);
    setAccounts(a.accounts || []);
    setItems(b.items || []);
    if (a.accounts?.[0]) setForm(f => (f.fromAccountId ? f : { ...f, fromAccountId: a.accounts[0].id }));
  }
  useEffect(() => { load(); }, []);

  async function pay(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg(""); setLoading(true);
    const res = await fetch('/api/bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, amount: Number(form.amount) }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) { setErr(data.error || 'Bill payment failed.'); return; }
    setMsg(data.message || 'Bill payment successful.');
    setForm(f => ({ ...f, consumerNumber: '', amount: '' }));
    load();
  }

  if (!user) return <div className="p-8 text-[#5F6B76]" role="status">Loading...</div>;
  return (
    <DashboardShell user={user} title="Bill payment & top-up" subtitle="Pay utility bills and mobile top-ups from your account (demo billers).">
      <div className="grid xl:grid-cols-[420px_1fr] gap-6">
        <div className="card overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D9DEE5]">
            <h2 className="section-title">New payment</h2>
            <p className="text-sm text-[#5F6B76] mt-1">The amount is debited from your account immediately.</p>
          </div>
          <div className="p-4 sm:p-6">
            {err && <div className="mb-4 alert alert-error" role="alert">{err}</div>}
            {msg && <div className="mb-4 alert alert-success" role="status" aria-live="polite">{msg}</div>}
            <form onSubmit={pay} className="space-y-5">
              <div>
                <label className="label" htmlFor="bill-from">From account</label>
                <select id="bill-from" className="input" value={form.fromAccountId} onChange={e => setForm({ ...form, fromAccountId: e.target.value })} required>
                  <option value="">Select account</option>
                  {accounts.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.accountType === 'CURRENT' ? 'Current' : 'Savings'} - {a.accountNumber} ({formatPKR(a.availableBalance)} available)
                    </option>
                  ))}
                </select>
                {accounts.length === 0 && <p className="helper text-[#8A4B00]">No active account. Complete account opening first.</p>}
              </div>
              <div>
                <label className="label" htmlFor="bill-biller">Biller</label>
                <select id="bill-biller" className="input" value={form.billerCode} onChange={e => setForm({ ...form, billerCode: e.target.value })} required>
                  {BILLERS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="bill-consumer">Consumer / mobile number</label>
                <input id="bill-consumer" className="input font-mono" value={form.consumerNumber} onChange={e => setForm({ ...form, consumerNumber: e.target.value })} placeholder="e.g. 03001234567" pattern="[0-9A-Za-z+\-]{5,30}" required />
                <p className="helper">5-30 characters: letters, digits, + or -.</p>
              </div>
              <div>
                <label className="label" htmlFor="bill-amount">Amount (PKR)</label>
                <input id="bill-amount" className="input" type="number" min="1" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="0.00" required />
                <p className="helper">Demo limit: PKR 200,000 per payment.</p>
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={loading || accounts.length === 0}>{loading ? 'Processing payment...' : 'Pay bill'}</button>
            </form>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D9DEE5]">
            <h2 className="section-title">Recent bill payments</h2>
            <p className="text-sm text-[#5F6B76] mt-1">Payments posted from your accounts.</p>
          </div>
          <div className="p-2 md:p-3">
            {items.length === 0 ? <div className="text-sm text-[#5F6B76] p-4 sm:p-6">No bill payments yet.</div> : (
              <div className="overflow-x-auto">
                <table className="table">
                  <caption className="sr-only">Recent bill payments</caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Biller / consumer</th>
                      <th scope="col">From account</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Status</th>
                      <th scope="col">Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(p => (
                      <tr key={p.reference}>
                        <td className="text-[#5F6B76] whitespace-nowrap">{new Date(p.createdAt).toLocaleString('en-PK')}</td>
                        <td className="font-medium text-[#101820] break-words">{p.description}</td>
                        <td className="font-mono text-[13px] break-all">{p.fromAccountNumber}</td>
                        <td className="font-semibold text-[#101820]">{formatPKR(p.amount)}</td>
                        <td><StatusBadge status={p.status} /></td>
                        <td><a href={`/transactions/${encodeURIComponent(p.reference)}`} className="text-sm font-bold">View receipt</a></td>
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
