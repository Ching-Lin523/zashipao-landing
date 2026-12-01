'use client';
import { RoomTopicPicker, roomTopics } from '@/components/RoomTopicPicker';
import Link from 'next/link';
import { useState } from 'react';
import { RoomKindPicker } from '@/components/RoomKindPicker';
import type { RoomKind } from '@/lib/roomGuidance';
export default function CreateRoomPreview() {
  const [title,setTitle]=useState<string>(roomTopics[0].title);
  const [kind,setKind]=useState<RoomKind>('quiet');
  return <main className="mx-auto min-h-screen max-w-2xl bg-paper px-5 py-8 text-ink">
    <Link href="/sessions" className="text-forest underline">← 返回場次</Link>
    <p className="my-4 text-sm text-muted">開房介面預覽 · 不代表已取得資格，不會建立場次</p>
    <h1 className="mb-6 text-3xl font-bold">開一場雜事房</h1>
    <RoomKindPicker value={kind} onChange={setKind}/>
    <p className="my-5 text-sm leading-7 text-muted">{kind==='hosted'?'你將擔任主持人，帶大家開場與收尾；系統會提醒流程。':'你是本場發起人，不需主持；系統會提醒分享目標、開始專注與結束。'}</p>
    <label className="mb-5 grid gap-2">開始時間<input type="datetime-local" className="min-h-11 rounded-lg border border-border bg-cream px-3"/></label>
    <RoomTopicPicker value={title} onChange={setTitle}/>
    <p className="my-5 text-sm leading-7 text-muted">正式開房時還會選擇自己的待辦。公開場次，最多 5 人包含你；共 55 分鐘，最後 5 分鐘自由交流。</p>
    <button disabled className="min-h-11 rounded-lg bg-coral px-5 py-3 font-bold text-ink opacity-50">建立並預約（預覽不送出）</button>
  </main>;
}
