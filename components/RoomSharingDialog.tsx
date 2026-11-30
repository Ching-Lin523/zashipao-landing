'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { RoomPhase } from '@/lib/roomGuidance';

export function RoomSharingDialog({ phase, sessionId, onStay, onLeave, preview = false }: {
  phase?: RoomPhase; sessionId: string; preview?: boolean; onStay: () => Promise<void> | void; onLeave: () => Promise<void> | void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(false);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (phase !== 'sharing') { dialog.current?.close(); return; }
    if (shown.current) return;
    try { if (!preview && sessionStorage.getItem(`room-sharing:${sessionId}`)) return; } catch {}
    shown.current = true;
    dialog.current?.showModal();
    // Persist the choice, not the opening, so an interrupted choice can be shown again.
  }, [phase, sessionId, preview]);
  const choose = async (leave: boolean) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await (leave ? onLeave() : onStay());
      try { if (!preview) sessionStorage.setItem(`room-sharing:${sessionId}`, 'chosen'); } catch {}
      dialog.current?.close();
    } catch { setError('操作未完成，請再試一次。'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <dialog ref={dialog} aria-labelledby="sharing-title" aria-describedby="sharing-description" onCancel={event => { event.preventDefault(); if (!lock.current) void choose(false); }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-paper p-6 text-ink shadow-xl backdrop:bg-black/50">
    <div aria-hidden="true" className="sharing-confetti pointer-events-none absolute inset-x-0 top-0 h-16 overflow-hidden">
      {Array.from({ length: 24 }, (_, i) => <span key={i} className={`sharing-confetti-piece absolute -top-3 h-2 w-1.5 rounded-sm ${['bg-coral', 'bg-forest', 'bg-border'][i % 3]}`} style={{ left: `${3 + (i * 41 % 94)}%`, '--confetti-delay': `${i % 6 * 70}ms`, '--confetti-drift': `${(i % 5 - 2) * 12}px`, '--confetti-turn': `${i % 2 ? 280 : -240}deg` } as CSSProperties} />)}
    </div>
    <h2 id="sharing-title" className="text-2xl font-bold">今天的共做告一段落了！</h2>
    <p id="sharing-description" className="mt-4 text-sm leading-7 text-muted">辛苦了，謝謝你一起專注。接下來是自由聊天時間，可以留下，也可以先離開。</p>
    <p className="mt-2 text-sm leading-6 text-muted">房間會在第 55 分鐘關閉。留下後麥克風維持靜音，想說話再自行開啟。</p>
    {error ? <p role="alert" className="mt-3 text-sm">{error}</p> : null}
    <div className="mt-6 flex flex-wrap gap-3">
      <button autoFocus disabled={busy} onClick={() => void choose(false)} className="min-h-11 rounded-lg bg-coral px-5 py-2 font-bold text-ink disabled:opacity-50">留下聊聊</button>
      <button disabled={busy} onClick={() => void choose(true)} className="min-h-11 rounded-lg border border-border px-5 py-2 disabled:opacity-50">離開房間</button>
    </div>
  </dialog>;
}
