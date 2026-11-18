'use client';
import { useEffect, useRef, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
type Undo = { task_id: number; token: string; booking_ids: string[]; expires_at: string };
export function TaskCompletionNotice() {
 const [items,setItems]=useState<Undo[]>([]);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const epoch=useRef(0), lock=useRef(false);
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   const ticket=++epoch.current;
   try {
    const client=browserAuth();
    const {data:{user}}=await client.auth.getUser();
    if(!active||ticket!==epoch.current)return;
    if(!user){setItems([]);return;}
    const {data,error}=await client.from('task_completion_undo').select('task_id,token,booking_ids,expires_at').eq('user_id',user.id).order('expires_at',{ascending:false});
    if(active&&ticket===epoch.current)setItems(error?[]:(data??[]) as Undo[]);
   } catch { if(active&&ticket===epoch.current)setItems([]); }
  };
  const changed=()=>{void load();};
  const {data:{subscription}}=browserAuth().auth.onAuthStateChange(()=>{
   ++epoch.current;setItems([]);setMessage('');setTimeout(()=>{if(active)void load();},0);
  });
  window.addEventListener('zashipao-cloud-tasks-updated',changed);
  window.addEventListener('focus',changed);
  const timer=setInterval(()=>setItems(current=>current.filter(i=>Date.parse(i.expires_at)>Date.now())),1000);
  return()=>{active=false;++epoch.current;subscription.unsubscribe();clearInterval(timer);window.removeEventListener('focus',changed);window.removeEventListener('zashipao-cloud-tasks-updated',changed);};
 },[]);
 if(!items.length&&!message)return null;
 return <div className="my-3 space-y-2 text-sm text-forest" role="status">
  {items.map(item=><div key={item.token} className="flex flex-wrap items-center gap-2">
   <span>已完成一件待辦{item.booking_ids.length?`，已從 ${item.booking_ids.length} 個未來場次移除`:''}。</span>
   <button disabled={busy} className="rounded-lg border border-border px-3 py-2 font-bold underline disabled:opacity-50" onClick={async()=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setMessage('');
    const ticket=epoch.current;
    try {
     const {data,error}=await browserAuth().rpc('undo_task_completion',{p_task_id:item.task_id,p_token:item.token});
     if(ticket!==epoch.current)return;
     if(error)throw error;
     setItems(current=>current.filter(i=>i.token!==item.token));
     setMessage(`已復原待辦，恢復 ${data.restored_count} 個未來場次。${data.skipped_count?'部分場次已開始或已取消，未恢復關聯。':''}`);
     window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    } catch {if(ticket===epoch.current)setMessage('無法復原，可能已超過兩分鐘或資料已有變更。請重新載入確認。');}
    finally {lock.current=false;setBusy(false);}
   }}>復原（兩分鐘內）</button>
  </div>)}
  {message&&<p>{message} <button className="underline" onClick={()=>setMessage('')}>關閉</button></p>}
 </div>;
}
