import { isISOTime, startOfWeekISO, systemTimeZone, todayISO } from './dates';
import type {
  Job,
  Job as JobType,
  NotificationSettings,
  PenaltyRules,
  SavingsPot,
  Settings,
  Shift,
  ShiftTemplate,
} from './types';

export function createId(prefix = 'id'): string {
  const uuid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid}`;
}

export const DEFAULT_PENALTIES: PenaltyRules = {
  weekend: 1.5,
  publicHoliday: 2.5,
  night: 1.25,
  nightStart: '22:00',
  nightEnd: '06:00',
  weekendDays: [0, 6],
};

export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  shiftReminderEnabled: true,
  shiftReminderTime: '21:00',
  shiftReminderTitle: 'Have you updated your shifts?',
  shiftReminderBody: 'Add today’s hours while they’re fresh. It only takes a moment.',
  paydayReminderEnabled: true,
  paydayReminderTime: '09:00',
  paydayReminderOffsets: [1],
  paydayReminderTitle: 'Payday {when}',
  paydayReminderBody: '{payday} is nearly here. You’ve earned {earned} so far this period.',
};

export const DEFAULT_SETTINGS: Settings = {
  currency: 'GBP',
  taxPercent: 0,
  taxMode: 'uk',
  taxRegion: 'ruk',
  theme: 'dark',
  timeZone: systemTimeZone(),
  locale: 'en-GB',
  notifications: { ...DEFAULT_NOTIFICATIONS, paydayReminderOffsets: [...DEFAULT_NOTIFICATIONS.paydayReminderOffsets] },
  earningsGoal: {
    enabled: false,
    amount: 0,
  },
  savingsRate: 10,
};

/** Fills missing or legacy notification fields from older app versions. */
export function normaliseNotificationSettings(
  value?: Partial<NotificationSettings> | null,
): NotificationSettings {
  const base = value ?? {};
  const legacyDays =
    typeof base.paydayReminderDaysBefore === 'number'
      ? base.paydayReminderDaysBefore
      : undefined;
  const rawOffsets = Array.isArray(base.paydayReminderOffsets)
    ? base.paydayReminderOffsets
    : legacyDays !== undefined
      ? [legacyDays]
      : DEFAULT_NOTIFICATIONS.paydayReminderOffsets;
  const offsets = [
    ...new Set(
      rawOffsets
        .map((offset) => Math.trunc(Number(offset)))
        .filter((offset) => Number.isFinite(offset))
        .map((offset) => Math.max(0, Math.min(60, offset))),
    ),
  ].sort((a, b) => b - a);

  return {
    shiftReminderEnabled:
      base.shiftReminderEnabled ?? DEFAULT_NOTIFICATIONS.shiftReminderEnabled,
    shiftReminderTime: isISOTime(base.shiftReminderTime ?? '')
      ? base.shiftReminderTime!
      : DEFAULT_NOTIFICATIONS.shiftReminderTime,
    shiftReminderTitle:
      base.shiftReminderTitle?.trim() || DEFAULT_NOTIFICATIONS.shiftReminderTitle,
    shiftReminderBody:
      base.shiftReminderBody?.trim() || DEFAULT_NOTIFICATIONS.shiftReminderBody,
    paydayReminderEnabled:
      base.paydayReminderEnabled ?? DEFAULT_NOTIFICATIONS.paydayReminderEnabled,
    paydayReminderTime: isISOTime(base.paydayReminderTime ?? '')
      ? base.paydayReminderTime!
      : DEFAULT_NOTIFICATIONS.paydayReminderTime,
    paydayReminderOffsets:
      offsets.length > 0 ? offsets : [...DEFAULT_NOTIFICATIONS.paydayReminderOffsets],
    paydayReminderTitle:
      base.paydayReminderTitle?.trim() || DEFAULT_NOTIFICATIONS.paydayReminderTitle,
    paydayReminderBody:
      base.paydayReminderBody?.trim() || DEFAULT_NOTIFICATIONS.paydayReminderBody,
    paydayReminderDaysBefore: base.paydayReminderDaysBefore,
  };
}

/** Normalises a whole settings object, including nested notification fields. */
export function normaliseSettings(value?: Partial<Settings> | null): Settings {
  const base = value ?? {};
  const rate = Number(base.savingsRate);
  return {
    ...DEFAULT_SETTINGS,
    ...base,
    notifications: normaliseNotificationSettings(base.notifications),
    earningsGoal: {
      ...DEFAULT_SETTINGS.earningsGoal,
      ...(base.earningsGoal ?? {}),
    },
    savingsRate: Number.isFinite(rate)
      ? Math.max(0, Math.min(100, rate))
      : DEFAULT_SETTINGS.savingsRate,
  };
}

/** Creates an empty savings pot, optionally with a starting deposit. */
export function createSavingsPot(input: {
  name: string;
  target: number;
  contribution?: number;
  color?: string;
  targetDate?: string;
  initialAmount?: number;
  date?: string;
}): SavingsPot {
  const now = new Date().toISOString();
  const start = input.date ?? todayISO();
  const entries =
    input.initialAmount && input.initialAmount > 0
      ? [
          {
            id: createId('save'),
            amount: Math.round(input.initialAmount * 100) / 100,
            date: start,
            note: 'Starting amount',
            createdAt: now,
          },
        ]
      : [];
  return {
    id: createId('pot'),
    name: input.name.trim(),
    target: Math.max(0, input.target),
    contribution: Math.max(0, input.contribution ?? 0),
    color: input.color,
    targetDate: input.targetDate,
    entries,
    createdAt: now,
    updatedAt: now,
  };
}

export interface CreateJobInput {
  name: string;
  hourlyRate: number;
  currency?: string;
  color?: string;
  cadence?: JobType['payPeriod']['cadence'];
  anchorDate?: string;
  weekStartsOn?: JobType['payPeriod']['weekStartsOn'];
  payLagDays?: number;
  overtime?: Partial<JobType['overtime']>;
  penalties?: Partial<PenaltyRules>;
}

/**
 * Sensible defaults: overtime is supported by the engine but switched off,
 * matching the chosen "no overtime premium" behaviour. Penalty rates are on.
 */
export function createJob(input: CreateJobInput): Job {
  const anchor =
    input.anchorDate ?? startOfWeekISO(todayISO(), input.weekStartsOn ?? 1);
  return {
    id: createId('job'),
    name: input.name.trim(),
    hourlyRate: input.hourlyRate,
    currency: input.currency,
    color: input.color ?? '#8b7cf6',
    overtime: {
      enabled: false,
      dailyThresholdHours: 8,
      weeklyThresholdHours: 38,
      multiplier: 1.5,
      combine: 'highest',
      ...input.overtime,
    },
    penalties: {
      ...DEFAULT_PENALTIES,
      ...input.penalties,
    },
    payPeriod: {
      cadence: input.cadence ?? 'weekly',
      anchorDate: anchor,
      weekStartsOn: input.weekStartsOn ?? 1,
      payLagDays: input.payLagDays ?? 3,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createShift(
  jobId: string,
  date: string,
  startTime: string,
  endTime: string,
  breakMinutes = 0,
  notes = '',
): Shift {
  const now = new Date().toISOString();
  return {
    id: createId('shift'),
    jobId,
    date,
    startTime,
    endTime,
    breakMinutes,
    notes,
    createdAt: now,
    updatedAt: now,
  };
}

export function createShiftTemplate(input: {
  name: string;
  jobId: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  notes?: string;
}): ShiftTemplate {
  const now = new Date().toISOString();
  return {
    id: createId('tpl'),
    ...input,
    notes: input.notes ?? '',
    createdAt: now,
    updatedAt: now,
  };
}

/** UK bank holidays seeded for convenience; fully editable in Settings. */
export const UK_BANK_HOLIDAYS_2026: { date: string; name: string }[] = [
  { date: '2026-01-01', name: "New Year's Day" },
  { date: '2026-04-03', name: 'Good Friday' },
  { date: '2026-04-06', name: 'Easter Monday' },
  { date: '2026-05-04', name: 'Early May bank holiday' },
  { date: '2026-05-25', name: 'Spring bank holiday' },
  { date: '2026-08-31', name: 'Summer bank holiday' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2026-12-28', name: 'Boxing Day (substitute)' },
];
