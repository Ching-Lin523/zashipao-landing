"use client";

import { useDeleteConfirmation } from './useDeleteConfirmation';
import { useTaskSelection, TaskSelectionControls } from './TaskBatchActions';
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSharedTasks } from "./useSharedTasks";
import type { Task } from "./taskStore";
import { TaskSyncStatus } from "./TaskSyncStatus";
import { ProductHeader } from './ProductHeader';
import { browserAuth } from "@/lib/supabase/browser";
import { TaskOverview } from './TaskOverview';
import { WeeklyTasks } from "./WeeklyTasks";
import { TaskSessionBadge } from "./TaskSessionBadge";
import { TaskActionMenu } from './TaskActionMenu';

type TaskStatus = "overdue" | "urgent" | "open";
type RecurrenceUnit = "day" | "week" | "month";

function openDatePicker(event: React.MouseEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  if (input.disabled || input.readOnly) return;
  try {
    input.showPicker?.();
  } catch {
    // Keep native date entry available where opening the picker is unsupported.
    input.focus();
  }
}

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarDay(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
}

const statusStyle: Record<TaskStatus, { label: string; className: string; sort: number }> = {
  overdue: {
    label: "已過期",
    className: "bg-[#FCEBEB] text-[#E24B4A]",
    sort: 1
  },
  urgent: {
    label: "快到期",
    className: "bg-terracotta-lt text-terracotta",
    sort: 2
  },
  open: {
    label: "",
    className: "",
    sort: 3
  }
};

function daysUntil(deadline: string, from = localDate()) {
  if (!deadline) return Number.POSITIVE_INFINITY;
  return calendarDay(deadline) - calendarDay(from);
}

function getTaskStatus(task: Task): TaskStatus {
  const dueIn = daysUntil(task.deadline);
  if (dueIn < 0) return "overdue";
  if (dueIn <= 3) return "urgent";
  return "open";
}

function defaultDate(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return localDate(date);
}

function formatDeadline(deadline: string) {
  if (!deadline) return "未設定期限";
  const dueIn = daysUntil(deadline);
  if (dueIn < 0) return `已過期 ${Math.abs(dueIn)} 天`;
  if (dueIn === 0) return "今天到期";
  return `${dueIn} 天後到期`;
}

