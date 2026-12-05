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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [sectionExpanded, setSectionExpanded] = useState(true);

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
      setExpandedIds(current => {
        const next = new Set(current);
        next.delete(goal.id);
        return next;
      });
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

  const visibleGoals = goals.filter(goal => {
    if (viewDate < goal.starts_on) return true;
    return tasks.some(task => {
      if ((task.recurringGoalId ?? task.weeklyGoalId) !== goal.id) return false;
      const start = task.periodStart ?? task.occurrenceWeek;
      const end = task.periodEnd ?? task.occurrenceWeek;
      return !!start && !!end && start <= viewDate && viewDate <= end;
    });
  });

  return <section aria-label="重複代辦" className="mb-7">
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <h2>
        <button type="button" aria-expanded={sectionExpanded} aria-controls="recurring-task-list" onClick={() => setSectionExpanded(current => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-md text-xl font-black text-ink focus-visible:outline-terracotta">
          <svg className={`size-4 shrink-0 text-muted transition-transform ${sectionExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          <span>重複代辦</span>
          <span className="text-xs font-semibold text-light">{visibleGoals.length} 項</span>
        </button>
      </h2>
      {sectionExpanded ? <div className="flex flex-wrap items-center justify-end gap-2">
        <label className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-light transition-colors focus-within:border-forest">
          <span className="whitespace-nowrap">查看日期</span>
          <input type="date" value={viewDate} onChange={event => setViewDate(event.target.value)} className="w-[8.75rem] bg-transparent text-sm font-semibold text-ink outline-none" />
        </label>
        {viewDate !== localDate() ? <button type="button" onClick={() => setViewDate(localDate())} className="min-h-10 rounded-lg px-2 text-xs font-bold text-forest hover:bg-forest-lt">回到今天</button> : null}
      </div> : null}
    </div>
    {error ? <p role="alert" className="mt-3 text-sm text-terracotta">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>重新載入</button></p> : null}
    {!ready && !error ? <p role="status" className="mt-3 text-sm text-muted">正在準備重複待辦…</p> : null}
    {sectionExpanded ? <div id="recurring-task-list">
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)_145px_80px] items-center gap-3 rounded-lg border border-border bg-cream-d px-3 py-2 text-xs font-bold text-muted max-[520px]:hidden">
      <div className="pl-8">項目</div>
      <div className="text-center">本期進度</div>
      <div className="text-right">操作</div>
    </div>
    <div className="mt-2 space-y-2">{visibleGoals.map(goal => {
      const upcoming = viewDate < goal.starts_on;
      const stopped = !!goal.stopped_at;
      const actionButtons = <div className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={() => startRenaming(goal)} className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:text-forest" aria-label={`重新命名 ${goal.title}`} title="重新命名">
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5" /></svg>
        </button>
        <button type="button" disabled={busy} aria-label={`刪除 ${goal.title}`} title="刪除" onClick={() => void deleteGoal(goal)} className="inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta disabled:opacity-50">
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
        </button>
      </div>;

      if (upcoming) return <article key={goal.id} className="rounded-lg border border-border bg-white p-2">
        <div className="grid min-h-[58px] grid-cols-[minmax(0,1fr)_145px_80px] items-center gap-3 max-[520px]:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-baseline gap-x-2 px-2 py-1">
            <p className="truncate text-[.95rem] font-bold leading-relaxed text-ink">{goal.title}</p>
            <p className="text-xs leading-relaxed text-light">{cadenceLabel(goal)}完成 {goal.target_count} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</p>
          </div>
          <p className="text-center text-sm font-semibold text-muted max-[520px]:col-start-1 max-[520px]:px-2 max-[520px]:text-left">{shortDate(goal.starts_on)} 開始</p>
          <div className="justify-self-end max-[520px]:col-start-2 max-[520px]:row-span-2 max-[520px]:row-start-1">{actionButtons}</div>
        </div>
      </article>;

      const occurrences = tasks
        .filter(task => (task.recurringGoalId ?? task.weeklyGoalId) === goal.id)
        .filter(task => {
          const start = task.periodStart ?? task.occurrenceWeek;
          const end = task.periodEnd ?? task.occurrenceWeek;
          return !!start && !!end && start <= viewDate && viewDate <= end;
        })
        .sort((a, b) => (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0));
      if (occurrences.length === 0) return null;
      const completed = occurrences.filter(task => task.completed).length;
      const target = occurrences.length;
      const progress = Math.min(100, Math.round(completed / Math.max(1, target) * 100));
      const first = occurrences[0];
      const expanded = expandedIds.has(goal.id);

      return <article key={goal.id} className="rounded-lg border border-border bg-white p-2">
        <div className="grid min-h-11 grid-cols-[minmax(0,1fr)_145px_80px] items-center gap-3 max-[520px]:grid-cols-[minmax(0,1fr)_auto]">
          <button type="button" aria-expanded={expanded} aria-label={`${expanded ? '收起' : '展開'}${goal.title}的每次待辦，共 ${target} 項`} onClick={() => setExpandedIds(current => {
            const next = new Set(current);
            if (next.has(goal.id)) next.delete(goal.id); else next.add(goal.id);
            return next;
          })} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-left focus-visible:outline-terracotta">
            <svg className={`size-4 shrink-0 text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
              <span className="truncate text-[.95rem] font-bold leading-relaxed text-ink">{goal.title}</span>
              <span className="text-xs leading-relaxed text-light">{cadenceLabel(goal)}完成 {goal.target_count} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</span>
            </span>
          </button>
          <p className="text-center text-xs font-bold text-forest max-[520px]:col-start-1 max-[520px]:px-2 max-[520px]:text-left">{completed}／{target} 次</p>
          <div className="justify-self-end max-[520px]:col-start-2 max-[520px]:row-span-2 max-[520px]:row-start-1">{actionButtons}</div>
        </div>
        <div className="grid grid-cols-[auto_minmax(4rem,1fr)] items-center gap-3 px-2 pb-1">
          <p className="text-sm font-semibold text-muted">{dateRange(first?.periodStart ?? first?.occurrenceWeek, first?.periodEnd ?? first?.occurrenceWeek)}</p>
          <div className="h-1 overflow-hidden bg-border" role="progressbar" aria-label={`${goal.title}完成進度`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={completed}>
            <div className="h-full bg-forest" style={{ width: `${progress}%` }} />
          </div>
        </div>
        {expanded ? <div className="mt-2 border-y border-border">{occurrences.map(task => <div key={task.id} className={`border-t border-border px-2 py-3 first:border-t-0 ${task.completed ? 'bg-forest-lt/45' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-h-11 items-center gap-3 text-sm text-ink">
              <button type="button" aria-pressed={!!task.completed} aria-label={`${task.completed ? '已完成' : '標記完成'}：${goal.title}第 ${task.occurrenceNumber} 次`} title={task.completed ? '已完成' : '標記完成'} disabled={sync.loading || sync.saving || !!sync.error || busy || !!task.archived || !!task.completed} onClick={() => void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: true } : item))} className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-40 ${task.completed ? 'border-forest bg-forest text-white' : 'border-border-d bg-white hover:border-forest'}`}>
                {task.completed ? <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : null}
              </button>
              {task.completed ? <span className="rounded bg-forest px-2 py-1 text-xs font-bold text-white">已完成</span> : null}
              <strong className={task.completed ? 'text-light line-through' : ''}>第 {task.occurrenceNumber} 次</strong>
            </div>
            {!task.completed && !task.archived ? <Link className="min-h-11 rounded-full border border-border px-3 py-2 text-sm font-bold leading-6 text-forest" href={`/sessions?tasks=${task.id}`}>選擇場次</Link> : null}
            {task.completed ? <button type="button" disabled={sync.loading || sync.saving || !!sync.error || busy} className="min-h-11 px-2 text-xs text-muted underline disabled:opacity-40" onClick={() => void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: false } : item))}>取消完成</button> : null}
          </div>
          <TaskSessionBadge taskId={task.id} />
        </div>)}</div> : null}
      </article>;
    })}</div>
    </div> : null}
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
