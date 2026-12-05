'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { browserAuth } from '@/lib/supabase/browser';
import { displaySessionTitle } from '@/lib/sessionTitle';
import { snapshotTaskDisplayTitle } from '@/lib/taskPresentation';
import { formatSessionRange } from '@/lib/timeZone';
import { useTimeZone } from './TimeZoneProvider';
type Review = { title: string; starts_at: string; ends_at: string; ongoing: boolean; tasks: {id:number;title:string;completed:boolean}[] };
export function SessionResult({sessionId,showSessionHeading=true}:{sessionId:string;showSessionHeading?:boolean}) {
 const {timeZone}=useTimeZone();
 const [review,setReview]=useState<Review|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [retry,setRetry]=useState(0);
 const [busy,setBusy]=useState<number|null>(null);
 const lock=useRef(false);
 useEffect(()=>{let active=true;setLoading(true);setReview(null);setError('');
 void (async()=>{try{const {data,error}=await browserAuth().rpc('session_review_tasks',{p_session_id:sessionId});if(error)throw error;if(active)setReview(data as Review);}catch{if(active)setError('暫時無法載入本場進度，請確認已登入預約帳號後重試。');}finally{if(active)setLoading(false);}})();
 const {data:{subscription}}=browserAuth().auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){active=false;setReview(null);setRetry(x=>x+1);}});
 return()=>{active=false;subscription.unsubscribe();};},[sessionId,retry]);
 return <section aria-label="待辦勾選紀錄">
 {loading&&<p role="status">載入本場進度中…</p>}
 {error&&<p role="alert">{error} <button className="underline" onClick={()=>setRetry(x=>x+1)}>重新載入</button></p>}
 {review&&<>
 {showSessionHeading&&<><h2 className="mt-3 text-3xl font-bold">{displaySessionTitle(review.title)}</h2><p className="mt-3 text-sm text-muted">{formatSessionRange(review.starts_at,review.ends_at,timeZone)}</p></>}
 <h3 className="mt-6 text-base font-bold">待辦勾選紀錄</h3>
 <p className="my-3 text-sm text-muted">已沿用房間裡的勾選，不用再填一次。漏勾的事項可以在這裡補記完成，並同步到待辦。</p>
 <p className="mb-4 text-sm text-muted">{review.tasks.filter(t=>t.completed).length} / {review.tasks.length} 件已完成</p>
 <ul className="grid gap-3">{review.tasks.map(task=><li key={task.id}><label className="flex items-start gap-3 rounded-lg border border-border bg-paper p-4"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-forest" checked={task.completed} disabled={task.completed||busy!==null} onChange={async()=>{if(lock.current)return;lock.current=true;setBusy(task.id);setError('');try{const {data,error}=await browserAuth().rpc('session_review_tasks',{p_session_id:sessionId,p_complete_task:task.id});if(error)throw error;setReview(data as Review);window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));}catch{setError('尚未確認補記成功，請重新載入確認後再試。');}finally{lock.current=false;setBusy(null);}}}/><span className="min-w-0 break-words">{snapshotTaskDisplayTitle(task.title)}</span>{busy===task.id&&<span role="status">保存中…</span>}</label></li>)}</ul>
 {!review.tasks.length&&<p className="text-sm text-muted">這場沒有選待辦。</p>}
 {review.ongoing&&<Link href={`/sessions/waiting/${sessionId}`} className="inline-block rounded-lg border border-border px-5 py-3 text-sm">返回房間</Link>}
 </>}
 <div className="mt-6 flex flex-wrap gap-3"><Link href="/tasks" className="rounded-lg border border-border px-5 py-3 text-sm">回到我的待辦清單</Link><Link href="/sessions" className="rounded-lg bg-coral px-5 py-3 text-sm font-bold text-ink">安排下一場 →</Link></div>
 </section>;
}
