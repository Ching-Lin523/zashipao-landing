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
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<Status | null>(null);
  const [allTasks, setTasks, taskSync] = useSharedTasks();
  const tasks = allTasks.filter(task => !task.completed && !task.archived);
  const [bookings, setBookings] = useState<Reserved[]>([]);
  const [created, setCreated] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [kind, setKind] = useState<RoomKind>('quiet');
  const [title, setTitle] = useState<string>(roomTopics[0].title);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const start = startDate && startTime ? `${startDate}T${startTime}` : '';
  const [zone, setZone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const addLock = useRef(false);
  const [newTask, setNewTask] = useState('');
  const [adding, setAdding] = useState(false);
  const [taskNotice, setTaskNotice] = useState('');
  useEffect(() => {
    if (!taskSync.loading && !taskSync.error) setSelected(ids => ids.filter(id => allTasks.some(task => task.id === id && !task.completed && !task.archived)));
  }, [allTasks, taskSync.loading, taskSync.error]);
  useEffect(() => {
    let active = true;
    let generation = 0;
    setError('');
    const timeout = window.setTimeout(() => {
      if (active) { ++generation; setError('確認開房資格花的時間較久，請重試。'); }
    }, 12000);
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    async function load() {
      const token = ++generation;
      const db = browserAuth();
      const {data:{user}} = await db.auth.getUser();
      if (!active || token !== generation) return;
      if (!user) { window.clearTimeout(timeout); setError('請先登入，再查看開房資格。'); return; }
      const [result, bookingResult] = await Promise.all([
        db.rpc('get_hosting_status'),
        db.from('bookings').select('id,sessions(title,starts_at,ends_at)').eq('user_id',user.id),
      ]);
      if (!active || token !== generation) return;
      window.clearTimeout(timeout);
      if (result.error || bookingResult.error) { setError('暫時無法載入，請重新整理後再試。'); return; }
      setStatus(result.data as Status); setBookings((bookingResult.data ?? []) as unknown as Reserved[]);
    }
    void load().catch(() => { window.clearTimeout(timeout); if (active) setError('連線失敗，請重試。'); });
    let userId: string | null | undefined;
    const {data:{subscription}} = browserAuth().auth.onAuthStateChange((event, session) => {
      const nextId = session?.user.id ?? null;
      if (event === 'INITIAL_SESSION') { userId = nextId; return; }
      if (event !== 'SIGNED_OUT' && nextId === userId) return;
      userId = nextId;
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') { ++generation; setStatus(null); setBookings([]); setSelected([]); setError('帳號狀態已變更，請重新整理後繼續。'); }
    });
    return () => { active=false; window.clearTimeout(timeout); subscription.unsubscribe(); };
  }, [retry]);
  const end = start && Number.isFinite(new Date(start).getTime()) ? new Date(new Date(start).getTime() + 55 * 60000).toLocaleString('zh-TW', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) : '';
  const conflicts = bookings.filter(({sessions:s}) => s && Date.parse(s.starts_at) < new Date(start).getTime()+55*60000 && Date.parse(s.ends_at) > new Date(start).getTime());
  const field = 'min-h-11 w-full rounded-lg border border-border bg-cream px-3 py-2';
  if (created) return <section className="grid gap-5" aria-labelledby="created-room-title">
    <div role="status" className="rounded-lg border border-forest bg-forest-lt p-5">
      <h2 id="created-room-title" className="text-2xl font-bold">房間已建立</h2>
      <p className="mt-2 text-sm text-muted">你已預約這個場次。</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={`/sessions/waiting/${created}`} className="inline-flex min-h-11 items-center rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white">查看場次</a>
        <a href="/my-sessions" className="inline-flex min-h-11 items-center rounded-lg border border-forest px-4 py-2 text-sm font-bold text-forest">我的場次</a>
      </div>
    </div>
    <div>
      <p className="text-sm font-bold text-forest">步驟 2（選填）</p>
      <h2 className="mt-1 text-xl font-bold">安排我這場要做的事</h2>
      <p className="mt-2 text-sm text-muted">你的待辦清單與勾選內容只有你看得到，不會顯示給其他參與者。也可以稍後到「已預約場次」再安排。</p>
    </div>
    {taskSync.loading
      ? <p role="status">載入待辦中…</p>
      : taskSync.error
        ? <p role="alert">待辦暫時無法載入。房間已建立，你可以稍後再安排。</p>
        : <BookingTaskSelectionList tasks={tasks} selectedIds={selected} disabled={busy || adding || taskSync.saving} date={start.slice(0,10)} readOnlyTitles onToggle={(id,checked)=>setSelected(ids=>checked?[...ids,id]:ids.filter(item=>item!==id))}/>
    }
    <form className="rounded-lg border border-border p-4" onSubmit={async event => {
      event.preventDefault();
      const name = newTask.trim();
      if (!name || addLock.current || busy || taskSync.loading || taskSync.saving || taskSync.error || !taskSync.userId) return;
      addLock.current = true; setAdding(true); setTaskNotice(''); setError('');
      try {
        const now = new Date();
        const firstNoticed = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const id = Math.max(Date.now(), ...allTasks.map(task => task.id + 1));
        const saved = await setTasks(current => [...current, { id, title: name, deadline: '', firstNoticed }]);
        if (!saved) { setError('待辦尚未儲存成功，請稍後再試。房間已建立。'); return; }
        setSelected(current => [...current, id]); setNewTask('');
        setTaskNotice('已新增並勾選，按「加入待辦」後帶入本場。');
      } catch { setError('新增待辦失敗，請重試。房間已建立。'); }
      finally { addLock.current = false; setAdding(false); }
    }}>
      <label htmlFor="created-room-new-task" className="mb-2 block font-bold">新增一次性待辦</label>
      <div className="flex flex-wrap gap-2">
        <input id="created-room-new-task" required value={newTask} onChange={event => setNewTask(event.target.value)} disabled={busy || adding || taskSync.loading || taskSync.saving || !!taskSync.error || !taskSync.userId} placeholder="這場想做什麼？" className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-cream px-3 py-2 disabled:opacity-50" />
        <button type="submit" disabled={!newTask.trim() || busy || adding || taskSync.loading || taskSync.saving || !!taskSync.error || !taskSync.userId} className="min-h-11 rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{adding ? '新增中…' : '新增並勾選'}</button>
      </div>
      <p className="mt-2 text-xs text-muted">會儲存到你的待辦清單，只有你看得到。</p>
      {taskNotice && <p role="status" className="mt-2 text-sm text-forest">{taskNotice}</p>}
    </form>
    {error ? <p role="alert" className="rounded-lg border border-coral bg-cream p-4 text-ink">{error}</p> : null}
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={!selected.length || busy || adding || taskSync.loading || taskSync.saving || !!taskSync.error} className="min-h-11 rounded-lg bg-coral px-5 py-3 font-bold text-ink disabled:opacity-50" onClick={async () => {
        if (!selected.length || lock.current) return;
        lock.current=true; setBusy(true); setError('');
        try {
          const db=browserAuth();
          const {data:booking,error:lookupError}=await db.from('bookings').select('id').eq('session_id',created).single();
          if (lookupError || !booking) throw lookupError;
          const {error:saveError}=await db.rpc('update_booking_tasks',{p_booking_id:booking.id,p_task_ids:selected});
          if (saveError) throw saveError;
          window.dispatchEvent(new Event('zashipao-bookings-updated'));
          router.push(`/my-sessions#${booking.id}`); router.refresh();
        } catch {
          setError('房間已建立，但待辦尚未確認儲存。請重試或稍後從已預約場次補選。');
        } finally { lock.current=false; setBusy(false); }
      }}>{busy ? '儲存中…' : `加入待辦（${selected.length} 件）`}</button>
      <button type="button" disabled={busy || adding} className="min-h-11 rounded-lg border border-border px-5 font-semibold text-muted disabled:opacity-50" onClick={() => { router.push('/my-sessions'); router.refresh(); }}>稍後再選</button>
    </div>
  </section>;
  return <>
    <p className="mb-5 leading-7 text-muted">參加五場、每場累計至少 40 分鐘，就能開房邀請大家一起開始。每人最多 3 場尚未結束的自建房。</p>
    {error && !status?.eligible ? <div className="mb-4"><p role="alert" className="text-ink">{error}</p><button type="button" className="mt-3 min-h-11 rounded-lg border border-border px-4 text-forest" onClick={() => setRetry(value => value + 1)}>重新確認資格</button></div> : null}
    {!status ? (!error ? <p role="status">正在確認資格…</p> : null) : !status.eligible ? <p className="rounded-lg border border-border p-5">{status.qualifying_sessions >= 5 ? '正在確認你的開房資格。' : `再完成 ${5-Math.max(0,status.qualifying_sessions)} 場至少 40 分鐘的共做，就能開房。`}{Boolean(status.pending_sessions) && <span className="mt-2 block">另有出席紀錄正在確認中。</span>}</p> : <form className="grid gap-5" onSubmit={async event => {
      event.preventDefault(); if (lock.current) return;
      if (!/^\d{2}:(00|15|30|45)$/.test(startTime)) { setError('請選擇整點、15、30 或 45 分的開始時間。'); return; }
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
        const messages:Record<string,string>={HOSTING_LIMIT:'每人最多 3 場尚未結束的自建房，請等場次結束或先取消空房。',HOSTING_LOCKED:'尚未取得開房資格。',BOOKING_TIME_CONFLICT:'這 55 分鐘內與你已預約的場次重疊，請調整開始時間，或先取消原本的預約。',INVALID_START:'請選擇未來 12 週內的時間。',INVALID_TASKS:'所選待辦已變更，請重新整理。',TASKS_REQUIRED:'開房流程尚未完成更新，請聯絡管理者。房間未建立。'};
        setError(messages[(e as {message?:string}).message ?? ''] ?? '建立結果未確認。請先到已預約場次查看，再決定是否重試。');
      } finally { lock.current=false; setBusy(false); }
    }}>
      <fieldset disabled={busy} className="grid gap-5">
        <legend className="mb-3 font-bold text-forest">你已取得開房資格</legend>
        <RoomKindPicker value={kind} onChange={setKind} />
        <p className="text-sm text-muted">{kind==='hosted'?'你將擔任主持人，帶大家開場與收尾；系統會提醒流程。':'你是本場發起人，不需主持；系統會提醒分享目標、開始專注與結束。'}</p>
        <RoomTopicPicker value={title} onChange={setTitle} />
        <fieldset className="grid gap-2">
          <legend className="mb-2">開始時間</legend>
          <div className="grid grid-cols-2 gap-3">
            <input aria-label="開始日期" required type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} onClick={event => {
              const input = event.currentTarget;
              if (input.matches(':disabled') || input.readOnly) return;
              try { input.showPicker?.(); }
              catch { input.focus(); }
            }} className={`${field} cursor-pointer`}/>
            <select aria-label="開始時間" required value={startTime} onChange={e=>setStartTime(e.target.value)} className={field}>
              <option value="" disabled>選擇時間</option>
              {Array.from({length:96},(_,index)=>{ const time = `${String(Math.floor(index/4)).padStart(2,'0')}:${String(index%4*15).padStart(2,'0')}`; return <option key={time} value={time}>{time}</option>; })}
            </select>
          </div>
          <p className="text-sm text-muted">此欄位使用裝置時區：{zone}。{end ? `結束時間：${end}。` : ''}共 55 分鐘，最多 5 人，包含你。</p>
        </fieldset>
        {conflicts.length > 0 && <div role="alert" className="rounded-lg border border-coral bg-cream p-4"><p className="font-bold">這個時段與已預約場次重疊</p>{conflicts.map(booking => <p key={booking.id} className="mt-2 text-sm"><a className="text-forest underline" href={`/my-sessions#${booking.id}`}>{booking.sessions!.title} · {formatSessionRange(booking.sessions!.starts_at,booking.sessions!.ends_at,zone || 'UTC')}</a></p>)}<p className="mt-2 text-sm">請調整開始時間，或先取消原本的預約。</p></div>}
        <p className="text-sm text-muted">3 分鐘分享目標、47 分鐘專注、5 分鐘自由交流。下一步可選擇你的個人待辦。</p>
        {error ? <div role="alert" className="rounded-lg border border-coral bg-cream p-4 text-ink"><p>{error}</p>{error.includes('重疊') || error.includes('未確認') ? <a href="/my-sessions" className="mt-2 inline-block font-semibold text-forest underline">查看已預約場次 →</a> : null}</div> : null}
        <button disabled={!start || conflicts.length > 0} className="min-h-11 rounded-lg bg-coral px-5 py-3 font-bold text-ink disabled:opacity-50">{busy?'建立中…':'建立房間'}</button>
      </fieldset>
    </form>}
  </>;
}
