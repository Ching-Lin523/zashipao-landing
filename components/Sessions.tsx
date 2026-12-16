'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SessionBookingStatus, SessionBookingAction, useSessionBookingStatus } from './SessionBookingStatus';
import { SessionAvailability } from './SessionAvailability';
import { ButtonLink } from './ButtonLink';
import type { HomeSession } from './HomeSessionCard';
import { formatSessionDate, formatSessionTime } from '@/lib/timeZone';
import { landingTimeZoneLabel } from '@/lib/landingSessionDisplay';
import { landingTopic, landingTopics } from '@/lib/landingTopics';
import { useTimeZone } from './TimeZoneProvider';

export function Sessions({ sessions, loadError = false, topic }: { sessions: HomeSession[]; loadError?: boolean; topic?: string }) {
  return <SessionBookingStatus><SessionList sessions={sessions} loadError={loadError} topic={topic}/></SessionBookingStatus>;
}
function SessionList({ sessions, loadError, topic }: { sessions: HomeSession[]; loadError: boolean; topic?: string }) {
  const { timeZone, isManual, ready, loading: zoneLoading } = useTimeZone();
  const { counts, sessions: bookedSessions } = useSessionBookingStatus();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { const update=()=>setNow(Date.now()); update(); const timer=setInterval(update,15000); window.addEventListener('focus',update); return ()=>{clearInterval(timer);window.removeEventListener('focus',update);}; }, []);
  const chosenTopic = landingTopics.find(item=>item.id===topic);
  const getId = (session: HomeSession) => new URL(session.bookingHref, 'http://localhost').searchParams.get('session') ?? '';
  const all = new Map(sessions.map(session=>[getId(session),session]));
  for (const session of bookedSessions ?? []) if (!all.has(session.id)) all.set(session.id, { title: session.title, roomKind: session.room_kind, startsAt: session.starts_at, endsAt: session.ends_at, capacity: session.capacity, bookedCount: session.booked_count, bookingHref: `/sessions/book?session=${session.id}` });
  const visible = [...all.values()].filter(session => (now === null || Date.parse(session.endsAt)>now) && (!chosenTopic || landingTopic(session.title)?.id === chosenTopic.id)).sort((a,b)=>{ const joinable=(s:HomeSession)=>{const count=counts?.[getId(s)]??s.bookedCount??0;return now!==null && Date.parse(s.startsAt)<=now && Date.parse(s.endsAt)>now && count>=0 && count<(s.capacity??5);}; return Number(joinable(b))-Number(joinable(a)) || Date.parse(a.startsAt)-Date.parse(b.startsAt);}).slice(0,4);
  return <section id="sessions" className="scroll-mt-24 border-t border-border bg-paper px-[6%] py-16"><div className="mx-auto max-w-6xl">
    <div className="mb-9 flex flex-wrap items-end justify-between gap-6"><div><p className="mb-5 text-sm font-bold text-forest">近期場次</p><h2 className="landing-heading">什麼時候有空？</h2><p className="mt-5 text-base leading-[1.85] text-muted">可以提前預約，臨時想加入也歡迎。</p></div><ButtonLink href="/sessions" variant="outline" className="min-h-11 border-border-d bg-paper px-5 py-3">查看所有場次 ↗</ButtonLink></div>
    <div aria-label="房型說明" className="mb-6 grid gap-3 text-base leading-[1.85] text-muted md:grid-cols-2 md:gap-8">
      <p><strong className="font-bold text-forest">安靜房</strong>｜用文字打聲招呼，跟著時間提示，各自做事。</p>
      <p><strong className="font-bold text-forest">主持房</strong>｜有人帶大家開場和收尾，中間一樣各自專心。</p>
    </div>
    <nav aria-label="首頁場次分類" className="mb-5 flex flex-wrap gap-x-6 gap-y-2">{[{id:'',title:'全部'},...landingTopics].map(item=><Link key={item.id} href={item.id?`/?topic=${item.id}#sessions`:'/#sessions'} aria-current={(chosenTopic?.id??'')===item.id?'page':undefined} className={`inline-flex min-h-11 items-center border-b-2 text-base ${((chosenTopic?.id??'')===item.id)?'border-forest font-bold text-forest':'border-transparent text-muted hover:border-border'}`}>{item.title}</Link>)}</nav>
    <p className="mb-4 min-h-5 text-sm text-muted">{ready && !zoneLoading ? landingTimeZoneLabel(timeZone, isManual) : "正在確認顯示時區…"}</p>
    <div className="border-t-2 border-ink" aria-live="polite">
      {loadError ? <div role="alert" className="py-7 text-muted"><p>場次暫時無法載入，請稍後重新整理。</p><a href={chosenTopic?`/?topic=${chosenTopic.id}#sessions`:'/#sessions'} className="mt-3 inline-flex min-h-11 items-center font-bold text-forest underline">重新載入</a></div> : visible.length===0 ? <div className="border-b border-ink/25 py-7"><p className="text-muted">{chosenTopic?'這間房最近還沒有新場次。':'下一場還在安排中。'}</p><Link href={chosenTopic?'/#sessions':'/sessions'} className="mt-3 inline-flex min-h-11 items-center font-bold text-forest underline">{chosenTopic?'看看其他場次 ↗':'查看所有場次 ↗'}</Link></div> : visible.map(session=>{
        const id=getId(session),count=counts?.[id]??session.bookedCount??0,capacity=session.capacity??5;
        const day=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
        const crossDay=day(session.startsAt)!==day(session.endsAt);
        const normalized=landingTopic(session.title);
        const live = now !== null && Date.parse(session.startsAt) <= now && Date.parse(session.endsAt) > now && count >= 0 && count < capacity;
        return <article key={id} className="grid items-center gap-5 border-b border-ink/25 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_115px_200px]">
          <div className="min-w-0">{live && <p className="mb-2 text-sm font-bold text-forest">進行中 · 剩餘 {Math.ceil((Date.parse(session.endsAt)-now!)/60000)} 分鐘</p>}<p className="font-bold">{formatSessionDate(session.startsAt,timeZone)}</p><p className="mt-2 text-base leading-7 text-muted">{formatSessionTime(session.startsAt,timeZone)}–{crossDay?`${formatSessionDate(session.endsAt,timeZone)} `:''}{formatSessionTime(session.endsAt,timeZone)}</p></div>
          <div className="flex min-w-0 flex-wrap items-center gap-2"><h3 className="break-words text-xl font-black">{normalized?.title??session.title}</h3>{(session.roomKind === 'quiet' || session.roomKind === 'hosted') && <span className="shrink-0 rounded bg-forest-lt px-2 py-1 text-sm font-medium text-forest">{session.roomKind === 'hosted' ? '主持房' : '安靜房'}</span>}</div>
          <div>{count<0?<span className="text-sm text-muted">報名人數暫時無法載入</span>:<SessionAvailability bookedCount={count} capacity={capacity}/>}</div>
          <div className="min-w-0 justify-self-end"><SessionBookingAction landing sessionId={id} startsAt={session.startsAt} endsAt={session.endsAt} full={count>=capacity} tasks="" upcomingLabel="預約這場 ↗" signedOutHref={session.bookingHref}/></div>
        </article>;
      })}
    </div>
  </div></section>;
}
