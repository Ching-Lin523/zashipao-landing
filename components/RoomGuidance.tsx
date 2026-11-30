'use client';
import { roomKindLabels, roomPhaseLabels, type RoomKind, type RoomPhase } from '@/lib/roomGuidance';
export function RoomGuidance({ kind, phase, hostName, hostFallback = false }: { kind: RoomKind; phase: RoomPhase; hostName?: string | null; hostFallback?: boolean }) {
  const message = phase === 'opening'
    ? (kind === 'hosted' ? '在聊天留下一個小目標。主持人會帶大家簡單開場，第三分鐘一起開始。' : '在聊天留下一個小目標。第三分鐘一起開始，各自安靜專注。')
    : phase === 'focus' ? '開始做眼前的一件事吧。麥克風保持靜音，需要說話可以用聊天。'
    : phase === 'sharing' ? '今天的共做完成了！勾選進度，可以留下聊聊，也可以直接離開。'
    : phase === 'closing' ? '最後一分鐘，準備道別。房間結束後，會帶你前往預約下一場。'
    : '本場已結束，謝謝你今天願意開始。';
  return <div className="basis-full rounded-lg border border-paper/20 bg-paper/5 px-4 py-3 text-paper">
    <p className="mb-1 text-xs text-paper/75">{roomKindLabels[kind]}{kind === 'hosted' ? ` · ♛ 主持人 ${hostName || '夥伴'}` : ' · 系統引導'}</p>
    {hostFallback ? <p className="mb-2 text-sm text-paper">本場主持人已取消參與，改為安靜房，由系統引導。</p> : null}
    <div role="status" aria-live="polite" aria-atomic="true"><p className="text-sm font-bold">{phase === 'closing' ? '◷ ' : ''}{roomPhaseLabels[phase]}</p><p className="mt-1 text-sm leading-6">{message}</p></div>
  </div>;
}
