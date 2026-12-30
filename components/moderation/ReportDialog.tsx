'use client';
import { useRef, useState } from 'react';
import { categories, validReport } from '@/lib/moderation/shared';
import { moderationRequest, moderationError } from '@/lib/moderation/client';
import { SafetyDialog } from './SafetyDialog';
export function ReportDialog({sessionId,target,onClose,onHide,onLeave}:{sessionId:string;target:{id:string;name:string};onClose:()=>void;onHide:()=>void;onLeave:()=>Promise<void>}){
 const [category,setCategory]=useState(''),[description,setDescription]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[number,setNumber]=useState('');
 const pending=useRef(false),submission=useRef<{key:string;fingerprint:string}|null>(null);
 const protect=()=>{onHide();onClose();};
 return <SafetyDialog title={number?'我們收到你的檢舉了。':`檢舉${target.name}`} onClose={()=>{if(!pending.current)onClose();}}>
 {number?<><p className="mt-4 text-sm leading-7 text-muted">我們會盡快了解並處理。<br/>你也可以先隱藏對方的畫面與聲音，<br/>或隨時離開房間。</p><p className="mt-4 text-sm text-forest">案件編號：{number}</p><div className="mt-5 grid gap-2"><button className="min-h-12 rounded-lg bg-coral px-4 font-bold" onClick={protect}>隱藏對方畫面與聲音</button><button className="min-h-12 rounded-lg border border-border" onClick={()=>void onLeave().catch(()=>setError('未能離開，請重試。'))}>離開房間</button><button className="min-h-12 text-forest" onClick={onClose}>返回房間</button></div></>:<form onSubmit={async e=>{
 e.preventDefault();if(pending.current)return;
 const fingerprint=JSON.stringify([category,description]);if(!submission.current||submission.current.fingerprint!==fingerprint)submission.current={key:crypto.randomUUID(),fingerprint};
 const input={requestId:submission.current.key,sessionId,targetId:target.id,category,description};
 if(!validReport(input)){setError('請選擇檢舉原因；選「其他」時，請填寫補充說明（最多 500 字）。');return;}
 pending.current=true;setBusy(true);setError('');
 try{const result=await moderationRequest('/api/reports',input);setNumber(result.report_number);}catch(err){setError(moderationError(err));}finally{pending.current=false;setBusy(false);}
 }}>
 <p className="mt-4 text-sm leading-7 text-muted">請告訴我們發生了什麼事。<br/>我們會私下處理，不會向對方透露你的身分。</p>
 <fieldset disabled={busy} className="mt-5"><legend className="mb-2 text-sm font-bold">檢舉原因（必填、單選）</legend><div className="space-y-1">{Object.entries(categories).map(([value,label])=><label key={value} className="flex min-h-10 cursor-pointer items-start gap-3 py-2 text-sm leading-6"><input className="mt-1 size-4 shrink-0 accent-forest" type="radio" name="report-category" required value={value} checked={category===value} onChange={()=>setCategory(value)}/>{label}</label>)}</div></fieldset>
 <label className="mt-4 block text-sm font-bold" htmlFor="report-description">補充說明（{category==='other'?'必填':'選填'}）</label><textarea id="report-description" disabled={busy} rows={3} required={category==='other'} value={description} onChange={e=>setDescription(Array.from(e.target.value).slice(0,500).join(''))} placeholder={'可以簡單描述當時發生的情況，\n幫助我們了解事件。'} className="mt-2 w-full resize-y rounded-lg border border-border bg-paper p-3 text-sm leading-6 focus-visible:outline-forest"/><p className="text-right text-xs text-muted">{Array.from(description).length} / 500 字</p>
 <div className="mt-5 flex gap-3"><button type="button" disabled={busy} className="min-h-12 flex-1 rounded-lg border border-border" onClick={onClose}>取消</button><button disabled={busy} className="min-h-12 flex-1 rounded-lg bg-coral font-bold disabled:opacity-60">{busy?'送出中…':'送出檢舉'}</button></div>
 <div className="mt-4 flex flex-wrap gap-x-4 border-t border-border pt-2 text-sm text-forest"><button type="button" className="min-h-11 underline" onClick={protect}>先隱藏對方畫面與聲音</button><button type="button" className="min-h-11 underline" onClick={()=>void onLeave().catch(()=>setError('未能離開，請重試。'))}>離開房間</button></div>
 </form>}{error&&<p role="alert" className="mt-3 text-sm leading-6 text-terracotta">{error}</p>}
 </SafetyDialog>;
}
