import { SessionResult } from '@/components/SessionResult';
import { Logo } from '@/components/Logo';
export default function ResultPage({ params }: { params: { id: string } }) {
  return <main className="mx-auto min-h-screen max-w-2xl bg-paper px-5 py-8 text-ink"><Logo/><div className="mt-8"><SessionResult sessionId={params.id}/></div></main>;
}
