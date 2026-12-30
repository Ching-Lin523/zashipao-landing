'use client';
import { useRef, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { bookingError } from '@/lib/bookingErrors';
import { useSharedTasks } from './useSharedTasks';
import { BookingTaskSelectionList } from './BookingTaskSelectionList';
import { recurringTaskMeta, taskDisplayTitle } from '@/lib/taskPresentation';
import { TaskSyncStatus } from './TaskSyncStatus';
export type RoomTask = { id: number; title: string; completed: boolean };
export function RoomTaskEditor({sessionId, tasks: linked, disabled, onSaved, onBusy}: {sessionId:string;tasks:RoomTask[];disabled:boolean;onSaved:(tasks:RoomTask[])=>void;onBusy:(busy:boolean)=>void}) {
 const [tasks,,sync]=useSharedTasks();
 const [draft,setDraft]=useState<number[]|null>(null);
 const [title,setTitle]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const lock=useRef(false), newId=useRef<number|null>(null);
 const available=tasks.filter(t=>!t.completed&&!t.archived&&!linked.some(l=>l.id===t.id));
 if(draft===null) return <button type="button" disabled={disabled} className="mb-3 min-h-11 text-sm font-bold text-forest underline-offset-4 hover:underline disabled:opacity-40" onClick={()=>{setDraft(linked.map(t=>t.id));setTitle('');setError('');newId.current=null;}}>＋ 安排待辦</button>;
 return <section aria-label="安排本場待辦" className="my-3 rounded-lg border border-border p-3">
 <p className="text-sm font-bold">這場想做什麼？</p>
 <p className="mt-2 text-xs leading-6 text-muted">待辦選填，只有你看得到。取消勾選只會移出本場，原本的待辦仍會保留。</p>
 <TaskSyncStatus />
 <fieldset disabled={busy||disabled||sync.loading||sync.saving||!!sync.error} className="min-w-0">
 {linked.map(t=>{const original=tasks.find(item=>item.id===t.id);const meta=original?recurringTaskMeta(original):null;return <label key={t.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4 shrink-0 accent-forest" checked={draft.includes(t.id)} onChange={e=>setDraft(e.target.checked?[...draft,t.id]:draft.filter(id=>id!==t.id))}/><span className="break-words">{original?taskDisplayTitle(original):t.title}{meta&&<span className="block text-xs text-muted">{meta}</span>}{t.completed?'（已完成）':''}</span></label>;})}
 <p className="mt-4 text-sm font-bold">從我的待辦加入</p>
 <p className="mt-1 text-xs leading-6 text-muted">重複待辦可選這次想做的次數，不會改動循環設定。</p>
 <BookingTaskSelectionList tasks={available} selectedIds={draft} readOnlyTitles disabled={busy||disabled} onToggle={(id,checked)=>setDraft(checked?[...draft,id]:draft.filter(x=>x!==id))}/>
 <label htmlFor={`room-new-${sessionId}`} className="block text-sm font-bold">新增一次性待辦</label>
 <input id={`room-new-${sessionId}`} maxLength={200} value={title} onChange={e=>{setTitle(e.target.value);newId.current=null;}} placeholder="這場想完成的事" className="mt-2 min-h-11 w-full min-w-0 rounded-lg border border-border bg-paper px-3 text-sm" />
 <p className="mt-2 text-xs text-muted">儲存後會一起加入本場與個人待辦清單。</p>
 <div className="mt-4 flex gap-3"><button type="button" className="min-h-11 rounded-lg bg-terracotta px-4 text-sm font-bold text-ink" onClick={async()=>{
 if(lock.current||disabled||sync.loading||sync.saving||sync.error||!sync.userId)return;
 lock.current=true;setBusy(true);onBusy(true);setError('');
 if(title.trim()&&newId.current===null)newId.current=Math.max(Date.now(),...tasks.map(t=>t.id+1));
 try {
 const {data,error}=await browserAuth().rpc('update_room_tasks',{p_session_id:sessionId,p_task_ids:draft,p_new_title:title.trim()||null,p_new_id:newId.current});
 if(error)throw error;
 onSaved(data as RoomTask[]);setDraft(null);setTitle('');newId.current=null;
 window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));window.dispatchEvent(new Event('zashipao-bookings-updated'));
 }catch(e){const code=(e as {message?:string}).message||'';setError(({SESSION_ENDED:'本場已結束，無法再修改待辦。',PARTICIPATION_ENDED:'你已結束本場，無法再修改待辦。',BOOKING_REQUIRED:'請先加入這個場次。',SESSION_NOT_STARTED:'請在場次開始後安排本場待辦。'} as Record<string,string>)[code]||bookingError(code));}
 finally{lock.current=false;setBusy(false);onBusy(false);}
 }}>{busy?'儲存中…':'儲存'}</button><button type="button" className="min-h-11 px-3 text-sm text-muted" onClick={()=>setDraft(null)}>取消</button></div>
 </fieldset>{error&&<p role="alert" className="mt-3 text-sm text-terracotta">{error}</p>}
 </section>;
}

export function RoomTaskTitle({task}:{task:RoomTask}) {
 const [tasks]=useSharedTasks();
 const original=tasks.find(item=>item.id===task.id);
 const meta=original?recurringTaskMeta(original):null;
 return <>{original?taskDisplayTitle(original):task.title}{meta&&<span className="block text-xs text-muted">{meta}</span>}</>;
}
