import type { Metadata } from "next";
import { RoomIntroductions } from "@/components/RoomIntroductions";
import { CTA } from "@/components/CTA";
import { FAQ } from "@/components/FAQ";
import { Footer } from "@/components/Footer";
import { Hero } from "@/components/Hero";
import { Navbar } from "@/components/Navbar";
import { ProblemSection } from "@/components/ProblemSection";
import { RevealController } from "@/components/RevealController";
import { Sessions } from "@/components/Sessions";
import { Ticker } from "@/components/Ticker";
import { TrustSection } from "@/components/TrustSection";
import type { HomeSession } from "@/components/HomeSessionCard";

import { getPublicSessions } from "@/lib/publicSessions";
const title = '雜事房｜一場各忙各的聚會';
const description = '讀書、工作、整理生活，或是忙些最近感興趣的事。雜事房是一個最多 5 人的線上共做空間，約個時間，一起上線，各忙各的。';
export const metadata: Metadata = { title, description, openGraph: { title, description, type: 'website', locale: 'zh_TW' }, twitter: { card: 'summary', title, description } };
export const revalidate = 60;

export default async function Home({ searchParams }: { searchParams: { topic?: string } }) {
  let sessions: HomeSession[] = [];
  let failed = false;
  try {
    sessions = (await getPublicSessions()).filter(session => Date.parse(session.ends_at) > Date.now()).map(session => ({
      title: session.title, roomKind: session.room_kind, startsAt: session.starts_at, endsAt: session.ends_at,
      bookedCount: session.booked_count, capacity: session.capacity,
      bookingHref: `/sessions/book?session=${session.id}`
    }));
  } catch { failed = true; }
  return (
    <>
      <RevealController />
      <Navbar />
      <main className="landing-page" id="main-content" tabIndex={-1}>
        <Hero />
        <Ticker />
        <ProblemSection />
        <RoomIntroductions />
        <Sessions sessions={sessions} loadError={failed} topic={searchParams.topic} />
        <TrustSection />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </>
  );
}
