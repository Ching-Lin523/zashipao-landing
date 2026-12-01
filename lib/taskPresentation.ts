type RecurringTask = {
  id?: number;
  title: string;
  recurringGoalId?: string;
  periodStart?: string;
  periodEnd?: string;
  weeklyGoalId?: string;
  occurrenceWeek?: string;
  occurrenceNumber?: number;
};

export function taskDisplayTitle(task: RecurringTask): string {
  if (!task.recurringGoalId && !task.weeklyGoalId) return task.title;
  return task.title.split('｜', 1)[0].trim() || task.title;
}

export function snapshotTaskDisplayTitle(title: string): string {
  return title.replace(/\s*[｜|]\s*\d{1,2}\/\d{1,2}\s+這週第\d+次\s*$/, '').trim() || title;
}

export function recurringTaskMeta(task: RecurringTask): string | null {
  if ((!task.recurringGoalId && !task.weeklyGoalId) || !task.occurrenceNumber) return null;
  const startValue = task.periodStart ?? task.occurrenceWeek;
  if (!startValue) return `第 ${task.occurrenceNumber} 次`;
  const start = new Date(`${startValue}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return `第 ${task.occurrenceNumber} 次`;
  const end = task.periodEnd ? new Date(`${task.periodEnd}T00:00:00Z`) : new Date(start);
  if (!task.periodEnd) end.setUTCDate(end.getUTCDate() + 6);
  const shortDate = (value: Date) => `${value.getUTCMonth() + 1}/${value.getUTCDate()}`;
  return `${shortDate(start)}–${shortDate(end)} · 第 ${task.occurrenceNumber} 次`;
}

export function showTaskInBookingPeriod(task: RecurringTask, currentDate: string, selectedIds: number[]): boolean {
  if (!task.recurringGoalId && !task.weeklyGoalId) return true;
  const start = task.periodStart ?? task.occurrenceWeek;
  const weekEnd = task.occurrenceWeek ? new Date(`${task.occurrenceWeek}T00:00:00Z`) : null;
  if (weekEnd) weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const end = task.periodEnd ?? (weekEnd && Number.isFinite(weekEnd.getTime()) ? weekEnd.toISOString().slice(0,10) : undefined);
  const isCurrent = !!start && !!end && start <= currentDate && currentDate <= end;
  return isCurrent || (typeof task.id === 'number' && selectedIds.includes(task.id));
}
