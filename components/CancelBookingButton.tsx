'use client';
import { useId, useRef, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { bookingError } from '@/lib/bookingErrors';

export function CancelBookingButton({bookingId, disabled, started, onSaved}: {bookingId:string;disabled:boolean;started:boolean;onSaved:()=>Promise<void>}) {
  const dialog=useRef<HTMLDialogElement>(null), lock=useRef(false);
  const titleId=useId();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function cancel() {
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try {
      const {error}=await browserAuth().rpc('cancel_booking',{p_booking_id:bookingId});
      if(error)throw error;
      dialog.current?.close();
      window.dispatchEvent(new Event('zashipao-bookings-updated'));
      await onSaved();
    }catch(e){setError(bookingError((e as {message?:string}).message??''));}
    finally{lock.current=false;setBusy(false);}
  }
  return <>
    <button type="button" disabled={disabled||started||busy} className="order-10 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-[#B43E2A] transition-colors hover:bg-terracotta-lt focus-visible:outline-terracotta disabled:opacity-40" onClick={()=>{setError('');dialog.current?.showModal();}}>
      <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M9 14l6 5M15 14l-6 5"/></svg>
      {started?'場次已開始／已結束':'取消預約'}
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={event=>{if(busy)event.preventDefault();}} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-paper p-6 text-ink shadow-xl backdrop:bg-black/40">
      <h2 id={titleId} className="text-2xl font-bold">取消這場預約？</h2>
      <p className="mt-4 text-sm leading-7 text-muted">取消後會釋出你的名額，場次仍會保留。你的待辦事項不會被刪除。</p>
      {error&&<p role="alert" className="mt-3 text-sm text-[#B43E2A]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button autoFocus type="button" disabled={busy} className="min-h-11 rounded-lg border border-border px-4 py-2 text-sm font-bold text-ink hover:bg-cream disabled:opacity-40" onClick={()=>dialog.current?.close()}>保留預約</button>
        <button type="button" disabled={busy} className="min-h-11 rounded-lg bg-[#B43E2A] px-5 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-40" onClick={()=>void cancel()}>{busy?'取消中…':'確認取消'}</button>
      </div>
    </dialog>
  </>;
}
