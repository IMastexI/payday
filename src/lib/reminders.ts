import { addDaysISO, todayISO } from '../core';
import type { ISODate, ISOTime, NotificationSettings, PayPeriod } from '../core';
import { formatDate, formatMoney, formatShortDate } from './format';

export interface ReminderContext {
  today: ISODate;
  nextPayday: ISODate | null;
  nextPaydayDays: number | null;
  earned: number;
  currency: string;
  locale?: string;
  period?: Pick<PayPeriod, 'start' | 'end'> | null;
}

export interface PlannedReminder {
  key: string;
  id: number;
  kind: 'shift' | 'payday';
  title: string;
  body: string;
  at: Date;
}

export function reminderContext(input: {
  today?: ISODate;
  nextPayday?: ISODate | null;
  nextPaydayDays?: number | null;
  earned?: number;
  currency?: string;
  locale?: string;
  period?: Pick<PayPeriod, 'start' | 'end'> | null;
}): ReminderContext {
  return {
    today: input.today ?? todayISO(),
    nextPayday: input.nextPayday ?? null,
    nextPaydayDays: input.nextPaydayDays ?? null,
    earned: input.earned ?? 0,
    currency: input.currency ?? 'GBP',
    locale: input.locale,
    period: input.period ?? null,
  };
}

function localTime(date: ISODate, time: ISOTime): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0);
}

function whenLabel(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

export function renderTemplate(template: string, ctx: ReminderContext, days: number): string {
  const payday = ctx.nextPayday ? formatShortDate(ctx.nextPayday) : 'payday';
  const period =
    ctx.period && ctx.period.start && ctx.period.end
      ? `${formatShortDate(ctx.period.start)} – ${formatShortDate(ctx.period.end)}`
      : 'this period';
  return template.replace(/\{(when|days|payday|date|earned|period)\}/g, (_match, key: string) => {
    if (key === 'when') return whenLabel(days);
    if (key === 'days') return String(days);
    if (key === 'payday') return payday;
    if (key === 'date') return ctx.nextPayday ? formatDate(ctx.nextPayday, 'EEEE d MMMM') : 'payday';
    if (key === 'earned') return formatMoney(ctx.earned, ctx);
    if (key === 'period') return period;
    return _match;
  });
}

export function stableNotificationId(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return 5000 + ((hash >>> 0) % 900_000);
}

/** Shift reminders for the next `days` calendar days (default: one week). */
export function planShiftReminders(
  now: Date,
  notifications: NotificationSettings,
  ctx: ReminderContext,
  days = 7,
): PlannedReminder[] {
  if (!notifications.shiftReminderEnabled) return [];
  const today = todayISO(now);
  const planned: PlannedReminder[] = [];
  for (let offset = 0; offset < Math.max(1, days); offset += 1) {
    const date = addDaysISO(today, offset);
    const at = localTime(date, notifications.shiftReminderTime);
    if (at <= now) continue;
    const key = `shift:${date}`;
    planned.push({
      key,
      id: stableNotificationId(key),
      kind: 'shift',
      title: renderTemplate(notifications.shiftReminderTitle, ctx, offset),
      body: renderTemplate(notifications.shiftReminderBody, ctx, offset),
      at,
    });
  }
  return planned;
}

/** Payday nudges for each configured offset before the next payday. */
export function planPaydayReminders(
  now: Date,
  notifications: NotificationSettings,
  ctx: ReminderContext,
): PlannedReminder[] {
  if (!notifications.paydayReminderEnabled || !ctx.nextPayday) return [];
  const offsets = [...new Set(notifications.paydayReminderOffsets)]
    .map((offset) => Math.max(0, Math.min(60, Math.trunc(offset))))
    .sort((a, b) => b - a);

  const planned: PlannedReminder[] = [];
  for (const offset of offsets) {
    if (!ctx.nextPayday) continue;
    const date = addDaysISO(ctx.nextPayday, -offset);
    const at = localTime(date, notifications.paydayReminderTime);
    if (at <= now) continue;
    const key = `payday:${ctx.nextPayday}:${offset}`;
    planned.push({
      key,
      id: stableNotificationId(key),
      kind: 'payday',
      title: renderTemplate(notifications.paydayReminderTitle, ctx, offset),
      body: renderTemplate(notifications.paydayReminderBody, ctx, offset),
      at,
    });
  }
  return planned;
}

export function planReminders(
  now: Date,
  notifications: NotificationSettings,
  ctx: ReminderContext,
  options: { shiftDays?: number; payday?: boolean } = {},
): PlannedReminder[] {
  return [
    ...planShiftReminders(now, notifications, ctx, options.shiftDays ?? 7),
    ...(options.payday === false ? [] : planPaydayReminders(now, notifications, ctx)),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

export interface ReminderPreview {
  title: string;
  body: string;
}

export function previewShiftReminder(
  notifications: NotificationSettings,
  ctx: ReminderContext,
): ReminderPreview {
  return {
    title: renderTemplate(notifications.shiftReminderTitle, ctx, 0),
    body: renderTemplate(notifications.shiftReminderBody, ctx, 0),
  };
}

export function previewPaydayReminder(
  notifications: NotificationSettings,
  ctx: ReminderContext,
): ReminderPreview {
  const days = notifications.paydayReminderOffsets[0] ?? 0;
  return {
    title: renderTemplate(notifications.paydayReminderTitle, ctx, days),
    body: renderTemplate(notifications.paydayReminderBody, ctx, days),
  };
}

const SEEN_KEY = 'payday:reminders:seen';
const SEEN_TTL = 36 * 60 * 60 * 1000;

function readSeen(): Record<string, number> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** Prevents a reminder firing twice after a reload. */
export function reminderAlreadySeen(key: string, now = Date.now()): boolean {
  const seen = readSeen();
  const stamp = seen[key];
  return typeof stamp === 'number' && now - stamp < SEEN_TTL;
}

export function markReminderSeen(key: string, now = Date.now()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const seen = readSeen();
    const cutoff = now - SEEN_TTL;
    for (const [entry, stamp] of Object.entries(seen)) {
      if (typeof stamp !== 'number' || stamp < cutoff) delete seen[entry];
    }
    seen[key] = now;
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* Storage can be full or blocked; missing dedupe is harmless. */
  }
}
