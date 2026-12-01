'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { browserAuth } from '@/lib/supabase/browser';
import { RoomTopicPicker, roomTopics } from './RoomTopicPicker';
import { RoomKindPicker } from './RoomKindPicker';
import { type RoomKind } from '@/lib/roomGuidance';
type Status = { eligible: boolean; qualifying_sessions: number; pending_sessions?: number };
export function CreateGuidedRoom() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [tasks, setTasks] = useState<{id:number; title:string}[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [kind, setKind] = useState<RoomKind>('quiet');
  const [title, setTitle] = useState<string>(roomTopics[0].title);
  const [start, setStart] = useState('');
  const [zone, setZone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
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
      const [result, taskResult] = await Promise.all([
        db.rpc('get_hosting_status'),
        db.from('tasks').select('id,title').eq('user_id',user.id).eq('completed',false).eq('archived',false).order('id'),
      ]);
      if (!active || token !== generation) return;
      if (result.error || taskResult.error) { setError('暫時無法載入，請重新整理後再試。'); return; }
      setStatus(result.data as Status); setTasks(taskResult.data ?? []);
    }
    void load().catch(() => { if (active) setError('連線失敗，請重新整理。'); });
    const {data:{subscription}} = browserAuth().auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') { ++generation; setStatus(null); setTasks([]); setSelected([]); setError('帳號狀態已變更，請重新整理後繼續。'); }
    });
    return () => { active=false; subscription.unsubscribe(); };
  }, []);
  const end = start && Number.isFinite(new Date(start).getTime()) ? new Date(new Date(start).getTime() + 55 * 60000).toLocaleString('zh-TW', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) : '';
  const field = 'min-h-11 w-full rounded-lg border border-border bg-cream px-3 py-2';
  return <>
    <p className="mb-5 leading-7 text-muted">參加五場、每場累計至少 40 分鐘，就能開房邀請大家一起開始。</p>
    {error ? <p role="alert" className="mb-4 text-ink">{error}</p> : null}
    {!status ? (!error ? <p role="status">正在確認資格…</p> : null) : !status.eligible ? <p className="rounded-lg border border-border p-5">目前已累積 {Math.min(5,status.qualifying_sessions)} / 5 場。{status.qualifying_sessions >= 5 ? '開房資格尚待系統開放。' : '繼續參與，你也能成為發起人。'}{Boolean(status.pending_sessions) && <span className="mt-2 block">另有出席紀錄待對帳；目前進度只計入已確認的場次。</span>}</p> : <form className="grid gap-5" onSubmit={async event => {
      event.preventDefault(); if (lock.current) return;
      const date = new Date(start);
      if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) { setError('請選擇未來的開始時間。'); return; }
      if (!selected.length) { setError('請選一件本場想完成的待辦。'); return; }
      lock.current=true; setBusy(true); setError('');
      try {
        const {error:rpcError} = await browserAuth().rpc('create_guided_session', {p_kind:kind,p_starts_at:date.toISOString(),p_title:title,p_task_ids:selected});
        if (rpcError) throw rpcError;
        router.push('/my-sessions'); router.refresh();
      } catch (e) {
        const messages:Record<string,string>={HOSTING_LOCKED:'尚未取得開房資格。',BOOKING_TIME_CONFLICT:'這個時段已有預約，請選其他時間。',INVALID_START:'請選擇未來 12 週內的時間。',INVALID_TASKS:'所選待辦已變更，請重新整理。',TASKS_REQUIRED:'請選一件待辦。'};
        setError(messages[(e as {message?:string}).message ?? ''] ?? '建立結果未確認。請先到已預約場次查看，再決定是否重試。');
      } finally { lock.current=false; setBusy(false); }
    }}>
      <fieldset disabled={busy} className="grid gap-5">
        <legend className="mb-3 font-bold text-forest">你已取得開房資格</legend>
        <RoomKindPicker value={kind} onChange={setKind} />
        <p className="text-sm text-muted">{kind==='hosted'?'你將擔任主持人，帶大家開場與收尾；系統會提醒流程。':'你是本場發起人，不需主持；系統會提醒分享目標、開始專注與結束。'}</p>
        <RoomTopicPicker value={title} onChange={setTitle} />
        <label className="grid gap-2">開始時間<input required type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} className={field}/><span className="text-sm text-muted">此欄位使用裝置時區：{zone}。{end ? `結束時間：${end}。` : ''}共 55 分鐘，最多 5 人，包含你。</span></label>
        <fieldset className="grid gap-2"><legend className="mb-2">本場想做的事</legend>{tasks.map(task=><label key={task.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-cream"><input className="mt-1 h-5 w-5 shrink-0 accent-forest" type="checkbox" checked={selected.includes(task.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,task.id]:ids.filter(id=>id!==task.id))}/><span className="min-w-0 flex-1 break-words leading-7">{task.title}</span></label>)}{!tasks.length?<a href="/tasks" className="text-forest underline">先新增一件待辦</a>:null}</fieldset>
        <p className="text-sm text-muted">3 分鐘分享目標、47 分鐘專注、5 分鐘自由交流。建立後會公開顯示，並自動替你預約。</p>
        <button disabled={!selected.length} className="min-h-11 rounded-lg bg-coral px-5 py-3 font-bold text-ink disabled:opacity-50">{busy?'建立中…':'建立並預約'}</button>
      </fieldset>
    </form>}
  </>;
}
