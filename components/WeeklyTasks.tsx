'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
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
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUnit, setEditUnit] = useState<RecurrenceUnit>('week');
  const [editInterval, setEditInterval] = useState(1);
  const [editTarget, setEditTarget] = useState(1);
  const [editStartsOn, setEditStartsOn] = useState(localDate);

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

  function beginEdit(goal: Goal) {
    setEditingId(goal.id);
    setEditTitle(goal.title);
    setEditUnit(goal.cadence_unit);
    setEditInterval(goal.interval_count);
    setEditTarget(goal.target_count);
    setEditStartsOn(localDate());
    setNotice('');
  }

  async function saveRule(event: FormEvent<HTMLFormElement>, goal: Goal) {
    event.preventDefault();
    if (busy || !editTitle.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: updateError } = await browserAuth().rpc('update_recurring_goal_v2', {
        p_goal_id: goal.id,
        p_title: editTitle.trim(),
        p_cadence_unit: editUnit,
        p_interval_count: editInterval,
        p_target_count: editTarget,
        p_starts_on: editStartsOn,
        p_ends_on: goal.ends_on,
        p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || goal.time_zone || 'UTC'
      });
      if (updateError) throw updateError;
      setEditingId(null);
      setNotice(`新規則會從 ${data} 開始，已建立的期間不受影響。`);
      setRevision(value => value + 1);
    } catch {
      setError('調整未確認成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }

  async function stopGoal(goal: Goal) {
    if (busy || !window.confirm(`停止「${goal.title}」未來的重複待辦？已建立的紀錄會保留。`)) return;
    setBusy(true);
    setError('');
    try {
      const { error: stopError } = await browserAuth().rpc('stop_recurring_goal', { p_goal_id: goal.id });
      if (stopError) throw stopError;
      setEditingId(null);
      setNotice('已停止未來重複，過去紀錄與既有預約均已保留。');
      setRevision(value => value + 1);
    } catch {
      setError('停止未確認成功，請重新載入後再試。');
    } finally {
      setBusy(false);
    }
  }

  if (ready && goals.length === 0) return null;

  return <section aria-label="重複待辦" className="mb-6 rounded-lg border border-border bg-paper p-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-black text-ink">重複待辦</h2>
        <p className="mt-1 text-sm text-muted">每個規則依自己的日期區間計算。</p>
      </div>
      <div className="grid justify-items-start gap-1 sm:justify-items-end">
        <label className="grid gap-1 text-xs font-semibold text-muted">查看日期
          <input type="date" value={viewDate} onChange={event => setViewDate(event.target.value)} className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
        </label>
        {viewDate !== localDate() ? <button type="button" onClick={() => setViewDate(localDate())} className="text-sm font-bold text-forest underline">回到今天</button> : null}
      </div>
    </div>
    {notice ? <p role="status" className="mt-3 text-sm text-forest">{notice}</p> : null}
    {error ? <p role="alert" className="mt-3 text-sm text-terracotta">{error} <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>重新載入</button></p> : null}
    {!ready && !error ? <p role="status" className="mt-3 text-sm text-muted">正在準備重複待辦…</p> : null}
    <div className="mt-4 space-y-3">{goals.map(goal => {
      const occurrences = tasks
        .filter(task => (task.recurringGoalId ?? task.weeklyGoalId) === goal.id)
        .filter(task => {
          const start = task.periodStart ?? task.occurrenceWeek;
          const end = task.periodEnd ?? task.occurrenceWeek;
          return !!start && !!end && start <= viewDate && viewDate <= end;
        })
        .sort((a, b) => (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0));
      const completed = occurrences.filter(task => task.completed).length;
      const target = occurrences.length || goal.target_count;
      const progress = Math.min(100, Math.round(completed / Math.max(1, target) * 100));
      const first = occurrences[0];
      const stopped = !!goal.stopped_at;
      return <article key={goal.id} className="rounded-xl border border-border bg-cream p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-ink">{goal.title}</h3>
            <p className="mt-1 text-sm text-muted">{cadenceLabel(goal)}完成 {goal.target_count} 次{stopped ? ' · 已停止' : !goal.active ? ' · 已暫停' : ''}</p>
          </div>
          {!stopped ? <div className="flex flex-wrap gap-3 text-sm">
            <button type="button" disabled={busy} onClick={() => editingId === goal.id ? setEditingId(null) : beginEdit(goal)} className="font-bold text-forest underline">調整未來規則</button>
            <button type="button" disabled={busy} onClick={() => void stopGoal(goal)} className="text-muted underline">停止重複</button>
          </div> : null}
        </div>
        {editingId === goal.id ? <form onSubmit={event => void saveRule(event, goal)} className="mt-4 grid grid-cols-3 gap-3 border-y border-border py-4 max-[760px]:grid-cols-1">
          <label className="col-span-3 grid gap-1 text-xs font-bold text-muted max-[760px]:col-span-1">名稱
            <input value={editTitle} onChange={event => setEditTitle(event.target.value)} maxLength={200} required className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
          </label>
          <label className="grid gap-1 text-xs font-bold text-muted">重複頻率
            <span className="flex min-h-11 items-center rounded-lg border border-border bg-white pl-3">
              <span className="text-sm font-normal text-muted">每</span>
              <input type="number" min={1} max={12} value={editInterval} onChange={event => setEditInterval(Math.max(1, Math.min(12, Number(event.target.value) || 1)))} aria-label="重複間隔" className="min-w-0 flex-1 bg-transparent px-2 text-center text-sm text-ink outline-none" />
              <select value={editUnit} onChange={event => setEditUnit(event.target.value as RecurrenceUnit)} aria-label="重複單位" className="min-h-11 rounded-r-[7px] border-0 border-l border-border bg-cream px-3 text-sm font-bold text-ink outline-none"><option value="day">天</option><option value="week">週</option><option value="month">月</option></select>
            </span>
          </label>
          <label className="grid gap-1 text-xs font-bold text-muted">每段期間完成次數
            <input type="number" min={1} max={100} value={editTarget} onChange={event => setEditTarget(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
          </label>
          <label className="grid gap-1 text-xs font-bold text-muted">新規則開始日
            <input type="date" min={localDate()} value={editStartsOn} onChange={event => setEditStartsOn(event.target.value || localDate())} className="min-h-11 rounded-lg border border-border bg-white px-3 text-sm text-ink" />
          </label>
          <div className="col-span-3 flex items-end gap-2 max-[760px]:col-span-1">
            <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-forest px-4 text-sm font-bold text-white">儲存未來規則</button>
            <button type="button" onClick={() => setEditingId(null)} className="min-h-11 px-2 text-sm text-muted">取消</button>
          </div>
        </form> : null}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-bold text-ink">{dateRange(first?.periodStart ?? first?.occurrenceWeek, first?.periodEnd ?? first?.occurrenceWeek)}</p>
            <p className="mt-1 text-sm text-muted">這段期間請完成 {target} 次</p>
          </div>
          <p className="text-lg font-bold text-forest">{completed}／{target} 次</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden bg-border" role="progressbar" aria-label={`${goal.title}完成進度`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={completed}>
          <div className="h-full bg-forest" style={{ width: `${progress}%` }} />
        </div>
        <details className="group mt-4 border-t border-border pt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-end marker:content-none">
            <span className="sr-only">展開{goal.title}的每次待辦，共 {target} 項</span>
            <span aria-hidden="true" className="inline-flex size-11 items-center justify-center text-xl text-muted transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="border-b border-border">{occurrences.map(task => <div key={task.id} className="border-t border-border py-3 first:border-t-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
                <input type="checkbox" checked={!!task.completed} disabled={sync.loading || sync.saving || !!sync.error || busy} onChange={() => void setTasks(current => current.map(item => item.id === task.id ? { ...item, completed: !item.completed } : item))} className="size-5 accent-[#4A7260]" />
                <span><strong>第 {task.occurrenceNumber} 次</strong>{task.completed ? <span className="mt-1 block text-xs font-normal text-forest">已完成</span> : null}</span>
              </label>
              {!task.completed && !task.archived ? <Link className="min-h-11 rounded-full border border-border px-3 py-2 text-sm font-bold leading-6 text-forest" href={`/sessions?tasks=${task.id}`}>選擇場次</Link> : null}
            </div>
            <TaskSessionBadge taskId={task.id} />
          </div>)}{occurrences.length === 0 ? <p className="border-t border-border py-3 text-sm text-muted">這個日期沒有已建立的次數。</p> : null}</div>
        </details>
      </article>;
    })}</div>
    <p className="mt-4 text-xs leading-6 text-muted">每次可分別完成或安排場次；調整規則只影響尚未建立的期間。</p>
  </section>;
}
