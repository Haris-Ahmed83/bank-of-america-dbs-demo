"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Step = "email" | "reset" | "done";

export default function ForgotPasswordClient({ initialEmail }: { initialEmail: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const sendCode = useCallback(async (targetEmail: string, onEmailStep: boolean) => {
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDemoOtp(data.demoOtp || "");
        setInfo(data.message || "If this email is registered, a password reset code is on its way.");
        setCooldown(60);
        if (onEmailStep) setStep("reset");
      } else if (res.status === 429) {
        setInfo(data.error || "Please wait before requesting another code.");
        setCooldown(data.retryAfter || 60);
      } else {
        setError(data.error || "Could not send the reset code. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }, []);

  async function onSendEmail(e: React.FormEvent) {
    e.preventDefault();
    setInfo("");
    setOtp("");
    await sendCode(email.trim(), true);
  }

  async function onResend() {
    if (cooldown > 0 || sending) return;
    setOtp("");
    await sendCode(email.trim(), false);
  }

  async function onReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit reset code.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Password must include at least one letter and one number.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), otp, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Password reset failed. Please try again.");
        return;
      }
      setInfo(data.message || "Your password has been reset.");
      setDemoOtp("");
      setStep("done");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function changeEmail() {
    setStep("email");
    setOtp("");
    setPassword("");
    setConfirm("");
    setDemoOtp("");
    setInfo("");
    setError("");
  }

  const steps: { id: Step; label: string }[] = [
    { id: "email", label: "Email" },
    { id: "reset", label: "Verify & reset" },
    { id: "done", label: "Done" },
  ];
  const activeIndex = steps.findIndex((s) => s.id === step);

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
              {step !== "done" && (
                <div className="flex items-center gap-2 mb-5">
                  {steps.slice(0, 2).map((s, i) => (
                    <div key={s.id} className="flex items-center gap-2 flex-1 last:flex-none">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${i <= activeIndex ? "text-[#012169]" : "text-slate-400"}`}>
                        <span className={`w-5 h-5 rounded-full grid place-items-center text-[10px] font-extrabold ${i <= activeIndex ? "bg-[#012169] text-white" : "bg-slate-100 text-slate-500"}`}>{i + 1}</span>
                        {s.label}
                      </span>
                      {i === 0 && <span className={`h-px flex-1 ${activeIndex > 0 ? "bg-[#012169]/40" : "bg-slate-200"}`}></span>}
                    </div>
                  ))}
                </div>
              )}

              {error && <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">{error}</div>}
              {info && !error && <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 text-sm leading-5">{info}</div>}
              {demoOtp && step === "reset" && (
                <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 text-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Demo mode code</div>
                  <div className="text-2xl font-extrabold tracking-[0.3em] mt-1 font-mono">{demoOtp}</div>
                  <div className="text-xs text-amber-700 mt-1">Email delivery is not active, so the code is shown here for testing.</div>
                </div>
              )}

              {step === "email" && (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-[#012169] grid place-items-center mb-4">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                  </div>
                  <p className="text-[11px] font-bold tracking-widest text-[#0047AB] uppercase mb-1.5">Account recovery</p>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#012169] tracking-tight">Forgot your password?</h1>
                  <p className="text-sm text-slate-500 mt-2 leading-6">
                    Enter the email address linked to your account. We&apos;ll send a 6-digit verification code to reset your password.
                  </p>
                  <form onSubmit={onSendEmail} className="mt-5 space-y-4">
                    <div>
                      <label className="label" htmlFor="reset-email">Email address</label>
                      <input
                        id="reset-email"
                        type="email"
                        className="input"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        autoComplete="email"
                        required
                      />
                    </div>
                    <button type="submit" disabled={sending} className="btn-navy w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm justify-center disabled:opacity-70 disabled:cursor-not-allowed">
                      {sending ? "Sending code..." : "Send reset code"}
                    </button>
                  </form>
                  <div className="mt-5 text-center">
                    <Link href="/login" className="text-sm font-semibold text-[#0047AB] hover:text-[#E31837]">Back to sign in</Link>
                  </div>
                </>
              )}

              {step === "reset" && (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-[#012169] grid place-items-center mb-4">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                  </div>
                  <p className="text-[11px] font-bold tracking-widest text-[#0047AB] uppercase mb-1.5">Password reset</p>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#012169] tracking-tight">Enter code &amp; new password</h1>
                  <p className="text-sm text-slate-500 mt-2 leading-6">
                    Enter the 6-digit code sent to <span className="font-semibold text-slate-700 break-all">{email}</span> and choose a new password.
                  </p>
                  <form onSubmit={onReset} className="mt-5 space-y-4">
                    <div>
                      <label className="label" htmlFor="reset-otp">6-digit reset code</label>
                      <input
                        id="reset-otp"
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
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="label" htmlFor="reset-password">New password</label>
                        <button type="button" onClick={() => setShowPass((v) => !v)} className="text-xs font-semibold text-[#0047AB] hover:text-[#E31837] mb-1.5">
                          {showPass ? "Hide" : "Show"}
                        </button>
                      </div>
                      <input
                        id="reset-password"
                        type={showPass ? "text" : "password"}
                        className="input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="reset-confirm">Confirm new password</label>
                      <input
                        id="reset-confirm"
                        type={showPass ? "text" : "password"}
                        className="input"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                      <p className="helper">Use at least 8 characters with a letter and a number.</p>
                    </div>
                    <button type="submit" disabled={busy || sending} className="btn-navy w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm justify-center disabled:opacity-70 disabled:cursor-not-allowed">
                      {busy ? "Resetting password..." : "Reset password"}
                    </button>
                  </form>
                  <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <button type="button" onClick={onResend} disabled={sending || cooldown > 0} className="btn btn-secondary min-h-[40px] justify-center px-4 text-sm disabled:opacity-60 disabled:cursor-not-allowed">
                      {sending ? "Sending..." : cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                    </button>
                    <button type="button" onClick={changeEmail} className="text-sm font-semibold text-[#0047AB] hover:text-[#E31837] text-center sm:text-right">
                      Use a different email
                    </button>
                  </div>
                </>
              )}

              {step === "done" && (
                <div className="text-center py-2">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 grid place-items-center mb-4">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  </div>
                  <p className="text-[11px] font-bold tracking-widest text-emerald-700 uppercase mb-1.5">Password reset complete</p>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#012169] tracking-tight">Your password has been changed</h1>
                  <p className="text-sm text-slate-500 mt-2 leading-6">
                    You can now sign in to your account with your new password. For your security, all previous reset codes can no longer be used.
                  </p>
                  <button
                    type="button"
                    onClick={() => { router.push("/login"); router.refresh(); }}
                    className="btn-navy w-full mt-6 py-3.5 px-4 rounded-xl text-white font-bold text-sm justify-center"
                  >
                    Sign in
                  </button>
                </div>
              )}
            </div>
            <div className="px-5 sm:px-8 py-4 bg-slate-50 border-t border-slate-200/80 text-[12px] text-slate-500 leading-6">
              Check your spam folder if the email does not arrive within a minute. For your security, never share your reset code with anyone.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