export function TaskBoard() {
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const refresh = () => setToday(localDate());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const deleteConfirmation = useDeleteConfirmation();
  const [tasks, setTasks, taskSync] = useSharedTasks();
  const [title, setTitle] = useState("");
  const [taskKind, setTaskKind] = useState("once");
  const [recurrenceUnit, setRecurrenceUnit] = useState<RecurrenceUnit>("week");
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceTarget, setRecurrenceTarget] = useState(3);
  const [recurrenceEnd, setRecurrenceEnd] = useState('');
  const [hasRecurrenceEnd, setHasRecurrenceEnd] = useState(false);
  const [recurrenceStart, setRecurrenceStart] = useState(localDate);
  const [creatingRecurring, setCreatingRecurring] = useState(false);
  const [createError, setCreateError] = useState("");
  const [weeklyRefresh, setWeeklyRefresh] = useState(0);
  const [deletingArchived, setDeletingArchived] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [deadline, setDeadline] = useState(defaultDate(7));
  const [showDetails, setShowDetails] = useState(false);
  const [showOneTime, setShowOneTime] = useState(true);
  const [showArchive, setShowArchive] = useState(false);
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editNote, setEditNote] = useState("");
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dropId, setDropId] = useState<number | null>(null);
  const [sortNotice, setSortNotice] = useState("");
  const [recurringSelectionMode, setRecurringSelectionMode] = useState(false);
  const [oneTimeSelectionMode, setOneTimeSelectionMode] = useState(false);

  const activeTasks = tasks.filter((task) => !task.archived && !task.recurringGoalId && !task.weeklyGoalId);
  const selection = useTaskSelection(tasks.filter(task => !task.completed && !task.archived).map(task => task.id), 'all');
  const archivedTasks = tasks.filter((task) => task.archived && !((task.recurringGoalId || task.weeklyGoalId) && !task.completed));
  const archivedGroups = Array.from(archivedTasks.reduce((groups, task) => {
    const goal = task.recurringGoalId ?? task.weeklyGoalId;
    const key = goal ? `cycle:${goal}` : `once:${task.id}`;
    const group = groups.get(key) ?? [];
    group.push(task); groups.set(key, group);
    return groups;
  }, new Map<string, Task[]>()).values());


  const sortedTasks = useMemo(
    () =>
      [...activeTasks].sort((a, b) => {
        if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
        if (Boolean(a.priority) !== Boolean(b.priority)) return a.priority ? -1 : 1;
        if (a.order !== undefined || b.order !== undefined) {
          return (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER);
        }
        const statusDiff = statusStyle[getTaskStatus(a)].sort - statusStyle[getTaskStatus(b)].sort;
        if (statusDiff !== 0) return statusDiff;
        return daysUntil(a.deadline) - daysUntil(b.deadline);
      }),
    [activeTasks, today]
  );

  const unfinishedTasks = activeTasks.filter((task) => !task.completed);
  const orderedUnfinished = sortedTasks.filter(task => !task.completed);

  async function moveTask(sourceId: number, targetId: number) {
    const ordered = orderedUnfinished.map(task => task.id);
    const from = ordered.indexOf(sourceId);
    const to = ordered.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    ordered.splice(from, 1);
    ordered.splice(to, 0, sourceId);
    try {
      const saved = await setTasks(current => current.map(task => {
        const order = ordered.indexOf(task.id);
        return order < 0 ? task : { ...task, order };
      }));
      if (!saved) return;
      setSortNotice(`已移至第 ${to + 1} 位，順序已儲存。`);
    } catch {
      setSortNotice("排序儲存失敗，請重試。");
    }
  }
  function togglePriority(taskId: number) {
    setTasks(current => current.map(task => task.id === taskId ? { ...task, priority: !task.priority } : task));
  }

  function toggleComplete(taskId: number) {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, completed: !task.completed } : task))
    );
    if (editingId === taskId) setEditingId(null);
  }

  function archiveTask(taskId: number) {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, archived: true } : task))
    );
    if (editingId === taskId) setEditingId(null);
  }

  function restoreTask(taskId: number) {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, archived: false } : task))
    );
  }

  async function deleteTask(taskId: number) {
    const task = tasks.find(item => item.id === taskId);
    if (!task || !await deleteConfirmation.confirm(`確定刪除「${task.title}」？\n此動作無法復原。`)) return;
    setTasks((current) => current.filter((task) => task.id !== taskId));
    if (editingId === taskId) setEditingId(null);
  }

  async function deleteArchivedCycle(task: Task) {
    const goalId = task.recurringGoalId ?? task.weeklyGoalId;
    if (!goalId || deletingArchived || !taskSync.userId || taskSync.loading || taskSync.saving || taskSync.error) return;
    if (!await deleteConfirmation.confirm(`刪除「${task.title}」的整個循環及所有紀錄？\n\n這會刪除所有期數的待辦，並從已安排的場次中移除。場次與預約不會被刪除。此動作無法復原。`, { title: '刪除整個循環', confirm: '刪除整個循環' })) return;
    setDeletingArchived(true);
    setArchiveError('');
    try {
      const { error } = await browserAuth().rpc('delete_recurring_goal', { p_goal_id: goalId });
      if (error) throw error;
      await taskSync.reload();
      setWeeklyRefresh(value => value + 1);
      window.dispatchEvent(new Event('zashipao-bookings-updated'));
    } catch {
      setArchiveError('刪除未確認成功，請重新載入確認後再試。');
    } finally {
      setDeletingArchived(false);
    }
  }

  function startEditing(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDeadline(task.deadline);
    setEditNote(task.note ?? "");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId || !editTitle.trim()) return;

    const saved = await setTasks((current) =>
      current.map((task) =>
        task.id === editingId
          ? {
              ...task,
              title: editTitle.trim(),
              deadline: editDeadline,
              note: editNote.trim() || undefined
            }
          : task
      )
    );
    if (saved) setEditingId(null);
  }

  async function handleAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || creatingRecurring || !taskSync.userId) return;
    setCreateError("");
    if (taskKind === "recurring") {
      setCreatingRecurring(true);
      try {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const { error } = await browserAuth().rpc("create_recurring_goal", {
          p_title: trimmedTitle,
          p_cadence_unit: recurrenceUnit,
          p_interval_count: recurrenceInterval,
          p_target_count: recurrenceTarget,
          p_starts_on: recurrenceStart,
          p_ends_on: hasRecurrenceEnd ? recurrenceEnd : null,
          p_time_zone: timeZone
        });
        if (error) throw error;
        setTitle("");
        setWeeklyRefresh(value => value + 1);
      } catch {
        setCreateError("新增未確認成功，請重新整理確認是否已建立，再試一次。");
      } finally { setCreatingRecurring(false); }
      return;
    }

    const task: Task = {
      id: Date.now(),
      title: trimmedTitle,
      deadline,
      firstNoticed: localDate(),
      note: note.trim() || undefined
    };

    if (!await setTasks((current) => [task, ...current])) return;
    setTitle("");
    setNote("");
    setDeadline(defaultDate(7));
    setShowDetails(false);
  }

  return (
    <main className="min-h-screen bg-paper">
      <ProductHeader active="/tasks" />

      <div className="mx-auto max-w-6xl px-[5%] py-8 pb-40">
        <section className="mb-5">
          <div className="flex items-end justify-between gap-5 max-[760px]:block">
            <div>
              <h1 className="text-4xl font-black leading-tight tracking-normal">我的待辦清單</h1>
              <p className="mt-2 max-w-[620px] text-[.96rem] leading-[1.7] text-muted">
                把一直卡著的小事先放進來。預約場次時，可以直接從這裡挑今天要處理哪幾件。
              </p>
            </div>
            <TaskOverview />
          </div>
        </section>

        <TaskSyncStatus />
        <fieldset disabled={taskSync.loading || taskSync.saving || !!taskSync.error || !taskSync.userId} className="min-w-0 border-0 p-0 m-0">
        <form className="mb-5 rounded-lg border border-border bg-paper p-4" onSubmit={handleAddTask}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black">新增待辦</h2>
            <div className="flex rounded-full bg-cream p-1" aria-label="待辦類型">
              {[["once", "一次性"], ["recurring", "重複"]].map(([value, label]) => (
                <button type="button" key={value} disabled={creatingRecurring} aria-pressed={taskKind === value}
                  onClick={() => { setTaskKind(value); setCreateError(""); }}
                  className={`rounded-full px-4 py-2 text-sm font-bold ${taskKind === value ? "bg-forest text-white" : "text-muted"}`}>{label}</button>
              ))}
            </div>
          </div>
          <div className={`grid gap-3 max-[640px]:grid-cols-1 ${taskKind === "recurring" ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_156px_112px]"}`}>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">想做什麼？</span>
              <input
                className="h-12 w-full rounded-xl border-[1.5px] border-border bg-cream px-4 text-base outline-none placeholder:text-light focus:border-terracotta"
                required maxLength={200} disabled={creatingRecurring}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={taskKind === "recurring" ? "例如：運動、讀書一小時" : "例如：預約牙醫、補申報資料"}
              />
            </label>
            {taskKind === "once" ? <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">預計完成日</span>
              <input
                className="cursor-pointer h-12 w-full rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm outline-none focus:border-terracotta"
                type="date" onClick={openDatePicker}
                value={deadline}
                onChange={(event) => setDeadline(event.target.value)}
                aria-label="預計完成日"
              />
            </label> : null}
            {taskKind === "once" ? <div className="block">
              <span className="mb-1 block text-xs font-bold text-transparent">加入</span>
              <button
                disabled={creatingRecurring}
                className="h-12 w-full rounded-lg bg-terracotta px-6 text-base font-bold text-ink transition-colors hover:bg-terracotta-d disabled:cursor-not-allowed disabled:bg-border disabled:text-light"
                type="submit"
              >
                加入
              </button>
            </div> : null}
          </div>

          {taskKind === "recurring" ? (
            <div className="mt-4 border-t border-border pt-4">
              <div className="grid grid-cols-[minmax(180px,1.2fr)_minmax(140px,1fr)_minmax(150px,1fr)] gap-3 max-[640px]:grid-cols-1">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted">每隔多久</span>
                  <span className="flex h-12 items-center rounded-xl border-[1.5px] border-border bg-cream pl-3">
                    <span className="text-sm text-muted">每</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={recurrenceInterval}
                      disabled={creatingRecurring}
                      onChange={event => { setRecurrenceInterval(Math.max(1, Math.min(12, Number(event.target.value) || 1))); setCreateError(""); }}
                      className="min-w-0 flex-1 bg-transparent px-2 text-center text-sm font-bold text-ink outline-none"
                      aria-label="重複間隔"
                    />
                    <select
                      value={recurrenceUnit}
                      disabled={creatingRecurring}
                      onChange={event => { setRecurrenceUnit(event.target.value as RecurrenceUnit); setCreateError(""); }}
                      aria-label="重複單位"
                      className="h-full rounded-r-[10px] border-0 border-l border-border bg-white px-3 text-sm font-bold text-ink outline-none"
                    >
                      <option value="day">天</option>
                      <option value="week">週</option>
                      <option value="month">月</option>
                    </select>
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted">期間目標</span>
                  <span className="flex h-12 items-center gap-2 rounded-xl border-[1.5px] border-border bg-cream px-3">
                    <span className="text-sm text-muted">完成</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={recurrenceTarget}
                      disabled={creatingRecurring}
                      onChange={event => { setRecurrenceTarget(Math.max(1, Math.min(31, Number(event.target.value) || 1))); setCreateError(""); }}
                      className="min-w-0 flex-1 bg-transparent text-center text-sm font-bold text-ink outline-none"
                      aria-label="期間完成次數"
                    />
                    <span className="text-sm text-muted">次</span>
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-muted">開始日期</span>
                  <input
                    type="date" onClick={openDatePicker}
                    min={localDate()}
                    value={recurrenceStart}
                    disabled={creatingRecurring}
                    onChange={event => { setRecurrenceStart(event.target.value || localDate()); setCreateError(""); }}
                    className="cursor-pointer h-12 w-full rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm text-ink outline-none focus:border-terracotta"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">結束<select value={hasRecurrenceEnd ? 'date' : 'never'} onChange={e => setHasRecurrenceEnd(e.target.value === 'date')} className="min-h-11 rounded-lg border border-border bg-cream px-3"><option value="never">持續重複</option><option value="date">指定日期</option></select></label>
                {hasRecurrenceEnd ? <input aria-label="重複結束日期" type="date" onClick={openDatePicker} required min={recurrenceStart} value={recurrenceEnd} onChange={e => setRecurrenceEnd(e.target.value)} className="cursor-pointer min-h-11 rounded-lg border border-border bg-cream px-3" /> : null}
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  disabled={creatingRecurring}
                  className="min-h-12 min-w-28 rounded-lg bg-terracotta px-6 text-base font-bold text-ink transition-colors hover:bg-terracotta-d disabled:cursor-not-allowed disabled:bg-border disabled:text-light max-[640px]:w-full"
                  type="submit"
                >
                  {creatingRecurring ? "加入中…" : "加入"}
                </button>
              </div>
            </div>
          ) : null}

          {taskKind === "once" && showDetails ? (
            <div className="mt-3">
              <input
                className="min-h-11 w-full rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm outline-none focus:border-terracotta"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="備注或第一步，不填也可以"
              />
            </div>
          ) : null}

          {taskKind === "once" ? <button
            className="mt-3 inline-flex items-center gap-1 rounded-full px-1 text-sm font-bold text-muted underline-offset-4 hover:text-ink hover:underline"
            type="button"
            onClick={() => setShowDetails((current) => !current)}
          >
            <span>{showDetails ? "−" : "+"}</span>
            {showDetails ? "收起備注" : "補充備注"}
          </button> : null}
          {createError && <p role="alert" className="mt-3 text-sm text-terracotta">{createError}</p>}
        </form>
        {selection.actions}
        <WeeklyTasks refreshKey={weeklyRefresh} selection={selection} selectionMode={recurringSelectionMode} onSelectionModeChange={active => {
          selection.clear();
          setRecurringSelectionMode(active);
          if (active) setOneTimeSelectionMode(false);
        }} />

        <section data-task-selection-area aria-label="一次性待辦" className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2>
              <button type="button" aria-expanded={showOneTime} aria-controls="one-time-task-list" onClick={() => setShowOneTime(current => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-md text-xl font-black text-ink focus-visible:outline-terracotta">
                <svg className={`size-4 shrink-0 text-muted transition-transform ${showOneTime ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                <span>一次性待辦</span>
                <span className="text-xs font-semibold text-light">{activeTasks.length} 項</span>
              </button>
            </h2>
            {showOneTime && !oneTimeSelectionMode ? <TaskActionMenu label="更多一次性待辦操作">
              <button type="button" disabled={selection.disabled || activeTasks.every(task => task.completed)} onClick={() => {
                selection.clear();
                setRecurringSelectionMode(false);
                setOneTimeSelectionMode(true);
              }} className="min-h-11 px-3 text-left font-semibold text-forest hover:bg-cream disabled:opacity-40">選取多項</button>
            </TaskActionMenu> : null}
          </div>
          <p role="status" className="sr-only">{sortNotice}</p>

          {showOneTime ? <div id="one-time-task-list">

          {oneTimeSelectionMode ? <div className="mb-2 flex justify-end">
            <TaskSelectionControls selection={selection} taskIds={activeTasks.filter(task => !task.completed).map(task => task.id)} label="全選未完成的一次性待辦" active onActiveChange={active => {
              selection.clear();
              setOneTimeSelectionMode(active);
            }} />
          </div> : null}
          <div className="grid min-h-12 grid-cols-[20px_32px_minmax(0,1fr)_140px_196px] items-center gap-2 rounded-lg border border-border bg-cream-d/60 px-6 py-0.5 max-[900px]:px-3 text-xs font-medium text-muted max-[900px]:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="max-[900px]:hidden" />
            <div className="col-span-2 pl-1.5 max-[900px]:col-span-1">項目</div>
            <div className="text-center">日期</div>
            <div className="text-center">操作</div>
          </div>

          <div className="mt-2 space-y-2">
            {!taskSync.loading && !taskSync.error && activeTasks.length === 0 ? <p className="rounded-lg border border-border bg-cream p-6 text-sm text-muted">還沒有一次性待辦。</p> : null}
            {sortedTasks.map((task) => {
              const status = statusStyle[getTaskStatus(task)];
              const isEditing = editingId === task.id;

              return (
                <article
                  onDragOver={event => {
                    if (!taskSync.saving && !taskSync.loading && !taskSync.error && draggedId !== null && !task.completed && !isEditing) {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropId(task.id);
                    }
                  }}
                  onDrop={event => {
                    event.preventDefault();
                    if (!taskSync.saving && !taskSync.loading && !taskSync.error && draggedId !== null && !task.completed && !isEditing) moveTask(draggedId, task.id);
                    setDraggedId(null); setDropId(null);
                  }}
                  className={`rounded-lg border border-border px-6 py-3 max-[900px]:px-3 transition-colors ${dropId === task.id ? "ring-2 ring-inset ring-terracotta" : ""} ${draggedId === task.id ? "opacity-50" : ""} ${
                    task.completed ? "bg-forest-lt/45" : "bg-white hover:border-border-d"
                  }`}
                  key={task.id}
                >
                  {isEditing ? (
                    <form className="grid grid-cols-[minmax(0,1fr)_150px_auto] gap-3 max-[900px]:grid-cols-1" onSubmit={saveEdit}>
                      <input
                        className="min-h-11 rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm outline-none focus:border-terracotta"
                        value={editTitle}
                        onChange={(event) => setEditTitle(event.target.value)}
                      />
                      <input
                        className="cursor-pointer min-h-11 rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm outline-none focus:border-terracotta"
                        type="date" onClick={openDatePicker}
                        value={editDeadline}
                        onChange={(event) => setEditDeadline(event.target.value)}
                        aria-label="修改預計完成日"
                      />
                      <div className="flex gap-2">
                        <button className="rounded-lg bg-terracotta px-4 text-sm font-bold text-ink hover:bg-terracotta-d" type="submit">
                          儲存
                        </button>
                        <button className="rounded-lg border border-border px-4 text-sm font-bold text-muted hover:border-muted" type="button" onClick={() => setEditingId(null)}>
                          取消
                        </button>
                      </div>
                      <input
                        className="col-span-2 min-h-11 rounded-xl border-[1.5px] border-border bg-cream px-3 text-sm outline-none focus:border-terracotta max-[900px]:col-span-1"
                        value={editNote}
                        onChange={(event) => setEditNote(event.target.value)}
                        placeholder="備注"
                      />
                    </form>
                  ) : (
                    <div className="grid min-h-[58px] grid-cols-[20px_32px_minmax(0,1fr)_140px_196px] items-center gap-2 max-[900px]:grid-cols-[32px_minmax(0,1fr)_auto] max-[900px]:gap-2">
                      {!task.completed ? (
                        <button type="button" draggable aria-label={`拖曳排序：${task.title}，可用鍵盤上下鍵調整`} title="拖曳調整順序"
                          className="flex h-10 w-5 cursor-grab items-center justify-center rounded text-xl text-light hover:text-muted focus-visible:outline-terracotta active:cursor-grabbing max-[900px]:hidden"
                          onDragStart={event => { setDraggedId(task.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(task.id)); }}
                          onDragEnd={() => { setDraggedId(null); setDropId(null); }}
                          onKeyDown={event => {
                            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                            event.preventDefault();
                            const index = orderedUnfinished.findIndex(item => item.id === task.id);
                            const target = orderedUnfinished[index + (event.key === "ArrowUp" ? -1 : 1)];
                            if (target) moveTask(task.id, target.id);
                          }}>⠿</button>
                      ) : <div className="max-[900px]:hidden" />}
                      <button type="button"
                        disabled={selection.disabled || (oneTimeSelectionMode && !!task.completed)}
                        onClick={() => oneTimeSelectionMode ? selection.toggle(task.id) : toggleComplete(task.id)}
                        aria-label={oneTimeSelectionMode ? `選取：${task.title}` : task.completed ? `取消完成：${task.title}` : `標記完成：${task.title}`}
                        title={oneTimeSelectionMode ? "選取待辦" : task.completed ? "取消完成" : "標記完成"}
                        className={`inline-flex size-6 justify-self-center items-center justify-center border-2 transition-colors focus-visible:outline-2 focus-visible:outline-forest disabled:opacity-40 ${oneTimeSelectionMode ? "rounded-md" : "rounded-full"} ${oneTimeSelectionMode ? selection.ids.includes(task.id) ? "border-forest bg-forest text-white" : "border-border-d bg-white text-transparent hover:border-forest" : task.completed ? "border-forest bg-forest text-white" : "border-border-d bg-white text-transparent hover:border-forest"}`}>
                        <svg className="size-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m4 10 4 4 8-9" /></svg>
                      </button>
                      <div className="flex min-w-0 items-center gap-2 max-[900px]:col-span-2">
                          {!task.completed ? <button type="button" onClick={() => togglePriority(task.id)}
                            aria-label={`${task.priority ? "取消優先" : "標記優先"}：${task.title}`} title={task.priority ? "取消優先" : "標記為優先"}
                            className={`inline-flex size-7 shrink-0 items-center justify-center rounded text-xl leading-none transition-colors focus-visible:outline-terracotta ${task.priority ? "text-[#D49A18]" : "text-border-d hover:bg-cream hover:text-[#D49A18]"}`}>
                            <span aria-hidden="true">{task.priority ? "★" : "☆"}</span>
                          </button> : <span aria-hidden="true" className="size-7 shrink-0" />}
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <div
                              className={`min-w-0 break-words text-[.95rem] font-bold leading-relaxed ${task.completed ? "text-forest line-through" : ""}`}
                              title={task.title}
                            >
                              {task.completed || status.label === "快到期" ? <span className={`mr-2 inline-flex rounded px-1.5 py-0.5 text-[.68rem] font-bold ${task.completed ? "bg-forest text-white" : status.className}`}>
                                {task.completed ? "已完成" : "快到期"}
                              </span> : null}
                              {task.title}
                            </div>
                            <TaskSessionBadge taskId={task.id} inline />
                          </div>
                        {!task.completed && task.note ? (
                          <div
                            className="mt-0.5 truncate text-xs leading-relaxed text-light"
                            title={task.note}
                          >
                            {task.note}
                          </div>
                        ) : null}
                        </div>
                      </div>
                      <div className="justify-self-center text-center text-sm font-semibold text-muted max-[900px]:col-start-2 max-[900px]:row-start-2 max-[900px]:justify-self-start max-[900px]:text-left">
                        {!task.completed ? task.deadline ? (
                          <>
                            <span className="mb-0.5 hidden text-[.68rem] font-bold text-light max-[900px]:block">日期</span>
                            <time dateTime={task.deadline}>{task.deadline.replaceAll("-", "/")}</time>
                            <div className={`mt-1 text-xs ${status.label === "已過期" ? "font-bold text-[#E24B4A]" : "font-normal text-light"}`}>{formatDeadline(task.deadline)}</div>
                          </>
                        ) : <><span className="mb-0.5 hidden text-[.68rem] font-bold text-light max-[900px]:block">日期</span>未設定期限</> : null}
                      </div>
                      <div className="flex items-center justify-center gap-1 max-[900px]:col-start-2 max-[900px]:col-span-2 max-[900px]:row-start-3 max-[900px]:justify-self-end">
                        {task.completed ? (
                          <>
                          <button
                            className="rounded-full bg-forest px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-forest/90"
                            type="button"
                            onClick={() => archiveTask(task.id)}
                          >
                            封存
                          </button>
                          </>
                        ) : (
                          <>
                            <button
                              className="inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:text-forest focus-visible:outline-terracotta"
                              type="button"
                              aria-label={`編輯 ${task.title}`} title="編輯"
                              onClick={() => startEditing(task)}
                            >
                              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5" /></svg>
                            </button>
                          </>
                        )}
                        <button
                          className="inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta"
                          type="button"
                          aria-label={`刪除 ${task.title}`} title="刪除"
                          onClick={() => deleteTask(task.id)}
                        >
                          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          </div> : null}
        </section>

        <section data-task-selection-area aria-label="封存" className="mt-7">
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-md text-xl font-black text-ink focus-visible:outline-terracotta"
            type="button"
            aria-expanded={showArchive}
            aria-controls="archived-task-list"
            onClick={() => setShowArchive((current) => !current)}
          >
            <svg className={`size-4 shrink-0 text-muted transition-transform ${showArchive ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            <span>封存</span>
            <span className="text-xs font-semibold text-light">{archivedGroups.length} 項</span>
          </button>
          {showArchive ? (
            <div id="archived-task-list" className="mt-3 space-y-2">
              {archiveError ? <p role="alert" className="text-sm text-terracotta">{archiveError}</p> : null}
              {archivedTasks.length ? (
                archivedGroups.map((group) => {
                  const task = group[0];
                  const recurring = !!(task.recurringGoalId ?? task.weeklyGoalId);
                  const ids = new Set(group.map(item => item.id));
                  return (
                  <div className="flex min-h-[58px] items-center justify-between gap-3 rounded-lg border border-border bg-forest-lt/45 px-4 py-3 text-sm text-light" key={task.id}>
                    <div className="min-w-0">
                      <div className="truncate font-semibold line-through" title={task.title}>{task.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className="rounded bg-forest-lt px-2 py-0.5 font-semibold text-forest" hidden={!recurring}>重複</span>{recurring ? <span>循環已結束 · 完成 {group.length} 次</span> : <span>完成後已封存</span>}</div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        className="rounded-full border border-border px-3 py-1.5 text-xs font-bold text-muted hover:border-muted hover:text-ink"
                        type="button"
                        disabled={deletingArchived}
                        onClick={() => { if (recurring) { void setTasks(current => current.map(item => ids.has(item.id) ? { ...item, archived: false } : item)); } else restoreTask(task.id); }}
                      >
                        還原
                      </button>
                      <button
                        disabled={deletingArchived}
                        className="inline-flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#FCEBEB] hover:text-[#E24B4A] focus-visible:outline-terracotta"
                        type="button"
                        aria-label={recurring ? `刪除整個循環：${task.title}` : `刪除 ${task.title}`} title={recurring ? "刪除整個循環" : "刪除"}
                          onClick={() => recurring ? void deleteArchivedCycle(task) : void deleteTask(task.id)}
                      >
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>
                      </button>
                    </div>
                  </div>
                ); })
              ) : (
                <div className="rounded-lg border border-border bg-cream p-4 text-sm text-light">還沒有封存的待辦事項。</div>
              )}
            </div>
          ) : null}
        </section>
        </fieldset>
        {deleteConfirmation.dialog}
      </div>
    </main>
  );
}
