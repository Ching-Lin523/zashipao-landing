'use client';
import Link from 'next/link';
import { loadTaskPeriods, matchesTaskPeriods } from '@/lib/taskSessionPeriod';
import { useEffect, useState, useRef } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { formatSessionDate, formatSessionTime, timeZoneAbbreviation } from '@/lib/timeZone';
import { useSharedTasks } from './useSharedTasks';
import { useTimeZone } from './TimeZoneProvider';
type Assignment = { booking_id: string; bookings: { sessions: { starts_at: string } | null } | null };
export function TaskSessionBadge({ taskId, inline = false }: { taskId: number; inline?: boolean }) {
  const { timeZone } = useTimeZone();
  const [tasks, , sync] = useSharedTasks();
  const task = tasks.find(item => item.id === taskId);
  const canMove = !!task && !task.completed;
  const [items, setItems] = useState<Assignment[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, setSource] = useState('');
  const [choices, setChoices] = useState<{ id: string; sessions: { title: string; room_kind: string; starts_at: string } }[]>([]);
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  async function open(sourceId = '') {
    if (!canMove) return;
    setSource(sourceId); setTarget(''); setError(''); setChoices([]); setBusy(true); dialog.current?.showModal();
    try {
      const result = await browserAuth().from('bookings').select('id,sessions(title,starts_at,room_kind)').eq('user_id', sync.userId!);
      if (result.error) throw result.error;
      const periods = await loadTaskPeriods([task!], sync.userId!);
      const assigned = new Set(items.map(item => item.booking_id));
      setChoices((result.data as unknown as typeof choices).filter(b => b.id !== sourceId && (!sourceId ? !assigned.has(b.id) : true) && b.sessions && Date.parse(b.sessions.starts_at) > Date.now() && matchesTaskPeriods(b.sessions.starts_at, periods)).sort((a,b) => a.sessions.starts_at.localeCompare(b.sessions.starts_at)));
    } catch { setError('無法載入場次，請關閉後重試。'); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!canMove || lock.current || busy || !target || !sync.userId) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const periods = await loadTaskPeriods([task!], sync.userId);
      const booking = choices.find(item => item.id === target);
      if (!booking || !matchesTaskPeriods(booking.sessions.starts_at, periods)) throw new Error('TASK_OUTSIDE_PERIOD');
      let result;
      if (source) {
        result = await browserAuth().rpc('move_booking_task', { p_source: source, p_target: target, p_task_id: taskId });
      } else {
        const existing = await browserAuth().from('booking_tasks').select('task_id').eq('booking_id', target).eq('user_id', sync.userId);
        if (existing.error) throw existing.error;
        const taskIds = [...new Set([...(existing.data ?? []).map(item => Number(item.task_id)), taskId])];
        result = await browserAuth().rpc('update_booking_tasks', { p_booking_id: target, p_task_ids: taskIds });
      }
      if (result.error) throw result.error;
      setNotice(source ? '已更換場次' : '已加入場次'); dialog.current?.close();
    } catch (cause) {
      setError((cause as { message?: string }).message === 'TASK_OUTSIDE_PERIOD' ? '場次日期不符合待辦期間，請重新選擇。' : (cause as { message?: string }).message === 'SESSION_STARTED' ? '這場已開始，請重新選擇場次。' : (cause as { code?: string }).code === 'PGRST202' ? '場次功能等待資料庫更新，原安排未變更。' : source ? '無法更換，請確認場次尚未開始並重試。' : '加入未確認成功，請重新載入後確認。');
    } finally {
      window.dispatchEvent(new Event('zashipao-bookings-updated'));
      lock.current = false; setBusy(false);
    }
  }
  useEffect(() => {
    if (!canMove) dialog.current?.close();
  }, [canMove]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    let active = true;
    setItems([]);
    if (!sync.userId) return;
    const load = async () => {
      const { data, error } = await browserAuth().from('booking_tasks').select('booking_id,bookings(sessions(starts_at))').eq('user_id', sync.userId!).eq('task_id', taskId);
      if (active) setItems(error ? [] : (data as unknown as Assignment[]).filter(item => item.bookings?.sessions && Date.parse(item.bookings.sessions.starts_at) > Date.now()));
    };
    void load();
    window.addEventListener('focus', load);
    window.addEventListener('zashipao-bookings-updated', load);
    return () => { active = false; window.removeEventListener('focus', load); window.removeEventListener('zashipao-bookings-updated', load); };
  }, [taskId, sync.userId]);
  return <div className={inline ? "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1" : undefined}>{items.map(item => <div key={item.booking_id} className={`${inline ? "" : "mt-2"} flex flex-wrap items-center gap-x-3 gap-y-1 text-xs`}>
    {task?.completed ? <span className="font-medium text-muted">安排場次：{formatSessionDate(item.bookings!.sessions!.starts_at, timeZone)} {formatSessionTime(item.bookings!.sessions!.starts_at, timeZone)} {timeZoneAbbreviation(timeZone, item.bookings!.sessions!.starts_at)}</span> : <Link href={`/my-sessions#${item.booking_id}`} className="font-medium text-lavender hover:underline">已排入 {formatSessionDate(item.bookings!.sessions!.starts_at, timeZone)} {formatSessionTime(item.bookings!.sessions!.starts_at, timeZone)} {timeZoneAbbreviation(timeZone, item.bookings!.sessions!.starts_at)} →</Link>}
    {canMove ? <button type="button" onClick={() => void open(item.booking_id)} className="min-h-8 rounded px-2 font-bold text-forest hover:bg-forest-lt focus-visible:outline-forest" aria-label={`更換 ${formatSessionDate(item.bookings!.sessions!.starts_at, timeZone)} 的待辦安排`}>更換</button> : null}
  </div>)}
    {canMove && items.length === 0 ? <button type="button" onClick={() => void open()} aria-label={`將「${task?.title ?? '這筆待辦'}」加入場次`} title="加入場次" className={`${inline ? 'size-7 justify-center rounded-md p-0 text-forest/80 hover:bg-forest-lt hover:text-forest' : 'mt-2 min-h-8 gap-1.5 rounded-md px-2.5 text-forest hover:bg-forest-lt'} inline-flex shrink-0 items-center text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-forest`}>
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z"/><path d="M12 12v6M9 15h6"/></svg>
      {!inline ? '加入場次' : null}
    </button> : null}
    {notice ? <p role="status" className="mt-1 text-xs text-forest">{notice}</p> : null}
    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault(); }} className="w-[calc(100%-2rem)] max-w-lg rounded-xl border border-border bg-paper p-5 text-ink shadow-xl backdrop:bg-black/35">
      <h2 className="text-xl font-bold">{source ? '更換安排場次' : `把「${task?.title ?? '這筆待辦'}」加入哪一場？`}</h2>
      <p className="mt-2 text-sm text-muted">{source ? '將這筆待辦從原場次移到新場次，預約不變。' : '選擇一個已預約、尚未開始的場次。'}</p>
      {busy && !choices.length ? <p role="status" className="my-4">載入中…</p> : null}
      {!busy && !error && !choices.length ? <div className="my-5 text-sm"><p>{source ? '目前沒有其他符合待辦期間、且尚未開始的預約。' : '目前沒有可加入的已預約場次。'}</p>{!source ? <Link href={`/sessions?tasks=${taskId}`} className="mt-3 inline-flex min-h-10 items-center font-bold text-forest underline">去預約場次 →</Link> : null}</div> : null}
      <div className="my-4 max-h-72 space-y-2 overflow-auto">{choices.map(booking => <label key={booking.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3">
        <input type="radio" name={`move-task-${taskId}`} checked={target === booking.id} onChange={() => setTarget(booking.id)} disabled={busy} className="accent-forest" />
        <span><span className="flex flex-wrap items-center gap-2"><strong>{booking.sessions.title}</strong><span className="rounded bg-forest-lt px-2 py-0.5 text-xs font-semibold text-forest">{booking.sessions?.room_kind === 'hosted' ? '主持房' : '安靜房'}</span></span><span className="block text-sm text-muted">{formatSessionDate(booking.sessions.starts_at, timeZone)} {formatSessionTime(booking.sessions.starts_at, timeZone)} {timeZoneAbbreviation(timeZone, booking.sessions.starts_at)}</span></span>
      </label>)}</div>
      {error ? <p role="alert" className="my-3 text-sm text-terracotta">{error}</p> : null}
      <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg border border-border px-4">取消</button>{choices.length ? <button type="button" disabled={!canMove || busy || !target} onClick={() => void save()} className="min-h-11 rounded-lg bg-forest px-4 font-bold text-white disabled:opacity-40">{busy ? '處理中…' : source ? '確認更換' : '加入這場'}</button> : null}</div>
    </dialog>
  </div>;
}
