'use client';
import { type RoomKind, type RoomPhase } from '@/lib/roomGuidance';
export function RoomGuidance({ kind, phase, hostFallback = false, quickTest = false }: { kind: RoomKind; phase: RoomPhase; hostName?: string | null; quickTest?: boolean; hostFallback?: boolean }) {
  const message = phase === 'opening'
    ? (kind === 'hosted' ? '跟著主持人，分享這場想做的事。' : '在「聊天」分享今天要做的事，寫好就可以開始。')
    : phase === 'sharing' ? '可以留下聊聊，或直接離開。'
    : phase === 'closing' ? (quickTest ? '即將結束，時間到將自動離開。' : '最後一分鐘，時間到將自動離開。')
    : '';
  if (!message && !hostFallback) return null;
  return <div className="basis-full text-sm leading-6 text-muted" role="status" aria-live="polite" aria-atomic="true">
    {hostFallback ? <p>主持人未參與，本場改為安靜房。</p> : null}
    {message ? <p>{message}</p> : null}
  </div>;
}
