'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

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
      setSelectedIds(current => current.filter(id => {
        const task = tasks.find(item => item.id === id);
        return task && (task.recurringGoalId ?? task.weeklyGoalId) !== goal.id;
      }));
      window.dispatchEvent(new Event('zashipao-cloud-tasks-updated'));
      setRevision(value => value + 1);
    } catch {
      setError('刪除未確認成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }

  async function completeSelected() {
    if (!selectedIds.length) return;
    const selected = new Set(selectedIds);
    const saved = await setTasks(current => current.map(task => selected.has(task.id) ? { ...task, completed: true } : task));
    if (saved) setSelectedIds([]);
  }

  if (ready && goals.length === 0) return null;

  return <section aria-label="重複待辦" className="mb-7">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-baseline gap-2">
          <h2 className="text-xl font-black text-ink">重複待辦</h2>
          <span className="text-xs font-semibold text-light">{goals.length} 項</span>
        </div>
        <p className="mt-1 text-sm text-muted">每個規則依自己的日期區間計算。</p>
      </div>
      <div className="grid justify-items-start gap-1 sm:justify-items-end">
        <label className="grid gap-1 text-xs font-semibold text-muted">查看日期
          <input type="date" value={viewDate} onChange={event => setViewDate(event.target.value)} className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
        </label>
        {viewDate !== localDate() ? <button type="button" onClick={() => setViewDate(localDate())} className="text-sm font-bold text-forest underline">回到今天</button> : null}
      </div>
    </div>
    {error ? <p role="alert" className="mt-3 text-sm text-terracotta">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>重新載入</button></p> : null}
    {!ready && !error ? <p role="status" className="mt-3 text-sm text-muted">正在準備重複待辦…</p> : null}
    <div className="mt-3 space-y-2">{goals.map(goal => {
      const upcoming = viewDate < goal.starts_on;
      const stopped = !!goal.stopped_at;
      if (upcoming) return <article key={goal.id} className="rounded-lg border border-border bg-white p-2">
        <div className="flex items-center gap-2">
          <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-baseline gap-x-2 px-2 py-1">
            <p className="truncate text-[.95rem] font-bold leading-relaxed text-ink">{goal.title}</p>
            <p className="text-xs leading-relaxed text-light">{cadenceLabel(goal)}完成 {goal.target_count} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</p>
            <p className="ml-auto text-xs font-semibold text-forest">{shortDate(goal.starts_on)} 開始</p>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label={`刪除 ${goal.title}`}
            title="刪除"
            onClick={() => void deleteGoal(goal)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta disabled:opacity-50"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
          </button>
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? '收起' : '展開'}${goal.title}的每次待辦，共 ${target} 項`}
            onClick={() => setExpandedIds(current => {
              const next = new Set(current);
              if (next.has(goal.id)) next.delete(goal.id); else next.add(goal.id);
              return next;
            })}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-left focus-visible:outline-terracotta"
          >
            <svg className={`size-4 shrink-0 text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
              <span className="truncate text-[.95rem] font-bold leading-relaxed text-ink">{goal.title}</span>
              <span className="text-xs leading-relaxed text-light">{cadenceLabel(goal)}完成 {goal.target_count} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label={`刪除 ${goal.title}`}
            title="刪除"
            onClick={() => void deleteGoal(goal)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta disabled:opacity-50"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
          </button>
        </div>
        <div className="grid grid-cols-[auto_minmax(4rem,1fr)_auto] items-center gap-3 px-2 pb-1">
          <p className="text-xs font-semibold text-muted">{dateRange(first?.periodStart ?? first?.occurrenceWeek, first?.periodEnd ?? first?.occurrenceWeek)}</p>
          <div className="h-1 overflow-hidden bg-border" role="progressbar" aria-label={`${goal.title}完成進度`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={completed}>
            <div className="h-full bg-forest" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs font-bold text-forest">{completed}／{target} 次</p>
        </div>
        {expanded ? <div className="mt-2 border-y border-border">{occurrences.map(task => <div key={task.id} className="border-t border-border py-3 first:border-t-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-h-11 items-center gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  aria-label={`選取 ${goal.title}第 ${task.occurrenceNumber} 次`}
                  disabled={sync.loading || sync.saving || !!sync.error || busy || !!task.completed || !!task.archived}
                  checked={!task.completed && selectedIds.includes(task.id)}
                  onChange={() => setSelectedIds(current => current.includes(task.id) ? current.filter(id => id !== task.id) : [...current, task.id])}
                  className="size-5 shrink-0 cursor-pointer accent-forest disabled:cursor-default disabled:opacity-40"
                />
                <strong className={task.completed ? 'text-light line-through' : ''}>第 {task.occurrenceNumber} 次</strong>
                {task.completed ? <span className="text-xs font-bold text-forest">已完成</span> : null}
              </div>
              {!task.completed && !task.archived ? <Link className="min-h-11 rounded-full border border-border px-3 py-2 text-sm font-bold leading-6 text-forest" href={`/sessions?tasks=${task.id}`}>選擇場次</Link> : null}
            </div>
            <TaskSessionBadge taskId={task.id} />
          </div>)}</div> : null}
      </article>;
    })}</div>
    {selectedIds.length ? <div className="fixed bottom-4 left-1/2 z-40 flex w-[min(760px,94vw)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-lg border border-border bg-paper p-4 shadow-lift" role="region" aria-label="已選重複待辦操作">
      <span className="text-sm font-bold">已選 {selectedIds.length} 件</span>
      <button type="button" disabled={sync.loading || sync.saving || !!sync.error || busy} className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-40" onClick={() => void completeSelected()}>標記完成</button>
      <Link className="rounded-lg bg-terracotta px-4 py-2 text-sm font-bold text-ink" href={`/sessions?tasks=${selectedIds.join(',')}`}>選擇場次（已選 {selectedIds.length} 件）</Link>
      <button type="button" className="px-3 py-2 text-sm text-muted" onClick={() => setSelectedIds([])}>取消選取</button>
    </div> : null}
  </section>;
}
