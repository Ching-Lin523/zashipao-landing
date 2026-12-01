'use client';
import { roomKindLabels, type RoomKind } from '@/lib/roomGuidance';
export function RoomKindPicker({value,onChange}: {value:RoomKind;onChange:(value:RoomKind)=>void}) {
  return <fieldset><legend className="mb-3 font-bold">選擇房型</legend><div className="grid gap-3 sm:grid-cols-2">
    {(['quiet','hosted'] as const).map(kind=><label key={kind} className={`cursor-pointer rounded-lg border p-4 ${value===kind?'border-forest bg-cream':'border-border bg-paper'}`}>
      <span className="flex items-center gap-2 font-bold"><input type="radio" name="room-kind" value={kind} checked={value===kind} onChange={()=>onChange(kind)} className="size-4 accent-forest"/>{roomKindLabels[kind]}</span>
      <span className="mt-2 block text-sm leading-6 text-muted">{kind==='quiet'?'系統引導，文字分享目標後，各自安靜專注。':'主持人帶領開場與收尾，專注時各自做事。'}</span>
    </label>)}
  </div></fieldset>;
}
