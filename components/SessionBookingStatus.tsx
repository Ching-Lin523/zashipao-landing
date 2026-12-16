'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PublicSession } from '@/lib/publicSessions';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { bookingError } from '@/lib/bookingErrors';
import { browserAuth } from '@/lib/supabase/browser';

type Status = { signedOut?: boolean; loading: boolean; failed: boolean; sessions?: PublicSession[]; counts?: Record<string, number>; bookings: Record<string, string> };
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
        if (!user) { setStatus({ signedOut: true, loading: false, failed: false, bookings: {} }); return; }
        const detailed = await client.from('bookings').select('id,session_id,sessions(id,title,starts_at,ends_at,capacity,room_kind,guidance_version)').eq('user_id', user.id);
        const fallback = detailed.error
          ? await client.from('bookings').select('id,session_id,sessions(id,title,starts_at,ends_at,capacity)').eq('user_id', user.id)
          : null;
        const data = (fallback ? fallback.data : detailed.data) as unknown as BookingRow[] | null;
        const error = fallback ? fallback.error : detailed.error;
        if (!active || token !== generation) return;
        if (error) throw error;
        const countResult = await client.rpc('my_session_counts');
        if (!active || token !== generation) return;
        const counts: Record<string, number> = countResult.error ? {} : Object.fromEntries((countResult.data ?? []).map((row: { session_id: string; booked_count: number }) => [row.session_id, row.booked_count]));
        setStatus({ loading: false, failed: false, counts, sessions: (data ?? []).flatMap(row => { const session = row.sessions; return session && Date.parse(session.ends_at) > Date.now() ? [{...session, booked_count: counts[row.session_id] ?? -1}] : []; }), bookings: Object.fromEntries((data ?? []).map(row => [row.session_id, row.id])) });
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
export function SessionBookingAction({ sessionId, full, tasks, startsAt, endsAt, upcomingLabel = "預約這場 →", signedOutHref, landing = false }: { sessionId: string; full: boolean; tasks: string; startsAt?: string; endsAt?: string; upcomingLabel?: string; signedOutHref?: string; landing?: boolean }) {
  const { loading, failed, bookings, signedOut } = useSessionBookingStatus();
  const router = useRouter();
  const bookingLock = useRef(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingFailure, setBookingFailure] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(timer); }, []);
  const inProgress = !!startsAt && !!endsAt && Date.parse(startsAt) <= now && Date.parse(endsAt) > now;
  const waitingOpen = landing && !!startsAt && !!endsAt && now >= Date.parse(startsAt) - 5 * 60000 && now < Date.parse(endsAt);
  if (loading) return <span role="status" className="text-sm text-muted">確認預約中…</span>;
  if (failed) return <Link href="/my-sessions" className="text-sm text-terracotta underline">無法確認預約，查看我的場次</Link>;
  if (bookings[sessionId]) return <div className="flex w-full items-center justify-end gap-3"><span className="text-sm font-bold text-forest">已預約</span><Link prefetch={false} className={`inline-flex h-11 w-28 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-forest px-3 text-sm font-bold no-underline transition-colors motion-reduce:transition-none ${inProgress ? "bg-forest text-white hover:bg-forest/90" : "text-forest hover:bg-forest hover:text-white"}`} href={inProgress || waitingOpen ? `/sessions/waiting/${sessionId}` : `/my-sessions#${bookings[sessionId]}`}>{landing && (inProgress || waitingOpen) ? (inProgress ? '立即加入 ↗' : '進入等候區 ↗') : inProgress ? '進入房間' : '查看預約'}</Link></div>;
  if (endsAt && Date.parse(endsAt) <= now) return <span className="text-sm text-muted">已結束</span>;
  if (full) return <button disabled className="h-11 w-28 shrink-0 self-end rounded-lg border border-border px-3 text-sm font-bold text-muted">已額滿</button>;
  if (signedOut && signedOutHref) return <Link href={signedOutHref} className="inline-flex h-11 w-28 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-terracotta px-3 text-sm font-bold text-ink">{inProgress ? (landing ? "立即加入 ↗" : "立即加入 →") : upcomingLabel}</Link>;
  return <div className="w-full max-w-xs text-right"><button type="button" disabled={bookingBusy} className="inline-flex h-11 w-28 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-transparent bg-terracotta px-3 text-sm font-bold text-ink disabled:opacity-40" onClick={async () => {
    if (bookingLock.current) return;
    bookingLock.current = true; setBookingBusy(true); setBookingFailure('');
    try {
      const { error } = await browserAuth().rpc('book_session', { p_session_id: sessionId, p_task_ids: [] });
      if (error) throw error;
      router.push(startsAt && Date.now() >= Date.parse(startsAt) ? `/sessions/waiting/${sessionId}` : `/sessions/book?session=${sessionId}&reserved=1${tasks ? `&tasks=${encodeURIComponent(tasks)}` : ''}`);
    } catch (error) {
      setBookingFailure(bookingError((error as { message?: string })?.message ?? ''));
      bookingLock.current = false; setBookingBusy(false);
    }
  }}>{bookingBusy ? '處理中…' : inProgress ? (landing ? '立即加入 ↗' : '立即加入 →') : upcomingLabel}</button>{bookingFailure && <p role="alert" className="mt-2 break-words text-sm text-terracotta">{bookingFailure}</p>}</div>;
}
