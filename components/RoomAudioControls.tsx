'use client';
import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { AudioTrack, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { isSharing, type LocalMuteState } from '@/lib/roomAudio';
import type { RoomPhase } from '@/lib/roomGuidance';
import type { useRoomAudio } from './useRoomAudio';
type AudioControls = ReturnType<typeof useRoomAudio>;

export function PersonalRoomAudio({ mutes }: { mutes: LocalMuteState }) {
  const tracks = useTracks([Track.Source.Microphone, Track.Source.ScreenShareAudio, Track.Source.Unknown], { onlySubscribed: true });
  return <div hidden>{tracks.filter(ref => !ref.participant.isLocal && ref.publication.kind === Track.Kind.Audio).map(ref =>
    <AudioTrack key={`${ref.participant.identity}:${ref.publication.trackSid}`} trackRef={ref} muted={!!mutes[ref.participant.identity]} />
  )}</div>;
}
export function VolumeOffIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5ZM16 9l5 6M21 9l-5 6" /></svg>;
}
export function ParticipantAudioMenu({ name, identity, micEnabled, canHost, phase, audio, safety }: {
  name: string; identity: string; micEnabled: boolean; canHost: boolean; phase?: RoomPhase; audio: AudioControls; safety?: { hiddenVideo: boolean; hiddenAudio: boolean; toggleVideo: () => void; restore: () => void; report: () => void };
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const panel = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const muted = !!audio.mutes[identity] || !!safety?.hiddenAudio;
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const outside = (event: PointerEvent) => { if (!wrapper.current?.contains(event.target as Node) && !panel.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div ref={wrapper} className="absolute right-2 top-2 z-10 flex items-center gap-1" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !panel.current?.contains(event.relatedTarget)) setOpen(false); }}>
    {muted && <span tabIndex={0} title={`你已暫時關閉${name}的聲音`} aria-label={`你已暫時關閉${name}的聲音`} className="rounded-md bg-paper p-2 text-forest"><VolumeOffIcon /></span>}
    <button ref={trigger} type="button" aria-label={`${name}的房友選項`} aria-expanded={open} aria-controls={id} className="flex size-11 items-center justify-center rounded-lg bg-ink/80 text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper" onClick={() => { const rect = trigger.current!.getBoundingClientRect(); setPosition({ top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 280)), left: Math.max(12, Math.min(rect.right - 260, window.innerWidth - 272)) }); setOpen(value => !value); }}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></button>
    {open && createPortal(<div ref={panel} id={id} style={position} className="fixed z-50 max-h-[calc(100dvh-2rem)] overflow-y-auto w-[min(260px,calc(100vw-3rem))] rounded-lg border border-border bg-paper p-2 text-left text-ink shadow-lg">
      <button type="button" className="w-full rounded-md p-3 text-left text-sm hover:bg-cream focus-visible:outline-forest" onClick={() => { if(safety?.hiddenAudio)safety.restore();else audio.toggleLocal(identity, name); setOpen(false); trigger.current?.focus(); }}>
        <span className="block font-bold">{muted ? `恢復${name}的聲音` : `${isSharing(phase) ? '關閉' : '暫時關閉'}${name}的聲音`}</span>
        <span className="mt-1 block text-xs leading-6 text-muted">{muted ? '重新接收對方的聲音。' : isSharing(phase) ? '只有你聽不到，本場結束後自動恢復。' : '只有你聽不到，專注結束後自動恢復。'}</span>
      </button>
      {safety && <div className="border-t border-border pt-1">
        <button className="min-h-11 w-full rounded-md p-3 text-left text-sm hover:bg-cream" onClick={()=>{safety.toggleVideo();setOpen(false);trigger.current?.focus();}}>{safety.hiddenVideo?'恢復對方的畫面':'隱藏對方的畫面'}</button>
        {(safety.hiddenAudio || safety.hiddenVideo) && <button className="min-h-11 w-full rounded-md p-3 text-left text-sm hover:bg-cream" onClick={()=>{safety.restore();setOpen(false);trigger.current?.focus();}}>恢復對方畫面與聲音</button>}
        <button className="min-h-11 w-full rounded-md p-3 text-left text-sm text-terracotta hover:bg-cream" onClick={()=>{setOpen(false);trigger.current?.focus();safety.report();}}>檢舉房友</button>
      </div>}
      {canHost && <div className="mt-1 border-t border-border pt-1"><button type="button" disabled={!micEnabled || audio.hostBusy} className="w-full rounded-md p-3 text-left text-sm hover:bg-cream focus-visible:outline-forest disabled:opacity-50" onClick={() => { void audio.hostMute(identity); setOpen(false); trigger.current?.focus(); }}><span className="block font-bold">關閉{name}的麥克風</span><span className="mt-1 block text-xs leading-6 text-muted">所有房友都會聽不到{name}的聲音。</span></button></div>}
    </div>, document.body)}
  </div>;
}
export function HostMuteAll({ audio }: { audio: AudioControls }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  return <>
    <button ref={trigger} type="button" disabled={audio.hostBusy} onClick={() => dialog.current?.showModal()} className="min-h-11 rounded-lg border border-border bg-paper px-3 text-sm text-ink focus-visible:outline-forest">全員靜音</button>
    <dialog ref={dialog} aria-labelledby={id} onClose={() => trigger.current?.focus()} onCancel={event => { if (audio.hostBusy) event.preventDefault(); }} onClick={event => { if (event.target === event.currentTarget && !audio.hostBusy) dialog.current?.close(); }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-paper p-6 text-ink shadow-lg backdrop:bg-black/40">
      <h2 id={id} className="text-xl font-bold">將所有房友靜音？</h2>
      <p className="mt-3 text-sm leading-7 text-muted">其他房友的麥克風將會關閉，<br/>他們仍可自行重新開啟。</p>
      {audio.error && <p role="alert" className="mt-3 text-sm text-muted">{audio.error}</p>}
      <div className="mt-5 flex justify-end gap-3"><button autoFocus disabled={audio.hostBusy} className="min-h-11 rounded-lg border border-border px-4" onClick={() => dialog.current?.close()}>取消</button><button disabled={audio.hostBusy} className="min-h-11 rounded-lg bg-coral px-4 font-bold text-ink" onClick={async () => { if (await audio.hostMute()) dialog.current?.close(); }}>{audio.hostBusy ? '處理中…' : '全員靜音'}</button></div>
    </dialog>
  </>;
}
export function RoomAudioNotices({ audio }: { audio: AudioControls }) {
  // In-flow notice area expands rather than covering video controls, chat or tasks.
  return <div className="space-y-2 text-ink">
    {audio.toast && <div role="status" className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-paper px-4 py-3 text-sm"><span>{audio.toast.message}</span>{audio.toast.undo && <button className="min-h-11 font-bold text-forest underline" onClick={audio.toast.undo}>復原</button>}</div>}
    {audio.error && <div role="alert" className="mb-3 flex items-center gap-3 rounded-lg border border-border bg-paper p-3 text-sm"><span>{audio.error}</span><button aria-label="關閉音訊錯誤提示" className="ml-auto size-11 shrink-0 text-forest" onClick={audio.clearError}>×</button></div>}
    {audio.reminder && <aside aria-label="麥克風提醒" className="mb-3 rounded-lg border border-border bg-paper p-4 shadow-sm"><div role="status"><h3 className="font-bold">麥克風還開著喔</h3><p className="mt-1 text-sm leading-7 text-muted">房友可能聽得到你的背景聲音。</p></div><div className="mt-3 flex flex-wrap gap-3"><button disabled={audio.muting} onClick={() => void audio.closeMicrophone()} className="min-h-11 rounded-lg bg-coral px-4 text-sm font-bold">關閉麥克風</button><button onClick={audio.dismissReminder} className="min-h-11 rounded-lg border border-border px-4 text-sm">保持開啟</button></div></aside>}
  </div>;
}
