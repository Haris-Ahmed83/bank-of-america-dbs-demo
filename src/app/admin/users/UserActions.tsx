"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function UserActions({
  userId,
  status,
  frozenReason,
  isSelf,
  name,
}: {
  userId: string;
  status: string;
  frozenReason?: string | null;
  isSelf: boolean;
  name: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const frozen = status !== "ACTIVE";

  async function act(action: "FREEZE" | "UNFREEZE", blockReason?: string) {
    setBusy(true); setErr("");
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason: blockReason }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(data.error || "Action failed."); return; }
    setConfirming(false);
    setReason("");
    router.refresh();
  }

  if (isSelf) return <span className="text-xs text-slate-500">Current admin</span>;

  return (
    <div className="min-w-[170px]">
      {frozen ? (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => act("UNFREEZE")}
            disabled={busy}
            className="btn btn-secondary min-h-[34px] px-3 text-xs"
            aria-label={`Unblock user ${name}`}
          >
            {busy ? "Working..." : "Unblock"}
          </button>
          {frozenReason && <div className="text-xs text-rose-700 break-words">Reason: {frozenReason}</div>}
        </div>
      ) : confirming ? (
        <div className="space-y-2" role="group" aria-label={`Block ${name}`}>
          <label htmlFor={`block-reason-${userId}`} className="block text-xs font-semibold text-slate-700">
            Reason for blocking (optional)
          </label>
          <input
            id={`block-reason-${userId}`}
            className="input min-h-[34px] text-xs"
            placeholder="e.g. Suspicious activity"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => act("FREEZE", reason.trim() || undefined)}
              disabled={busy}
              className="btn btn-danger min-h-[34px] px-3 text-xs"
              aria-label={`Confirm block ${name}`}
            >
              {busy ? "Blocking..." : "Confirm block"}
            </button>
            <button
              type="button"
              onClick={() => { setConfirming(false); setReason(""); setErr(""); }}
              disabled={busy}
              className="btn btn-secondary min-h-[34px] px-3 text-xs"
            >
              Cancel
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            The user will be signed out immediately, cannot sign in or use banking services, and sees this reason on the login screen.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => { setConfirming(true); setErr(""); }}
          disabled={busy}
          className="btn btn-danger min-h-[34px] px-3 text-xs"
          aria-label={`Block user ${name}`}
        >
          {busy ? "Working..." : "Block"}
        </button>
      )}
      {err && <div className="text-xs text-[#B8102A] mt-1" role="alert">{err}</div>}
    </div>
  );
}
