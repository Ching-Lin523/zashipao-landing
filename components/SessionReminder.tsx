'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { browserAuth } from '@/lib/supabase/browser';
import { useTimeZone } from './TimeZoneProvider';
import { formatSessionRange } from '@/lib/timeZone';

type Session = { id: string; title: string; starts_at: string; ends_at: string; room_kind: string; host_id: string | null };
type Entry = { user: string; session: Session };
type Choice = 'shown' | 'snoozed' | 'dismissed' | 'started';
const soundKey = 'zashipao-reminder-sound';
const key = (entry: Entry) => `zashipao-reminder:${entry.user}:${entry.session.id}:${entry.session.starts_at}`;
const memory = new Map<string, Choice>();
function read(entry: Entry): Choice | null {
  try { return localStorage.getItem(key(entry)) as Choice | null; } catch { return memory.get(key(entry)) ?? null; }
}
function write(entry: Entry, choice: Choice) {
  memory.set(key(entry), choice);
  try { localStorage.setItem(key(entry), choice); } catch { /* Private browsing fallback. */ }
}

export function SessionReminder() {
  const pathname = usePathname();
  const router = useRouter();
  const { timeZone } = useTimeZone();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [now, setNow] = useState(Date.now());
  const [active, setActive] = useState<Entry | null>(null);
  const [sound, setSound] = useState(true);
  const [audioMessage, setAudioMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const soundEnabled = useRef(true);
  const inRoom = /^\/sessions\/(room|waiting)\//.test(pathname);
  const allowed = !inRoom && (pathname === '/' || pathname === '/tasks' || pathname === '/my-sessions' || pathname === '/sessions');

  useEffect(() => {
    try { soundEnabled.current = localStorage.getItem(soundKey) !== 'off'; setSound(soundEnabled.current); } catch { /* Default enabled. */ }
    const unlock = () => {
      try { audio.current ??= new AudioContext(); void audio.current.resume().catch(() => {}); } catch { /* Visual reminder still works. */ }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); void audio.current?.close(); audio.current = null; };
  }, []);

  useEffect(() => {
    let alive = true, generation = 0;
    let authTimer: ReturnType<typeof setTimeout>;
    async function load() {
      const token = ++generation;
      try {
        const db = browserAuth();
        const { data: { user }, error } = await db.auth.getUser();
        if (!alive || token !== generation) return;
        if (error || !user) { setEntries([]); setActive(null); return; }
        const result = await db.from('bookings').select('sessions!inner(id,title,starts_at,ends_at,room_kind,host_id)').eq('user_id', user.id).gt('sessions.ends_at', new Date().toISOString());
        if (!alive || token !== generation) return;
        if (result.error) { setEntries([]); setActive(null); return; }
        const rows = result.data as unknown as { sessions: Session }[];
        setEntries(rows.map(row => ({ user: user.id, session: row.sessions })).sort((a,b) => Date.parse(a.session.starts_at)-Date.parse(b.session.starts_at)));
      } catch { if (alive && token === generation) { setEntries([]); setActive(null); } }
    }
    void load();
    const interval = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
    const refresh = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); void load(); } };
    const { data: { subscription } } = browserAuth().auth.onAuthStateChange(event => {
      if (event === 'INITIAL_SESSION') return;
      ++generation; setEntries([]); setActive(null);
      clearTimeout(authTimer); authTimer = setTimeout(() => { if (alive) void load(); }, 0);
    });
    window.addEventListener('focus', refresh);
    window.addEventListener('zashipao-bookings-updated', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; ++generation; clearInterval(interval); clearTimeout(authTimer); subscription.unsubscribe(); window.removeEventListener('focus', refresh); window.removeEventListener('zashipao-bookings-updated', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const upcoming = entries.find(entry => now >= Date.parse(entry.session.starts_at)-300000 && now < Date.parse(entry.session.ends_at));
  useEffect(() => {
    if (inRoom) {
      for (const entry of entries) if (pathname.endsWith('/'+entry.session.id)) write(entry, 'dismissed');
    }
    if (!allowed || !upcoming || document.visibilityState !== 'visible') { setActive(null); return; }
    const choice = read(upcoming), started = now >= Date.parse(upcoming.session.starts_at);
    if (choice === null || (choice === 'snoozed' && started)) {
      write(upcoming, started ? 'started' : 'shown');
      setActive(upcoming); setAudioMessage('');
      if (soundEnabled.current) {
        const ctx = audio.current;
        if (!ctx || ctx.state !== 'running') setAudioMessage('提示音未能播放，請先點擊頁面以啟用聲音。');
        else [659.25, 783.99].forEach((frequency, index) => {
          const osc = ctx.createOscillator(), gain = ctx.createGain(), time = ctx.currentTime + index * .15;
          osc.type = 'sine'; osc.frequency.value = frequency;
          gain.gain.setValueAtTime(0, time); gain.gain.linearRampToValueAtTime(.045, time+.025); gain.gain.exponentialRampToValueAtTime(.0001,time+.65);
          osc.connect(gain); gain.connect(ctx.destination); osc.start(time); osc.stop(time+.7);
          osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        });
      }
    }
  }, [now, upcoming, allowed, inRoom, pathname, entries]);

  useEffect(() => {
    if (active && (!upcoming || active.session.id !== upcoming.session.id || active.user !== upcoming.user)) setActive(null);
  }, [active, upcoming]);

  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (active && event.key === key(active)) setActive(null);
      if (event.key === soundKey) { const value = event.newValue !== 'off'; soundEnabled.current = value; setSound(value); }
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [active]);

  useEffect(() => {
    if (active && allowed && !dialog.current?.open) dialog.current?.showModal();
    if (!active || !allowed) dialog.current?.close();
  }, [active, allowed]);

  function close(snooze = false) { if (active) write(active, snooze ? 'snoozed' : 'dismissed'); setActive(null); }
  function enter(entry: Entry) { write(entry,'dismissed'); setActive(null); router.push(`/sessions/${Date.now() >= Date.parse(entry.session.starts_at) ? 'room' : 'waiting'}/${entry.session.id}`); }
  const subject = (entry: Entry) => entry.session.room_kind === 'hosted' && entry.session.host_id === entry.user ? '你主持的場次' : '你預約的場次';
  const begun = (entry: Entry) => now >= Date.parse(entry.session.starts_at);
  return <>
    {allowed && upcoming && <aside aria-label="場次提醒" className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-lg border border-forest bg-paper p-4 shadow-lg">
      <div><p className="font-bold text-forest">{subject(upcoming)}{begun(upcoming) ? '已開始' : '即將開始'}</p><p className="text-sm text-muted">{upcoming.session.title} · {formatSessionRange(upcoming.session.starts_at, upcoming.session.ends_at, timeZone)}</p></div>
      <button className="min-h-11 rounded-lg bg-forest px-4 py-2 font-bold text-white" onClick={() => enter(upcoming)}>{begun(upcoming) ? '進入房間' : '進入等候區'}</button>
    </aside>}
    <dialog ref={dialog} aria-labelledby="session-reminder-heading" onCancel={event => { event.preventDefault(); close(); }} className="w-[calc(100%-2rem)] max-w-lg rounded-lg border border-border bg-paper p-6 text-ink backdrop:bg-black/35">
      {active && <><button aria-label="關閉提醒" className="float-right size-11 rounded-lg text-2xl text-muted" onClick={() => close()}>×</button>
        <p className="font-bold text-forest">{begun(active) ? '場次已開始' : `還有 ${Math.max(1, Math.ceil((Date.parse(active.session.starts_at)-now)/60000))} 分鐘`}</p>
        <h2 id="session-reminder-heading" className="mt-3 text-2xl font-bold">{subject(active)}{begun(active) ? '已開始' : '快開始了'}</h2>
        <div className="my-5 rounded-lg bg-cream p-4"><p className="font-bold">{active.session.title}</p><p className="text-sm text-muted">{formatSessionRange(active.session.starts_at, active.session.ends_at, timeZone)}</p></div>
        <p className="text-muted">{begun(active) ? '準備好了，就進房和大家一起開始。' : '可以先進等候區，確認鏡頭和麥克風。'}</p>
        <div className="mt-6 flex flex-wrap gap-3"><button className="min-h-11 rounded-lg bg-forest px-5 py-2 font-bold text-white" onClick={() => enter(active)}>{begun(active) ? '進入房間' : '進入等候區'}</button>{!begun(active) && <button className="min-h-11 rounded-lg border border-border px-5 py-2" onClick={() => close(true)}>稍後提醒</button>}</div>
        <label className="mt-5 flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={sound} className="size-4 accent-forest" onChange={event => { const value = event.target.checked; setSound(value); soundEnabled.current = value; try { localStorage.setItem(soundKey,value ? 'on' : 'off'); } catch { /* Memory preference remains. */ } }} />提醒時播放提示音</label>
        {audioMessage && <p role="status" className="mt-2 text-xs text-muted">{audioMessage}</p>}
      </>}
    </dialog>
  </>;
}
