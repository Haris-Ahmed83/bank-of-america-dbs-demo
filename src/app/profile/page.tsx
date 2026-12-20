"use client";
import DashboardShell from "@/components/DashboardShell";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type User = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone?: string | null;
  cnic?: string | null;
  dob?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  emailVerifiedAt?: string | null;
  createdAt?: string;
};

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function load() {
    const data = await fetch("/api/auth/me").then((r) => r.json()).catch(() => ({ user: null }));
    if (!data.user) { router.push("/login"); return; }
    setUser(data.user);
    setPhotoUrl(data.user.avatarUrl || null);
  }
  useEffect(() => { load(); }, []);

  async function upload(file?: File | null) {
    if (!file || !user) return;
    setMsg("");
    if (!file.type.startsWith("image/")) { setMsg("Choose an image file."); return; }
    if (file.size > 2 * 1024 * 1024) { setMsg("Photo must be 2MB or smaller."); return; }
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/users/${user.id}/avatar`, { method: "POST", body: fd });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setMsg(data.error || "Upload failed"); return; }
    setPhotoUrl(data.avatarUrl);
    setUser((u) => (u ? { ...u, avatarUrl: data.avatarUrl } : u));
    router.refresh();
  }

  async function remove() {
    if (!user) return;
    setBusy(true);
    const res = await fetch(`/api/users/${user.id}/avatar`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) { setMsg("Could not remove photo."); return; }
    setPhotoUrl(null);
    setUser((u) => (u ? { ...u, avatarUrl: null } : u));
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  if (!user) return <div className="p-8 text-slate-500">Loading...</div>;
  const initials = user.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const fields: { label: string; value?: string | null; wide?: boolean }[] = [
    { label: "Full name", value: user.fullName },
    { label: "Email address", value: user.email },
    { label: "Mobile number", value: user.phone },
    { label: "CNIC number", value: user.cnic },
    { label: "Date of birth", value: user.dob ? new Date(user.dob).toLocaleDateString("en-PK") : null },
    { label: "Account type", value: user.role === "CUSTOMER" ? "Personal banking" : user.role === "OPERATIONS" ? "Operations staff" : "Administrator" },
    { label: "Residential address", value: user.address, wide: true },
    { label: "Member since", value: user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-PK") : null },
  ];

  return (
    <DashboardShell
      user={{ ...user, avatarUrl: photoUrl }}
      title="My profile"
      subtitle="View and manage your personal information and profile photo."
      actions={<Link href="/applications/new" className="btn btn-primary">Open an account</Link>}
    >
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="card p-6">
          <div className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-500 mb-4">Profile photo</div>
          <div className="flex justify-center">
            {photoUrl ? (
              <img src={photoUrl} alt={user.fullName} onError={()=>setPhotoUrl(null)} className="w-32 h-32 rounded-3xl object-cover border-4 border-white shadow-[0_12px_32px_-10px_rgba(1,33,105,0.4)]" />
            ) : (
              <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center text-4xl font-extrabold shadow-[0_12px_32px_-10px_rgba(1,33,105,0.4)]">{initials}</div>
            )}
          </div>
          <div className="text-center mt-4">
            <div className="font-bold text-slate-900">{user.fullName}</div>
            <div className="text-sm text-slate-500 mt-1">{user.email}</div>
            <div className="mt-2 flex justify-center">
              {user.emailVerifiedAt ? (
                <span className="badge badge-green">Email verified</span>
              ) : (
                <Link href={`/verify-email?email=${encodeURIComponent(user.email)}&send=1`} className="badge badge-amber no-underline">Verify email</Link>
              )}
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0] || null)}
          />
          <div className={`grid gap-2 mt-6 ${photoUrl ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
            <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="btn btn-secondary w-full min-h-[40px] px-2 py-2 text-xs text-center items-center justify-center leading-5 whitespace-nowrap">
              {busy ? "Saving..." : (photoUrl ? "Change photo" : "Add photo")}
            </button>
            {photoUrl && (
              <button type="button" disabled={busy} onClick={remove} className="btn btn-danger w-full min-h-[40px] px-2 py-2 text-xs text-center items-center justify-center leading-5 whitespace-nowrap">
                Remove
              </button>
            )}
          </div>
          {msg && <p className="text-xs text-[#B8102A] mt-3 text-center">{msg}</p>}
          <p className="helper mt-4 text-center">JPG, PNG, WEBP or GIF · max 2MB</p>
        </div>

        <div className="card p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="section-title">Personal information</h2>
            <span className={`badge ${user.emailVerifiedAt ? "badge-green" : "badge-amber"}`}>{user.emailVerifiedAt ? "Email verified" : "Email not verified"}</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
            {fields.map((f) => (
              <div key={f.label} className={f.wide ? "sm:col-span-2" : ""}>
                <div className="stat-label">{f.label}</div>
                <div className="text-[15px] font-semibold text-slate-900 mt-1 break-words">{f.value || "—"}</div>
              </div>
            ))}
          </div>
          <div className="mt-7 pt-5 border-t border-slate-200">
            <p className="text-xs text-slate-500 leading-6">
              Your details are used for identity verification and account opening. Contact operations staff if any information needs correction.
            </p>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
