import { format, parseISO } from 'date-fns';
import { formatMoney as coreMoney, formatDuration } from '../core';
import type { ISODate, Settings } from '../core';

export { formatDuration };

export function formatDate(
  date: ISODate,
  pattern = 'EEE d MMM',
  locale?: string,
): string {
  try {
    return format(parseISO(date), pattern, locale ? { locale: undefined } : undefined);
  } catch {
    return date;
  }
}

export function formatLongDate(date: ISODate): string {
  return formatDate(date, 'EEEE d MMMM yyyy');
}

export function formatMonth(date: ISODate): string {
  return formatDate(date, 'MMMM yyyy');
}

export function formatShortDate(date: ISODate): string {
  return formatDate(date, 'd MMM');
}

export function formatMoney(amount: number, settings: Pick<Settings, 'currency' | 'locale'>): string {
  return coreMoney(amount, settings.currency, settings.locale ?? 'en-GB');
}

export function formatHours(hours: number): string {
  return formatDuration(hours);
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const date = new Date(2026, 0, 1, h, m);
  return format(date, 'HH:mm');
}

export function relativeDay(date: ISODate, today: ISODate): string {
  if (date === today) return 'Today';
  const diff = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return formatDate(date, 'EEEE');
  return formatDate(date, 'd MMM');
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : plural ?? `${singular}s`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
