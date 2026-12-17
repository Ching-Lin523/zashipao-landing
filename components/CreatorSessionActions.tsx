'use client';
import { useId, useRef, useState } from 'react';
import { localDateTimeFields, openDatePicker, sessionTimeOptions } from '@/lib/dateInput';
import { browserAuth } from '@/lib/supabase/browser';
import { creatorExitCopy, creatorManagementError } from '@/lib/creatorSessionManagement';

export function CreatorSessionActions({sessionId, startsAt, others, hosted, started, onSaved}: {sessionId:string;startsAt:string;others:number;hosted:boolean;started:boolean;onSaved:()=>Promise<void>}) {
  const [editing,setEditing]=useState(false),[date,setDate]=useState(''),[time,setTime]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const originalTime = localDateTimeFields(startsAt).time;
  function toggleEditing() {
    if (!editing) {
      const original = localDateTimeFields(startsAt);
      setDate(original.date);
      setTime(original.time);
      setError('');
    }
    setEditing(!editing);
  }
  const cancelling = !started && others === 0;
  async function act(action:'exit'|'reschedule') {
    if(busy)return;
    setBusy(true);setError('');
    try {
      const {error}=await browserAuth().rpc('manage_created_session',{p_session_id:sessionId,p_action:action,p_expected_others:others,p_starts_at:action==='reschedule'?new Date(`${date}T${time}`).toISOString():null});
      if(error)throw error;
      dialog.current?.close();setEditing(false);window.dispatchEvent(new Event('zashipao-bookings-updated'));await onSaved();
    }catch(e){setError(creatorManagementError((e as Error).message));}finally{setBusy(false);}
  }
  const button='min-h-11 rounded-lg border border-border px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-cream disabled:opacity-40 focus-visible:outline-forest';
  return <div className="contents">
    <div className="contents">{!started&&others===0&&<button disabled={busy} className={button} onClick={toggleEditing}>修改時間</button>}
    <button disabled={busy} className="order-10 inline-flex items-center justify-center gap-2 min-h-11 rounded-lg border border-[#B43E2A]/40 px-4 py-2 text-sm font-bold text-[#B43E2A] transition-colors hover:bg-terracotta-lt focus-visible:outline-terracotta disabled:opacity-40" onClick={()=>{setError('');dialog.current?.showModal();}}><svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{cancelling ? <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M9 14l6 5M15 14l-6 5"/></> : <path d="M9 5H5v14h4M14 8l4 4-4 4M9 12h9"/>}</svg>{busy?'處理中…':!started&&others===0?'取消場次':'退出場次'}</button></div>
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={event=>{if(busy)event.preventDefault();}} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-paper p-6 text-ink shadow-xl backdrop:bg-black/40">
      <h2 id={titleId} className="text-2xl font-bold">{cancelling?'取消這場場次？':'退出這場場次？'}</h2>
      <p className="mt-4 text-sm leading-7 text-muted">{creatorExitCopy(others,hosted,started)}</p>
      {error&&<p role="alert" className="mt-3 text-sm text-[#B43E2A]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button autoFocus type="button" disabled={busy} className={button} onClick={()=>dialog.current?.close()}>{cancelling?'保留場次':'留在場次'}</button>
        <button type="button" disabled={busy} className="min-h-11 rounded-lg bg-[#B43E2A] px-5 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-40" onClick={()=>void act('exit')}>{busy?'處理中…':cancelling?'確認取消':'確認退出'}</button>
      </div>
    </dialog>
    {editing&&<form className="order-20 mt-3 flex w-full flex-wrap gap-2 rounded-lg border border-border bg-cream p-4" onSubmit={e=>{e.preventDefault();void act('reschedule');}}>
      <input aria-label="新開始日期" required type="date" onClick={openDatePicker} value={date} onChange={e=>setDate(e.target.value)} className={`${button} cursor-pointer`}/>
      <select aria-label="新開始時間" required value={time} onChange={e=>setTime(e.target.value)} className={button}><option value="" disabled>選擇時間</option>{sessionTimeOptions(originalTime).map(t=><option key={t} value={t}>{t}</option>)}</select>
      <button disabled={busy} className="min-h-11 rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white hover:bg-forest/90 disabled:opacity-40">儲存時間</button><p className="w-full text-xs text-muted">使用裝置時區：{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
    </form>}
    {error&&<p role="alert" className="order-20 mt-2 w-full text-sm text-terracotta">{error}</p>}
  </div>;
}
