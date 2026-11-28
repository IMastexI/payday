import { TZDate } from '@date-fns/tz';
import type { ISODate, ISOTime, WeekStart } from './types';

export const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const ISO_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isISODate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function isISOTime(value: string): boolean {
  return ISO_TIME_RE.test(value);
}

export function assertISODate(value: string): ISODate {
  if (!isISODate(value)) throw new Error(`Invalid ISO date: ${value}`);
  return value;
}

export function parseISODate(value: ISODate): { year: number; month: number; day: number } {
  const match = ISO_DATE_RE.exec(value);
  if (!match) throw new Error(`Invalid ISO date: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function makeISODate(year: number, month: number, day: number): ISODate {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Local calendar date (not UTC) for a JS Date, as used by date inputs. */
export function toISODateLocal(date: Date): ISODate {
  return makeISODate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** Today in the device's local calendar. */
export function todayISO(now: Date = new Date()): ISODate {
  return toISODateLocal(now);
}

export function dateOnlyToUTC(value: ISODate): Date {
  const { year, month, day } = parseISODate(value);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysISO(value: ISODate, days: number): ISODate {
  const { year, month, day } = parseISODate(value);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return makeISODate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function diffDaysISO(later: ISODate, earlier: ISODate): number {
  return Math.round(
    (dateOnlyToUTC(later).getTime() - dateOnlyToUTC(earlier).getTime()) / MS_PER_DAY,
  );
}

export function compareISODate(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isDateInRange(date: ISODate, start: ISODate, end: ISODate): boolean {
  return date >= start && date <= end;
}

export function dayOfWeekISO(value: ISODate): number {
  return dateOnlyToUTC(value).getUTCDay();
}

export function startOfWeekISO(value: ISODate, weekStartsOn: WeekStart = 1): ISODate {
  const diff = (dayOfWeekISO(value) - weekStartsOn + 7) % 7;
  return addDaysISO(value, -diff);
}

export function endOfWeekISO(value: ISODate, weekStartsOn: WeekStart = 1): ISODate {
  return addDaysISO(startOfWeekISO(value, weekStartsOn), 6);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function endOfMonthISO(value: ISODate): ISODate {
  const { year, month } = parseISODate(value);
  return makeISODate(year, month, daysInMonth(year, month));
}

/** Adds calendar months, clamping the day to the target month's last day. */
export function addMonthsISO(value: ISODate, months: number): ISODate {
  const { year, month, day } = parseISODate(value);
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total - targetYear * 12 + 1;
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return makeISODate(targetYear, targetMonth, targetDay);
}

export function eachDayISO(start: ISODate, end: ISODate): ISODate[] {
  const days: ISODate[] = [];
  for (let cursor = start; cursor <= end; cursor = addDaysISO(cursor, 1)) {
    days.push(cursor);
  }
  return days;
}

/** Builds a 6x7 month grid starting on the chosen weekday. */
export function monthGrid(value: ISODate, weekStartsOn: WeekStart = 1): ISODate[] {
  const { year, month } = parseISODate(value);
  const first = makeISODate(year, month, 1);
  const gridStart = startOfWeekISO(first, weekStartsOn);
  return Array.from({ length: 42 }, (_, i) => addDaysISO(gridStart, i));
}

export function parseTimeToMinutes(time: ISOTime): number {
  if (!isISOTime(time)) throw new Error(`Invalid time: ${time}`);
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutesAsTime(minutes: number): ISOTime {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function systemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Converts a wall-clock date/time in an IANA zone to a concrete instant. */
export function zonedDateTimeToDate(
  date: ISODate,
  time: ISOTime,
  timeZone: string,
): TZDate {
  const { year, month, day } = parseISODate(date);
  const minutes = parseTimeToMinutes(time);
  return new TZDate(
    year,
    month - 1,
    day,
    Math.floor(minutes / 60),
    minutes % 60,
    0,
    0,
    timeZone,
  );
}

export function localDateOfInstant(instant: Date | number, timeZone: string): ISODate {
  const zoned = new TZDate(
    typeof instant === 'number' ? instant : instant.getTime(),
    timeZone,
  );
  return makeISODate(zoned.getFullYear(), zoned.getMonth() + 1, zoned.getDate());
}

export function localMinutesOfInstant(instant: Date | number, timeZone: string): number {
  const zoned = new TZDate(
    typeof instant === 'number' ? instant : instant.getTime(),
    timeZone,
  );
  return zoned.getHours() * 60 + zoned.getMinutes();
}

export function zonedDayStart(date: ISODate, timeZone: string): TZDate {
  return zonedDateTimeToDate(date, '00:00', timeZone);
}

/** Formats an instant for display in the configured zone. */
export function formatInstant(
  instant: Date | number,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  locale = 'en-GB',
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(
    typeof instant === 'number' ? new Date(instant) : instant,
  );
}

/** Human friendly duration, e.g. 7.5 -> "7h 30m". */
export function formatDuration(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0h';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
