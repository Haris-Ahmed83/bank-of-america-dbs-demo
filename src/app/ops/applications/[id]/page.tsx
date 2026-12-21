"use client";
import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type Doc = { id: string; docType: string; fileName: string };
type App = { id: string; applicationNo: string; accountType: string; fullName: string; cnic: string; dob: string; phone: string; email: string; address: string; status: string; kycStatus: string; kycReference?: string; remarks?: string; accountNumber?: string; avatarUrl?: string | null; documents: Doc[]; statusHistory: { id:string; fromStatus?:string; toStatus:string; note?:string; createdAt:string }[]; reviews: { id:string; action:string; remarks?:string; createdAt:string; reviewer:{fullName:string;role:string} }[] };
type User = { id: string; email: string; fullName: string; role: string };

export default function OpsApplicationDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [app, setApp] = useState<App | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [loading, setLoading] = useState("");
  const [remarks, setRemarks] = useState("");
  const [initialDeposit, setInitialDeposit] = useState("50000");
  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    if (!['OPERATIONS','ADMIN'].includes(me.user.role)) { router.push('/dashboard'); return; }
    setUser(me.user);
    const res = await fetch(`/api/applications/${params.id}`);
    const data = await res.json();
    if (res.ok) setApp(data.application); else setErr(data.error || 'Failed to load');
  }
  useEffect(() => { load(); }, [params.id]);

  async function readJson(res: Response) {
    const text = await res.text();
    try { return JSON.parse(text); } catch { return { error: res.ok ? "" : "Server returned an unexpected response. Please try again." }; }
  }
  async function review(action: 'APPROVE'|'REJECT'|'REQUEST_INFO') {
    if (action === 'APPROVE' && !initialDepositValid) { setErr('Enter a valid initial deposit (0 or more).'); return; }
    setErr(""); setMsg(""); setLoading(action);
    try {
      const payload: any = { action, remarks };
      if (action === 'APPROVE') payload.initialDepositPkr = Number(initialDeposit || 0);
      const res = await fetch(`/api/applications/${params.id}/review`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      const data = await readJson(res);
      if (!res.ok) { setErr(data.error || 'Action failed'); return; }
      setMsg(action === 'APPROVE'
        ? (data.message || `Application approved. Account ${data.accountNumber || ''} is now ACTIVE.`)
        : `Action ${action} completed.`);
      setRemarks('');
      await load();
    } catch {
      setErr('Network error. Please check your connection and try again.');
    } finally {
      setLoading("");
    }
  }
  async function runKyc() {
    setErr(""); setMsg(""); setLoading('KYC');
    try {
      const res = await fetch(`/api/applications/${params.id}/kyc`, { method:'POST' });
      const data = await readJson(res);
      if (!res.ok) { setErr(data.error || 'KYC failed'); return; }
      setMsg(`KYC completed: ${data.kyc?.status}.`);
      await load();
    } catch {
      setErr('Network error. Please check your connection and try again.');
    } finally {
      setLoading("");
    }
  }

  if (!user || !app) return <div className={err ? "p-8 text-rose-700" : "p-8 text-[#5F6B76]"} role={err ? "alert" : undefined}>{err || "Loading..."}</div>;
  const canDecide = ['UNDER_REVIEW','SUBMITTED'].includes(app.status);
  const kycReady = app.kycStatus === 'VERIFIED';
  const canApprove = canDecide && kycReady;
  const depositNum = Number(initialDeposit || 0);
  const initialDepositValid = Number.isFinite(depositNum) && depositNum >= 0 && depositNum <= 10000000;
  const accountActive = Boolean(app.accountNumber) && app.status === 'ACTIVE';
  return (
    <DashboardShell user={user} title={`Review ${app.applicationNo}`} subtitle="Verify details, KYC, and take an approval decision.">
      {msg && <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 text-sm" role="status">{msg}</div>}
      <div className="grid xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6 min-w-0">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between mb-4 gap-2 sm:gap-3"><h2 className="font-semibold text-slate-900">Applicant information</h2><StatusBadge status={app.status} /></div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-3">
                {app.avatarUrl ? (
                  <img src={app.avatarUrl} alt={app.fullName} className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center font-bold text-xs shrink-0">
                    {app.fullName.split(' ').map(p=>p[0]).slice(0,2).join('').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0"><div className="text-slate-500">Full name</div><div className="font-medium break-words">{app.fullName}</div></div>
              </div>
              <div className="min-w-0"><div className="text-slate-500">CNIC</div><div className="font-medium break-all">{app.cnic}</div></div>
              <div className="min-w-0"><div className="text-slate-500">DOB</div><div className="font-medium">{new Date(app.dob).toLocaleDateString('en-PK')}</div></div>
              <div className="min-w-0"><div className="text-slate-500">Phone</div><div className="font-medium break-all">{app.phone}</div></div>
              <div className="min-w-0"><div className="text-slate-500">Email</div><div className="font-medium break-all">{app.email}</div></div>
              <div className="min-w-0"><div className="text-slate-500">Account type</div><div className="font-medium">{app.accountType}</div></div>
              <div className="sm:col-span-2 min-w-0"><div className="text-slate-500">Address</div><div className="font-medium break-words">{app.address}</div></div>
            </div>
            {app.accountNumber && <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm"><div className="text-emerald-800">{accountActive ? 'Active CBS account' : 'Activated CBS account'}</div><div className="font-bold text-emerald-900 text-base sm:text-lg break-all">{app.accountNumber}</div>{accountActive && <div className="text-xs text-emerald-700 mt-1">Status: ACTIVE — visible in the customer&apos;s dashboard and accounts list.</div>}</div>}
          </div>
          <div className="card p-4 sm:p-5">
            <h2 className="font-semibold text-slate-900 mb-4">Documents</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {['CNIC_FRONT','CNIC_BACK'].map((t) => {
                const d = app.documents.find(x=>x.docType===t);
                return (
                  <div key={t} className="border border-slate-200 rounded-xl p-4">
                    <div className="font-medium text-slate-900">{t.replace('_',' ')}</div>
                    <div className="text-sm text-slate-500 mt-1 break-all">{d ? d.fileName : 'Not uploaded'}</div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      {d ? <span className="badge badge-green">Uploaded</span> : <span className="badge badge-red">Missing</span>}
                      {d && <a className="btn btn-secondary min-h-[38px] px-3 py-2 text-xs inline-flex items-center justify-center whitespace-nowrap" href={`/api/applications/${app.id}/documents/${d.id}`} target="_blank" rel="noreferrer">View document</a>}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 mt-4">Demo note: files are stored locally on the server. Admin/Operations can open uploaded documents for review.</p>
          </div>
          <div className="card p-5">
            <h2 className="font-semibold text-slate-900 mb-4">Status history</h2>
            <div className="space-y-3">{app.statusHistory.map(h => (<div key={h.id} className="text-sm border-b border-slate-100 pb-2 last:border-0"><div className="font-medium text-slate-900">{h.toStatus.replaceAll('_',' ')}</div><div className="text-slate-500">{h.note || '-'}</div><div className="text-xs text-slate-400">{new Date(h.createdAt).toLocaleString('en-PK')}</div></div>))}</div>
          </div>
        </div>
        <div className="space-y-6 xl:sticky xl:top-24">
          <div className="card p-5">
            <h2 className="font-semibold text-slate-900 mb-3">KYC / verification</h2>
            <div className="text-sm space-y-3 mb-4">
              <div className="flex items-center justify-between gap-3"><span className="text-slate-500">KYC status</span><StatusBadge status={app.kycStatus} /></div>
              <div className="flex items-center justify-between gap-3"><span className="text-slate-500">Reference</span><span className="font-medium text-right break-all">{app.kycReference || '-'}</span></div>
            </div>
            {['SUBMITTED','KYC_FAILED','KYC_PENDING'].includes(app.status) && (
              <button type="button" className="btn btn-secondary w-full min-h-[44px] justify-center items-center text-center whitespace-normal leading-5 px-4" disabled={loading==='KYC'} onClick={runKyc}>{loading==='KYC'?'Running...':'Run identity verification (Mock KYC)'}</button>
            )}
            {canDecide && !kycReady && (
              <p className="text-xs text-amber-700 mt-3" role="status">KYC status is {app.kycStatus.replaceAll('_',' ')}. Run identity verification first to unlock approval.</p>
            )}
          </div>
          <div className="card p-5">
            <h2 className="font-semibold text-slate-900 mb-3">Decision</h2>
            <label className="label">Initial deposit (PKR)</label>
            <input className="input mb-3" type="number" min="0" step="100" value={initialDeposit} onChange={e=>setInitialDeposit(e.target.value)} placeholder="e.g. 50000" />
            <p className="text-xs text-slate-500 mb-4">This amount will be set as the account&apos;s available balance when approved (mock CBS funding).</p>
            <label className="label">Remarks (optional)</label>
            <textarea className="input min-h-[100px] mb-4" value={remarks} onChange={e=>setRemarks(e.target.value)} placeholder="Reason / notes for the customer" />
            {err && <div role="alert" className="mb-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2.5 text-sm">{err}</div>}
            <div className="grid grid-cols-1 gap-3">
              <button type="button" className="btn btn-primary w-full min-h-[44px] justify-center items-center text-center whitespace-normal leading-5 px-4" disabled={loading==='APPROVE' || !canApprove} onClick={()=>review('APPROVE')}>{loading==='APPROVE'?'Approving...':'Approve & activate account'}</button>
              <button type="button" className="btn btn-secondary w-full min-h-[44px] justify-center items-center text-center whitespace-normal leading-5 px-4" disabled={loading==='REQUEST_INFO' || !canDecide} onClick={()=>review('REQUEST_INFO')}>{loading==='REQUEST_INFO'?'Sending...':'Request more info'}</button>
              <button type="button" className="btn btn-danger w-full min-h-[44px] justify-center items-center text-center whitespace-normal leading-5 px-4" disabled={loading==='REJECT' || !canDecide} onClick={()=>review('REJECT')}>{loading==='REJECT'?'Rejecting...':'Reject application'}</button>
            </div>
            {canDecide && !kycReady && <p className="text-xs text-amber-700 mt-3">Approval is locked until KYC is VERIFIED. Use the Run identity verification (Mock KYC) button above.</p>}
            {accountActive && <p className="text-xs text-emerald-700 mt-3">Account {app.accountNumber} is ACTIVE. No further approval is needed.</p>}
            {!canDecide && !accountActive && <p className="text-xs text-slate-500 mt-3">Decision actions are available when status is UNDER REVIEW or SUBMITTED.</p>}
          </div>
          <div className="card p-5">
            <h2 className="font-semibold text-slate-900 mb-3">Previous reviews</h2>
            {app.reviews.length === 0 ? <div className="text-sm text-slate-500">No reviews yet.</div> : app.reviews.map(r => (
              <div key={r.id} className="text-sm border-b border-slate-100 pb-2 mb-2 last:border-0"><div className="font-medium">{r.action}</div><div className="text-slate-500">{r.remarks || '-'}</div><div className="text-xs text-slate-400">{r.reviewer.fullName} · {new Date(r.createdAt).toLocaleString('en-PK')}</div></div>
            ))}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}