'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { createAudioAnalyser, LocalAudioTrack, RoomEvent, TrackEvent, type RemoteParticipant, type DataPacket_Kind } from 'livekit-client';
import type { RoomPhase } from '@/lib/roomGuidance';
import { AUDIO_REMINDER, BackgroundSoundDetector, HOST_MUTE_TOPIC, isSharing, readLocalMutes, restoreFocusMutes, type LocalMuteState } from '@/lib/roomAudio';
import { browserAuth } from '@/lib/supabase/browser';

export function useRoomAudio(sessionId: string, phase?: RoomPhase) {
  const room = useRoomContext();
  const { localParticipant, microphoneTrack, isMicrophoneEnabled } = useLocalParticipant();
  const storageKey = `room-local-mute:${sessionId}:${localParticipant.identity}`;
  const cooldownKey = `room-audio-reminder:${sessionId}:${localParticipant.identity}`;
  const [mutes, setMutes] = useState<LocalMuteState>(() => readLocalMutes(storageKey));
  const [toast, setToast] = useState<{ message: string; duration: number; undo?: () => void } | null>(null);
  const [error, setError] = useState('');
  const [reminder, setReminder] = useState(false);
  const [muting, setMuting] = useState(false);
  const [trackVersion, setTrackVersion] = useState(0);
  const [hostBusy, setHostBusy] = useState(false);
  const cooldown = useRef(0);
  const focusHandled = useRef(false);
  const currentPhase = useRef(phase); currentPhase.current = phase;
  const alive = useRef(true);
  const hostRequest = useRef<AbortController | null>(null);
  const notify = useCallback((message: string, duration = 3000, undo?: () => void) => setToast({ message, duration, undo }), []);
  useEffect(() => {
    alive.current = true;
    try { cooldown.current = Number(sessionStorage.getItem(cooldownKey)) || 0; } catch {}
    return () => { alive.current = false; hostRequest.current?.abort(); };
  }, [cooldownKey]);
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(mutes)); } catch {}
  }, [storageKey, mutes]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.duration);
    return () => clearTimeout(timer);
  }, [toast]);
  const muteSelf = useCallback(async () => {
    await localParticipant.setMicrophoneEnabled(false);
    if (alive.current) setReminder(false);
  }, [localParticipant]);
  useEffect(() => {
    const silence = () => { void muteSelf().catch(() => { if (alive.current) setError('麥克風未能關閉，請使用麥克風按鈕重試。'); }); };
    // Never reopen a mic when recovering transport or reconnecting a publication.
    silence();
    room.on(RoomEvent.Reconnecting, silence).on(RoomEvent.SignalReconnecting, silence).on(RoomEvent.Reconnected, silence);
    return () => { room.off(RoomEvent.Reconnecting, silence).off(RoomEvent.SignalReconnecting, silence).off(RoomEvent.Reconnected, silence); };
  }, [room, muteSelf]);
  useEffect(() => {
    if (phase !== 'focus' || focusHandled.current) return;
    focusHandled.current = true;
    void muteSelf().then(() => { if (alive.current) notify('專注時間開始，已為大家關閉麥克風。'); })
      .catch(() => { if (alive.current) setError('專注時間已開始，但麥克風未能關閉，請手動關閉。'); });
  }, [phase, muteSelf, notify]);
  useEffect(() => {
    if (!isSharing(phase)) return;
    const restored = Object.values(mutes).some(scope => scope === 'focus');
    if (restored) {
      setMutes(restoreFocusMutes(mutes));
      if (phase !== 'ended') notify('自由交流時間開始，已恢復房友的聲音。');
    }
    if (phase === 'ended') {
      setMutes(current => Object.keys(current).length ? {} : current);
      try { sessionStorage.removeItem(storageKey); sessionStorage.removeItem(cooldownKey); } catch {}
    }
  }, [phase, mutes, notify, storageKey, cooldownKey]);
  const toggleLocal = (id: string, name: string) => {
    if (mutes[id]) {
      setMutes(current => { const next = { ...current }; delete next[id]; return next; });
      notify(`已恢復${name}的聲音。`);
    } else {
      setMutes(current => ({ ...current, [id]: isSharing(currentPhase.current) ? 'session' : 'focus' }));
      notify(`已暫時關閉${name}的聲音。`, 5000, () => {
        setMutes(current => { const next = { ...current }; delete next[id]; return next; }); setToast(null);
      });
    }
  };
  useEffect(() => {
    const receive = (payload: Uint8Array, sender?: RemoteParticipant, _kind?: DataPacket_Kind, topic?: string) => {
      // Server-origin packets have no participant. Ignore peer-sent lookalikes.
      if (sender || topic !== HOST_MUTE_TOPIC) return;
      try {
        const value = JSON.parse(new TextDecoder().decode(payload));
        if (value.type === 'host-muted' && value.sessionId === sessionId) {
          setReminder(false); notify('主持人已將你的麥克風關閉。');
        }
      } catch {}
    };
    room.on(RoomEvent.DataReceived, receive);
    return () => { room.off(RoomEvent.DataReceived, receive); };
  }, [room, sessionId, notify]);
  useEffect(() => {
    const track = microphoneTrack?.track;
    const restart = () => setTrackVersion(value => value + 1);
    track?.on(TrackEvent.Restarted, restart);
    track?.on(TrackEvent.Ended, restart);
    return () => { track?.off(TrackEvent.Restarted, restart); track?.off(TrackEvent.Ended, restart); };
  }, [microphoneTrack?.track]);
  useEffect(() => {
    const track = microphoneTrack?.track;
    if (phase !== 'focus' || !isMicrophoneEnabled || !microphoneTrack?.trackSid || !(track instanceof LocalAudioTrack) || track.isMuted || track.mediaStreamTrack.readyState !== 'live') {
      setReminder(false); return;
    }
    const detector = new BackgroundSoundDetector();
    let analyser: ReturnType<typeof createAudioAnalyser>;
    try { analyser = createAudioAnalyser(track, { fftSize: 512, smoothingTimeConstant: 0.2 }); }
    catch { setError('目前無法偵測麥克風音量；仍可手動開關麥克風。'); return; }
    const samples = new Float32Array(analyser.analyser.fftSize);
    const timer = setInterval(() => {
      const now = Date.now();
      if (track.isMuted || now < cooldown.current) { detector.reset(); return; }
      analyser.analyser.getFloatTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
      if (detector.sample(rms, now)) {
        cooldown.current = now + AUDIO_REMINDER.cooldownMs;
        try { sessionStorage.setItem(cooldownKey, String(cooldown.current)); } catch {}
        detector.reset(); setReminder(true);
      }
    }, AUDIO_REMINDER.sampleMs);
    return () => { clearInterval(timer); void analyser.cleanup().catch(() => {}); };
  }, [phase, isMicrophoneEnabled, microphoneTrack?.track, microphoneTrack?.trackSid, cooldownKey, trackVersion]);
  useEffect(() => {
    if (!reminder) return;
    const timer = setTimeout(() => setReminder(false), AUDIO_REMINDER.displayMs);
    return () => clearTimeout(timer);
  }, [reminder]);
  const closeMicrophone = async () => {
    if (muting) return;
    setMuting(true);
    try { await muteSelf(); }
    catch { if (alive.current) setError('麥克風未能關閉，請重試。'); }
    finally { if (alive.current) setMuting(false); }
  };
  const hostMute = async (targetId?: string) => {
    if (hostRequest.current) return false;
    const controller = new AbortController(); hostRequest.current = controller; setHostBusy(true); setError('');
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const { data: { session } } = await browserAuth().auth.getSession();
      if (!session) throw new Error();
      const response = await fetch('/api/video/mute', { method: 'POST', signal: controller.signal, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ sessionId, action: targetId ? 'one' : 'all', targetId }) });
      const data = await response.json();
      if (!response.ok) throw new Error();
      if (!alive.current) return false;
      notify(targetId ? '已關閉房友的麥克風。' : '已將所有房友靜音。');
      if (data.notificationFailed) setError('麥克風已關閉，但部分私人通知未送達。');
      return true;
    } catch { if (alive.current) setError('部分麥克風可能尚未關閉，請確認房友的麥克風狀態後重試。'); return false; }
    finally { clearTimeout(timeout); hostRequest.current = null; if (alive.current) setHostBusy(false); }
  };
  return { mutes, toggleLocal, toast, error, clearError: () => setError(''), reminder, dismissReminder: () => setReminder(false), closeMicrophone, muting, hostMute, hostBusy };
}
