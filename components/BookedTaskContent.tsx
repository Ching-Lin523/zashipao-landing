'use client';
import { openDatePicker } from '@/lib/dateInput';
import { useState } from 'react';
import type { Task } from './taskStore';
import { useSharedTasks } from './useSharedTasks';
import { TaskSyncStatus } from './TaskSyncStatus';
import { recurringTaskMeta, taskDisplayTitle } from '@/lib/taskPresentation';
import { browserAuth } from '@/lib/supabase/browser';
export function BookedTaskContent({ task, disabled }: { task: Task; disabled: boolean }) {
  const [, setTasks, sync] = useSharedTasks();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');
  const [saveError, setSaveError] = useState('');
  const displayTitle = taskDisplayTitle(task);
  const recurringMeta = recurringTaskMeta(task);
  const recurringGoalId = task.recurringGoalId ?? task.weeklyGoalId;
  if (!editing) return <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
    <div className="min-w-0 break-words">
      <div className="flex flex-wrap items-center gap-2">
        {task.completed ? <span className="inline-flex rounded bg-forest px-2 py-1 text-xs font-bold text-white">已完成</span> : null}
        <span className={`text-[.95rem] font-bold leading-relaxed ${task.completed ? 'text-forest line-through' : 'text-ink'}`}>{displayTitle}</span>
      </div>
      {recurringMeta ? <p className="mt-1 text-xs leading-relaxed text-light">{recurringMeta}</p> : null}
      {task.deadline ? <p className="mt-1 text-xs text-muted">預計完成 {task.deadline.replaceAll('-', '/')}</p> : null}
      {task.note ? <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-light">{task.note}</p> : null}
    </div>
    <button type="button" disabled={disabled || sync.saving || !!sync.error} title="編輯待辦內容" aria-label={`編輯${task.title}的待辦內容`} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:text-forest disabled:opacity-40" onClick={() => {
      setTitle(displayTitle); setDeadline(task.deadline); setNote(task.note ?? ''); setSaveError(''); setEditing(true);
    }}><svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5" /></svg></button>
  </div>;
  return <form className="min-w-0 flex-1" onSubmit={async event => {
    event.preventDefault();
    if (!title.trim() || disabled || sync.saving || sync.loading || sync.error || !sync.userId) return;
    setSaveError('');
    if (recurringGoalId) {
      const result = await browserAuth().from('recurring_goals').update({ title: title.trim() })
        .eq('id', recurringGoalId).eq('user_id', sync.userId).select('id').single();
      if (result.error || !result.data) {
        setSaveError('名稱未確認更新成功，請重新載入後再試。');
        return;
      }
      await sync.reload();
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
      setEditing(false);
      return;
    }
    if (await setTasks(current => current.map(item => item.id === task.id ? { ...item, title: title.trim(), deadline, note: note.trim() || undefined } : item))) setEditing(false);
  }}>
    <p className="mb-3 text-xs text-muted">{recurringGoalId ? '修改名稱會同步到整個重複待辦與引用它的其他場次。' : '修改會同步到「我的待辦清單」及引用此待辦的其他場次。'}</p>
    <TaskSyncStatus />
    {saveError ? <p role="alert" className="mb-3 text-sm text-terracotta">{saveError}</p> : null}
    <fieldset disabled={disabled || sync.saving || sync.loading || !!sync.error} className="grid min-w-0 gap-3">
      <label className="grid gap-1 text-sm">待辦名稱<input autoFocus required value={title} onChange={event => setTitle(event.target.value)} className="min-w-0 rounded-lg border border-border bg-white px-3 py-2" /></label>
      {!recurringGoalId ? <><label className="grid gap-1 text-sm">預計完成日期<input type="date" onClick={openDatePicker} value={deadline} onChange={event => setDeadline(event.target.value)} className="min-w-0 rounded-lg border border-border bg-white px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">備注<textarea rows={2} value={note} onChange={event => setNote(event.target.value)} className="min-w-0 rounded-lg border border-border bg-white px-3 py-2" /></label></> : null}
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={!title.trim()} className="min-h-11 rounded-full bg-terracotta px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{sync.saving ? '儲存中…' : '儲存修改'}</button><button type="button" onClick={() => setEditing(false)} className="min-h-11 px-3 py-2 text-sm text-muted">取消</button></div>
    </fieldset>
  </form>;
}
