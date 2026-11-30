import Link from 'next/link';
import { AvailableSessionsList } from '@/components/AvailableSessionsList';
import type { PublicSession } from '@/lib/publicSessions';
export const dynamic = 'force-dynamic';
export default function ParticipantPreview() {
  const start = new Date();
  start.setUTCDate(start.getUTCDate()+1); start.setUTCHours(20,0,0,0);
  const sessions:PublicSession[] = [
    {id:'preview-quiet',title:'一起清理生活雜事（示意）',room_kind:'quiet',booked_count:2},
    {id:'preview-hosted',title:'找工作，一起開始（示意）',room_kind:'hosted',host_name:'主持人示意',booked_count:3},
    {id:'preview-full',title:'週末整理時間（示意）',room_kind:'quiet',booked_count:5},
  ].map((item,index)=>({...item,room_kind:item.room_kind as 'quiet'|'hosted',capacity:5,guidance_version:1,starts_at:new Date(start.getTime()+index*3600000).toISOString(),ends_at:new Date(start.getTime()+index*3600000+55*60000).toISOString()}));
  return <main className="min-h-screen bg-paper px-[5%] py-8 text-ink"><div className="mx-auto max-w-6xl">
    <Link href="/sessions" className="text-forest underline">← 返回真實場次</Link>
    <p className="my-4 rounded-lg border border-border bg-cream p-3 text-sm text-muted">參加者介面預覽：以下主題、主持人與人數皆為示意，不會建立預約。</p>
    <h1 className="text-3xl font-bold">挑一場，一起開始</h1>
    <p className="mt-3 text-muted">選擇適合你的共做方式，再帶一件想完成的事來。</p>
    <AvailableSessionsList sessions={sessions} tasks="" failed={false} roomKindsEnabled preview />
  </div></main>;
}
