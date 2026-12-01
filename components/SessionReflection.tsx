'use client';
import { useEffect, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
export function SessionReflection({ sessionId }: { sessionId: string }) {
  const [progress,setProgress]=useState('');
  const [next,setNext]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true; setLoading(true); setFailed(false); setMessage('');
    void (async()=>{
      try {
        const {data,error}=await browserAuth().rpc('session_reflection',{p_session_id:sessionId});
        if(error) throw error;
        if(active){setProgress(data?.progress ?? '');setNext(data?.next_step ?? '');}
      } catch {if(active){setFailed(true);setMessage('回顧暫時無法載入，請再試一次。');}}
      finally {if(active)setLoading(false);}
    })();
    return ()=>{active=false;};
  },[sessionId,retry]);
  return <form className="my-6 grid gap-4 rounded-lg border border-border bg-paper p-5" onSubmit={async e=>{
    e.preventDefault();if(busy||!progress)return;setBusy(true);setMessage('');
    try {
      const {error}=await browserAuth().rpc('session_reflection',{p_session_id:sessionId,p_progress:progress,p_next_step:next});
      if(error)throw error;setMessage(next.trim() ? '已保存，下一步已同步到我的待辦。' : '已保存回顧。');window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    }catch{setMessage('尚未確認保存成功，你寫的內容還在，請重試。');}
    finally{setBusy(false);}
  }}>
    <h3 className="text-xl font-bold">這次做到哪裡？（選填）</h3>
    <p className="text-sm text-muted">不想記錄的話，直接往下就好。</p>
    {loading ? <p role="status">載入回顧中…</p> : failed ? <button type="button" className="text-left underline" onClick={()=>setRetry(x=>x+1)}>重新載入回顧</button> : <fieldset disabled={busy} className="grid gap-4">
      <legend className="sr-only">本場回顧</legend>
      <div className="flex flex-wrap gap-2">{[['done','完成了'],['partial','做了一部分'],['pause','今天先到這裡']].map(([value,label])=><label key={value} className={`flex items-center gap-2 rounded-lg border px-3 py-3 ${progress===value?'border-forest bg-cream':'border-border'}`}><input required type="radio" name={`progress-${sessionId}`} value={value} checked={progress===value} onChange={()=>{setProgress(value);setMessage('');}}/>{label}</label>)}</div>
      <label className="grid gap-2">下次想做什麼？（選填，會加入待辦）<textarea value={next} onChange={e=>{setNext(e.target.value);setMessage('');}} maxLength={500} rows={3} placeholder="例如：接著修改履歷的第二段" className="w-full rounded-lg border border-border bg-cream p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest"/></label>
      <p className="text-sm text-muted">填寫下一步後，保存時會加入待辦；修改內容會更新同一筆。清空這裡不會刪除已建立的待辦。「完成了」只記錄本場回顧，不會自動勾選待辦。</p>
      <button disabled={!progress} className="justify-self-start rounded-lg bg-coral px-4 py-3 font-bold text-ink disabled:opacity-50">{busy?'保存中…':next.trim()?'保存並加入待辦':'保存回顧'}</button>
    </fieldset>}
    {message&&<p role="status" className="text-sm">{message}</p>}
  </form>;
}
