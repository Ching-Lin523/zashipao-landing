"use client";

import { useMemo, useState } from "react";
import type { PublicSession } from "@/lib/publicSessions";
import { formatSessionDate, formatSessionTime, timeZoneAbbreviation } from "@/lib/timeZone";
import { SessionBookingAction, SessionBookingStatus, useSessionBookingStatus } from "./SessionBookingStatus";
import { useTimeZone } from "./TimeZoneProvider";

export function AvailableSessionsList(props: Parameters<typeof SessionListContent>[0]) {
  return props.preview ? <SessionListContent {...props}/> : <SessionBookingStatus><SessionListContent {...props}/></SessionBookingStatus>;
}
function SessionListContent({ sessions: publicSessions, tasks, failed, roomKindsEnabled = false, preview = false }: {
  sessions: PublicSession[];
  tasks: string;
  failed: boolean;
  roomKindsEnabled?: boolean;
  preview?: boolean;
}) {

  const { sessions: bookedSessions = [], bookings, loading: bookingsLoading } = useSessionBookingStatus();
  const sessions = useMemo(() => Array.from(new Map([...bookedSessions, ...publicSessions].map(session => [session.id, session])).values()).sort((a,b) => Date.parse(a.starts_at)-Date.parse(b.starts_at)), [bookedSessions, publicSessions]);
  const [previewMessage, setPreviewMessage] = useState('');
  const { timeZone } = useTimeZone();
  const [hideBooked, setHideBooked] = useState(false);
  const [kind, setKind] = useState('');
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState("");
  const dateKey = (value: string) => new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date(value));
  const dates = useMemo(() => Array.from(new Set(sessions.map(session => dateKey(session.starts_at)))), [sessions, timeZone]);
  const filtered = sessions.filter(session => {
    if (hideBooked && bookings[session.id]) return false;
    if (kind && (session.room_kind ?? 'quiet') !== kind) return false;
    if (date && dateKey(session.starts_at) !== date) return false;
    if (!period) return true;
    const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(new Date(session.starts_at)));
    return period === "morning" ? hour < 12 : period === "afternoon" ? hour >= 12 && hour < 18 : hour >= 18;
  });

  return (
    <>
      {(sessions.length > 0 || roomKindsEnabled) ? <div className="mt-5 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-cream p-4" aria-label="篩選場次">
        {roomKindsEnabled ? <div role="group" aria-label="房型篩選" className="flex flex-wrap gap-1 rounded-full border border-border bg-paper p-1">{[['','全部'],['quiet','安靜房'],['hosted','主持房']].map(([value,label])=><button key={value} type="button" aria-pressed={kind===value} onClick={()=>setKind(value)} className={`min-h-11 rounded-full px-4 text-sm ${kind===value?'bg-forest text-paper':'text-ink'}`}>{label}</button>)}</div> : null}
        <label className="grid gap-1 text-xs font-semibold text-muted">日期
          <select value={date} onChange={event => setDate(event.target.value)} className="min-h-11 rounded-lg border border-border bg-paper px-3 text-sm text-ink">
            <option value="">全部日期</option>
            {dates.map(value => {
              const session = sessions.find(item => dateKey(item.starts_at) === value)!;
              return <option key={value} value={value}>{formatSessionDate(session.starts_at, timeZone)}</option>;
            })}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">時段
          <select value={period} onChange={event => setPeriod(event.target.value)} className="min-h-11 rounded-lg border border-border bg-paper px-3 text-sm text-ink">
            <option value="">全部時段</option>
            <option value="morning">上午</option>
            <option value="afternoon">下午</option>
            <option value="evening">晚上</option>
          </select>
        </label>
        {!preview && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink"><input type="checkbox" checked={hideBooked} disabled={bookingsLoading} onChange={event => setHideBooked(event.target.checked)} className="size-4 accent-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest" />隱藏已預約</label>}
        {date || period || kind || hideBooked ? <button type="button" onClick={() => { setDate(""); setPeriod(""); setKind(""); setHideBooked(false); }} className="min-h-11 px-2 text-sm text-muted underline hover:text-ink">清除篩選</button> : null}
      </div> : null}
      {roomKindsEnabled && <div className="mt-3 space-y-1 px-1 text-sm leading-6" aria-label="房型說明">
        <p className="text-ink" aria-live="polite" aria-atomic="true">{kind === 'quiet'
          ? '用文字分享目標，跟著系統提示，各自安靜專注。'
          : kind === 'hosted'
            ? '由主持人帶領開場與收尾，專注時各自做事。'
            : '安靜房由系統引導；主持房有人帶領開場與收尾。'}</p>
        <p className="text-muted">有系統引導的場次，最後 5 分鐘可自由選擇留下交流。</p>
      </div>}
      <>
        <div className="mt-6 grid gap-4">
          {failed ? (
            <div role="alert" className="rounded-lg border border-border bg-paper p-6">
              <p>場次暫時無法載入，請稍後再試。</p>
              <a href="/sessions" className="mt-3 inline-block font-bold text-terracotta underline">重新載入</a>
            </div>
          ) : sessions.length === 0 ? (
            <p className="rounded-lg border border-border bg-paper p-6 text-muted">目前沒有即將開始的公開場次，請稍後再來看看。</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-lg border border-border bg-paper p-6 text-muted">{hideBooked ? "沒有符合條件的未預約場次。可取消「隱藏已預約」或清除篩選。" : "沒有符合目前條件的場次。請調整房型、日期或時段。"}</p>
          ) : filtered.map(session => (
            <article key={session.id} className="flex flex-wrap items-center justify-between gap-5 rounded-lg border border-border bg-paper p-6">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{formatSessionDate(session.starts_at, timeZone)}</p>
                {(roomKindsEnabled || session.guidance_version === 1) ? <p className="mt-2 text-sm text-forest">{session.room_kind === 'hosted' ? `主持房 · ♛ ${session.host_name || '夥伴'} 帶領` : session.guidance_version === 1 ? '安靜房 · 系統引導' : '安靜房 · 各自專注'}{session.guidance_version === 1 ? ' · 共 55 分鐘（含交流）' : ''}</p> : null}
                <h2 className="mt-2 break-words text-2xl font-black">{session.title}</h2>
                <p className="mt-2 text-muted">{formatSessionTime(session.starts_at, timeZone)}–{formatSessionTime(session.ends_at, timeZone)} {timeZoneAbbreviation(timeZone, session.starts_at)}</p>
              </div>
              <div className="flex w-full flex-col items-end gap-3 sm:w-64 sm:shrink-0">
                {preview ? <>
                  <span className="text-sm text-muted">{session.booked_count} / {session.capacity} 人 · 示意</span>
                  <button type="button" disabled={session.booked_count >= session.capacity} onClick={()=>setPreviewMessage(`你選擇了「${session.title}」。正式流程下一步會選擇自己的待辦，再確認預約；此處不會建立預約。`)} className="inline-flex h-11 w-28 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-transparent bg-coral px-3 text-sm font-bold text-ink disabled:bg-cream disabled:text-muted">{session.booked_count >= session.capacity ? '已額滿' : '預約這場 →'}</button>
                </> : <><SessionCapacity session={session} /><SessionBookingAction sessionId={session.id} startsAt={session.starts_at} endsAt={session.ends_at} full={session.booked_count >= session.capacity} tasks={tasks} /></>}
              </div>
            </article>
          ))}
        </div>
      </>
      {previewMessage ? <p role="status" className="mt-4 rounded-lg border border-forest bg-cream p-4 text-sm leading-6">{previewMessage}</p> : null}
    </>
  );
}

function SessionCapacity({ session }: { session: PublicSession }) {
  const { counts } = useSessionBookingStatus();
  const count = counts?.[session.id] ?? session.booked_count;
  return <span className="text-sm text-muted">{count >= 0 ? `${count}／${session.capacity} 人已報名` : '報名人數暫時無法載入'}</span>;
}
