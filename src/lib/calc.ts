import {
  addDaysISO,
  calculateDeductions,
  calculateEarnings,
  calculateShiftPay,
  getNextPayday,
  getPayPeriod,
  getPeriodsInRange,
  getPreviousPayPeriod,
  isDateInRange,
  netAfterTax,
  periodKey,
  periodsPerYear,
  startOfWeekISO,
  taxYearFor,
} from '../core';
import type {
  DayTotal,
  EarningsResult,
  Holiday,
  ISODate,
  Job,
  PayLine,
  PayPeriod,
  PaymentRecord,
  Settings,
  Shift,
  ShiftPay,
  WeekStart,
} from '../core';

export interface PayData {
  byJob: Map<string, EarningsResult>;
  shiftPays: Map<string, ShiftPay>;
}

export interface PeriodTotals {
  period: PayPeriod;
  hours: number;
  overtimeHours: number;
  gross: number;
  incomeTax: number;
  nationalInsurance: number;
  net: number;
  lines: PayLine[];
  byDay: DayTotal[];
}

export interface JobOverview {
  job: Job;
  current: PeriodTotals;
  previous: PeriodTotals;
  next: {
    period: PayPeriod;
    daysUntil: number;
    totals: PeriodTotals;
    payment?: PaymentRecord;
  };
  lastPaid: {
    period: PayPeriod;
    totals: PeriodTotals;
    payment?: PaymentRecord;
    actual: number | null;
    difference: number | null;
  };
  currentPayment?: PaymentRecord;
}

export interface Overview {
  today: ISODate;
  jobs: JobOverview[];
  currentEarned: number;
  currentHours: number;
  previousEarned: number;
  previousHours: number;
  currentNet: number;
  currentIncomeTax: number;
  currentNationalInsurance: number;
  nextPayday: (JobOverview['next'] & { job: Job }) | null;
  lastPaid: (JobOverview['lastPaid'] & { job: Job }) | null;
  goal: {
    current: number;
    amount: number;
    percent: number;
  };
}

export function buildPayData(
  jobs: Job[],
  shifts: Shift[],
  holidays: Holiday[],
  timeZone: string,
): PayData {
  const byJob = new Map<string, EarningsResult>();
  const shiftPays = new Map<string, ShiftPay>();
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const shiftsByJob = new Map<string, Shift[]>();

  for (const shift of shifts) {
    if (!jobById.has(shift.jobId)) continue;
    const list = shiftsByJob.get(shift.jobId) ?? [];
    list.push(shift);
    shiftsByJob.set(shift.jobId, list);
  }

  for (const job of jobs) {
    const result = calculateEarnings(shiftsByJob.get(job.id) ?? [], job, {
      timeZone,
      holidays,
    });
    byJob.set(job.id, result);
    for (const shiftPay of result.shifts) shiftPays.set(shiftPay.shiftId, shiftPay);
  }

  return { byJob, shiftPays };
}

export interface PeriodDeductions {
  incomeTax: number;
  nationalInsurance: number;
  net: number;
}

export function periodGross(result: EarningsResult | undefined, period: PayPeriod): number {
  return (result?.lines ?? [])
    .filter((line) => isDateInRange(line.date, period.start, period.end))
    .reduce((sum, line) => sum + line.amount, 0);
}

/** The job that carries the personal allowance; falls back to the first active job. */
export function resolveMainJobId(jobs: Job[], settings: Settings): string | null {
  if (
    settings.mainJobId &&
    jobs.some((job) => job.id === settings.mainJobId && !job.archived)
  ) {
    return settings.mainJobId;
  }
  return jobs.find((job) => !job.archived)?.id ?? null;
}

/**
 * PAYE and NI for one period of one job. Cumulative jobs replay every period
 * since 6 April so the estimate tracks a real tax code; secondary jobs are
 * taxed BR-style with no allowance.
 */
export function deductionsForPeriod(
  job: Job,
  result: EarningsResult | undefined,
  period: PayPeriod,
  settings: Settings,
  mainJobId: string | null,
): PeriodDeductions {
  const gross = periodGross(result, period);
  if ((settings.taxMode ?? 'uk') === 'flat') {
    const net = netAfterTax(gross, settings.taxPercent);
    return { incomeTax: gross - net, nationalInsurance: 0, net };
  }

  const cumulative = mainJobId === job.id;
  let grossByPeriod: number[];
  if (cumulative) {
    const taxYear = taxYearFor(period.start);
    const periods = getPeriodsInRange(taxYear.start, period.start, job.payPeriod, 60);
    grossByPeriod = periods.map((item) => periodGross(result, item));
    if (periods.length === 0 || periods[periods.length - 1]?.start !== period.start) {
      grossByPeriod.push(gross);
    }
  } else {
    grossByPeriod = [gross];
  }

  const deductions = calculateDeductions({
    grossByPeriod,
    frequency: periodsPerYear(job.payPeriod.cadence),
    region: settings.taxRegion ?? 'ruk',
    cumulative,
  });

  return {
    incomeTax: deductions.incomeTax,
    nationalInsurance: deductions.nationalInsurance,
    net: Math.max(0, deductions.gross - deductions.total),
  };
}

