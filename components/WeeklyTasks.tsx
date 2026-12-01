'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { useSharedTasks } from './useSharedTasks';
import { TaskSessionBadge } from './TaskSessionBadge';

type RecurrenceUnit = 'day' | 'week' | 'month';
type Goal = {
  id: string;
  title: string;
  cadence_unit: RecurrenceUnit;
  interval_count: number;
  target_count: number;
  starts_on: string;
  ends_on: string | null;
  time_zone: string;
  active: boolean;
  stopped_at: string | null;
};

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function shortDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(date);
}

function dateRange(start?: string, end?: string) {
  if (!start || !end) return '尚未建立這段期間';
  return start === end ? shortDate(start) : `${shortDate(start)}–${shortDate(end)}`;
}

function cadenceLabel(goal: Goal) {
  if (goal.interval_count === 1) return { day: '每天', week: '每週', month: '每月' }[goal.cadence_unit];
  const unit = goal.cadence_unit === 'month' ? '個月' : goal.cadence_unit === 'week' ? '週' : '天';
  return `每 ${goal.interval_count} ${unit}`;
}

export function WeeklyTasks({ refreshKey = 0 }: { refreshKey?: number }) {
  const [tasks, setTasks, sync] = useSharedTasks();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [viewDate, setViewDate] = useState(localDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  useEffect(() => {
    let active = true;
    setReady(false);
    setError('');
    if (!sync.userId) return;
    const load = async () => {
      const client = browserAuth();
      const result = await client.from('recurring_goals')
        .select('id,title,cadence_unit,interval_count,target_count,starts_on,ends_on,time_zone,active,stopped_at')
        .eq('user_id', sync.userId!)
        .order('created_at');
      if (!active) return;
      if (result.error) {
        setError('重複待辦尚未就緒，請確認 Preview 使用 staging 資料庫。');
        return;
      }
      setGoals((result.data ?? []) as Goal[]);
      const generated = await client.rpc('ensure_recurring_tasks', { p_date: viewDate });
      if (!active) return;
      if (generated.error) {
        setError('這個日期目前無法建立重複待辦，請稍後再試。');
        return;
      }
      setReady(true);
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    };
    void load().catch(() => { if (active) setError('無法連線，請稍後重試。'); });
    return () => { active = false; };
  }, [sync.userId, viewDate, revision, refreshKey]);

  async function deleteGoal(goal: Goal) {
    if (busy || !window.confirm(`刪除「${goal.title}」？\n\n這會刪除它產生的所有待辦，並從已安排的場次中移除。場次與預約不會被刪除。此動作無法復原。`)) return;
    setBusy(true);
    setError('');
    try {
      const { error: deleteError } = await browserAuth().rpc('delete_recurring_goal', { p_goal_id: goal.id });
      if (deleteError) throw deleteError;
      setGoals(current => current.filter(item => item.id !== goal.id));
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
      setRevision(value => value + 1);
    } catch {
      setError('刪除未確認成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }

  function startRenaming(goal: Goal) {
    setEditingGoal(goal);
    setEditingTitle(goal.title);
  }

  async function saveGoalTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingGoal || busy || !sync.userId) return;
    const title = editingTitle.trim();
    if (!title) return;

    setBusy(true);
    setError('');
    try {
      const client = browserAuth();
      const goalResult = await client.from('recurring_goals')
        .update({ title })
        .eq('user_id', sync.userId)
        .eq('id', editingGoal.id)
        .select('id');
      if (goalResult.error || goalResult.data?.length !== 1) throw goalResult.error ?? new Error('Incomplete goal update');

      const taskResult = await client.from('tasks')
        .update({ title })
        .eq('user_id', sync.userId)
        .eq('recurring_goal_id', editingGoal.id);
      if (taskResult.error) throw taskResult.error;

      setGoals(current => current.map(goal => goal.id === editingGoal.id ? { ...goal, title } : goal));
      setEditingGoal(null);
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    } catch {
      setError('名稱未確認更新成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }

  if (ready && goals.length === 0) return null;

  return <section aria-label="重複代辦" className="mb-6">
    <div className="mb-3">
      <h2 className="text-xl font-black text-ink">重複代辦</h2>
    </div>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-cream px-3 py-2">
      <p className="text-xs leading-relaxed text-muted">重複事項依查看日期顯示；每一次都可獨立完成或安排場次。</p>
      <div className="grid justify-items-start gap-1 sm:justify-items-end">
        <label className="flex items-center gap-2 text-xs font-semibold text-muted">查看日期
          <input type="date" value={viewDate} onChange={event => setViewDate(event.target.value)} className="min-h-10 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
        </label>
        {viewDate !== localDate() ? <button type="button" onClick={() => setViewDate(localDate())} className="text-xs font-bold text-forest underline">回到今天</button> : null}
      </div>
    </div>
    {error ? <p role="alert" className="mb-2 text-sm text-terracotta">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>重新載入</button></p> : null}
    {!ready && !error ? <p role="status" className="mb-2 text-sm text-muted">正在準備重複待辦…</p> : null}
    <div className="grid grid-cols-[24px_32px_minmax(0,1fr)_140px_196px] items-center gap-3 rounded-lg border border-border bg-cream-d px-3 py-2 text-xs font-bold text-muted max-[900px]:hidden">
      <div />
      <div />
      <div>項目</div>
      <div className="text-right">期間</div>
      <div className="text-right">操作</div>
    </div>
    <div className="mt-2 space-y-2">{goals.map(goal => {
      const stopped = !!goal.stopped_at;
      const occurrences = tasks
        .filter(task => (task.recurringGoalId ?? task.weeklyGoalId) === goal.id)
        .filter(task => {
          const start = task.periodStart ?? task.occurrenceWeek;
          const end = task.periodEnd ?? task.occurrenceWeek;
          return !!start && !!end && start <= viewDate && viewDate <= end;
        })
        .sort((a, b) => (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0));

      if (viewDate < goal.starts_on) return <article key={goal.id} className="grid min-h-[68px] grid-cols-[24px_32px_minmax(0,1fr)_140px_196px] items-center gap-3 rounded-lg border border-border bg-white p-3 max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto]">
        <div className="max-[900px]:hidden" />
        <div className="max-[900px]:hidden" />
        <div className="min-w-0 max-[900px]:col-span-2">
          <div className="truncate text-[.95rem] font-bold text-ink">{goal.title}</div>
          <div className="mt-1 text-xs text-light">重複 · {cadenceLabel(goal)}完成 {goal.target_count} 次 · {shortDate(goal.starts_on)} 開始</div>
        </div>
        <div className="justify-self-end text-right text-xs font-semibold text-forest max-[900px]:col-start-2 max-[900px]:row-start-2 max-[900px]:justify-self-start">尚未開始</div>
        <div className="flex items-center justify-end gap-1 max-[900px]:col-start-3 max-[900px]:row-start-1">
          <button type="button" onClick={() => startRenaming(goal)} className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:text-forest" aria-label={`重新命名 ${goal.title}`} title="重新命名">
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
          </button>
          <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:bg-[#FCEBEB] hover:text-[#E24B4A] disabled:opacity-50" aria-label={`刪除 ${goal.title} 重複規則`} title="刪除重複規則">
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
          </button>
        </div>
      </article>;

      return <div key={goal.id} className="contents">{occurrences.map(task => {
        const start = task.periodStart ?? task.occurrenceWeek;
        const end = task.periodEnd ?? task.occurrenceWeek;
        return <article key={task.id} className={`grid min-h-[68px] grid-cols-[24px_32px_minmax(0,1fr)_140px_196px] items-center gap-3 rounded-lg border border-border p-3 max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto] ${task.completed ? 'bg-forest-lt/45' : 'bg-white hover:border-border-d'}`}>
          <div className="max-[900px]:hidden" />
          <button
            type="button"
            aria-pressed={!!task.completed}
            aria-label={`${task.completed ? '已完成' : '標記完成'}：${goal.title}第 ${task.occurrenceNumber} 次`}
            title={task.completed ? '已完成' : '標記完成'}
            disabled={sync.loading || sync.saving || !!sync.error || busy || !!task.archived || !!task.completed}
            onClick={() => void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: true } : item))}
            className={`inline-flex size-5 items-center justify-center justify-self-center rounded-full border transition-colors disabled:opacity-60 ${task.completed ? 'border-forest bg-forest text-white' : 'border-border-d bg-white hover:border-forest'}`}
          >
            {task.completed ? <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : null}
          </button>
          <div className="min-w-0">
            <div className={`flex min-w-0 items-center gap-2 text-[.95rem] font-bold ${task.completed ? 'text-forest line-through' : 'text-ink'}`}>
              {task.completed ? <span className="shrink-0 rounded bg-forest px-1.5 py-0.5 text-[.68rem] text-white no-underline">已完成</span> : null}
              <span className="truncate">{goal.title}</span>
            </div>
            <div className="mt-1 text-xs text-light">重複 · {cadenceLabel(goal)}完成 {goal.target_count} 次 · {dateRange(start, end)} · 第 {task.occurrenceNumber ?? '—'} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</div>
            <TaskSessionBadge taskId={task.id} />
          </div>
          <div className="justify-self-end text-right text-xs font-semibold text-muted max-[900px]:col-start-2 max-[900px]:row-start-2 max-[900px]:justify-self-start max-[900px]:text-left">{dateRange(start, end)}</div>
          <div className="flex items-center justify-end gap-1 max-[900px]:col-start-3 max-[900px]:row-start-1">
            {!task.completed && !task.archived ? <Link className="min-h-10 whitespace-nowrap rounded-full border border-border px-3 py-2 text-xs font-bold text-forest" href={`/sessions?tasks=${task.id}`}>選擇場次</Link> : null}
            {task.completed ? <button type="button" disabled={sync.loading || sync.saving || !!sync.error || busy} className="min-h-10 whitespace-nowrap px-2 text-xs text-muted underline disabled:opacity-40" onClick={() => void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: false } : item))}>取消完成</button> : null}
            <button type="button" onClick={() => startRenaming(goal)} className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:text-forest" aria-label={`重新命名 ${goal.title}`} title="重新命名">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
            </button>
            <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:bg-[#FCEBEB] hover:text-[#E24B4A] disabled:opacity-50" aria-label={`刪除 ${goal.title} 重複規則`} title="刪除重複規則">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
            </button>
          </div>
        </article>;
      })}</div>;
    })}</div>
    {editingGoal ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setEditingGoal(null); }}>
      <form onSubmit={saveGoalTitle} role="dialog" aria-modal="true" aria-labelledby="rename-recurring-title" className="w-full max-w-md rounded-lg border border-border bg-paper p-5 shadow-lift">
        <h2 id="rename-recurring-title" className="text-lg font-black text-ink">重新命名重複待辦</h2>
        <label className="mt-4 grid gap-1.5 text-sm font-bold text-muted">名稱
          <input autoFocus required maxLength={200} value={editingTitle} onChange={event => setEditingTitle(event.target.value)} className="min-h-11 rounded-lg border border-border bg-white px-3 text-base font-normal text-ink outline-none focus:border-forest" />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => setEditingGoal(null)} className="min-h-10 rounded-lg px-4 text-sm font-bold text-muted disabled:opacity-50">取消</button>
          <button type="submit" disabled={busy || !editingTitle.trim()} className="min-h-10 rounded-lg bg-forest px-4 text-sm font-bold text-white disabled:opacity-50">{busy ? '儲存中…' : '儲存'}</button>
        </div>
      </form>
    </div> : null}
  </section>;
}
