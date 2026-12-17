import type { MouseEvent } from 'react';

export function openDatePicker(event: MouseEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  if (input.matches(':disabled') || input.readOnly) return;
  try {
    input.showPicker?.();
  } catch {
    // Preserve native keyboard entry when the browser cannot open its picker.
    input.focus();
  }
}

export function localDateTimeFields(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { date: '', time: '' };
  const pad = (part: number) => String(part).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

export function sessionTimeOptions(originalTime: string) {
  const options = Array.from({ length: 96 }, (_, i) =>
    `${String(Math.floor(i / 4)).padStart(2, '0')}:${String(i % 4 * 15).padStart(2, '0')}`);
  if (originalTime && !options.includes(originalTime)) options.push(originalTime);
  return options.sort();
}