export function periodTotals(
  result: EarningsResult | undefined,
  period: PayPeriod,
  taxPercent: number,
  deductions?: PeriodDeductions,
): PeriodTotals {
  const lines = (result?.lines ?? []).filter((line) =>
    isDateInRange(line.date, period.start, period.end),
  );
  const hours = lines.reduce((sum, line) => sum + line.hours, 0);
  const gross = lines.reduce((sum, line) => sum + line.amount, 0);
  const overtimeHours = lines
    .filter((line) => line.tags.includes('overtime'))
    .reduce((sum, line) => sum + line.hours, 0);
  const byDayMap = new Map<ISODate, DayTotal>();
  for (const line of lines) {
    const day = byDayMap.get(line.date) ?? {
      date: line.date,
      hours: 0,
      overtimeHours: 0,
      earnings: 0,
    };
    day.hours += line.hours;
    day.earnings += line.amount;
    if (line.tags.includes('overtime')) day.overtimeHours += line.hours;
    byDayMap.set(line.date, day);
  }
  const fallbackNet = netAfterTax(gross, taxPercent);
  return {
    period,
    hours,
    overtimeHours,
    gross,
    incomeTax: deductions?.incomeTax ?? gross - fallbackNet,
    nationalInsurance: deductions?.nationalInsurance ?? 0,
    net: deductions?.net ?? fallbackNet,
    lines,
    byDay: [...byDayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

function findPayment(
  payments: PaymentRecord[],
  jobId: string,
  period: PayPeriod,
): PaymentRecord | undefined {
  return payments.find((payment) => payment.id === periodKey(jobId, period.start));
}

function latestPaidPeriod(job: Job, today: ISODate): PayPeriod {
  let period = getPayPeriod(today, job.payPeriod);
  for (let i = 0; i < 48; i += 1) {
    if (period.payday <= today) return period;
    period = getPreviousPayPeriod(period, job.payPeriod);
  }
  return period;
}

export function buildJobOverview(
  job: Job,
  pay: EarningsResult | undefined,
  payments: PaymentRecord[],
  today: ISODate,
  settings: Settings,
  mainJobId: string | null,
): JobOverview {
  const totalsFor = (period: PayPeriod) =>
    periodTotals(
      pay,
      period,
      settings.taxPercent,
      deductionsForPeriod(job, pay, period, settings, mainJobId),
    );

  const currentPeriod = getPayPeriod(today, job.payPeriod);
  const previousPeriod = getPreviousPayPeriod(currentPeriod, job.payPeriod);
  const nextInfo = getNextPayday(job.payPeriod, today);
  const paidPeriod = latestPaidPeriod(job, today);
  const payment = findPayment(payments, job.id, paidPeriod);
  const paidTotals = totalsFor(paidPeriod);
  const actual = payment?.actualAmount ?? null;

  return {
    job,
    current: totalsFor(currentPeriod),
    previous: totalsFor(previousPeriod),
    next: {
      period: nextInfo.period,
      daysUntil: nextInfo.daysUntil,
      totals: totalsFor(nextInfo.period),
      payment: findPayment(payments, job.id, nextInfo.period),
    },
    lastPaid: {
      period: paidPeriod,
      totals: paidTotals,
      payment,
      actual,
      difference: actual === null ? null : actual - paidTotals.net,
    },
    currentPayment: findPayment(payments, job.id, currentPeriod),
  };
}

export function buildOverview(
  jobs: Job[],
  payData: PayData,
  payments: PaymentRecord[],
  today: ISODate,
  settings: Settings,
  goalAmount: number,
  goalEnabled: boolean,
  mainJobId?: string | null,
): Overview {
  const activeJobs = jobs.filter((job) => !job.archived);
  const resolvedMainJobId =
    mainJobId === undefined ? resolveMainJobId(activeJobs, settings) : mainJobId;
  const jobOverviews = activeJobs.map((job) =>
    buildJobOverview(job, payData.byJob.get(job.id), payments, today, settings, resolvedMainJobId),
  );

  const currentEarned = jobOverviews.reduce((sum, item) => sum + item.current.gross, 0);
  const currentHours = jobOverviews.reduce((sum, item) => sum + item.current.hours, 0);
  const previousEarned = jobOverviews.reduce((sum, item) => sum + item.previous.gross, 0);
  const previousHours = jobOverviews.reduce((sum, item) => sum + item.previous.hours, 0);
  const currentNet = jobOverviews.reduce((sum, item) => sum + item.current.net, 0);
  const currentIncomeTax = jobOverviews.reduce((sum, item) => sum + item.current.incomeTax, 0);
  const currentNationalInsurance = jobOverviews.reduce(
    (sum, item) => sum + item.current.nationalInsurance,
    0,
  );

  const sortedByPayday = [...jobOverviews].sort((a, b) =>
    a.next.period.payday.localeCompare(b.next.period.payday),
  );
  const nextBase = sortedByPayday[0];
  const lastPaidBase = [...jobOverviews].sort((a, b) =>
    b.lastPaid.period.payday.localeCompare(a.lastPaid.period.payday),
  )[0];

  return {
    today,
    jobs: jobOverviews,
    currentEarned,
    currentHours,
    previousEarned,
    previousHours,
    currentNet,
    currentIncomeTax,
    currentNationalInsurance,
    nextPayday: nextBase
      ? {
          ...nextBase.next,
          job: nextBase.job,
        }
      : null,
    lastPaid: lastPaidBase
      ? {
          ...lastPaidBase.lastPaid,
          job: lastPaidBase.job,
        }
      : null,
    goal: {
      current: currentEarned,
      amount: goalAmount,
      percent:
        goalEnabled && goalAmount > 0
          ? Math.min(100, (currentEarned / goalAmount) * 100)
          : 0,
    },
  };
}

export interface WeekPoint {
  weekStart: ISODate;
  hours: number;
  earnings: number;
}

export function weeklySeries(
  payData: PayData,
  jobs: Job[],
  today: ISODate,
  selectedJobId: string,
  weeks = 8,
): WeekPoint[] {
  const activeJobs = jobs.filter(
    (job) => !job.archived && (selectedJobId === 'all' || job.id === selectedJobId),
  );
  const weekStartsOn: WeekStart =
    selectedJobId !== 'all'
      ? (jobs.find((job) => job.id === selectedJobId)?.payPeriod.weekStartsOn ?? 1)
      : 1;
  const currentWeek = startOfWeekISO(today, weekStartsOn);
  const firstWeek = addDaysISO(currentWeek, -7 * (weeks - 1));
  const points = new Map<ISODate, WeekPoint>();

  for (let i = 0; i < weeks; i += 1) {
    const week = addDaysISO(firstWeek, i * 7);
    points.set(week, { weekStart: week, hours: 0, earnings: 0 });
  }

  for (const job of activeJobs) {
    const result = payData.byJob.get(job.id);
    if (!result) continue;
    for (const line of result.lines) {
      if (line.date < firstWeek) continue;
      const week = startOfWeekISO(line.date, weekStartsOn);
      const point = points.get(week);
      if (!point) continue;
      point.hours += line.hours;
      point.earnings += line.amount;
    }
  }

  return [...points.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

export interface DayIndexEntry {
  date: ISODate;
  hours: number;
  earnings: number;
  overtimeHours: number;
  shiftIds: Set<string>;
}

export function buildDayIndex(
  payData: PayData,
  shifts: Shift[],
  jobFilter: string,
): Map<ISODate, DayIndexEntry> {
  const result = new Map<ISODate, DayIndexEntry>();
  const visible = shifts.filter(
    (shift) => jobFilter === 'all' || shift.jobId === jobFilter,
  );
  for (const shift of visible) {
    const pay = payData.shiftPays.get(shift.id);
    if (!pay) continue;
    for (const line of pay.lines) {
      const entry = result.get(line.date) ?? {
        date: line.date,
        hours: 0,
        earnings: 0,
        overtimeHours: 0,
        shiftIds: new Set<string>(),
      };
      entry.hours += line.hours;
      entry.earnings += line.amount;
      if (line.tags.includes('overtime')) entry.overtimeHours += line.hours;
      entry.shiftIds.add(shift.id);
      result.set(line.date, entry);
    }
  }
  return result;
}

export function shiftsOverlappingDay(
  shifts: Shift[],
  payData: PayData,
  date: ISODate,
  jobFilter: string,
): Shift[] {
  return shifts.filter((shift) => {
    if (jobFilter !== 'all' && shift.jobId !== jobFilter) return false;
    if (shift.date === date) return true;
    const pay = payData.shiftPays.get(shift.id);
    return Boolean(pay?.byDay.some((day) => day.date === date));
  });
}

export function shiftEarnings(pay: ShiftPay | undefined): number {
  return pay?.earnings ?? 0;
}

/** Convenience for a one-off shift preview that does not need a full store. */
export function previewShift(
  shift: Shift,
  job: Job,
  holidays: Holiday[],
  timeZone: string,
): ShiftPay {
  return calculateShiftPay(shift, job, { timeZone, holidays });
}

export function recentPeriods(
  job: Job,
  today: ISODate,
  count = 6,
): PayPeriod[] {
  const periods: PayPeriod[] = [];
  let period = getPayPeriod(today, job.payPeriod);
  for (let i = 0; i < count; i += 1) {
    periods.push(period);
    period = getPreviousPayPeriod(period, job.payPeriod);
  }
  return periods;
}
