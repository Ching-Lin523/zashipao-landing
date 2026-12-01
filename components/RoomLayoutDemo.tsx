'use client';
import { CameraDisabledIcon, MicDisabledIcon } from '@livekit/components-react';
import { BackgroundBlurIcon } from './BackgroundBlurIcon';
import { useRouter } from 'next/navigation';
import { LeaveRoomButton } from './LeaveRoomButton';
import { DemoRoomChat } from './RoomChat';
import Link from 'next/link';
import { RoomSharingDialog } from './RoomSharingDialog';
import { useEffect, useState } from 'react';
import { RoomWorkspace, RoomTaskProgress, RoomControls } from './RoomWorkspace';
import { RoomGuidance } from './RoomGuidance';
import { roomKindLabels, roomPhaseLabels, type RoomKind, type RoomPhase } from '@/lib/roomGuidance';
import { Logo } from './Logo';

export function RoomLayoutDemo() {
  const router = useRouter();
  const [kind, setKind] = useState<RoomKind>('quiet');
  const [phase, setPhase] = useState<RoomPhase>('opening');
  const timers: Record<RoomPhase,string> = {opening:'55:00',focus:'52:00',sharing:'05:00',closing:'01:00',ended:'00:00'};
  const [previewRun, setPreviewRun] = useState(0);
  useEffect(() => { if (phase === 'ended') router.replace('/sessions'); }, [phase, router]);
  const [done, setDone] = useState<number[]>([]);
  const tasks = ['補齊所得稅延期申報資料', '預約牙醫洗牙', '回覆房東確認維修時間'];
  return <main className="room-page min-h-screen bg-cream px-3 py-5 sm:px-[4%] sm:py-8">
    <div className="room-page-inner mx-auto max-w-[1400px]">
      <Logo />
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <Link href="/my-sessions">← 返回已預約場次</Link>
        <p>介面預覽 · 人物與倒數為示意，不連接影音、不儲存資料</p>
      </div>
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        <label>預覽房型 <select value={kind} onChange={e=>setKind(e.target.value as RoomKind)} className="min-h-11 rounded-lg border border-border bg-paper px-3">{Object.entries(roomKindLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>預覽階段 <select value={phase} onChange={e=>{setPhase(e.target.value as RoomPhase);setPreviewRun(n=>n+1);}} className="min-h-11 rounded-lg border border-border bg-paper px-3">{Object.entries(roomPhaseLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <RoomSharingDialog preview key={previewRun} phase={phase} sessionId={`demo-${previewRun}`} onStay={() => {}} onLeave={() => router.replace('/sessions')} />
      <RoomWorkspace hostName="芯（示意）" roomKind={kind} title="雜事房示意場次" schedule="3 分鐘開場 · 47 分鐘專注 · 5 分鐘交流" timer={timers[phase]}
        phaseLabel={roomPhaseLabels[phase]} guidance={<RoomGuidance kind={kind} phase={phase} hostName="芯（示意）" />}
        video={<>
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-bold">同場視訊</h2><span className="text-sm text-paper/70">5 人示意</span></div>
          <div className="room-tile-grid grid grid-cols-2 gap-3">
            {['你','芯','岳','婷','安'].map((name,i) => <div key={name} className={`room-demo-tile relative flex aspect-video items-center justify-center rounded-lg border bg-paper/5 ${i===0?'border-forest':'border-paper/15'}`}>
              {kind === 'hosted' && i === 1 ? <span className="absolute left-2 top-2 rounded-lg bg-ink px-2 py-1 text-xs text-paper">♛ 主持人</span> : null}
              <div className="text-center"><span className={`mx-auto flex size-10 sm:size-16 items-center justify-center rounded-full text-xl font-bold ${['bg-paper text-ink','bg-forest text-paper','bg-cream text-ink','bg-border text-ink','bg-forest text-paper'][i]}`}>{name}</span><p className="mt-3 text-sm">{name}</p><p className="mt-1 text-xs text-paper/65">鏡頭關閉 · 示意</p></div>
            </div>)}
          </div>
          <RoomControls>{[{ label: '鏡頭', icon: <CameraDisabledIcon aria-hidden="true" focusable="false" /> }, { label: '麥克風', icon: <MicDisabledIcon aria-hidden="true" focusable="false" /> }, { label: '模糊背景', icon: <BackgroundBlurIcon /> }].map(({label,icon})=><button key={label} disabled className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-cream px-5 text-sm text-muted">{icon}{label}</button>)}</RoomControls>
          <p className="mt-4 text-xs leading-6 text-paper/65">鼓勵開著鏡頭，安靜陪伴彼此；不方便露臉也能參加。實際連線時，麥克風預設靜音。</p>
          <RoomControls><LeaveRoomButton preview onLeave={() => router.push('/my-sessions')} /></RoomControls>
          <DemoRoomChat />
        </>}>
        <RoomTaskProgress completed={done.length} total={tasks.length} />
        <p className="mb-4 text-xs leading-6 text-muted">試著勾選下方待辦，查看完成進度。</p>
        <div className="grid gap-3">{tasks.map((title,id)=><label key={id} className="flex items-start gap-3 rounded-lg border border-border bg-paper p-3">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-forest" checked={done.includes(id)} onChange={()=>setDone(current=>current.includes(id)?current.filter(n=>n!==id):[...current,id])}/>
          <span className={`min-w-0 break-words text-sm leading-6 ${done.includes(id)?'text-muted line-through':''}`}>{title}</span>
        </label>)}</div>
        <p className="mt-5 text-xs leading-6 text-muted">離開後，只要場次尚未結束，都可以再加入；場次結束後可查看成果。</p>
      </RoomWorkspace>
    </div>
  </main>;
}
