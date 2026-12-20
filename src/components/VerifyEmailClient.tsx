"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = { initialEmail: string; autoSend: boolean };

export default function VerifyEmailClient({ initialEmail, autoSend }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const autoSent = useRef(false);

  // Registration hands the demo code / message over through sessionStorage.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("dbs_verify");
      if (!raw) return;
      const saved = JSON.parse(raw) as { email?: string; demoOtp?: string; message?: string };
      if (saved.email && saved.email.toLowerCase() === initialEmail.toLowerCase()) {
        if (saved.demoOtp) setDemoOtp(saved.demoOtp);
        if (saved.message) setInfo(saved.message);
        if (saved.demoOtp || saved.message) sessionStorage.removeItem("dbs_verify");
      }
    } catch {}
  }, [initialEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const sendCode = useCallback(async (targetEmail: string) => {
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/auth/email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDemoOtp(data.demoOtp || "");
        setInfo(data.message || "Verification code sent.");
        setCooldown(60);
      } else if (res.status === 429) {
        setInfo(data.error || "Please wait before requesting another code.");
        setCooldown(data.retryAfter || 60);
      } else if (data.code === "ALREADY_VERIFIED") {
        setInfo("This email is already verified. You can sign in now.");
      } else {
        setError(data.error || "Could not send the verification code. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }, []);

  useEffect(() => {
    if (!autoSend || !initialEmail || autoSent.current) return;
    autoSent.current = true;
    void sendCode(initialEmail).then(() => {
      setCooldown((c) => (c > 0 ? c : 60));
    });
  }, [autoSend, initialEmail, sendCode]);

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Verification failed. Please try again.");
        return;
      }
      try { sessionStorage.removeItem("dbs_verify"); } catch {}
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onResend() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setOtp("");
    await sendCode(email.trim());
  }

  return (
    <div className="min-h-screen flex flex-col text-slate-900 antialiased relative">
      <div className="bg-mesh" />
      <div className="bg-grid" />
      <header className="sticky top-0 z-50 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-3.5 min-w-0 group hover:no-underline">
            <div className="flex flex-col min-w-0">
              <span className="text-base sm:text-xl font-extrabold tracking-tight text-[#012169] leading-none whitespace-nowrap">Bank of America</span>
              <span className="hidden sm:block text-[11px] font-semibold text-slate-500 mt-1 tracking-wider uppercase">Online Banking</span>
            </div>
          </Link>
          <Link href="/login" className="shrink-0 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#012169] bg-white hover:bg-blue-50/70 border border-slate-300/90 hover:border-[#012169]/40 shadow-sm transition-all duration-200 no-underline whitespace-nowrap">Sign in</Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center py-8 sm:py-14 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-3xl shadow-[0_24px_60px_-12px_rgba(1,33,105,0.14),0_0_0_1px_rgba(226,232,240,0.85)] border border-slate-200/70 overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#012169] via-[#0047AB] to-[#E31837]"></div>
            <div className="p-5 sm:p-8">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-[#012169] grid place-items-center mb-4">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
              </div>
              <p className="text-[11px] font-bold tracking-widest text-[#0047AB] uppercase mb-1.5">Email verification</p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#012169] tracking-tight">Verify your email address</h1>
              <p className="text-sm text-slate-500 mt-2 leading-6">
                We sent a 6-digit verification code to your email. Enter it below to activate sign-in for your account.
              </p>

              {error && <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">{error}</div>}
              {info && !error && <div className="mt-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 text-sm leading-5">{info}</div>}
              {demoOtp && (
                <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 text-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Demo mode code</div>
                  <div className="text-2xl font-extrabold tracking-[0.3em] mt-1 font-mono">{demoOtp}</div>
                  <div className="text-xs text-amber-700 mt-1">Email delivery is not active, so the code is shown here for testing.</div>
                </div>
              )}

              <form onSubmit={onVerify} className="mt-5 space-y-4">
                <div>
                  <label className="label" htmlFor="verify-email">Email address</label>
                  <input id="verify-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required autoComplete="email" />
                </div>
                <div>
                  <label className="label" htmlFor="verify-otp">6-digit verification code</label>
                  <input
                    id="verify-otp"
                    className="input text-center text-xl tracking-[0.45em] font-bold font-mono"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="••••••"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                  />
                  <p className="helper">The code expires in 5 minutes and can be used once.</p>
                </div>
                <button type="submit" disabled={busy || sending} className="btn-navy w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm justify-center disabled:opacity-70 disabled:cursor-not-allowed">
                  {busy ? "Verifying..." : "Verify email"}
                </button>
              </form>

              <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <button type="button" onClick={onResend} disabled={sending || cooldown > 0} className="btn btn-secondary min-h-[40px] justify-center px-4 text-sm disabled:opacity-60 disabled:cursor-not-allowed">
                  {sending ? "Sending..." : cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                </button>
                <Link href="/login" className="text-sm font-semibold text-[#0047AB] hover:text-[#E31837] text-center sm:text-right">Back to sign in</Link>
              </div>
            </div>
            <div className="px-5 sm:px-8 py-4 bg-slate-50 border-t border-slate-200/80 text-[12px] text-slate-500 leading-6">
              Check your spam folder if the email does not arrive within a minute. Demo only — do not use real banking credentials.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
