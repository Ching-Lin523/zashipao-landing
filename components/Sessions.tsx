"use client";

import { SessionBookingStatus, SessionBookingAction } from "./SessionBookingStatus";
import { SessionAvailability } from "./SessionAvailability";
import { ButtonLink } from "./ButtonLink";
import type { HomeSession } from "./HomeSessionCard";
import { formatSessionDate, formatSessionTime, timeZoneAbbreviation } from "@/lib/timeZone";
import { useTimeZone } from "./TimeZoneProvider";

export function Sessions({ sessions, loadError = false }: { sessions: HomeSession[]; loadError?: boolean }) {
  const { timeZone } = useTimeZone();
  return (
    <section id="sessions" className="bg-paper px-[6%] py-20 max-[720px]:py-14">
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 flex items-end justify-between gap-8 max-[720px]:items-start">
          <div>
            <p className="mb-4 text-sm font-bold text-forest">近期場次</p>
            <h2 className="font-sans text-[clamp(2.5rem,5vw,5rem)] font-black leading-[1.06]">
              找一段時間，<br />留給那件事。
            </h2>
          </div>
          <ButtonLink href="/sessions" variant="outline" className="border-border-d bg-paper px-5 py-2.5 max-[600px]:hidden">
            查看可預約場次
          </ButtonLink>
        </div>

        <SessionBookingStatus>
        <div className="rv border-t-2 border-ink">
          {loadError ? (
            <p role="alert" className="border-b border-ink/25 py-7 text-ink/60">場次暫時無法載入，請稍後重新整理。</p>
          ) : !sessions.length ? (
            <p className="border-b border-ink/25 py-7 text-ink/60">目前沒有開放場次，請稍後再來看看。</p>
          ) : sessions.map(session => {
            const full = (session.bookedCount ?? 0) >= (session.capacity ?? 5);
            return (
              <article
                className="grid grid-cols-[140px_150px_1fr_130px_auto] items-center gap-6 border-b border-ink/25 py-6 max-[900px]:grid-cols-[130px_1fr_auto] max-[620px]:grid-cols-[1fr_auto] max-[620px]:gap-2"
                key={session.bookingHref}
              >
                <div className="text-sm font-bold max-[620px]:col-span-2">{formatSessionDate(session.startsAt, timeZone)}</div>
                <div className="text-sm text-ink/65 max-[900px]:col-start-1 max-[620px]:col-span-2">
                  {formatSessionTime(session.startsAt, timeZone)}–{formatSessionTime(session.endsAt, timeZone)} {timeZoneAbbreviation(timeZone, session.startsAt)}
                </div>
                <h3 className="font-sans text-xl font-black max-[900px]:col-start-2 max-[900px]:row-start-1 max-[620px]:col-start-1 max-[620px]:row-auto">
                  {session.title}
                </h3>
                <div className="max-[900px]:hidden">
                  <SessionAvailability bookedCount={session.bookedCount ?? 0} capacity={session.capacity} />
                </div>
                <SessionBookingAction
                  sessionId={new URL(session.bookingHref, 'http://localhost').searchParams.get('session') ?? ''}
                  full={full}
                  tasks=""
                />
              </article>
            );
          })}
        </div>
        </SessionBookingStatus>
        <ButtonLink href="/sessions" variant="outline" className="mt-8 hidden border-border-d bg-paper px-5 py-2.5 max-[600px]:inline-flex">
          查看可預約場次
        </ButtonLink>
      </div>
    </section>
  );
}
