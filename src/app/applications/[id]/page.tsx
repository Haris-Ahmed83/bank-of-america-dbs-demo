"use client";
import DashboardShell from "@/components/DashboardShell";
import StatusBadge from "@/components/StatusBadge";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type Doc = { id: string; docType: string; fileName: string };
type App = { id: string; applicationNo: string; accountType: string; fullName: string; cnic: string; dob: string; phone: string; email: string; address: string; status: string; kycStatus: string; kycReference?: string; remarks?: string; accountNumber?: string; avatarUrl?: string | null; documents: Doc[]; statusHistory: { id:string; fromStatus?:string; toStatus:string; note?:string; createdAt:string }[]; reviews: { id:string; action:string; remarks?:string; createdAt:string; reviewer:{fullName:string;role:string} }[] };
type User = { id: string; email: string; fullName: string; role: string };

export default function ApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [app, setApp] = useState<App | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [loading, setLoading] = useState("");
  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    setUser(me.user);
    const res = await fetch(`/api/applications/${params.id}`);
    const data = await res.json();
    if (res.ok) setApp(data.application); else setErr(data.error || 'Failed to load');
  }
  useEffect(() => { load(); }, [params.id]);

  async function upload(docType: string, file: File) {
    setErr(""); setMsg(""); setLoading('upload-'+docType);
    const fd = new FormData(); fd.append('docType', docType); fd.append('file', file);
    const res = await fetch(`/api/applications/${params.id}/documents`, { method:'POST', body: fd });
    const data = await res.json(); setLoading("");
    if (!res.ok) { setErr(data.error || 'Upload failed'); return; }
    setMsg(`${docType.replace('_',' ')} uploaded.`); load();
  }
  async function action(path: string, label: string) {
    setErr(""); setMsg(""); setLoading(label);
    const res = await fetch(path, { method:'POST' });
    const data = await res.json(); setLoading("");
    if (!res.ok) { setErr(data.error || 'Action failed'); return; }
    setMsg(data.message || 'Done.'); load();
  }

  if (!user || !app) return <div className="p-8 text-[#5F6B76]">Loading...</div>;
  const canEdit = ['DRAFT','INFO_REQUESTED','KYC_FAILED'].includes(app.status);
  const hasFront = app.documents.find(d=>d.docType==='CNIC_FRONT');
  const hasBack = app.documents.find(d=>d.docType==='CNIC_BACK');

  return (
    <DashboardShell user={user} title={`Application ${app.applicationNo}`} subtitle="Track your account opening application.">
      {err && <div className="mb-4 alert alert-error">{err}</div>}
      {msg && <div className="mb-4 rounded-lg bg-[#EDF5FD] border border-[#D6E8F7] text-[#0A4F8F] px-3 py-2 text-sm">{msg}</div>}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4"><h2 className="font-semibold text-[#101820]">Application details</h2><StatusBadge status={app.status} /></div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-3">
                {app.avatarUrl ? (
                  <img src={app.avatarUrl} alt={app.fullName} className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center font-bold text-xs shrink-0">
                    {app.fullName.split(' ').map(p=>p[0]).slice(0,2).join('').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0"><div className="text-[#5F6B76]">Full name</div><div className="font-medium break-words">{app.fullName}</div></div>
              </div>
              <div className="min-w-0"><div className="text-[#5F6B76]">CNIC</div><div className="font-medium break-all">{app.cnic}</div></div>
              <div className="min-w-0"><div className="text-[#5F6B76]">Date of birth</div><div className="font-medium">{new Date(app.dob).toLocaleDateString('en-PK')}</div></div>
              <div className="min-w-0"><div className="text-[#5F6B76]">Phone</div><div className="font-medium break-all">{app.phone}</div></div>
              <div className="min-w-0"><div className="text-[#5F6B76]">Email</div><div className="font-medium break-all">{app.email}</div></div>
              <div className="min-w-0"><div className="text-[#5F6B76]">Account type</div><div className="font-medium">{app.accountType}</div></div>
              <div className="sm:col-span-2 min-w-0"><div className="text-[#5F6B76]">Address</div><div className="font-medium break-words">{app.address}</div></div>
            </div>
            {app.accountNumber && <div className="mt-4 p-4 rounded-xl bg-[#EDF5FD] border border-[#D6E8F7]"><div className="text-sm text-[#0A4F8F]">Account activated (Mock CBS)</div><div className="font-bold text-[#0A4F8F] text-base sm:text-lg break-all">{app.accountNumber}</div></div>}
            {app.remarks && <div className="mt-4 p-3 rounded-lg bg-[#F7F9FB] border border-[#D9DEE5] text-sm"><span className="font-semibold text-[#334155]">Remarks: </span><span className="text-[#5F6B76]">{app.remarks}</span></div>}
          </div>

          <div className="card p-4 sm:p-5">
            <h2 className="font-semibold text-[#101820] mb-1">Documents</h2>
            <p className="text-sm text-[#5F6B76] mb-4">Upload CNIC front and back. (Demo: files stored locally.)</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {([['CNIC_FRONT','CNIC Front'],['CNIC_BACK','CNIC Back']] as const).map(([type,label]) => {
                const doc = app.documents.find(d=>d.docType===type);
                return (
                  <div key={type} className="border border-[#D9DEE5] rounded-xl p-4">
                    <div className="font-medium text-[#101820] mb-1">{label}</div>
                    <div className="text-xs text-[#5F6B76] mb-3 break-all">{doc ? `Uploaded: ${doc.fileName}` : 'Not uploaded'}</div>
                    {canEdit && <label className="btn btn-secondary text-sm cursor-pointer">
                      {loading==='upload-'+type ? 'Uploading...' : (doc ? 'Replace file' : 'Upload file')}
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={e=>{ const f=e.target.files?.[0]; if(f) upload(type,f); e.target.value=''; }} />
                    </label>}
                    {!canEdit && doc && <span className="text-xs text-[#0F6B35] font-medium">Uploaded</span>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-[#101820] mb-4">Status history</h2>
            <div className="space-y-3">
              {app.statusHistory.map(h => (
                <div key={h.id} className="flex gap-3 text-sm">
                  <div className="mt-1 h-2.5 w-2.5 rounded-full bg-[#005EB8] shrink-0"></div>
                  <div>
                    <div className="font-medium text-[#101820]">{h.toStatus.replaceAll('_',' ')} {h.fromStatus ? <span className="text-[#7A8694] font-normal">from {h.fromStatus.replaceAll('_',' ')}</span> : null}</div>
                    {h.note && <div className="text-[#5F6B76]">{h.note}</div>}
                    <div className="text-xs text-[#7A8694]">{new Date(h.createdAt).toLocaleString('en-PK')}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="font-semibold text-[#101820] mb-3">Actions</h2>
            <div className="space-y-3">
              {canEdit && <button className="btn btn-primary w-full" disabled={loading==='submit' || !hasFront || !hasBack} onClick={()=>action(`/api/applications/${app.id}/submit`,'submit')}>{loading==='submit'?'Submitting...':'Submit application'}</button>}
              {['SUBMITTED','KYC_FAILED','KYC_PENDING'].includes(app.status) && <button className="btn btn-secondary w-full whitespace-normal leading-5 text-center" disabled={loading==='kyc'} onClick={()=>action(`/api/applications/${app.id}/kyc`,'kyc')}>{loading==='kyc'?'Verifying...':'Run identity verification (Mock KYC)'}</button>}
              {!canEdit && !['SUBMITTED','KYC_FAILED','KYC_PENDING'].includes(app.status) && <div className="text-sm text-[#5F6B76]">No customer actions available for current status.</div>}
              {canEdit && (!hasFront || !hasBack) && <p className="text-xs text-amber-700">Upload CNIC front and back before submitting.</p>}
            </div>
          </div>
          <div className="card p-4 sm:p-5">
            <h2 className="font-semibold text-[#101820] mb-3">Verification</h2>
            <div className="text-sm space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[#5F6B76]">KYC status</span><StatusBadge status={app.kycStatus} /></div>
              <div className="flex items-start justify-between gap-3"><span className="text-[#5F6B76] shrink-0">Reference</span><span className="font-medium text-[#101820] break-all text-right">{app.kycReference || '-'}</span></div>
            </div>
          </div>
          <div className="card p-4 sm:p-5">
            <h2 className="font-semibold text-[#101820] mb-3">Review history</h2>
            {app.reviews.length === 0 ? <div className="text-sm text-[#5F6B76]">No reviews yet.</div> : (
              <div className="space-y-3">
                {app.reviews.map(r => (
                  <div key={r.id} className="text-sm border-b border-[#EBEFF3] pb-3 last:border-0">
                    <div className="font-medium text-[#101820]">{r.action.replaceAll('_',' ')}</div>
                    <div className="text-[#5F6B76]">{r.remarks || '-'}</div>
                    <div className="text-xs text-[#7A8694]">{r.reviewer.fullName} ({r.reviewer.role}) · {new Date(r.createdAt).toLocaleString('en-PK')}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}