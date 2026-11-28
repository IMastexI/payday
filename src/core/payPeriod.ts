import {
  addDaysISO,
  addMonthsISO,
  diffDaysISO,
  parseISODate,
  startOfWeekISO,
  todayISO,
} from './dates';
import type { ISODate, PayPeriod, PayPeriodConfig, WeekStart } from './types';

export const PERIOD_LENGTH_DAYS: Record<'weekly' | 'fortnightly', number> = {
  weekly: 7,
  fortnightly: 14,
};

/**
 * Weekly and fortnightly periods are aligned to the configured week start.
 * Monthly periods keep the anchor's day-of-month (clamped to month end).
 */
export function normalizePeriodConfig(config: PayPeriodConfig): PayPeriodConfig {
  if (config.cadence === 'monthly') {
    return {
      ...config,
      payLagDays: Math.max(0, Math.trunc(config.payLagDays || 0)),
      weekStartsOn: config.weekStartsOn as WeekStart,
    };
  }
  return {
    ...config,
    anchorDate: startOfWeekISO(config.anchorDate, config.weekStartsOn),
    payLagDays: Math.max(0, Math.trunc(config.payLagDays || 0)),
  };
}

/** The work period containing a local calendar date. */
export function getPayPeriod(
  date: ISODate,
  config: PayPeriodConfig,
): PayPeriod {
  const normalized = normalizePeriodConfig(config);

  if (normalized.cadence === 'monthly') {
    const anchor = parseISODate(normalized.anchorDate);
    const target = parseISODate(date);
    let index = (target.year - anchor.year) * 12 + (target.month - anchor.month);
    let start = addMonthsISO(normalized.anchorDate, index);
    if (date < start) {
      index -= 1;
      start = addMonthsISO(normalized.anchorDate, index);
    }
    const nextStart = addMonthsISO(normalized.anchorDate, index + 1);
    const end = addDaysISO(nextStart, -1);
    return {
      start,
      end,
      payday: addDaysISO(end, normalized.payLagDays),
      cadence: 'monthly',
      index,
    };
  }

  const length = PERIOD_LENGTH_DAYS[normalized.cadence];
  const offset = diffDaysISO(date, normalized.anchorDate);
  const index = Math.floor(offset / length);
  const start = addDaysISO(normalized.anchorDate, index * length);
  const end = addDaysISO(start, length - 1);
  return {
    start,
    end,
    payday: addDaysISO(end, normalized.payLagDays),
    cadence: normalized.cadence,
    index,
  };
}

export function getNextPayPeriod(
  period: Pick<PayPeriod, 'start' | 'end'>,
  config: PayPeriodConfig,
): PayPeriod {
  return getPayPeriod(addDaysISO(period.end, 1), config);
}

export function getPreviousPayPeriod(
  period: Pick<PayPeriod, 'start' | 'end'>,
  config: PayPeriodConfig,
): PayPeriod {
  return getPayPeriod(addDaysISO(period.start, -1), config);
}

/** Number of whole calendar days from today until a payday (negative if past). */
export function daysUntilPayday(today: ISODate, payday: ISODate): number {
  return diffDaysISO(payday, today);
}

/**
 * The next upcoming payday (including today) for a job, with the work period
 * that will be paid on that date.
 */
export function getNextPayday(
  config: PayPeriodConfig,
  today: ISODate = todayISO(),
): { period: PayPeriod; daysUntil: number } {
  let period = getPayPeriod(today, config);
  for (let i = 0; i < 60; i += 1) {
    if (period.payday >= today) {
      return { period, daysUntil: daysUntilPayday(today, period.payday) };
    }
    period = getNextPayPeriod(period, config);
  }
  throw new Error('Could not find a future payday');
}

/** The work period whose payday is the supplied date. */
export function getPeriodPaidOn(
  payday: ISODate,
  config: PayPeriodConfig,
): PayPeriod {
  const normalized = normalizePeriodConfig(config);
  return getPayPeriod(addDaysISO(payday, -normalized.payLagDays), config);
}

export function periodKey(jobId: string, periodStart: ISODate): string {
  return `${jobId}:${periodStart}`;
}

/** All periods that overlap a date range, oldest first. */
export function getPeriodsInRange(
  rangeStart: ISODate,
  rangeEnd: ISODate,
  config: PayPeriodConfig,
  maxPeriods = 100,
): PayPeriod[] {
  const periods: PayPeriod[] = [];
  let period = getPayPeriod(rangeStart, config);
  while (period.start <= rangeEnd && periods.length < maxPeriods) {
    periods.push(period);
    period = getNextPayPeriod(period, config);
  }
  return periods;
}

/** The monthly anchor is clamped, so expose the last day for setup previews. */
export function describePeriodConfig(config: PayPeriodConfig): string {
  if (config.cadence === 'monthly') {
    return `Monthly from ${config.anchorDate}, paid ${config.payLagDays} day(s) after period end`;
  }
  return `${config.cadence === 'weekly' ? 'Weekly' : 'Fortnightly'} from ${startOfWeekISO(
    config.anchorDate,
    config.weekStartsOn,
  )}, paid ${config.payLagDays} day(s) after period end`;
}
