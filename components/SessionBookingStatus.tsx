'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicSession } from '@/lib/publicSessions';
import Link from 'next/link';
import { browserAuth } from '@/lib/supabase/browser';

type Status = { loading: boolean; failed: boolean; sessions?: PublicSession[]; bookings: Record<string, string> };
type BookingRow = {
  id: string;
  session_id: string;
  sessions: Omit<PublicSession, 'booked_count'> | null;
};
const Context = createContext<Status>({ loading: true, failed: false, bookings: {} });
export function useSessionBookingStatus() {
  return useContext(Context);
}
export function SessionBookingStatus({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>({ loading: true, failed: false, bookings: {} });
  useEffect(() => {
    let generation = 0;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      const token = ++generation;
      setStatus({ loading: true, failed: false, bookings: {} });
      try {
        const client = browserAuth();
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (!active || token !== generation) return;
        if (authError && authError.name !== 'AuthSessionMissingError') throw authError;
        if (!user) { setStatus({ loading: false, failed: false, bookings: {} }); return; }
        const detailed = await client.from('bookings').select('id,session_id,sessions(id,title,starts_at,ends_at,capacity,room_kind,guidance_version)').eq('user_id', user.id);
        const fallback = detailed.error
          ? await client.from('bookings').select('id,session_id,sessions(id,title,starts_at,ends_at,capacity)').eq('user_id', user.id)
          : null;
        const data = (fallback ? fallback.data : detailed.data) as unknown as BookingRow[] | null;
        const error = fallback ? fallback.error : detailed.error;
        if (!active || token !== generation) return;
        if (error) throw error;
        setStatus({ loading: false, failed: false, sessions: (data ?? []).flatMap(row => { const session = row.sessions; return session && Date.parse(session.ends_at) > Date.now() ? [{...session, booked_count: 0}] : []; }), bookings: Object.fromEntries((data ?? []).map(row => [row.session_id, row.id])) });
      } catch { if (active && token === generation) setStatus({ loading: false, failed: true, bookings: {} }); }
    };
    const { data: { subscription } } = browserAuth().auth.onAuthStateChange(() => {
      ++generation;
      setStatus({ loading: true, failed: false, bookings: {} });
      clearTimeout(timer);
      timer = setTimeout(() => { void load(); }, 0);
    });
    window.addEventListener('focus', load);
    window.addEventListener('zashipao-bookings-updated', load);
    return () => { active = false; ++generation; clearTimeout(timer); subscription.unsubscribe(); window.removeEventListener('focus', load); window.removeEventListener('zashipao-bookings-updated', load); };
  }, []);
  return <Context.Provider value={status}>{children}</Context.Provider>;
}
export function SessionBookingAction({ sessionId, full, tasks, startsAt, endsAt }: { sessionId: string; full: boolean; tasks: string; startsAt?: string; endsAt?: string }) {
  const { loading, failed, bookings } = useSessionBookingStatus();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(timer); }, []);
  const inProgress = !!startsAt && !!endsAt && Date.parse(startsAt) <= now && Date.parse(endsAt) > now;
  if (loading) return <span role="status" className="text-sm text-muted">確認預約中…</span>;
  if (failed) return <Link href="/my-sessions" className="text-sm text-terracotta underline">無法確認預約，查看我的場次</Link>;
  if (bookings[sessionId]) return <div className="flex items-center justify-self-end gap-3"><span className="text-sm font-bold text-forest">已預約</span><Link prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-forest px-5 py-2.5 text-sm font-bold text-forest no-underline transition-colors hover:bg-forest hover:text-white motion-reduce:transition-none" href={inProgress ? `/sessions/room/${sessionId}` : `/my-sessions#${bookings[sessionId]}`}>{inProgress ? '進入房間' : '查看預約'}</Link></div>;
  if (full) return <button disabled className="min-h-11 justify-self-end rounded-lg border border-border px-5 py-2 text-muted">已額滿</button>;
  return <Link prefetch={false} className="inline-flex min-h-11 items-center justify-self-end rounded-lg bg-terracotta px-5 py-2.5 text-sm font-black text-ink no-underline transition hover:-translate-y-px hover:bg-terracotta-d motion-reduce:transform-none motion-reduce:transition-none" href={`/sessions/book?session=${sessionId}${tasks ? `&tasks=${encodeURIComponent(tasks)}` : ''}`}>預約這場 <span aria-hidden="true">→</span></Link>;
}
