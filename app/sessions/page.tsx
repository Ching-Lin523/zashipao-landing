import { HostingEntry } from "@/components/HostingEntry";
import { ProductHeader } from "@/components/ProductHeader";
import { getPublicSessions, type PublicSession } from "@/lib/publicSessions";
import { BookingFlowSteps } from "@/components/BookingFlowSteps";
import { AvailableSessionsList } from "@/components/AvailableSessionsList";

export const metadata = { title: "可預約場次 — 雜事房" };
export const dynamic = "force-dynamic";

export default async function SessionsPage({ searchParams }: { searchParams: { tasks?: string } }) {
  const tasks = (searchParams.tasks ?? "").split(",").filter(id => /^\d+$/.test(id)).join(",");
  let sessions: PublicSession[] = [];
  let failed = false;
  try { sessions = await getPublicSessions(); }
  catch { failed = true; }

  return (
    <main className="min-h-screen bg-paper">
      <ProductHeader active="/sessions" />
      <div className="mx-auto max-w-6xl px-[5%] py-8">
        <BookingFlowSteps current={1} selectedTaskCount={tasks ? tasks.split(",").length : 0} />
        <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-4xl font-black">可預約場次</h1>{process.env.GUIDED_ROOMS_ENABLED === 'true' ? <HostingEntry /> : null}</div>
        <p className="mt-3 text-muted">先挑一個你願意出現的時段。選好後，再決定這場要處理哪些事。</p>
        {tasks ? <p className="mt-4 rounded-xl bg-forest-lt p-3 text-sm text-forest">你已選好 {tasks.split(",").length} 件待辦。選擇場次後仍可調整。</p> : null}

        <section id="available-sessions-list" className="scroll-mt-24" aria-labelledby="available-sessions-heading"><h2 id="available-sessions-heading" tabIndex={-1} className="sr-only">可預約場次列表</h2><AvailableSessionsList roomKindsEnabled={process.env.GUIDED_ROOMS_ENABLED === 'true'} sessions={sessions} tasks={tasks} failed={failed} /></section>
      </div>
    </main>
  );
}
