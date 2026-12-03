import Link from 'next/link';
import { CreateGuidedRoom } from '@/components/CreateGuidedRoom';
import { guidedRoomsEnabled } from '@/lib/featureFlags';
export const dynamic = 'force-dynamic';
export default function NewSessionPage() {
  return <main className="mx-auto min-h-screen max-w-2xl bg-paper px-5 py-8 text-ink">
    <Link href="/sessions" className="text-forest underline">← 返回場次</Link>
    <h1 className="my-6 text-3xl font-bold">開一場雜事房</h1>
    {guidedRoomsEnabled() ? <CreateGuidedRoom /> : <p>開房功能準備中，尚未開放。</p>}
  </main>;
}
