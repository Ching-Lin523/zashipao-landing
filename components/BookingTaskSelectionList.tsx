'use client';

import { recurringTaskMeta, showTaskInBookingPeriod, taskDisplayTitle } from '@/lib/taskPresentation';
import type { Task } from './taskStore';
import { BookedTaskContent } from './BookedTaskContent';
import { useState } from 'react';

type RecurringGroup = {
  key: string;
  title: string;
  period: string;
  tasks: Task[];
  isCurrent: boolean;
};

function recurringGroups(tasks: Task[], selectedIds: number[], date?: string) {
  const currentDate = date || new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
  const groups = new Map<string, RecurringGroup>();

  tasks.forEach(task => {
    const goalId = task.recurringGoalId ?? task.weeklyGoalId;
    if (!goalId) return;
    if (!showTaskInBookingPeriod(task, currentDate, selectedIds)) return;
    const period = recurringTaskMeta(task)?.split(' · ', 1)[0] ?? '目前期間';
    const key = `${goalId}:${task.periodStart ?? task.occurrenceWeek ?? period}`;
    const group = groups.get(key) ?? {
      key,
      title: taskDisplayTitle(task),
      period,
      tasks: [],
      isCurrent: !!(task.periodStart && task.periodEnd && task.periodStart <= currentDate && currentDate <= task.periodEnd)
        || (!task.periodStart && showTaskInBookingPeriod(task, currentDate, []))
    };
    group.tasks.push(task);
    groups.set(key, group);
  });

  return [...groups.values()]
    .map(group => ({
      ...group,
      tasks: group.tasks.sort((a, b) => (a.occurrenceNumber ?? 0) - (b.occurrenceNumber ?? 0))
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || a.title.localeCompare(b.title, 'zh-TW'));
}

export function BookingTaskSelectionList({
  tasks,
  selectedIds,
  disabled,
  onToggle,
  date,
  readOnlyTitles = false
}: {
  tasks: Task[];
  selectedIds: number[];
  disabled: boolean;
  onToggle: (taskId: number, checked: boolean) => void;
  date?: string;
  readOnlyTitles?: boolean;
}) {
  const [activeKind, setActiveKind] = useState<'one-time' | 'recurring'>('one-time');
  const oneTimeTasks = tasks.filter(task => !task.recurringGoalId && !task.weeklyGoalId);
  const groups = recurringGroups(tasks, selectedIds, date);
  const shownKind = oneTimeTasks.length && groups.length
    ? activeKind
    : oneTimeTasks.length ? 'one-time' : 'recurring';

  if (!oneTimeTasks.length && !groups.length) {
    return <p className="my-4 text-sm text-muted">目前沒有可選待辦，可以先新增一件。</p>;
  }

  return <div className="my-5">
    {oneTimeTasks.length && groups.length ? <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-cream p-1" role="tablist" aria-label="待辦類型">
      <button
        type="button"
        role="tab"
        aria-selected={shownKind === 'one-time'}
        onClick={() => setActiveKind('one-time')}
        className={`min-h-11 rounded-md px-3 text-sm font-bold transition-colors ${shownKind === 'one-time' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
      >
        一次性 <span className="text-xs font-normal">{oneTimeTasks.length}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={shownKind === 'recurring'}
        onClick={() => setActiveKind('recurring')}
        className={`min-h-11 rounded-md px-3 text-sm font-bold transition-colors ${shownKind === 'recurring' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
      >
        重複 <span className="text-xs font-normal">{groups.length}</span>
      </button>
    </div> : null}

    <div className="max-h-[28rem] overflow-y-auto pr-1">
    {shownKind === 'one-time' && oneTimeTasks.length ? <section aria-labelledby="booking-one-time-heading">
      <h3 id="booking-one-time-heading" className="sr-only">一次性待辦</h3>
      <div className="divide-y divide-border border-y border-border">
        {oneTimeTasks.map(task => {
          const Row = readOnlyTitles ? 'label' : 'div';
          return <Row key={task.id} className={`flex min-h-11 items-start gap-3 px-1 py-3 ${readOnlyTitles ? disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-cream focus-within:bg-cream' : ''}`}>
          <input
            type="checkbox"
            aria-label={`選取${task.title}`}
            className="mt-3 size-5 shrink-0 accent-forest"
            checked={selectedIds.includes(task.id)}
            disabled={disabled}
            onChange={event => onToggle(task.id, event.target.checked)}
          />
          {readOnlyTitles ? <span className="min-w-0 flex-1 break-words py-2">{task.title}</span> : <BookedTaskContent task={task} disabled={disabled} />}
        </Row>;})}
      </div>
    </section> : null}

    {shownKind === 'recurring' && groups.length ? <section aria-labelledby="booking-recurring-heading">
      <h3 id="booking-recurring-heading" className="sr-only">重複待辦</h3>
      <div className="divide-y divide-border border-y border-border">
        {groups.map(group => {
          const selectedInGroup = group.tasks.filter(task => selectedIds.includes(task.id)).length;
          return <details key={group.key} className="group" open={selectedInGroup > 0 || undefined}>
            <summary className="grid min-h-[76px] cursor-pointer list-none grid-cols-[minmax(0,1fr)_44px] items-center gap-3 px-1 py-3 marker:content-none">
              <span className="min-w-0">
                <span className="block font-medium text-ink">{group.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">
                  {group.period} · {group.isCurrent ? '目前期間' : '本場已選的其他期間'} · {group.tasks.length} 次未完成{selectedInGroup ? ` · 已選 ${selectedInGroup} 次` : ''}
                </span>
              </span>
              <span aria-hidden="true" className="inline-flex size-11 items-center justify-center rounded-lg text-muted transition-transform group-open:rotate-180 group-hover:bg-cream">
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 9 6 6 6-6" /></svg>
              </span>
            </summary>
            <div className="mb-3 ml-4 border-l-2 border-forest-lt pl-4">
              {group.tasks.map(task => <label key={task.id} className="grid min-h-14 cursor-pointer grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 border-t border-border py-2 first:border-t-0">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-forest"
                  checked={selectedIds.includes(task.id)}
                  disabled={disabled}
                  onChange={event => onToggle(task.id, event.target.checked)}
                />
                <span className="text-sm font-bold text-ink">第 {task.occurrenceNumber ?? '—'} 次</span>
                <span className="text-xs font-bold text-forest">{selectedIds.includes(task.id) ? '已選' : '可安排'}</span>
              </label>)}
            </div>
          </details>;
        })}
      </div>
    </section> : null}
    </div>
  </div>;
}
