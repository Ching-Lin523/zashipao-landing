export type RoomKind = 'quiet' | 'hosted';
export type RoomPhase = 'opening' | 'focus' | 'sharing' | 'closing' | 'ended';
// Version 1: 3 minutes opening + 47 minutes focus + 5 minutes optional conversation.
export function roomPhase(startsAt: string, now: number): RoomPhase {
  const elapsed = (now - Date.parse(startsAt)) / 1000;
  if (elapsed < 180) return 'opening';
  if (elapsed < 3000) return 'focus';
  if (elapsed < 3240) return 'sharing';
  if (elapsed < 3300) return 'closing';
  return 'ended';
}
export const roomKindLabels: Record<RoomKind, string> = { quiet: '自主共做', hosted: '有人帶領' };
export const roomPhaseLabels: Record<RoomPhase, string> = {
  opening: '分享目標', focus: '各自專注', sharing: '自由交流', closing: '即將結束', ended: '本場結束',
};
