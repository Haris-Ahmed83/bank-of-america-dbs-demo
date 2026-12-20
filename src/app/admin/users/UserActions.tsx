"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function UserActions({ userId, status, isSelf, name }: { userId: string; status: string; isSelf: boolean; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frozen = status !== "ACTIVE";

  async function act() {
    const action = frozen ? "UNFREEZE" : "FREEZE";
    if (action === "FREEZE" && !confirm(`Freeze online banking access for ${name}?`)) return;
    setBusy(true); setErr("");
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(data.error || "Action failed."); return; }
    router.refresh();
  }

  if (isSelf) return <span className="text-xs text-slate-500">Current admin</span>;

  return (
    <div>
      {frozen ? (
        <button type="button" onClick={act} disabled={busy} className="btn btn-secondary min-h-[34px] px-3 text-xs" aria-label={`Unfreeze user ${name}`}>
          {busy ? "Working..." : "Unfreeze"}
        </button>
      ) : (
        <button type="button" onClick={act} disabled={busy} className="btn btn-danger min-h-[34px] px-3 text-xs" aria-label={`Freeze user ${name}`}>
          {busy ? "Working..." : "Freeze"}
        </button>
      )}
      {err && <div className="text-xs text-[#B8102A] mt-1" role="alert">{err}</div>}
    </div>
  );
}
