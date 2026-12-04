export type RoomKind = 'quiet' | 'hosted';
export type RoomPhase = 'opening' | 'focus' | 'sharing' | 'closing' | 'ended';
// Rooms under 15 minutes use an accelerated 3:47:5 test schedule.
export function roomTiming(startsAt: string, endsAt: string) {
  const start = Date.parse(startsAt), end = Date.parse(endsAt);
  const total = Math.max(0, (end - start) / 1000);
  const quickTest = total < 900;
  const sharing = quickTest ? total * 5 / 55 : 300;
  const opening = quickTest ? total * 3 / 55 : 180;
  // Keep a sharing phase even for extremely short test rooms.
  const closingSeconds = quickTest ? Math.min(10, sharing / 2) : 60;
  return { start, end, quickTest, closingSeconds, openingEnd: start + opening * 1000, sharingStart: end - sharing * 1000,
    minutes: [opening / 60, (total - opening - sharing) / 60, sharing / 60] };
}
export function roomPhase(startsAt: string, now: number, endsAt = new Date(Date.parse(startsAt) + 3300000).toISOString()): RoomPhase {
  const t = roomTiming(startsAt, endsAt);
  if (now >= t.end) return 'ended';
  if (now < t.openingEnd) return 'opening';
  if (now < t.sharingStart) return 'focus';
  if (now < t.end - t.closingSeconds * 1000) return 'sharing';
  return 'closing';
}
export const roomKindLabels: Record<RoomKind, string> = { quiet: '安靜房', hosted: '主持房' };
export const roomPhaseLabels: Record<RoomPhase, string> = {
  opening: '分享目標', focus: '各自專注', sharing: '自由交流', closing: '即將結束', ended: '本場結束',
};
