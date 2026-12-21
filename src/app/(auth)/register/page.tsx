"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName:'', email:'', phone:'', cnic:'', dob:'', address:'', password:'' });
  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!avatar) { setAvatarPreview(null); return; }
    const url = URL.createObjectURL(avatar);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  function set(k:string,v:string){ setForm(p=>({...p,[k]:v})); }
  function pickAvatar(file: File | null) {
    setError("");
    if (!file) { setAvatar(null); return; }
    if (!file.type.startsWith('image/')) { setError('Please choose an image file (JPG, PNG, WEBP or GIF).'); return; }
    if (file.size > 2 * 1024 * 1024) { setError('Profile photo must be 2MB or smaller.'); return; }
    setAvatar(file);
  }
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    const payload = new FormData();
    Object.entries(form).forEach(([k, v]) => payload.append(k, v));
    if (avatar) payload.append('avatar', avatar);
    const res = await fetch('/api/auth/register', { method:'POST', body: payload });
    const data = await res.json(); setLoading(false);
    if (!res.ok) { setError(data.error || 'Registration failed'); return; }
    if (data.requiresEmailVerification) {
      try {
        sessionStorage.setItem('dbs_verify', JSON.stringify({
          email: data.user?.email || form.email,
          demoOtp: data.demoOtp || '',
          message: data.verificationMessage || '',
        }));
      } catch {}
      router.push(`/verify-email?email=${encodeURIComponent(data.user?.email || form.email)}`);
      return;
    }
    router.push('/dashboard'); router.refresh();
  }
  return (
    <div className="min-h-screen flex flex-col text-slate-900 antialiased relative">
      <div className="bg-mesh" />
      <div className="bg-grid" />
      <header className="sticky top-0 z-50 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-3.5 min-w-0 group hover:no-underline">
            <div className="w-10 sm:w-12 h-8 sm:h-9 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 64 40" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-sm">
                <path d="M4 13C14 8.5 24 6.5 34 9.5L29 13.5C20 11 12 12.5 4 16.5V13Z" fill="#012169"/>
                <path d="M8 20C17 15.8 25 14.5 34 17L29 21C21.5 18.8 14.5 19.8 8 23.5V20Z" fill="#012169"/>
                <path d="M29 9.5C39 4.5 50 3 60 6.5L56 10.5C47 7.5 38 9 29 13.5V9.5Z" fill="#E31837"/>
                <path d="M25 16.5C36 11.2 48 9.8 59 13.5L54.5 17.5C45 14.2 35.5 15.5 25 20.5V16.5Z" fill="#E31837"/>
                <path d="M20 24C32 18.2 46 17 58 21L53 25C42.5 21.5 31 22.8 20 28V24Z" fill="#E31837"/>
                <path d="M12 28.5C22 24.5 33 23.8 44 26.8L39.5 31C30 28.5 21 29.2 12 32.5V28.5Z" fill="#012169"/>
                <path d="M23 34C32 30.8 42 30.8 51 33.8L46.5 37.5C39 35 31 35 23 37.5V34Z" fill="#012169"/>
              </svg>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-base sm:text-xl font-extrabold tracking-tight text-[#012169] leading-none whitespace-nowrap">Bank of America</span>
              <span className="hidden sm:block text-[11px] font-semibold text-slate-500 mt-1 tracking-wider uppercase">Online Banking</span>
            </div>
          </Link>
          <Link href="/login" className="shrink-0 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#012169] bg-white hover:bg-blue-50/70 border border-slate-300/90 hover:border-[#012169]/40 shadow-sm transition-all duration-200 no-underline whitespace-nowrap">Sign in</Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 py-6 sm:py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-5 sm:space-y-6 pt-0 sm:pt-2">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white border border-slate-200/90 text-[#012169] text-xs font-bold tracking-widest uppercase shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#E31837]"></span>
              Get started
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-[#012169] tracking-tight leading-[1.1]">
              Open your account with <span className="text-gradient">confidence.</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">Create your profile to apply for a digital bank account. Your information is used for verification and secure banking access.</p>
            <div className="space-y-4 sm:space-y-5 pt-1 sm:pt-2 max-w-md">
              {[
                ["Simple application", "Enter your details once and use them for your account application."],
                ["Secure verification", "Applications go through KYC review before account activation."],
                ["Real banking experience", "Track status, manage beneficiaries, and transfer within the same bank."],
              ].map(([t,d]) => (
                <div key={t} className="flex gap-4">
                  <div className="mt-0.5 w-8 h-8 rounded-xl bg-white border border-slate-200 text-[#012169] grid place-items-center shrink-0 shadow-sm">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4 10-10"/></svg>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{t}</div>
                    <div className="text-sm text-slate-500 mt-1 leading-6">{d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white rounded-3xl shadow-[0_24px_60px_-12px_rgba(1,33,105,0.14),0_0_0_1px_rgba(226,232,240,0.85)] border border-slate-200/70 overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#012169] via-[#0047AB] to-[#E31837]"></div>
              <div className="p-5 sm:p-9">
                <p className="text-[11px] font-bold tracking-widest text-[#0047AB] uppercase mb-2">Personal account</p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#012169] tracking-tight">Create your profile</h2>
                <p className="text-slate-500 mt-2 mb-5 sm:mb-6 text-sm">Provide your details exactly as they appear on your CNIC.</p>
                {error && <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">{error}</div>}
                <form onSubmit={onSubmit} className="grid md:grid-cols-2 gap-4">
                  <div className="md:col-span-2"><label className="label">Full name</label><input className="input" value={form.fullName} onChange={e=>set('fullName',e.target.value)} placeholder="As per CNIC" required /></div>
                  <div><label className="label">Email address</label><input className="input" type="email" value={form.email} onChange={e=>set('email',e.target.value)} placeholder="name@example.com" required /></div>
                  <div><label className="label">Mobile number</label><input className="input" value={form.phone} onChange={e=>set('phone',e.target.value)} placeholder="03XXXXXXXXX" required /></div>
                  <div><label className="label">CNIC number</label><input className="input" value={form.cnic} onChange={e=>set('cnic',e.target.value)} placeholder="35201XXXXXXXXX" required /></div>
                  <div><label className="label">Date of birth</label><input className="input" type="date" value={form.dob} onChange={e=>set('dob',e.target.value)} required /></div>
                  <div className="md:col-span-2"><label className="label">Residential address</label><input className="input" value={form.address} onChange={e=>set('address',e.target.value)} placeholder="House, street, city" required /></div>
                  <div className="md:col-span-2">
                    <label className="label">Profile photo <span className="text-[#E31837]">*</span></label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-[#012169] to-[#0047AB] text-white grid place-items-center shrink-0 shadow-sm self-center sm:self-auto">
                        {avatarPreview ? (
                          <img src={avatarPreview} alt="Profile preview" className="w-full h-full object-cover" />
                        ) : (
                          <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" /></svg>
                        )}
                      </div>
                      <div className="min-w-0 w-full flex-1">
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={e=>pickAvatar(e.target.files?.[0] || null)}
                          required
                        />
                        <button type="button" className="btn btn-secondary w-full sm:w-auto min-h-[40px] px-4 justify-center" onClick={()=>fileRef.current?.click()}>
                          {avatar ? 'Change photo' : 'Choose photo'}
                        </button>
                        <p className="helper truncate text-center sm:text-left">{avatar ? avatar.name : 'JPG, PNG, WEBP or GIF · max 2MB'}</p>
                        {avatar && <button type="button" className="block mx-auto sm:mx-0 text-xs font-semibold text-[#E31837] mt-1" onClick={()=>{ setAvatar(null); if(fileRef.current) fileRef.current.value=''; }}>Remove</button>}
                      </div>
                    </div>
                    <p className="helper">This photo will appear across your banking profile.</p>
                  </div>
                  <div className="md:col-span-2">
                    <label className="label" htmlFor="register-password">Password</label>
                    <div className="relative">
                      <input
                        id="register-password"
                        className="input pr-12"
                        type={showPassword ? "text" : "password"}
                        value={form.password}
                        onChange={e=>set('password',e.target.value)}
                        minLength={8}
                        required
                        placeholder="Minimum 8 characters"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        className="absolute inset-y-0 right-0 z-20 pr-3.5 pl-2 flex items-center text-slate-400 hover:text-[#012169] transition-colors cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/></svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        )}
                      </button>
                    </div>
                    <p className="helper">Use at least 8 characters for a strong password.</p>
                  </div>
                  <div className="md:col-span-2 pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                    <p className="text-sm text-slate-500">Already have an account? <Link href="/login" className="text-[#0047AB] font-semibold hover:text-[#E31837]">Sign in</Link></p>
                    <button className="btn-navy w-full sm:w-auto justify-center px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl text-white font-bold text-sm sm:min-w-[180px]" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</button>
                  </div>
                </form>
              </div>
              <div className="px-5 sm:px-9 py-4 bg-slate-50 border-t border-slate-200/80 text-[12px] text-slate-500 leading-6">
                Demo only. Do not use real banking credentials. This is a university project simulation.
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}