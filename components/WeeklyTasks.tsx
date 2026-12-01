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

  if (ready && goals.length === 0) return null;

  return <div className="contents">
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
    <div className="space-y-2">{goals.map(goal => {
      const stopped = !!goal.stopped_at;
      const occurrences = tasks
        .filter(task => (task.recurringGoalId ?? task.weeklyGoalId) === goal.id)
        .filter(task => {
          const start = task.periodStart ?? task.occurrenceWeek;
          const end = task.periodEnd ?? task.occurrenceWeek;
          return !!start && !!end && start <= viewDate && viewDate <= end;
        })
        .sort((a, b) => (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0));

      if (viewDate < goal.starts_on) return <article key={goal.id} className="grid min-h-[68px] grid-cols-[24px_32px_minmax(0,1fr)_140px_156px] items-center gap-3 rounded-lg border border-border bg-white p-3 max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto]">
        <div className="max-[900px]:hidden" />
        <div className="max-[900px]:hidden" />
        <div className="min-w-0 max-[900px]:col-span-2">
          <div className="truncate text-[.95rem] font-bold text-ink">{goal.title}</div>
          <div className="mt-1 text-xs text-light">重複 · {cadenceLabel(goal)}完成 {goal.target_count} 次 · {shortDate(goal.starts_on)} 開始</div>
        </div>
        <div className="justify-self-end text-right text-xs font-semibold text-forest max-[900px]:col-start-2 max-[900px]:row-start-2 max-[900px]:justify-self-start">尚未開始</div>
        <details className="relative justify-self-end max-[900px]:col-start-3 max-[900px]:row-start-1">
          <summary className="inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-muted hover:bg-cream" aria-label={`管理 ${goal.title} 重複規則`}><span aria-hidden="true">•••</span></summary>
          <div className="absolute right-0 z-20 mt-1 min-w-44 rounded-lg border border-border bg-paper p-1 shadow-lift">
            <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} className="min-h-10 w-full rounded-md px-3 text-left text-sm font-bold text-[#E24B4A] hover:bg-[#FCEBEB] disabled:opacity-50">刪除重複規則</button>
          </div>
        </details>
      </article>;

      return <div key={goal.id} className="contents">{occurrences.map(task => {
        const start = task.periodStart ?? task.occurrenceWeek;
        const end = task.periodEnd ?? task.occurrenceWeek;
        return <article key={task.id} className={`grid min-h-[68px] grid-cols-[24px_32px_minmax(0,1fr)_140px_156px] items-center gap-3 rounded-lg border border-border p-3 max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto] ${task.completed ? 'bg-forest-lt/45' : 'bg-white hover:border-border-d'}`}>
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
            <details className="relative">
              <summary className="inline-flex size-10 cursor-pointer list-none items-center justify-center rounded-lg text-muted hover:bg-cream" aria-label={`管理 ${goal.title} 重複規則`}><span aria-hidden="true">•••</span></summary>
              <div className="absolute right-0 z-20 mt-1 min-w-44 rounded-lg border border-border bg-paper p-1 shadow-lift">
                <button type="button" disabled={busy} onClick={() => void deleteGoal(goal)} className="min-h-10 w-full rounded-md px-3 text-left text-sm font-bold text-[#E24B4A] hover:bg-[#FCEBEB] disabled:opacity-50">刪除重複規則</button>
              </div>
            </details>
          </div>
        </article>;
      })}</div>;
    })}</div>
  </div>;
}
