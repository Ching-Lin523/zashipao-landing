'use client';
import { ReportDialog } from './moderation/ReportDialog';
import { useSafetyHidden } from './moderation/useSafetyHidden';
import { leaveCreatedSession } from '@/lib/leaveCreatedSession';
import { RoomSharingDialog } from './RoomSharingDialog';
import { useRoomAudio } from './useRoomAudio';
import { HostMuteAll, ParticipantAudioMenu, PersonalRoomAudio, RoomAudioNotices } from './RoomAudioControls';
import type { RoomKind, RoomPhase } from '@/lib/roomGuidance';
import { useRouter } from 'next/navigation';
import { LeaveRoomButton } from './LeaveRoomButton';
import { BackgroundBlurControl } from './BackgroundBlurControl';
import { RoomControls } from './RoomWorkspace';
import { RoomChat } from './RoomChat';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveKitRoom, ParticipantTile, TrackToggle, StartAudio, useTracks, useConnectionState, useLocalParticipant } from '@livekit/components-react';
import { Room, Track, LocalVideoTrack } from 'livekit-client';
import '@livekit/components-styles';
import type { VideoCaptureOptions } from 'livekit-client';
import { videoRequest } from '@/lib/videoRequest';

function VideoTiles({ hostId, kind, sessionId, phase, onLeave }: { onLeave: () => Promise<void>; hostId?: string | null; kind?: RoomKind; sessionId: string; phase?: RoomPhase }) {
  const audio = useRoomAudio(sessionId, phase);
  const { localParticipant } = useLocalParticipant();
  const safety = useSafetyHidden(sessionId, localParticipant.identity, phase === 'ended');
  const [reportTarget,setReportTarget] = useState<{id:string;name:string}|null>(null);
  const canHost = kind === 'hosted' && hostId === localParticipant.identity;
  const { cameraTrack } = useLocalParticipant();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);
  const state = useConnectionState();
  const hostPresent = !!hostId && tracks.some(track => track.participant.identity === hostId);
  return <>
    <RoomAudioNotices audio={audio} />
    {safety.storageError && <p role="status" className="mb-3 text-sm">瀏覽器無法儲存隱藏設定；重新整理後請再次確認。</p>}
    {reportTarget && <ReportDialog sessionId={sessionId} target={reportTarget} onClose={()=>setReportTarget(null)} onHide={()=>safety.change(reportTarget.id,{video:true,audio:true})} onLeave={onLeave}/>}

    <p role="status" className="mb-3 text-sm">{state === 'connected' ? `${tracks.length} 人在線` : state === 'reconnecting' ? '影音重新連線中…' : '影音連線中…'}</p>
    {hostId && state === 'connected' && !hostPresent ? <p role="status" className="mb-3 rounded-lg border border-paper/20 p-3 text-sm text-paper">主持人暫未連線，系統仍會引導流程，你可以照常共做。</p> : null}
    <div data-participant-count={tracks.length} className={`room-tile-grid grid gap-3 ${tracks.length <= 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>{tracks.map(track => <div key={track.participant.identity} className="relative min-w-0">{!track.participant.isLocal && (!safety.ready || safety.peers[track.participant.identity]?.video) ? <div className="flex aspect-video h-full flex-col items-center justify-center rounded-lg border border-paper/15 bg-ink p-3 text-paper"><span className="text-sm">已隱藏{track.participant.name || '房友'}的畫面</span><button className="mt-2 min-h-11 text-sm underline" onClick={()=>safety.change(track.participant.identity,{video:false,audio:!!safety.peers[track.participant.identity]?.audio})}>恢復畫面</button></div> : <ParticipantTile trackRef={track} className="h-full w-full aspect-video overflow-hidden rounded-lg border border-paper/15" />}{hostId === track.participant.identity ? <span className="absolute left-2 top-2 rounded-lg bg-ink px-2 py-1 text-xs text-paper" aria-label="主持人">主持人</span> : null}{!track.participant.isLocal && <ParticipantAudioMenu name={track.participant.name || "房友"} identity={track.participant.identity} micEnabled={track.participant.isMicrophoneEnabled} canHost={canHost} phase={phase} audio={audio} safety={{hiddenVideo:!!safety.peers[track.participant.identity]?.video,hiddenAudio:!!safety.peers[track.participant.identity]?.audio,toggleVideo:()=>safety.change(track.participant.identity,{video:!safety.peers[track.participant.identity]?.video,audio:!!safety.peers[track.participant.identity]?.audio}),restore:()=>safety.change(track.participant.identity,{video:false,audio:false}),report:()=>setReportTarget({id:track.participant.identity,name:track.participant.name||'房友'})}} />}</div>)}</div>
    <RoomControls><TrackToggle source={Track.Source.Camera} showIcon>鏡頭</TrackToggle><TrackToggle source={Track.Source.Microphone} showIcon>麥克風</TrackToggle><StartAudio label="開啟播放聲音" /><BackgroundBlurControl track={cameraTrack?.track instanceof LocalVideoTrack ? cameraTrack.track : undefined} />{canHost && <HostMuteAll audio={audio} />}</RoomControls>
    {safety.ready && <PersonalRoomAudio mutes={{...audio.mutes,...Object.fromEntries(Object.entries(safety.peers).filter(([,v])=>v.audio).map(([id])=>[id,'session' as const]))}} />}
  </>;
}
export function SessionVideo({ sessionId, saving = false, hostId, kind, phase }: { sessionId: string; saving?: boolean; hostId?: string | null; kind?: RoomKind; phase?: RoomPhase }) {
  const router = useRouter();
  const [credentials, setCredentials] = useState<{ token: string; serverUrl: string } | null>(null);
  const [capture, setCapture] = useState<boolean | VideoCaptureOptions>(false);
  const [preference, setPreference] = useState<{ enabled: boolean; blur: boolean } | null>(null);
  useEffect(() => {
    let initial = { enabled: false, blur: false };
    try {
      const saved = sessionStorage.getItem(`room-camera:${sessionId}`);
      if (saved) {
        const value = JSON.parse(saved);
        if (typeof value.enabled === 'boolean' && Date.now() - value.at >= 0 && Date.now() - value.at < 300000) {
          initial = { enabled: value.enabled, blur: value.blur === true };
        }
      }
    } catch { /* Connect without publishing media when settings are unavailable. */ }
    setPreference(initial);
  }, [sessionId]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const request = useRef<AbortController | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    const leave = () => { request.current?.abort(); void room.disconnect(true); setCredentials(null); };
    window.addEventListener('pagehide', leave);
    return () => { active.current = false; request.current?.abort(); void room.disconnect(true); window.removeEventListener('pagehide', leave); };
  }, [room]);
  useEffect(() => {
    if (!credentials) return;
    let stopped = false, checking = false;
    const controller = new AbortController();
    const check = async () => {
      if (checking) return; checking = true;
      try {
        await videoRequest(sessionId, 'check', controller.signal);
      }
      catch { if (!stopped) { void room.disconnect(true); setCredentials(null); setError('無法確認場次資格，影音已中斷。請重新連線。'); } }
      finally { checking = false; }
    };
    const firstCheck = window.setTimeout(check, 5000);
    const timer = window.setInterval(check, 15000);
    window.addEventListener('focus', check);
    return () => { stopped = true; controller.abort(); clearTimeout(firstCheck); clearInterval(timer); window.removeEventListener('focus', check); };
  }, [credentials, room, sessionId]);
  const connect = useCallback(async () => {
      if (request.current || !preference) return;
      const controller = new AbortController(); request.current = controller; setPending(true); setError('');
      try {
        let options: boolean | VideoCaptureOptions = preference.enabled;
        if (preference.enabled && preference.blur) {
          const { BackgroundProcessor, supportsBackgroundProcessors } = await import('@livekit/track-processors');
          if (!supportsBackgroundProcessors()) { options = false; setError('此瀏覽器不支援背景模糊，已先關閉鏡頭。可用下方鏡頭按鈕自行開啟。'); }
          else options = { processor: BackgroundProcessor({ mode: 'background-blur', blurRadius: 12 }) };
        }
        const data = await videoRequest(sessionId, 'join', controller.signal);
        if (active.current && !controller.signal.aborted) { setCapture(options); setCredentials(data); try { sessionStorage.removeItem(`room-camera:${sessionId}`); } catch {} }
      } catch (e) {
        if (active.current && !controller.signal.aborted) setError((e as Error).message === 'VIDEO_NOT_CONFIGURED' ? '視訊服務尚未設定。' : '目前無法連線，請確認已登入、場次進行中，且尚未提前結束。');
      } finally { request.current = null; if (active.current) setPending(false); }

  }, [preference, sessionId]);
  useEffect(() => {
    if (!preference) return;
    // Defer until mount settles, so Strict Mode cannot start duplicate joins.
    const timer = window.setTimeout(() => { void connect(); }, 0);
    return () => clearTimeout(timer);
  }, [connect, preference]);
  return <section className="room-video min-w-0 text-paper" aria-label="同場視訊">
    <h2 className="sr-only">同場視訊</h2>
    {error ? <p role="alert" className="mb-3 rounded-lg border border-coral p-3 text-sm text-paper">{error}</p> : null}
    {credentials ? <div data-lk-theme="default" className="room-connection rounded-lg"><LiveKitRoom room={room} token={credentials.token} serverUrl={credentials.serverUrl} connect audio={false} video={capture}
      onDisconnected={() => { if (active.current) { setCredentials(null); setError('連線已中斷，請按「重新連線」回到房間。'); } }}
      onError={() => setError('影音連線發生問題，請檢查網路後重新連線。')}
      onMediaDeviceFailure={() => setError('無法使用鏡頭或麥克風，請確認瀏覽器權限與裝置。仍可觀看其他人。')}>
      <VideoTiles hostId={hostId} kind={kind} sessionId={sessionId} phase={phase} onLeave={async()=>{if(!await leaveCreatedSession(sessionId))return;active.current=false;request.current?.abort();await room.disconnect(true);setCredentials(null);router.push('/sessions');}} />
      <RoomChat sessionId={sessionId} />

    </LiveKitRoom></div> : <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-paper/25 bg-paper/5 p-6 text-center">
      <p role="status" className="mb-3 font-bold">{pending ? '正在連線…' : '影音尚未連線'}</p>
      <p className="mb-4 text-sm text-paper/70">連線後即可直接調整鏡頭、麥克風與模糊背景。</p>
      {preference && !pending && <button className="min-h-11 rounded-lg bg-forest px-5 text-sm font-bold" onClick={() => void connect()}>重新連線</button>}
    </div>}

    <RoomSharingDialog phase={phase} sessionId={sessionId} onStay={async () => { await room.localParticipant.setMicrophoneEnabled(false); }} onLeave={async () => {
      if (!await leaveCreatedSession(sessionId)) return;
      active.current = false; request.current?.abort(); await room.disconnect(true); setCredentials(null); router.replace('/sessions');
    }} />
    <RoomControls><LeaveRoomButton disabled={saving || pending} onLeave={async () => { if (!await leaveCreatedSession(sessionId)) return; active.current = false; request.current?.abort(); await room.disconnect(true); setCredentials(null); router.push('/sessions'); }} /></RoomControls>
  </section>;
}
