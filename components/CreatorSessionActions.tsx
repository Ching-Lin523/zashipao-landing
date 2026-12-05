'use client';
import { useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { creatorExitCopy, creatorManagementError } from '@/lib/creatorSessionManagement';

export function CreatorSessionActions({sessionId, others, hosted, started, onSaved}: {sessionId:string;others:number;hosted:boolean;started:boolean;onSaved:()=>Promise<void>}) {
  const [editing,setEditing]=useState(false),[date,setDate]=useState(''),[time,setTime]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function act(action:'exit'|'reschedule') {
    if(busy)return;
    if(action==='exit'&&!window.confirm(creatorExitCopy(others,hosted,started)))return;
    setBusy(true);setError('');
    try {
      const {error}=await browserAuth().rpc('manage_created_session',{p_session_id:sessionId,p_action:action,p_expected_others:others,p_starts_at:action==='reschedule'?new Date(`${date}T${time}`).toISOString():null});
      if(error)throw error;
      setEditing(false);window.dispatchEvent(new Event('zashipao-bookings-updated'));await onSaved();
    }catch(e){setError(creatorManagementError((e as Error).message));}finally{setBusy(false);}
  }
  const button='min-h-11 rounded-lg border border-border px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-cream disabled:opacity-40 focus-visible:outline-forest';
  return <div className="contents">
    <div className="contents">{!started&&others===0&&<button disabled={busy} className={button} onClick={()=>setEditing(!editing)}>修改時間</button>}
    <button disabled={busy} className="order-10 min-h-11 rounded-lg px-4 py-2 text-sm font-bold text-[#B43E2A] transition-colors hover:bg-terracotta-lt focus-visible:outline-terracotta disabled:opacity-40" onClick={()=>void act('exit')}>{busy?'處理中…':!started&&others===0?'取消場次':'退出場次'}</button></div>
    {editing&&<form className="order-20 mt-3 flex w-full flex-wrap gap-2 rounded-lg border border-border bg-cream p-4" onSubmit={e=>{e.preventDefault();void act('reschedule');}}>
      <input aria-label="新開始日期" required type="date" value={date} onChange={e=>setDate(e.target.value)} className={button}/>
      <select aria-label="新開始時間" required value={time} onChange={e=>setTime(e.target.value)} className={button}><option value="" disabled>選擇時間</option>{Array.from({length:96},(_,i)=>{const t=`${String(Math.floor(i/4)).padStart(2,'0')}:${String(i%4*15).padStart(2,'0')}`;return <option key={t}>{t}</option>;})}</select>
      <button disabled={busy} className="min-h-11 rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white hover:bg-forest/90 disabled:opacity-40">儲存時間</button><p className="w-full text-xs text-muted">使用裝置時區：{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
    </form>}
    {error&&<p role="alert" className="order-20 mt-2 w-full text-sm text-terracotta">{error}</p>}
  </div>;
}
