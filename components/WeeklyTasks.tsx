'use client';

import { TaskActionMenu } from './TaskActionMenu';
import { DateRangePicker } from './DateRangePicker';
import { useDeleteConfirmation } from './useDeleteConfirmation';
import { type TaskSelection, TaskSelectionControls } from './TaskBatchActions';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { useSharedTasks } from './useSharedTasks';
import { recurringRangePreview } from '@/lib/recurringPreview';
import { taskGroupRank } from '@/lib/taskViewRules';
import type { Task } from './taskStore';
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
  pending_rule: { effective_on: string; cadence_unit: RecurrenceUnit; interval_count: number; target_count: number } | null;
};

function goalDate(goal: Goal) { return new Intl.DateTimeFormat('en-CA', { timeZone: goal.time_zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

function withinCycle(goal: Goal, start: string) {
  if (goal.ends_on && start > goal.ends_on) return false;
  if (goal.stopped_at) {
    const stoppedDate = new Intl.DateTimeFormat('en-CA', { timeZone: goal.time_zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(goal.stopped_at));
    if (start > stoppedDate) return false;
  }
  return goal.active && !goal.stopped_at || start <= goalDate(goal);
}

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

export function WeeklyTasks({ refreshKey = 0, selection, selectionMode, onSelectionModeChange }: {
  refreshKey?: number;
  selection: TaskSelection;
  selectionMode: boolean;
  onSelectionModeChange: (active: boolean) => void;
}) {
  const deleteConfirmation = useDeleteConfirmation();
  const [tasks, setTasks, sync] = useSharedTasks();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [viewDate, setViewDate] = useState(localDate);
  const [rangeMode, setRangeMode] = useState(false);
  const [rangeEnd, setRangeEnd] = useState(localDate);
  const viewEnd = rangeMode ? rangeEnd : viewDate;
  const validRange = viewDate <= viewEnd;
  // Use UTC calendar dates so daylight-saving changes cannot shift the 14-day boundary.
  const overviewOnly = validRange && (Date.parse(`${viewEnd}T00:00:00Z`) - Date.parse(`${viewDate}T00:00:00Z`)) / 86_400_000 + 1 > 14;
  const [todayStamp, setTodayStamp] = useState(localDate);
  const lastToday = useRef(localDate());
  useEffect(() => {
    const rollover = () => {
      const today = localDate();
      if (today !== lastToday.current) {
        const previous = lastToday.current;
        lastToday.current = today;
        setViewDate(current => current === previous ? today : current);
      }
      setTodayStamp(goals.map(goal => goalDate(goal)).join('|') || today);
    };
    rollover();
    const timer = window.setInterval(rollover, 30000);
    window.addEventListener('focus', rollover);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', rollover); };
  }, [goals]);
  function changeViewDate(date: string) {
    if (!date) return;
    selection.clear();
    setViewDate(date);
    if (date > rangeEnd) setRangeEnd(date);
  }
  const previewIds = useRef(new Map<string, number>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const editDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (editingGoal) editDialog.current?.showModal(); }, [editingGoal]);
  const [editingTitle, setEditingTitle] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [sectionExpanded, setSectionExpanded] = useState(true);
  const completedPeriods = useRef(new Set<string>());
  const restoredSkippedTasks = useRef(false);
  useEffect(() => {
    if (!ready || restoredSkippedTasks.current || sync.loading || sync.saving || sync.error) return;
    const hasSkippedTasks = tasks.some(task => !!(task.recurringGoalId ?? task.weeklyGoalId) && !!task.archived && !task.completed);
    if (!hasSkippedTasks) return;
    restoredSkippedTasks.current = true;
    void setTasks(current => current.map(task =>
      (task.recurringGoalId ?? task.weeklyGoalId) && task.archived && !task.completed
        ? { ...task, archived: false, skippedAt: undefined }
        : task
    ));
  }, [ready, tasks, setTasks, sync.loading, sync.saving, sync.error]);
  useEffect(() => {
    if (sync.loading || sync.saving || sync.error) return;
    const periods = new Map<string, { goalId: string; complete: boolean }>();
    for (const goal of goals) {
      const occurrences = tasks.filter(task => (task.recurringGoalId ?? task.weeklyGoalId) === goal.id &&
        !!task.periodStart && !!task.periodEnd && withinCycle(goal, task.periodStart) && task.periodStart <= viewEnd && task.periodEnd >= viewDate);
      if (!occurrences.length) continue;
      const key = `${sync.userId}:${goal.id}:${viewDate}:${viewEnd}`;
      periods.set(key, { goalId: goal.id, complete: occurrences.every(task => task.completed || task.archived) });
    }
    const next = new Set<string>();
    const collapse = new Set<string>();
    periods.forEach((period, key) => {
      if (!period.complete) return;
      next.add(key);
      if (!completedPeriods.current.has(key)) collapse.add(period.goalId);
    });
    completedPeriods.current = next;
    if (collapse.size) setExpandedIds(current => {
      if (![...collapse].some(id => current.has(id))) return current;
      return new Set([...current].filter(id => !collapse.has(id)));
    });
  }, [tasks, goals, viewDate, viewEnd, sync.userId, sync.loading, sync.saving, sync.error]);

  useEffect(() => {
    let active = true;
    setReady(false);
    setError('');
    if (!sync.userId) return;
    const load = async () => {
      const client = browserAuth();
      const result = await client.from('recurring_goals')
        .select('*')
        .eq('user_id', sync.userId!)
        .order('created_at');
      if (!active) return;
      if (result.error) {
        setError('無法載入重複待辦，請稍後再試。');
        return;
      }
      const migrated = (result.data ?? []).every(goal => Object.prototype.hasOwnProperty.call(goal, 'pending_rule'));
      const generated = await client.rpc('ensure_recurring_tasks', { p_date: migrated ? null : localDate() });
      if (!active) return;
      if (generated.error) {
        setError('這個日期目前無法建立重複待辦，請稍後再試。');
        return;
      }
      const fresh = await client.from('recurring_goals').select('*').eq('user_id', sync.userId!).order('created_at');
      if (!active) return;
      if (fresh.error) throw fresh.error;
      const freshGoals = (fresh.data ?? []) as Goal[];
      setGoals(freshGoals);
      setReady(true);
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    };
    void load().catch(() => { if (active) setError('無法連線，請稍後重試。'); });
    return () => { active = false; };
  }, [sync.userId, todayStamp, revision, refreshKey]);

  async function deleteGoal(goal: Goal) {
    if (busy || !await deleteConfirmation.confirm(`刪除「${goal.title}」的整個循環？\n\n這會刪除它產生的所有待辦，並從已安排的場次中移除。場次與預約不會被刪除。此動作無法復原。`, { title: '刪除整個循環', confirm: '刪除整個循環' })) return;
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
      const result = await client.from('recurring_goals').update({ title })
        .eq('id', editingGoal.id).eq('user_id', sync.userId).select('id').single();
      if (result.error || !result.data) throw result.error ?? new Error('名稱更新失敗');
      setRevision(value => value + 1);
      setEditingGoal(null);
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
    } catch {
      setError('名稱未確認更新成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }



  function periodTasks(goalId: string): Task[] {
    const goal = goals.find(item => item.id === goalId);
    if (!goal || !validRange) return [];
    const actual = tasks.filter(task => {
      const start = task.periodStart ?? task.occurrenceWeek;
      const end = task.periodEnd ?? task.occurrenceWeek;
      return (task.recurringGoalId ?? task.weeklyGoalId) === goalId && !!start && !!end && withinCycle(goal, start) && start <= viewEnd && viewDate <= end;
    });
    if (!goal.active || goal.stopped_at) return actual;
    const today = goalDate(goal);
    const preview = recurringRangePreview(goal, viewDate > today ? viewDate : today, viewEnd);
    const virtual: Task[] = [];
    for (const period of preview.periods) {
      if (period.start <= today) continue;
      const overlapping = actual.filter(task => (task.periodStart ?? task.occurrenceWeek ?? '') <= period.end && (task.periodEnd ?? task.occurrenceWeek ?? '') >= period.start);
      if (overlapping.some(task => task.periodStart !== period.start)) continue;
      for (let number = 1; number <= period.target; number++) {
        if (overlapping.some(task => task.occurrenceNumber === number)) continue;
        const key = `${goal.id}/${period.start}/${number}`;
        if (!previewIds.current.has(key)) previewIds.current.set(key, -(previewIds.current.size + 1));
        virtual.push({ id: previewIds.current.get(key)!, recurringGoalId: goal.id,
          title: goal.title, firstNoticed: today, deadline: period.end, periodStart: period.start, periodEnd: period.end, occurrenceNumber: number });
      }
    }
    return [...actual, ...virtual];
  }

  function periodComplete(goalId: string) {
    const period = periodTasks(goalId);
    return period.length > 0 && period.every(task => task.completed);
  }
  async function completePeriod(goalId: string) {
    if (busy || selection.disabled || !sync.userId) return;
    const goal = goals.find(item => item.id === goalId);
    if (!goal) return;
    const ids = periodTasks(goalId).filter(task => !task.completed && (task.periodStart ?? task.occurrenceWeek ?? '9999') <= goalDate(goal)).map(task => task.id);
    if (!ids.length) return;
    setBusy(true);
    setError('');
    try {
      // Complete only occurrences that have reached their start date.
      const result = await browserAuth().from('tasks')
        .update({ completed: true, archived: false })
        .eq('user_id', sync.userId).in('id', ids).select('id');
      if (result.error || result.data?.length !== ids.length) throw result.error ?? new Error('Incomplete completion');
      await sync.reload();
      setExpandedIds(current => { const next = new Set(current); next.delete(goalId); return next; });
      selection.clear();
    } catch {
      setError('完成未確認成功，請重新載入後確認。');
    } finally { setBusy(false); }
  }

  async function stopGoal(goal: Goal) {
    if (busy || !await deleteConfirmation.confirm(`結束「${goal.title}」的重複？不再產生新一期，既有待辦、完成紀錄與場次安排會保留。`, { title: '結束重複', confirm: '結束重複' })) return;
    setBusy(true);
    try {
      const result = await browserAuth().rpc('stop_recurring_goal', { p_goal_id: goal.id });
      if (result.error) throw result.error;
      setRevision(value => value + 1);
    } catch { setError('結束重複未確認成功，請重新載入後再試。'); }
    finally { setBusy(false); }
  }

  async function resumeGoal(goal: Goal) {
    if (busy || !sync.userId) return;
    setBusy(true);
    setError('');
    try {
      const result = await browserAuth().from('recurring_goals').update({
        active: true, stopped_at: null, paused_at: null,
        ends_on: goal.ends_on && goal.ends_on < goalDate(goal) ? null : goal.ends_on,
      }).eq('id', goal.id).eq('user_id', sync.userId).select('id').single();
      if (result.error || !result.data) throw result.error ?? new Error('Resume failed');
      setEditingGoal(null);
      setRevision(value => value + 1);
    } catch { setError('繼續重複未確認成功，請重新載入後再試。'); }
    finally { setBusy(false); }
  }

  function archivableTasks(goal: Goal) {
    let cutoff = goalDate(goal);
    if (goal.ends_on && goal.ends_on < cutoff) cutoff = goal.ends_on;
    if (goal.stopped_at) {
      const stoppedDate = new Intl.DateTimeFormat('en-CA', { timeZone: goal.time_zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(goal.stopped_at));
      if (stoppedDate < cutoff) cutoff = stoppedDate;
    }
    return tasks.filter(task => {
      if ((task.recurringGoalId ?? task.weeklyGoalId) !== goal.id) return false;
      const start = task.periodStart ?? task.occurrenceWeek;
      return !start || start <= cutoff;
    });
  }

  const visibleGoals = goals.filter(goal => {
    const related = archivableTasks(goal);
    if (related.length > 0 && related.every(task => task.completed && task.archived)) return false;
    const viewingToday = !rangeMode && viewDate === localDate();
    const startsLater = goal.active && !goal.stopped_at && goal.starts_on > goalDate(goal);
    return validRange && (periodTasks(goal.id).length > 0 || (viewingToday && (startsLater || !goal.active || !!goal.stopped_at || (!!goal.ends_on && goal.ends_on < goalDate(goal)))));
  }).sort((a, b) => {
    return taskGroupRank(periodTasks(a.id)) - taskGroupRank(periodTasks(b.id));
  });

  const previewSnapshot = JSON.stringify(overviewOnly ? [] : visibleGoals.flatMap(goal => periodTasks(goal.id)).filter(task => task.id < 0));
  const selectableTaskIds = visibleGoals.flatMap(goal => periodTasks(goal.id)).filter(task => !task.completed && !task.archived).map(task => task.id);
  const startSelection = () => {
    selection.clear();
    onSelectionModeChange(true);
    setExpandedIds(new Set(visibleGoals.filter(goal => periodTasks(goal.id).length > 0).map(goal => goal.id)));
  };
  const registerPreviews = selection.registerPreviews;
  useEffect(() => { registerPreviews(JSON.parse(previewSnapshot) as Task[]); }, [previewSnapshot, registerPreviews]);
  useEffect(() => () => registerPreviews([]), [registerPreviews]);
  if (ready && goals.length === 0) return null;

  return <section data-task-selection-area aria-label="重複待辦" className="mb-7">
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <h2>
        <button type="button" aria-expanded={sectionExpanded} aria-controls="recurring-task-list" onClick={() => setSectionExpanded(current => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-md text-xl font-black text-ink focus-visible:outline-terracotta">
          <svg className={`size-4 shrink-0 text-muted transition-transform ${sectionExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          <span>重複待辦</span>
          <span className="text-xs font-semibold text-light">{visibleGoals.length} 項</span>
        </button>
      </h2>
      {sectionExpanded ? <div className="flex items-center justify-end gap-2">
        <div className="flex items-center justify-end gap-2 max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-1">
          <span className="shrink-0 text-xs font-medium text-muted">檢視日期</span>
          <DateRangePicker singleDate start={viewDate} end={viewEnd} onChange={(start, end) => {
            setError(''); changeViewDate(start); setRangeEnd(end); setRangeMode(start !== end);
          }} />
        </div>
        {!selectionMode ? <TaskActionMenu label="更多重複待辦操作">
          <button type="button" disabled={selection.disabled || selectableTaskIds.length === 0} onClick={startSelection} className="min-h-11 px-3 text-left font-semibold text-forest hover:bg-cream disabled:opacity-40">選取多項</button>
        </TaskActionMenu> : null}
      </div> : null}
    </div>
    {!validRange ? <p role="alert" className="mt-2 text-sm text-terracotta">結束日期不能早於開始日期。</p> : null}
    {error ? <p role="alert" className="mt-3 text-sm text-terracotta">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>重新載入</button></p> : null}
    {!ready && !error ? <p role="status" className="mt-3 text-sm text-muted">正在準備重複待辦…</p> : null}
    {sectionExpanded ? <div id="recurring-task-list">

    {selectionMode ? <div className="mt-3 flex justify-end">
      <TaskSelectionControls selection={selection} active taskIds={selectableTaskIds} onActiveChange={onSelectionModeChange} onSelectAll={ids => {
        const selectedIds = new Set(ids);
        setExpandedIds(current => {
          const next = new Set(current);
          visibleGoals.forEach(goal => {
            if (periodTasks(goal.id).some(task => selectedIds.has(task.id))) next.add(goal.id);
          });
          return next;
        });
      }} label="全選目前期間未完成的重複待辦次數" />
    </div> : null}
    <div className={`mt-3 grid min-h-12 ${overviewOnly ? "grid-cols-[minmax(0,1fr)_140px_196px]" : "grid-cols-[32px_minmax(0,1fr)_140px_196px]"} items-center gap-2 rounded-lg border border-border bg-cream-d/60 px-6 py-0.5 max-[900px]:px-3 text-xs font-medium text-muted max-[900px]:grid-cols-[minmax(0,1fr)_auto_auto]`}>
      <div className={`${overviewOnly ? "pl-16 max-[900px]:pl-0" : "col-span-2 pl-1.5"} max-[900px]:col-span-1`}>{overviewOnly ? <span className="text-xs text-muted">區間總覽</span> : '項目'}</div>
      <div className="text-center">完成進度</div>
      <div className="text-center">操作</div>
    </div>
    {overviewOnly ? <p className="mt-2 text-xs text-muted">區間總覽 · 選擇 14 天內可查看及操作明細</p> : null}
    <div className="mt-2 space-y-2">{visibleGoals.map(goal => {
      const stopped = !!goal.stopped_at;
      const cycleTasks = archivableTasks(goal);
      const cycleEnded = stopped || !goal.active || !!(goal.ends_on && goal.ends_on < goalDate(goal));
      const canArchive = cycleEnded && cycleTasks.length > 0 && cycleTasks.every(task => task.completed);
      const archiveCycle = () => {
        if (!canArchive) return;
        const ids = new Set(cycleTasks.map(task => task.id));
        void setTasks(current => current.map(task => ids.has(task.id) ? { ...task, archived: true } : task));
      };
      const allCompleted = periodComplete(goal.id);
      const occurrences = periodTasks(goal.id).sort((a,b) => (a.periodStart ?? '').localeCompare(b.periodStart ?? '') || (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0));
      const isToday = !rangeMode && viewDate === goalDate(goal);
      const startsLater = goal.active && !goal.stopped_at && goal.starts_on > viewDate;
      const hasStartedInView = (task: (typeof occurrences)[number]) => (task.periodStart ?? task.occurrenceWeek ?? '9999') <= viewDate;
      const hasActuallyStarted = (task: (typeof occurrences)[number]) => (task.periodStart ?? task.occurrenceWeek ?? '9999') <= goalDate(goal);
      const daily = goal.cadence_unit === 'day' && goal.interval_count === 1 && occurrences.length === 1;
      const actionButtons = <div className="flex shrink-0 items-center gap-1">
        {canArchive ? <button type="button" disabled={busy || sync.loading || sync.saving || !!sync.error} onClick={archiveCycle} className="min-h-9 rounded-full bg-forest px-3 text-xs font-bold text-white disabled:opacity-40">封存</button> : null}
        <div className="hidden items-center gap-1 min-[769px]:flex">
          {!canArchive ? <button type="button" disabled={busy} onClick={() => startRenaming(goal)} aria-label={`循環設定：${goal.title}`} title="循環設定" className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-cream focus-visible:outline-forest disabled:opacity-40">
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5" /></svg>
          </button> : null}

          <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} aria-label={`刪除整個循環：${goal.title}`} title="刪除整個循環" className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta disabled:opacity-40">
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
          </button>
        </div>
        <div className="min-[769px]:hidden">
        <TaskActionMenu label={`管理循環：${goal.title}`}>
            {!canArchive ? <button type="button" disabled={busy} onClick={() => startRenaming(goal)} className="min-h-11 px-3 text-left hover:bg-cream disabled:opacity-40">循環設定</button> : null}
            <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} className="min-h-11 px-3 text-left text-[#B43E2A] hover:bg-cream">刪除整個循環</button>
        </TaskActionMenu>
        </div>
      </div>;

      const periodCount = new Set(occurrences.map(task => `${task.periodStart ?? task.occurrenceWeek}/${task.periodEnd ?? task.occurrenceWeek}`)).size;
      const completed = occurrences.filter(task => task.completed).length;
      const target = periodTasks(goal.id).length;
      const progress = Math.min(100, Math.round(completed / Math.max(1, target) * 100));
      const completionOrder = [...occurrences].sort((a, b) => {
        if (!!a.completed !== !!b.completed) return a.completed ? -1 : 1;
        if (a.completed && b.completed) {
          const time = (a.completedAt ?? '').localeCompare(b.completedAt ?? '');
          if (time) return time;
        }
        return (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0);
      });
      const periodNumbers = new Map<string, number>();
      const displayNumber = new Map(completionOrder.map(task => {
        const period = `${task.periodStart ?? task.occurrenceWeek}/${task.periodEnd ?? task.occurrenceWeek}`;
        const number = (periodNumbers.get(period) ?? 0) + 1;
        periodNumbers.set(period, number);
        return [task.id, number];
      }));
      const occurrenceLabel = (task: (typeof occurrences)[number]) => {
        const samePeriod = occurrences.filter(item => item.periodStart === task.periodStart && item.periodEnd === task.periodEnd);
        return periodCount > 1 && samePeriod.length === 1
          ? dateRange(task.periodStart ?? task.occurrenceWeek, task.periodEnd ?? task.occurrenceWeek)
          : `第 ${displayNumber.get(task.id)} 次`;
      };
      const first = occurrences[0];
      const expanded = expandedIds.has(goal.id);
      const canExpand = !overviewOnly && occurrences.length > 0;
      const toggleExpanded = () => setExpandedIds(current => {
        const next = new Set(current);
        if (next.has(goal.id)) next.delete(goal.id); else next.add(goal.id);
        return next;
      });

      const renderOccurrence = (task: (typeof occurrences)[number]) => (<div key={task.id} className={`border-t border-border px-2 py-1 first:border-t-0 ${task.completed ? 'bg-forest-lt/45' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink">
              <button type="button" disabled={selection.disabled || busy || (!selectionMode && !task.completed && !hasActuallyStarted(task)) || (selectionMode && task.completed)}
                onClick={() => selectionMode ? selection.toggle(task.id) : task.completed
                  ? void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: false } : item))
                  : void selection.completeOne(task.id)}
                aria-label={selectionMode ? `選取：${goal.title} ${occurrenceLabel(task)}` : task.completed ? `取消完成：${goal.title} ${occurrenceLabel(task)}` : `標記完成：${goal.title} ${occurrenceLabel(task)}`}
                className={`inline-flex size-6 shrink-0 items-center justify-center border-2 transition-colors focus-visible:outline-2 focus-visible:outline-forest disabled:opacity-35 ${selectionMode ? 'rounded-md' : 'rounded-full'} ${selectionMode ? selection.ids.includes(task.id) ? 'border-forest bg-forest text-white' : 'border-border-d bg-white text-transparent hover:border-forest' : task.completed ? 'border-forest bg-forest text-white' : 'border-border-d bg-white text-transparent hover:border-forest'}`}>
                <svg className="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m4 10 4 4 8-9" /></svg>
              </button>
              {task.completed ? <span className="rounded bg-forest px-2 py-1 text-xs font-bold text-white">已完成</span> : null}
              <strong className={task.completed ? 'text-light line-through' : ''}>{occurrenceLabel(task)}</strong>
              {!hasStartedInView(task) ? <span className="text-xs text-muted">尚未開始</span> : null}
              {task.id >= 0 ? <TaskSessionBadge taskId={task.id} inline /> : null}
            </div>
          </div>
        </div>);
      const renderRows = (items: typeof occurrences) => {
        const periods = Array.from(items.reduce((map, task) => {
          const key = `${task.periodStart ?? task.occurrenceWeek}/${task.periodEnd ?? task.occurrenceWeek}`;
          const group = map.get(key) ?? [];
          group.push(task); map.set(key, group); return map;
        }, new Map<string, typeof occurrences>()).entries());
        return periods.map(([key, group]) => <div key={key} className="border-t border-border first:border-t-0">
          {periodCount > 1 && group.some(task => occurrenceLabel(task).startsWith('第 ')) ? <p className="px-3 pt-2 text-xs font-semibold text-muted">{dateRange(group[0].periodStart ?? group[0].occurrenceWeek, group[0].periodEnd ?? group[0].occurrenceWeek)}</p> : null}
          {[...group].sort((a, b) => taskGroupRank([a]) - taskGroupRank([b]) || displayNumber.get(a.id)! - displayNumber.get(b.id)!).map(renderOccurrence)}
        </div>);
      };
      const pendingRows = occurrences.filter(task => !task.completed && !task.archived && hasStartedInView(task));
      const futureRows = occurrences.filter(task => !task.completed && !task.archived && !hasStartedInView(task));
      const handledRows = occurrences.filter(task => task.completed);

      return <article key={goal.id}
        onClick={canExpand ? event => {
          const target = event.target as HTMLElement;
          if (target.closest('button, a, input, label, select, textarea, summary, [role="button"], [data-recurring-children]')) return;
          toggleExpanded();
        } : undefined}
        className={`rounded-lg border border-border px-6 py-3 max-[900px]:px-3 ${canExpand ? 'cursor-pointer' : ''} ${allCompleted ? 'bg-forest-lt/45' : 'bg-white'}`}>
        <div className={`grid min-h-[58px] ${overviewOnly ? "grid-cols-[minmax(0,1fr)_140px_196px] max-[900px]:grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[32px_minmax(0,1fr)_140px_196px] max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto]"} items-start gap-2`}>
          {overviewOnly ? null : <button type="button" disabled={!canExpand} aria-expanded={canExpand ? expanded : undefined} aria-label={canExpand ? `${expanded ? '收起' : '展開'}${goal.title}的每次待辦` : undefined} onClick={toggleExpanded} className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-cream focus-visible:outline-terracotta disabled:cursor-default disabled:text-border-d disabled:opacity-45 disabled:hover:bg-transparent">
              <svg className={`size-4 text-current transition-transform ${expanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>}
          <div className={`flex min-w-0 items-center gap-2 ${overviewOnly ? "pl-16 max-[900px]:col-start-1" : "max-[900px]:col-start-2"} max-[900px]:col-span-1 max-[900px]:pl-0`}>
            <div className="min-w-0 flex-1">
              <p className={`break-words text-[.95rem] font-bold leading-relaxed ${allCompleted ? 'text-forest' : 'text-ink'}`}>{allCompleted ? <span className="mr-2 inline-block rounded bg-forest px-2 py-0.5 text-xs font-bold text-white">已完成</span> : null}<span className={allCompleted ? 'line-through' : undefined}>{goal.title}</span>{startsLater || (occurrences.length > 0 && occurrences.every(task => !hasStartedInView(task))) ? <span className="ml-2 text-xs font-normal text-muted">尚未開始</span> : null}</p>
              <p className="text-xs leading-relaxed text-light">{cadenceLabel(goal)} {goal.target_count} 次{goal.starts_on > goalDate(goal) ? ` · ${goal.starts_on.replaceAll('-', '/')} 開始` : stopped || !goal.active ? ' · 已停止' : goal.ends_on && goal.ends_on < goalDate(goal) ? ' · 已到期' : goal.ends_on ? ` · 至 ${goal.ends_on.replaceAll('-', '/')}` : <span className="ml-1.5 inline-flex align-middle" role="img" aria-label="持續重複" title="持續重複"><svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3" /></svg></span>}</p>
        {occurrences.length > 0 ? <div
          className="grid min-h-11 grid-cols-[8rem_minmax(0,1fr)] max-[900px]:grid-cols-1 max-[900px]:gap-2 items-center gap-3 mt-1 rounded-md">

          <p className="whitespace-nowrap text-xs font-semibold tabular-nums text-muted">{periodCount > 1 ? `共 ${periodCount} ${goal.interval_count === 1 ? ({ day: "天", week: "週", month: "個月" }[goal.cadence_unit]) : "期"}` : `${daily && isToday ? '今天 ' : '這期 '}${dateRange(first?.periodStart ?? first?.occurrenceWeek, first?.periodEnd ?? first?.occurrenceWeek)}`}</p>
          <div className="h-1 overflow-hidden bg-border" role="progressbar" aria-label={`${goal.title}完成進度`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={completed}>
            <div className="h-full bg-forest" style={{ width: `${progress}%` }} />
          </div>
        </div> : null}
              {goal.pending_rule ? <p className="mt-1 text-xs text-forest">從 {goal.pending_rule.effective_on} 起：{cadenceLabel({ ...goal, ...goal.pending_rule })}完成 {goal.pending_rule.target_count} 次</p> : null}
            </div>
          </div>
          {!startsLater && target ? <p className={`self-center text-center text-xs font-bold text-forest ${overviewOnly ? "col-start-2 max-[900px]:col-start-1" : "col-start-3 max-[900px]:col-start-2"} max-[900px]:row-start-2 max-[900px]:col-span-2 max-[900px]:text-left`}>{rangeMode ? <><span className="block">已完成 {completed} 次</span><span className="block font-normal text-muted">區間共 {target} 次</span></> : <>完成 {completed}／{target} 次</>}</p> : null}
          <div className={`self-center justify-self-center max-[900px]:self-start max-[900px]:justify-self-end ${overviewOnly ? "col-start-3 max-[900px]:col-start-2" : "col-start-4 max-[900px]:col-start-3"} max-[900px]:row-start-1`}>{actionButtons}</div>
        </div>
        {cycleEnded && allCompleted && !canArchive ? <p className={`mt-1 text-xs text-muted ${overviewOnly ? "ml-16 max-[900px]:ml-0" : "ml-[104px] max-[900px]:ml-10"}`}>其他期尚有 {cycleTasks.filter(task => !task.completed).length} 次未完成，全部完成後可封存。</p> : null}
        {!overviewOnly && occurrences.length === 1 && !expanded ? <div className="ml-10">{occurrences[0].id >= 0 ? <TaskSessionBadge taskId={occurrences[0].id} inline /> : null}</div> : null}
        {expanded && canExpand ? <div data-recurring-children className="mt-2 ml-10 cursor-auto border-y border-border">
          {renderRows(pendingRows)}
          {renderRows(futureRows)}
          {renderRows(handledRows)}
        </div> : null}
      </article>;
    })}{visibleGoals.length === 0 && ready ? <p className="p-4 text-sm text-muted">目前沒有符合日期的重複待辦。</p> : null}</div>
    </div> : null}
    {editingGoal ? <dialog ref={editDialog} onCancel={e => { if (busy) e.preventDefault(); else setEditingGoal(null); }} className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-lg bg-paper p-0 backdrop:bg-black/35">
      <form onSubmit={saveGoalTitle} role="dialog" aria-modal="true" aria-labelledby="rename-recurring-title" className="w-full max-w-md rounded-lg border border-border bg-paper p-5 shadow-lift">
        <h2 id="rename-recurring-title" className="text-lg font-black text-ink">循環設定</h2>
        <label className="mt-4 grid gap-1.5 text-sm font-bold text-muted">名稱
          <input autoFocus required maxLength={200} value={editingTitle} onChange={event => setEditingTitle(event.target.value)} className="min-h-11 rounded-lg border border-border bg-white px-3 text-base font-normal text-ink outline-none focus:border-forest" />
        </label>
        {editingGoal.active && !editingGoal.stopped_at && (!editingGoal.ends_on || editingGoal.ends_on >= goalDate(editingGoal)) ? <div className="mt-5 border-t border-border pt-3">
          <button type="button" disabled={busy} onClick={() => { const goal = editingGoal; setEditingGoal(null); void stopGoal(goal); }} className="min-h-11 text-sm font-semibold text-[#B43E2A] underline hover:text-[#E24B4A] disabled:opacity-40">結束重複</button>
          <p className="text-xs text-muted">不再新增下一期，已有待辦與完成紀錄保留。</p>
        </div> : <div className="mt-5 border-t border-border pt-3">
          <button type="button" disabled={busy} onClick={() => void resumeGoal(editingGoal)} className="min-h-11 text-sm font-semibold text-forest underline disabled:opacity-40">繼續重複</button>
          <p className="text-xs text-muted">恢復原本頻率，從目前這期繼續，不補建停掉期間的待辦。{editingGoal.ends_on && editingGoal.ends_on < goalDate(editingGoal) ? '原截止日期已過，恢復後將持續重複。' : ''}</p>
        </div>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => setEditingGoal(null)} className="min-h-10 rounded-lg px-4 text-sm font-bold text-muted disabled:opacity-50">取消</button>
          <button type="submit" disabled={busy || !editingTitle.trim()} className="min-h-10 rounded-lg bg-forest px-4 text-sm font-bold text-white disabled:opacity-50">{busy ? '儲存中…' : '儲存'}</button>
        </div>
      </form>
    </dialog> : null}
    {deleteConfirmation.dialog}
  </section>;
}
