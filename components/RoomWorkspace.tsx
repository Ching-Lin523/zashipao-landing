'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { roomKindLabels, type RoomKind, type RoomPhase } from '@/lib/roomGuidance';
import { createPortal } from 'react-dom';
const ControlsDock = createContext<HTMLDivElement | null>(null);
export function RoomControls({ children }: { children: ReactNode }) {
  const target = useContext(ControlsDock);
  return target ? createPortal(children, target) : null;
}
const ChatDock = createContext<{ target: HTMLDivElement | null; active: boolean; setCount: (n: number) => void } | null>(null);
export function useChatDock() { return useContext(ChatDock); }
export function RoomChatDock({ children }: { children: ReactNode }) {
  const dock = useChatDock();
  return dock ? (dock.target ? createPortal(children, dock.target) : null) : children;
}


export function RoomWorkspace({ title, timer, video, children, guidance, phaseLabel, roomKind, hostName, phase, phaseMinutes = [3, 47, 5], quickTest = false }: {
  title: string; schedule: string; timer: string; video: ReactNode; children: ReactNode; guidance?: ReactNode; phaseLabel?: string; roomKind?: RoomKind; hostName?: string | null; phase?: RoomPhase; phaseMinutes?: number[]; quickTest?: boolean;
}) {
  const [controls, setControls] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!controls) return;
    const observer = new ResizeObserver(() => {
      controls.closest<HTMLElement>('.room-workspace')?.style.setProperty('--room-controls-height', `${controls.offsetHeight}px`);
    });
    observer.observe(controls);
    return () => observer.disconnect();
  }, [controls]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<'tasks' | 'chat'>('tasks');
  const [count, setCount] = useState(0);
  const [seen, setSeen] = useState(0);
  const unread = tab === 'chat' ? 0 : Math.max(0, count - seen);
  return <ControlsDock.Provider value={controls}><ChatDock.Provider value={{ target, active: tab === 'chat', setCount }}><section className="room-workspace overflow-hidden rounded-lg border border-border bg-paper shadow-xl">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-paper px-5 py-5 text-ink sm:px-6">
      <div className="min-w-0">
        <p className="mb-2 break-words text-lg font-bold leading-7 text-forest">
          {roomKind ? <>{roomKind === 'hosted' && <span aria-hidden="true">♛ </span>}{roomKindLabels[roomKind]}{roomKind === 'hosted' && <span className="font-normal"> · {hostName?.trim() || '夥伴'}帶領</span>}</> : '安靜房'}
        </p>
        <h1 className="break-words text-xl font-black sm:text-2xl">{title}</h1>
        {quickTest && <span className="mt-2 inline-block rounded-full bg-forest-lt px-2 py-1 text-xs font-bold text-forest">快速測試</span>}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span className="flex items-center gap-2 text-xs text-forest"><span className="size-2 rounded-full bg-current" />{phaseLabel ?? '專注時間'}</span>
        <div className="rounded-lg border border-border bg-cream px-4 py-2 text-center">
          <p className="text-[10px] text-muted">{phase ? phase === 'opening' ? '開場剩餘' : phase === 'focus' ? '專注剩餘' : '交流剩餘' : '本場剩餘'}</p>
          <p role="timer" aria-label={phase ? '目前階段剩餘時間' : '本場剩餘時間'} className="font-mono text-2xl font-bold tabular-nums">{timer}</p>
        </div>
      </div>
      {phase && <div className="basis-full">
        <div aria-hidden="true" className="mb-2 flex h-1.5 gap-1 overflow-hidden rounded-full">
          {(['opening', 'focus', 'sharing'] as const).map((step, index) => <span key={step} style={{ flex: phaseMinutes[index] }} className={(phase === 'closing' ? 'sharing' : phase) === step ? 'bg-forest' : 'bg-border'} />)}
        </div>
        <ol aria-label="場次流程" className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs">
          {(['opening', 'focus', 'sharing'] as const).map((step, index) => {
            const current = phase === 'closing' ? 'sharing' : phase;
            return <li key={step} aria-current={current === step ? 'step' : undefined} className={current === step ? 'font-bold text-forest' : 'text-muted'}>{`${['開場', '專注', '自由交流'][index]} ${phaseMinutes[index] < 1 ? `${Math.round(phaseMinutes[index] * 60)} 秒` : `${Number(phaseMinutes[index].toFixed(1))} 分`}`}</li>;
          })}
        </ol>
      </div>}
      {guidance}
    </header>
    <div className="room-workspace-body grid min-h-0 flex-1 items-stretch lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="room-video-column min-h-0 min-w-0 bg-ink p-4 text-paper sm:p-6">{video}</div>
      <aside data-mobile-open={mobileOpen} aria-label="房間工具" className="room-tools flex min-h-0 min-w-0 flex-col border-t border-paper/10 bg-paper text-ink lg:border-l lg:border-t-0">
        <div className="flex shrink-0 border-b border-black/10 p-2" role="tablist" aria-label="房間工具">
          {(['tasks', 'chat'] as const).map(value => <button key={value} id={`room-tab-${value}`} role="tab" aria-selected={tab === value} aria-controls={`room-panel-${value}`} className={`min-h-11 flex-1 rounded-full px-3 text-sm font-bold ${tab === value ? 'bg-forest text-paper' : 'text-forest'}`} onClick={() => { setSeen(count); setTab(value); setMobileOpen(true); }}>{value === 'tasks' ? '待辦' : `聊天${unread ? ` · ${unread}` : ''}`}</button>)}
        </div>
        <button type="button" className="room-tools-close min-h-11 px-4 text-right text-sm text-forest lg:hidden" onClick={() => setMobileOpen(false)}>收合面板 ↓</button>
        <div id="room-panel-tasks" role="tabpanel" aria-labelledby="room-tab-tasks" hidden={tab !== 'tasks'} className="min-h-0 flex-1 overflow-y-auto p-5"><p className="mb-4 text-xs text-muted">待辦只有你看得到</p>{children}</div>
        <div id="room-panel-chat" role="tabpanel" aria-labelledby="room-tab-chat" hidden={tab !== 'chat'} className="room-chat-slot min-h-0 flex-1 bg-paper" ref={setTarget}>
          <p className="chat-empty p-5 text-sm text-muted">聊天連線中…</p>
        </div>
      </aside>
    </div>
    <div ref={setControls} className="room-controls-bar flex flex-wrap items-center gap-2 border-t border-border bg-paper p-3 text-ink" aria-label="影音控制" />
  </section></ChatDock.Provider></ControlsDock.Provider>;
}

export function RoomTaskProgress({ completed, total }: { completed: number; total: number }) {
  return <div className="mb-4 flex items-center justify-between gap-3">
    <h2 className="text-sm font-bold text-forest">本場待辦</h2>
    <p className="text-xs text-muted">已完成 {completed}／{total}</p>
  </div>;
}
