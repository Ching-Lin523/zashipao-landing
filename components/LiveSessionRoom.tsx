'use client';
import { RoomTaskEditor, RoomTaskTitle } from './RoomTaskEditor';
import { RoomGuidance } from './RoomGuidance';
import { roomPhase, roomTiming, roomPhaseLabels, type RoomKind } from '@/lib/roomGuidance';
import { TaskCompletionNotice } from './TaskCompletionNotice';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { formatSessionRange } from '@/lib/timeZone';
import { displaySessionTitle } from '@/lib/sessionTitle';
import { RoomPresence } from './RoomPresence';
import { Logo } from './Logo';
import { RoomWorkspace, RoomTaskProgress } from './RoomWorkspace';
import dynamic from 'next/dynamic';
const SessionVideo = dynamic(() => import('./SessionVideo').then(module => module.SessionVideo), { ssr: false });
import { SessionResult } from './SessionResult';
import { useTimeZone } from './TimeZoneProvider';
type Room = { host_fallback_reason?: string | null; guidance_version?: number; room_kind?: RoomKind; host_id?: string | null; host_name?: string | null; finished_at?: string | null; title: string; starts_at: string; ends_at: string; server_time: string; tasks: { id: number; title: string; completed: boolean }[] };
const messages: Record<string, string> = { AUTH_REQUIRED: '請先登入。', PARTICIPATION_ENDED: '你已結束本場，請重新載入查看成果。', BOOKING_REQUIRED: '你尚未預約這場活動。', SESSION_NOT_STARTED: '這場活動尚未開始，請先到等候區。', SESSION_ENDED: '場次已結束，不能再從房間修改待辦。', SESSION_CLOSED: '這場活動已停止開放。', SESSION_NOT_FOUND: '找不到這場活動。', INVALID_TASKS: '這件待辦已不在本場，請重新載入。' };
export function LiveSessionRoom({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { timeZone } = useTimeZone();
  const [room, setRoom] = useState<Room | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const lock = useRef(false);
  const [editingTasks, setEditingTasks] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    const token = ++generation.current;
    let active = true, fetching = false;
    let reference: { end: number; server: number; local: number } | null = null;
    const refresh = async () => {
      if (fetching || lock.current) return;
      fetching = true;
      try {
        const { data, error } = await browserAuth().rpc('get_session_room', { p_session_id: sessionId });
        if (!active || token !== generation.current) return;
        if (lock.current) return;
        if (error) throw error;
        const result = data as Room;
        reference = { end: Date.parse(result.ends_at), server: Date.parse(result.server_time), local: performance.now() };
        setRoom(result); setRemaining(Math.max(0, Math.ceil((reference.end - reference.server) / 1000))); setError('');
      } catch (e) { if (active) { setError(messages[(e as {message?: string}).message ?? ''] ?? '連線失敗，請重新載入房間。'); } }
      finally { fetching = false; if (active) setLoading(false); }
    };
    setLoading(true); setRoom(null); void refresh();
    const poll = window.setInterval(refresh, 15000);
    const clock = window.setInterval(() => {
      if (!reference) return;
      const seconds = Math.max(0, Math.ceil((reference.end - reference.server - (performance.now() - reference.local)) / 1000));
      setRemaining(seconds);
    }, 1000);
    let authUserId: string | null | undefined;
    const { data: { subscription } } = browserAuth().auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user.id ?? null;
      // Supabase can emit SIGNED_IN again when the same user returns to this tab.
      // Keep media mounted unless the actual account changes or signs out.
      if (event === 'INITIAL_SESSION') { authUserId = nextUserId; return; }
      if (event !== 'SIGNED_OUT' && nextUserId === authUserId) return;
      authUserId = nextUserId;
      ++generation.current; setRoom(null); setRetry(value => value + 1);
    });
    window.addEventListener('focus', refresh);
    window.addEventListener('zashipao-cloud-tasks-updated', refresh);
    return () => { active = false; ++generation.current; clearInterval(poll); clearInterval(clock); subscription.unsubscribe(); window.removeEventListener('focus', refresh); window.removeEventListener('zashipao-cloud-tasks-updated', refresh); };
  }, [sessionId, retry]);
  const phase = room ? roomPhase(room.starts_at, Date.parse(room.ends_at) - remaining * 1000, room.ends_at) : 'opening';
  const timing = room ? roomTiming(room.starts_at, room.ends_at) : null;
  const phaseEnd = timing ? phase === 'opening' ? timing.openingEnd : phase === 'focus' ? timing.sharingStart : timing.end : 0;
  const phaseRemaining = timing ? Math.max(0, Math.min(remaining, Math.ceil((phaseEnd - timing.end) / 1000 + remaining))) : remaining;
  const guidedEnded = room?.guidance_version === 1 && remaining === 0;
  useEffect(() => { if (room && remaining === 0) router.replace('/sessions'); }, [room, remaining, router, sessionId]);
  return <main className="room-page min-h-screen bg-cream px-3 py-5 sm:px-[4%] sm:py-8"><div className="room-page-inner mx-auto max-w-[1400px]">
    <Logo /><Link href="/my-sessions" className="my-6 block text-sm text-muted">← 返回已預約場次</Link>
    <section>
      {loading ? <p role="status">正在確認場次資格…</p> : null}
      {error ? <div role="alert" className="my-4 text-terracotta">{error} <button className="underline" onClick={() => setRetry(value => value + 1)}>重新載入</button></div> : null}
      {guidedEnded ? <p role="status">本場已結束，正在返回可預約場次…</p> : room && (remaining === 0 || room.finished_at) ? <div className="rounded-lg bg-paper p-6"><SessionResult sessionId={sessionId} /></div> : room ? <RoomWorkspace
        hostName={room.host_name}
        roomKind={room.guidance_version === 1 ? room.room_kind ?? 'quiet' : undefined}
        title={displaySessionTitle(room.title)}
        phase={phase}
        phaseLabel={roomPhaseLabels[phase]}
        phaseMinutes={timing?.minutes}
        quickTest={timing?.quickTest}
        hasTasks={room.tasks.length > 0}
        guidance={<RoomGuidance quickTest={timing?.quickTest} kind={room.room_kind ?? 'quiet'} phase={phase} hostName={room.host_name} hostFallback={!!room.host_fallback_reason} />}
        schedule={formatSessionRange(room.starts_at, room.ends_at, timeZone)}
        timer={`${Math.floor(phaseRemaining / 60)}:${String(phaseRemaining % 60).padStart(2,'0')}`}
        video={<><SessionVideo key={sessionId} sessionId={sessionId} hostId={room.host_id} kind={room.room_kind} phase={phase} saving={busy !== null} /><RoomPresence sessionId={sessionId} hideList /></>}
      >
        <TaskCompletionNotice />
        <RoomTaskProgress completed={room.tasks.filter(task => task.completed).length} total={room.tasks.length} />
        <RoomTaskEditor sessionId={sessionId} tasks={room.tasks} disabled={busy !== null || remaining === 0} onBusy={value => { lock.current = value; setEditingTasks(value); }} onSaved={tasks => setRoom(current => current ? { ...current, tasks } : current)} />

        <div className="grid gap-3">{room.tasks.map(task => <label key={task.id} className="flex items-start gap-3 rounded-lg border border-border bg-paper p-3">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-forest" checked={task.completed} disabled={busy !== null || editingTasks || remaining === 0} onChange={async event => {
            if (lock.current || remaining === 0) return;
            lock.current = true; setBusy(task.id); setError('');
            const completed = event.target.checked, token = generation.current;
            try {
              const { error } = await browserAuth().rpc('set_room_task_completed', { p_session_id: sessionId, p_task_id: task.id, p_completed: completed });
              if (error) throw error;
              if (generation.current === token) setRoom(current => current ? { ...current, tasks: current.tasks.map(item => item.id === task.id ? { ...item, completed } : item) } : null);
              window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
            } catch (e) { if (generation.current === token) setError(messages[(e as {message?: string}).message ?? ''] ?? '儲存結果未確認，請重新載入查看。'); }
            finally { lock.current = false; setBusy(null); }
          }}/><span className={task.completed ? 'min-w-0 break-words text-sm leading-6 text-muted line-through' : 'min-w-0 break-words text-sm leading-6'}><RoomTaskTitle task={task}/></span>{busy === task.id ? <span role="status" className="text-xs text-muted">儲存中…</span> : null}
        </label>)}</div>
        {!room.tasks.length ? <p>還沒安排待辦也沒關係，可以隨時加入，或直接做自己的事。</p> : null}
      </RoomWorkspace> : !loading ? <Link href={`/sessions/waiting/${sessionId}`} className="text-forest underline">返回等候區</Link> : null}
    </section>
  </div></main>;
}
