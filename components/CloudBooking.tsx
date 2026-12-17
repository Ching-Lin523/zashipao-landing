'use client';
import { openDatePicker } from '@/lib/dateInput';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AddToCalendar } from './AddToCalendar';
import { browserAuth } from '@/lib/supabase/browser';
import { bookingError } from '@/lib/bookingErrors';
import { formatSessionRange } from '@/lib/timeZone';
import type { PublicSession } from '@/lib/publicSessions';
import { useSharedTasks } from './useSharedTasks';
import { TaskSyncStatus } from './TaskSyncStatus';
import { BookingFlowSteps } from './BookingFlowSteps';
import { Logo } from './Logo';
import { useTimeZone } from './TimeZoneProvider';
import { BookingTaskSelectionList } from './BookingTaskSelectionList';

export function CloudBooking({ session, initialIds }: { session: PublicSession; initialIds: number[] }) {
  const router = useRouter();
  const reserved = useSearchParams().get('reserved') === '1';
  const [checking, setChecking] = useState(reserved);
  const bookingLock = useRef(false);
  const { timeZone } = useTimeZone();
  const [tasks, setTasks, sync] = useSharedTasks();
  const [ids, setIds] = useState(initialIds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const addLock = useRef(false);
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const available = tasks.filter(t => !t.completed && !t.archived);
  const selected = available.filter(t => ids.includes(t.id));

  useEffect(() => {
    if (!reserved) return;
    let active = true;
    void (async () => {
      const { data: { user } } = await browserAuth().auth.getUser();
      if (!user) { if (active) { setError('請先登入以查看預約。'); setChecking(false); } return; }
      const { data, error } = await browserAuth().from('bookings').select('id,booking_tasks(task_id)').eq('session_id', session.id).eq('user_id', user.id).single();
      if (!active) return;
      if (error || !data) setError('無法確認預約狀態，請到已預約場次查看。');
      else { setConfirmed(data.id); setIds(current => [...new Set([...current, ...data.booking_tasks.map(item => Number(item.task_id))])]); }
      setChecking(false);
    })().catch(() => { if (active) { setError('無法讀取預約，請稍後重試。'); setChecking(false); } });
    return () => { active = false; };
  }, [reserved, session.id]);

  if (checking) return <main className="min-h-screen bg-paper px-[5%] py-8"><p role="status">正在載入你的預約…</p></main>;

  if (!confirmed) return <main className="min-h-screen bg-paper px-[5%] py-8"><div className="mx-auto max-w-3xl"><Logo /><Link href="/sessions" className="my-6 block text-muted">← 重新選擇場次</Link><BookingFlowSteps current={2} /><section className="rounded-lg border border-border p-6">
    <h1 className="text-3xl font-black">{session.title}</h1>
    <p className="mt-3 text-muted">{formatSessionRange(session.starts_at, session.ends_at, timeZone)}</p>
    <p className="my-5 text-sm text-muted">先保留名額，預約成功後再安排私人待辦，也可以稍後再選。</p>
    {error && <p role="alert" className="my-4">{error} <Link href="/my-sessions" className="text-forest underline">查看已預約場次</Link></p>}
    <button type="button" disabled={busy} className="min-h-11 rounded-lg bg-terracotta px-5 py-3 font-bold text-ink disabled:opacity-40" onClick={async()=>{
      if (bookingLock.current) return;
      bookingLock.current=true; setBusy(true); setError('');
      try {
        const {data,error}=await browserAuth().rpc('book_session',{p_session_id:session.id,p_task_ids:[]});
        if (error) throw error;
        setConfirmed(String(data));
        window.dispatchEvent(new Event('zashipao-bookings-updated'));
      } catch(e) { setError(bookingError((e as {message?:string})?.message ?? '')); }
      finally {bookingLock.current=false;setBusy(false);}
    }}>{busy?'正在確認預約…':'確認預約'}</button>
  </section></div></main>;

  return <main className="min-h-screen bg-paper px-[5%] py-8"><div className="mx-auto max-w-3xl">
    <Logo /><div role="status" className="my-6 flex items-center gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest-lt text-forest"><svg aria-hidden="true" focusable="false" className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg></span><h1 className="text-3xl font-black text-forest">預約成功</h1></div><p className="mb-5 text-sm text-muted">名額已保留，關閉頁面也不會取消預約。</p>
    <section className="rounded-lg border border-border bg-paper p-6">
      <p className="text-sm font-bold text-terracotta">{formatSessionRange(session.starts_at, session.ends_at, timeZone)}</p>
      <h1 className="mt-3 text-3xl font-black">{session.title}</h1>
      <p className="mt-3 text-muted">安排我這場要做的事（選填）。待辦只有你看得到。</p>
      <TaskSyncStatus />
      <fieldset disabled={busy || adding || sync.loading || sync.saving || !!sync.error || !sync.userId}>
        <form className="my-5 rounded-xl border border-border p-4" onSubmit={async event => {
          event.preventDefault();
          const name = title.trim();
          if (!name || addLock.current || busy || sync.loading || sync.saving || sync.error || !sync.userId) return;
          addLock.current = true; setAdding(true); setNotice('');
          try {
            const now = new Date();
            const firstNoticed = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const id = Math.max(Date.now(), ...tasks.map(task => task.id + 1));
            if (!await setTasks(current => [...current, { id, title: name, deadline, firstNoticed, note: note.trim() || undefined }])) return;
            setIds(current => [...current, id]); setTitle(''); setDeadline(''); setNote('');
            setNotice('已新增到我的待辦清單，並自動勾選。按「儲存待辦」後才會加入本場。');
          } finally { addLock.current = false; setAdding(false); }
        }}>
          <h2 className="mb-3 font-bold">新增這場想完成的事</h2>
          <label className="grid gap-1 text-sm">待辦名稱
            <input required value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：買電池、預約看診" className="min-h-11 min-w-0 rounded-lg border border-border px-3 py-2" />
          </label>
          <details className="mt-3 text-sm text-muted"><summary className="cursor-pointer py-2">補充日期與備注（選填）</summary>
            <label className="mt-2 grid gap-1">預計完成日期<input type="date" onClick={openDatePicker} value={deadline} onChange={event => setDeadline(event.target.value)} className="min-w-0 rounded-lg border border-border px-3 py-2" /></label>
            <label className="mt-3 grid gap-1">備注<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} className="min-w-0 rounded-lg border border-border px-3 py-2" /></label>
          </details>
          <button type="submit" disabled={!title.trim()} className="mt-3 min-h-11 rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{adding ? '新增中…' : '新增並勾選'}</button>
          <p className="mt-3 text-xs text-muted">新增與編輯會同步到「我的待辦清單」，即使稍後再選也會保留。</p>
        </form>
        {notice ? <p role="status" className="my-3 text-sm text-forest">{notice}</p> : null}
        <h2 className="font-bold">從待辦清單選入</h2>
        <BookingTaskSelectionList
          tasks={available}
          selectedIds={ids}
          disabled={busy || adding || sync.loading || sync.saving || !!sync.error}
          onToggle={(taskId, checked) => setIds(current => checked ? [...current, taskId] : current.filter(id => id !== taskId))}
        />
        {!sync.loading && !available.length ? <p className="my-4 text-muted">還沒有待辦，直接在上方新增第一件即可。</p> : null}
        {error ? <p role="alert" className="my-4 text-terracotta">{error} <Link href="/my-sessions" className="underline">查看已預約場次</Link></p> : null}
        <button type="button" disabled={!selected.length || busy} className="w-full rounded-lg bg-terracotta px-5 py-3 font-bold text-ink disabled:opacity-40" onClick={async () => {
          setBusy(true); setError('');
          try {
            const { error } = await browserAuth().rpc('update_booking_tasks', { p_booking_id: confirmed, p_task_ids: selected.map(t => t.id) });
            if (error) throw error;
            window.dispatchEvent(new Event('zashipao-bookings-updated'));
            router.push(`/my-sessions#${confirmed}`);
          } catch (e) { setError(bookingError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? '')); setBusy(false); }
        }}>{busy ? '儲存中…' : `儲存待辦（${selected.length} 件）`}</button>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-3"><Link href={`/my-sessions#${confirmed}`} className="inline-flex min-h-11 items-center rounded-lg border border-border px-5">稍後再選</Link><AddToCalendar session={session}/></div>
    </section>
  </div></main>;
}
