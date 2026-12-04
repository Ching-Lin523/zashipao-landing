'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { browserAuth } from '@/lib/supabase/browser';
import { RoomTopicPicker, roomTopics } from './RoomTopicPicker';
import { RoomKindPicker } from './RoomKindPicker';
import { type RoomKind } from '@/lib/roomGuidance';
import { useSharedTasks } from './useSharedTasks';
import { BookingTaskSelectionList } from './BookingTaskSelectionList';
import { formatSessionRange } from '@/lib/timeZone';
type Reserved = { id: string; sessions: { title: string; starts_at: string; ends_at: string } | null };
type Status = { eligible: boolean; qualifying_sessions: number; pending_sessions?: number };
export function CreateGuidedRoom() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [allTasks,, taskSync] = useSharedTasks();
  const tasks = allTasks.filter(task => !task.completed && !task.archived);
  const [bookings, setBookings] = useState<Reserved[]>([]);
  const [created, setCreated] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [kind, setKind] = useState<RoomKind>('quiet');
  const [title, setTitle] = useState<string>(roomTopics[0].title);
  const [start, setStart] = useState('');
  const [zone, setZone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (!taskSync.loading && !taskSync.error) setSelected(ids => ids.filter(id => allTasks.some(task => task.id === id && !task.completed && !task.archived)));
  }, [allTasks, taskSync.loading, taskSync.error]);
  useEffect(() => {
    let active = true;
    let generation = 0;
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    async function load() {
      const token = ++generation;
      const db = browserAuth();
      const {data:{user}} = await db.auth.getUser();
      if (!active || token !== generation) return;
      if (!user) { setError('請先登入，再查看開房資格。'); return; }
      const [result, bookingResult] = await Promise.all([
        db.rpc('get_hosting_status'),
        db.from('bookings').select('id,sessions(title,starts_at,ends_at)').eq('user_id',user.id),
      ]);
      if (!active || token !== generation) return;
      if (result.error || bookingResult.error) { setError('暫時無法載入，請重新整理後再試。'); return; }
      setStatus(result.data as Status); setBookings((bookingResult.data ?? []) as unknown as Reserved[]);
    }
    void load().catch(() => { if (active) setError('連線失敗，請重新整理。'); });
    let userId: string | null | undefined;
    const {data:{subscription}} = browserAuth().auth.onAuthStateChange((event, session) => {
      const nextId = session?.user.id ?? null;
      if (event === 'INITIAL_SESSION') { userId = nextId; return; }
      if (event !== 'SIGNED_OUT' && nextId === userId) return;
      userId = nextId;
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') { ++generation; setStatus(null); setBookings([]); setSelected([]); setError('帳號狀態已變更，請重新整理後繼續。'); }
    });
    return () => { active=false; subscription.unsubscribe(); };
  }, []);
  const end = start && Number.isFinite(new Date(start).getTime()) ? new Date(new Date(start).getTime() + 55 * 60000).toLocaleString('zh-TW', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) : '';
  const conflicts = bookings.filter(({sessions:s}) => s && Date.parse(s.starts_at) < new Date(start).getTime()+55*60000 && Date.parse(s.ends_at) > new Date(start).getTime());
  const field = 'min-h-11 w-full rounded-lg border border-border bg-cream px-3 py-2';
  if (created) return <section className="grid gap-5">
    <div role="status" className="rounded-lg border border-border bg-cream p-4"><h2 className="text-xl font-bold">房間已建立</h2><p className="mt-2 text-sm">已替你預約。關閉這個頁面也不會取消房間。</p><a href={`/sessions/waiting/${created}`} className="mt-2 inline-block text-forest underline">查看場次連結</a></div>
    <h2 className="text-xl font-bold">安排我這場要做的事</h2>
    <p className="text-sm text-muted">待辦只有你看得到。也可以稍後從「已預約場次」補選。</p>
    {taskSync.loading ? <p role="status">載入待辦中…</p> : taskSync.error ? <p role="alert">待辦載入失敗，可以稍後再選。</p> : <BookingTaskSelectionList tasks={tasks} selectedIds={selected} disabled={busy} date={start.slice(0,10)} readOnlyTitles onToggle={(id,checked)=>setSelected(ids=>checked?[...ids,id]:ids.filter(item=>item!==id))}/>}
    {!taskSync.loading && !tasks.length && <a href="/tasks" className="text-forest underline">前往新增待辦</a>}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-3"><button type="button" disabled={busy || !selected.length || taskSync.loading || !!taskSync.error} className="min-h-11 rounded-lg bg-coral px-5 font-bold disabled:opacity-50" onClick={async()=>{
      if (lock.current) return;
      lock.current=true; setBusy(true); setError('');
      try {
        const db=browserAuth();
        const {data:booking,error:lookupError}=await db.from('bookings').select('id').eq('session_id',created).single();
        if (lookupError || !booking) throw lookupError;
        const {error:saveError}=await db.rpc('update_booking_tasks',{p_booking_id:booking.id,p_task_ids:selected});
        if (saveError) throw saveError;
        window.dispatchEvent(new Event('zashipao-bookings-updated'));
        router.push('/my-sessions');
      } catch { setError('房間已建立，但待辦尚未確認儲存。請重試或稍後從已預約場次補選。'); }
      finally {lock.current=false;setBusy(false);}
    }}>{busy?'儲存中…':'儲存待辦'}</button><button type="button" disabled={busy} className="min-h-11 rounded-lg border border-border px-5" onClick={()=>router.push('/my-sessions')}>稍後再選</button></div>
  </section>;
  return <>
    <p className="mb-5 leading-7 text-muted">參加五場、每場累計至少 40 分鐘，就能開房邀請大家一起開始。</p>
    {error && !status?.eligible ? <p role="alert" className="mb-4 text-ink">{error}</p> : null}
    {!status ? (!error ? <p role="status">正在確認資格…</p> : null) : !status.eligible ? <p className="rounded-lg border border-border p-5">目前已累積 {Math.min(5,status.qualifying_sessions)} / 5 場。{status.qualifying_sessions >= 5 ? '開房資格尚待系統開放。' : '繼續參與，你也能成為發起人。'}{Boolean(status.pending_sessions) && <span className="mt-2 block">另有出席紀錄待對帳；目前進度只計入已確認的場次。</span>}</p> : <form className="grid gap-5" onSubmit={async event => {
      event.preventDefault(); if (lock.current) return;
      const date = new Date(start);
      if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) { setError('請選擇未來的開始時間。'); return; }
      if (conflicts.length) { setError('請先調整時間，避開已預約場次。'); return; }
      lock.current=true; setBusy(true); setError('');
      try {
        const {data:sessionId,error:rpcError} = await browserAuth().rpc('create_guided_session', {p_kind:kind,p_starts_at:date.toISOString(),p_title:title,p_task_ids:[]});
        if (rpcError) throw rpcError;
        setCreated(sessionId as string); setSelected([]);
        window.dispatchEvent(new Event('zashipao-bookings-updated'));
      } catch (e) {
        const messages:Record<string,string>={HOSTING_LOCKED:'尚未取得開房資格。',BOOKING_TIME_CONFLICT:'這 55 分鐘內與你已預約的場次重疊，請調整開始時間，或先取消原本的預約。',INVALID_START:'請選擇未來 12 週內的時間。',INVALID_TASKS:'所選待辦已變更，請重新整理。',TASKS_REQUIRED:'開房流程尚未完成更新，請聯絡管理者。房間未建立。'};
        setError(messages[(e as {message?:string}).message ?? ''] ?? '建立結果未確認。請先到已預約場次查看，再決定是否重試。');
      } finally { lock.current=false; setBusy(false); }
    }}>
      <fieldset disabled={busy} className="grid gap-5">
        <legend className="mb-3 font-bold text-forest">你已取得開房資格</legend>
        <RoomKindPicker value={kind} onChange={setKind} />
        <p className="text-sm text-muted">{kind==='hosted'?'你將擔任主持人，帶大家開場與收尾；系統會提醒流程。':'你是本場發起人，不需主持；系統會提醒分享目標、開始專注與結束。'}</p>
        <RoomTopicPicker value={title} onChange={setTitle} />
        <label className="grid gap-2">開始時間<input required type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} className={field}/><span className="text-sm text-muted">此欄位使用裝置時區：{zone}。{end ? `結束時間：${end}。` : ''}共 55 分鐘，最多 5 人，包含你。</span></label>
        {conflicts.length > 0 && <div role="alert" className="rounded-lg border border-coral bg-cream p-4"><p className="font-bold">這個時段與已預約場次重疊</p>{conflicts.map(booking => <p key={booking.id} className="mt-2 text-sm"><a className="text-forest underline" href={`/my-sessions#${booking.id}`}>{booking.sessions!.title} · {formatSessionRange(booking.sessions!.starts_at,booking.sessions!.ends_at,zone || 'UTC')}</a></p>)}<p className="mt-2 text-sm">請調整開始時間，或先取消原本的預約。</p></div>}

        <p className="text-sm text-muted">3 分鐘分享目標、47 分鐘專注、5 分鐘自由交流。建立後會公開顯示，並自動替你預約。</p>
        {error ? <div role="alert" className="rounded-lg border border-coral bg-cream p-4 text-ink"><p>{error}</p>{error.includes('重疊') || error.includes('未確認') ? <a href="/my-sessions" className="mt-2 inline-block font-semibold text-forest underline">查看已預約場次 →</a> : null}</div> : null}
        <button disabled={conflicts.length > 0} className="min-h-11 rounded-lg bg-coral px-5 py-3 font-bold text-ink disabled:opacity-50">{busy?'建立中…':'建立房間'}</button>
      </fieldset>
    </form>}
  </>;
}
