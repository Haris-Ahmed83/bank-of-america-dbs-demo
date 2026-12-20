"use client";
import DashboardShell from "@/components/DashboardShell";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; email: string; fullName: string; role: string };
type N = { id: string; type: string; title: string; message: string; createdAt: string; readAt?: string | null; status: string };
export default function NotificationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<N[]>([]);
  async function load() {
    const me = await fetch('/api/auth/me').then(r=>r.json());
    if (!me.user) { router.push('/login'); return; }
    setUser(me.user);
    const d = await fetch('/api/notifications').then(r=>r.json());
    setItems(d.items || []);
  }
  useEffect(()=>{ load(); }, []);
  async function markRead() { await fetch('/api/notifications/read', { method:'POST' }); load(); }
  if (!user) return <div className="p-8 text-[#5F6B76]">Loading...</div>;
  return (
    <DashboardShell user={user} title="Notifications" subtitle="In-app notifications for account and transfer activity (demo). " actions={<button className="btn btn-secondary" onClick={markRead}>Mark all read</button>}>
      <div className="card p-4 sm:p-5">
        {items.length === 0 ? <div className="text-sm text-[#5F6B76]">No notifications yet.</div> : (
          <div className="space-y-3">
            {items.map(n => (
              <div key={n.id} className={`border rounded-[6px] p-3.5 sm:p-4 ${n.readAt ? 'border-[#D9DEE5] bg-white' : 'border-[#D6E8F7] bg-[#EDF5FD]/40'}`}>
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101820] break-words">{n.title}</div>
                    <div className="text-sm text-[#5F6B76] mt-1 break-words">{n.message}</div>
                    <div className="text-xs text-[#7A8694] mt-2 break-words">{n.type} · {new Date(n.createdAt).toLocaleString('en-PK')}</div>
                  </div>
                  {!n.readAt && <span className="badge badge-green shrink-0">New</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}