import type { RoomPhase } from './roomGuidance';

// PCM RMS amplitude is 0–1; 0.04 is approximately -28 dBFS. Initial threshold; calibrate with real devices before launch.
export const AUDIO_REMINDER = {
  volumeThreshold: 0.04,
  sampleMs: 100,
  continuousMs: 5000,
  windowMs: 15000,
  eventCount: 3,
  minimumEventMs: 500,
  quietGapMs: 300,
  cooldownMs: 300000,
  displayMs: 10000,
} as const;
export const HOST_MUTE_TOPIC = 'zashipao.host-mute';
export const isSharing = (phase?: RoomPhase) => phase === 'sharing' || phase === 'closing' || phase === 'ended';
export type LocalMuteState = Record<string, 'focus' | 'session'>;
export function restoreFocusMutes(state: LocalMuteState): LocalMuteState {
  return Object.fromEntries(Object.entries(state).filter(([, scope]) => scope === 'session'));
}
export function readLocalMutes(key: string): LocalMuteState {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, scope]) => scope === 'focus' || scope === 'session')) as LocalMuteState;
  } catch { return {}; }
}

// Pure rolling detector: short quiet gaps belong to one event, never count a
// sustained sound as multiple events. No samples or raw audio are persisted.
export class BackgroundSoundDetector {
  private start: number | null = null;
  private lastLoud = 0;
  private counted = false;
  private events: number[] = [];
  private previous = 0;
  reset() { this.start = null; this.events = []; this.counted = false; this.previous = 0; }
  sample(level: number, now: number): boolean {
    if (this.previous && now - this.previous > AUDIO_REMINDER.sampleMs * 5) this.reset();
    this.previous = now;
    this.events = this.events.filter(at => now - at <= AUDIO_REMINDER.windowMs);
    if (level >= AUDIO_REMINDER.volumeThreshold) {
      if (this.start === null) { this.start = now; this.counted = false; }
      this.lastLoud = now;
      if (!this.counted && now - this.start >= AUDIO_REMINDER.minimumEventMs) {
        this.counted = true; this.events.push(now);
      }
      return now - this.start >= AUDIO_REMINDER.continuousMs || this.events.length >= AUDIO_REMINDER.eventCount;
    }
    if (this.start !== null && now - this.lastLoud >= AUDIO_REMINDER.quietGapMs) {
      this.start = null; this.counted = false;
    }
    return false;
  }
}
