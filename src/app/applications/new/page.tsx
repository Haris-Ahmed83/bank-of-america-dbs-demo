"use client";
import DashboardShell from "@/components/DashboardShell";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; email: string; fullName: string; role: string; phone?: string | null; cnic?: string | null; dob?: string | null; address?: string | null };
export default function NewApplicationPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState({ fullName:'', cnic:'', dob:'', phone:'', email:'', address:'', accountType:'SAVINGS' });
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  useEffect(() => { fetch('/api/auth/me').then(r=>r.json()).then(d=>{
    if(!d.user) { router.push('/login'); return; }
    setUser(d.user);
    const dob = d.user.dob ? String(d.user.dob).slice(0,10) : '';
    setForm({ fullName: d.user.fullName || '', email: d.user.email || '', phone: d.user.phone || '', cnic: d.user.cnic || '', dob, address: d.user.address || '', accountType: 'SAVINGS' });
  }); }, [router]);
  function set(k:string,v:string){ setForm(p=>({...p,[k]:v})); }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError('');
    const res = await fetch('/api/applications', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) });
    const data = await res.json(); setLoading(false);
    if (!res.ok) { setError(data.error || 'Failed'); return; }
    router.push(`/applications/${data.application.id}`);
  }
  if (!user) return <div className="p-8 text-[#5F6B76]">Loading...</div>;
  return (
    <DashboardShell user={user} title="Open a bank account" subtitle="Choose account type and confirm your details. Your profile details are pre-filled.">
      <div className="card p-4 sm:p-6 max-w-3xl">
        {error && <div className="mb-4 alert alert-error">{error}</div>}
        <form onSubmit={submit} className="grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="label">Account type</label>
            <select className="input" value={form.accountType} onChange={e=>set('accountType',e.target.value)}>
              <option value="SAVINGS">Savings Account</option>
              <option value="CURRENT">Current Account</option>
            </select>
            <p className="text-xs text-[#5F6B76] mt-1">Select the account type you want to open.</p>
          </div>
          <div className="md:col-span-2"><label className="label">Full name (as per CNIC)</label><input className="input" value={form.fullName} onChange={e=>set('fullName',e.target.value)} required /></div>
          <div><label className="label">CNIC number</label><input className="input" value={form.cnic} onChange={e=>set('cnic',e.target.value)} placeholder="35201XXXXXXXXX" required /></div>
          <div><label className="label">Date of birth</label><input className="input" type="date" value={form.dob} onChange={e=>set('dob',e.target.value)} required /></div>
          <div><label className="label">Mobile number</label><input className="input" value={form.phone} onChange={e=>set('phone',e.target.value)} required /></div>
          <div><label className="label">Email</label><input className="input" type="email" value={form.email} onChange={e=>set('email',e.target.value)} required /></div>
          <div className="md:col-span-2"><label className="label">Residential address</label><input className="input" value={form.address} onChange={e=>set('address',e.target.value)} required /></div>
          <div className="md:col-span-2 bg-[#F7F9FB] border border-[#D9DEE5] rounded-[6px] p-4 text-sm text-[#5F6B76]">
            <div className="font-semibold text-[#101820] mb-1">What happens next</div>
            <ol className="list-decimal ml-5 space-y-1"><li>Save application.</li><li>Upload CNIC front/back.</li><li>Submit for mock KYC verification.</li><li>Operations reviews and approves.</li><li>Mock CBS creates your unique account number and activates it.</li></ol>
          </div>
          <div className="md:col-span-2 flex justify-end"><button className="btn btn-primary w-full sm:w-auto justify-center" disabled={loading}>{loading ? 'Saving...' : 'Save & continue'}</button></div>
        </form>
      </div>
    </DashboardShell>
  );
}