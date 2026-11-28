import {
  addDaysISO,
  dayOfWeekISO,
  formatDuration,
  localDateOfInstant,
  localMinutesOfInstant,
  parseTimeToMinutes,
  startOfWeekISO,
  zonedDateTimeToDate,
} from './dates';
import type {
  DayTotal,
  EarningsResult,
  Holiday,
  ISODate,
  Job,
  PayLine,
  PayTag,
  Settings,
  Shift,
  ShiftPay,
  WeekTotal,
} from './types';

const MS_PER_HOUR = 3_600_000;
const EPSILON = 1e-9;

export interface PayContext {
  timeZone: string;
  holidayDates?: Iterable<ISODate>;
  holidays?: Holiday[];
}

function holidaySet(context: PayContext): Set<ISODate> {
  if (context.holidayDates) return new Set(context.holidayDates);
  return new Set((context.holidays ?? []).map((holiday) => holiday.date));
}

interface RawSegment {
  date: ISODate;
  startMs: number;
  endMs: number;
  hours: number;
  penaltyMultiplier: number;
  penaltyTags: PayTag[];
  isOvertime: boolean;
}

interface PreparedShift {
  shift: Shift;
  grossHours: number;
  breakHours: number;
  segments: RawSegment[];
}

function nightRange(job: Job): [number, number] | null {
  const start = parseTimeToMinutes(job.penalties.nightStart);
  const end = parseTimeToMinutes(job.penalties.nightEnd);
  return start === end ? null : [start, end];
}

function isNightAt(minutes: number, range: [number, number]): boolean {
  const [start, end] = range;
  if (start < end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

/** Splits a real-time interval at each local midnight. DST-safe. */
function splitByLocalDay(
  startMs: number,
  endMs: number,
  timeZone: string,
): { date: ISODate; startMs: number; endMs: number }[] {
  const parts: { date: ISODate; startMs: number; endMs: number }[] = [];
  let cursor = startMs;
  let guard = 0;
  while (cursor < endMs && guard < 400) {
    guard += 1;
    const date = localDateOfInstant(cursor, timeZone);
    let nextMidnight = zonedDateTimeToDate(
      addDaysISO(date, 1),
      '00:00',
      timeZone,
    ).getTime();
    if (nextMidnight <= cursor) nextMidnight = endMs;
    const partEnd = Math.min(endMs, nextMidnight);
    parts.push({ date, startMs: cursor, endMs: partEnd });
    cursor = partEnd;
  }
  return parts;
}

function splitAtNightBoundaries(
  part: { date: ISODate; startMs: number; endMs: number },
  job: Job,
  timeZone: string,
): { startMs: number; endMs: number }[] {
  const range = nightRange(job);
  if (!range) return [{ startMs: part.startMs, endMs: part.endMs }];

  const boundaries = new Set<number>();
  for (const date of [addDaysISO(part.date, -1), part.date, addDaysISO(part.date, 1)]) {
    for (const time of [job.penalties.nightStart, job.penalties.nightEnd]) {
      const boundary = zonedDateTimeToDate(date, time, timeZone).getTime();
      if (boundary > part.startMs && boundary < part.endMs) boundaries.add(boundary);
    }
  }

  const sorted = [...boundaries].sort((a, b) => a - b);
  const result: { startMs: number; endMs: number }[] = [];
  let cursor = part.startMs;
  for (const boundary of sorted) {
    if (boundary <= cursor) continue;
    result.push({ startMs: cursor, endMs: boundary });
    cursor = boundary;
  }
  if (cursor < part.endMs) result.push({ startMs: cursor, endMs: part.endMs });
  return result;
}

function prepareShift(shift: Shift, job: Job, context: PayContext): PreparedShift {
  const start = zonedDateTimeToDate(shift.date, shift.startTime, context.timeZone);
  let end = zonedDateTimeToDate(shift.date, shift.endTime, context.timeZone);

  // A start time at or after the end time means the shift finishes the next
  // calendar day. Constructing the end on the next date (rather than adding a
  // fixed 24h) keeps overnight shifts correct across DST changes.
  if (end.getTime() <= start.getTime()) {
    end = zonedDateTimeToDate(
      addDaysISO(shift.date, 1),
      shift.endTime,
      context.timeZone,
    );
  }

  const grossMs = Math.max(0, end.getTime() - start.getTime());
  const requestedBreakMs = Math.max(0, Number(shift.breakMinutes) || 0) * 60_000;
  const breakMs = Math.min(grossMs, requestedBreakMs);
  const netFactor = grossMs > 0 ? (grossMs - breakMs) / grossMs : 0;
  const holidays = holidaySet(context);
  const nights = nightRange(job);

  const segments: RawSegment[] = [];
  for (const dayPart of splitByLocalDay(start.getTime(), end.getTime(), context.timeZone)) {
    const dayHoliday = holidays.has(dayPart.date);
    const dayWeekend = job.penalties.weekendDays.includes(dayOfWeekISO(dayPart.date));

    for (const piece of splitAtNightBoundaries(dayPart, job, context.timeZone)) {
      const minutes = localMinutesOfInstant(piece.startMs, context.timeZone);
      const night = nights ? isNightAt(minutes, nights) : false;
      const tags: PayTag[] = [];
      const multipliers: number[] = [1];
      if (dayWeekend && job.penalties.weekend > 1) {
        tags.push('weekend');
        multipliers.push(job.penalties.weekend);
      }
      if (dayHoliday && job.penalties.publicHoliday > 1) {
        tags.push('holiday');
        multipliers.push(job.penalties.publicHoliday);
      }
      if (night && job.penalties.night > 1) {
        tags.push('night');
        multipliers.push(job.penalties.night);
      }
      const hours = ((piece.endMs - piece.startMs) / MS_PER_HOUR) * netFactor;
      if (hours <= EPSILON) continue;
      segments.push({
        date: dayPart.date,
        startMs: piece.startMs,
        endMs: piece.endMs,
        hours,
        penaltyMultiplier: Math.max(...multipliers),
        penaltyTags: tags,
        isOvertime: false,
      });
    }
  }

  return {
    shift,
    grossHours: grossMs / MS_PER_HOUR,
    breakHours: breakMs / MS_PER_HOUR,
    segments,
  };
}

function markDailyOvertime<T extends RawSegment>(
  segments: T[],
  threshold: number | null,
): T[] {
  if (threshold === null || !Number.isFinite(threshold) || threshold < 0) {
    return segments;
  }
  const remainingByDay = new Map<ISODate, number>();
  const result: T[] = [];

  for (const segment of [...segments].sort((a, b) => a.startMs - b.startMs)) {
    const remaining = remainingByDay.get(segment.date) ?? threshold;
    if (remaining <= EPSILON) {
      result.push({ ...segment, isOvertime: true });
      continue;
    }
    if (segment.hours <= remaining + EPSILON) {
      remainingByDay.set(segment.date, remaining - segment.hours);
      result.push(segment);
      continue;
    }
    const ordinaryHours = remaining;
    result.push({ ...segment, hours: ordinaryHours, isOvertime: false });
    result.push({ ...segment, hours: segment.hours - ordinaryHours, isOvertime: true });
    remainingByDay.set(segment.date, 0);
  }
  return result;
}

function markWeeklyOvertime<T extends RawSegment>(
  segments: T[],
  threshold: number | null,
  weekStartsOn: number,
): T[] {
  if (threshold === null || !Number.isFinite(threshold) || threshold < 0) {
    return segments;
  }

  const ordinaryByWeek = new Map<ISODate, number>();
  for (const segment of segments) {
    if (segment.isOvertime) continue;
    const week = startOfWeekISO(segment.date, weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6);
    ordinaryByWeek.set(week, (ordinaryByWeek.get(week) ?? 0) + segment.hours);
  }

  const excessByWeek = new Map<ISODate, number>();
  for (const [week, hours] of ordinaryByWeek) {
    excessByWeek.set(week, Math.max(0, hours - threshold));
  }

  // Weekly overtime is attributed to the latest ordinary hours in the week.
  const reversed = [...segments].reverse();
  const resultReversed: T[] = [];
  for (const segment of reversed) {
    const week = startOfWeekISO(segment.date, weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6);
    let excess = excessByWeek.get(week) ?? 0;
    if (segment.isOvertime || excess <= EPSILON) {
      resultReversed.push(segment);
      continue;
    }
    const overtimeHours = Math.min(segment.hours, excess);
    if (overtimeHours >= segment.hours - EPSILON) {
      resultReversed.push({ ...segment, isOvertime: true });
      excess -= segment.hours;
    } else {
      resultReversed.push({ ...segment, hours: overtimeHours, isOvertime: true });
      resultReversed.push({
        ...segment,
        hours: segment.hours - overtimeHours,
        isOvertime: false,
      });
      excess -= overtimeHours;
    }
    excessByWeek.set(week, Math.max(0, excess));
  }
  return resultReversed.reverse();
}

function finalMultiplier(segment: RawSegment, job: Job): number {
  if (!segment.isOvertime) return segment.penaltyMultiplier;
  if (job.overtime.combine === 'additive') {
    return segment.penaltyMultiplier + job.overtime.multiplier - 1;
  }
  return Math.max(segment.penaltyMultiplier, job.overtime.multiplier);
}

function finalTags(segment: RawSegment): PayTag[] {
  const tags = [...segment.penaltyTags];
  if (segment.isOvertime) tags.push('overtime');
  if (tags.length === 0) tags.push('ordinary');
  return tags;
}

function segmentToLine(segment: RawSegment, job: Job): PayLine {
  const multiplier = finalMultiplier(segment, job);
  return {
    date: segment.date,
    hours: segment.hours,
    multiplier,
    tags: finalTags(segment),
    amount: segment.hours * job.hourlyRate * multiplier,
  };
}

function dayTotals(lines: PayLine[]): DayTotal[] {
  const map = new Map<ISODate, DayTotal>();
  for (const line of lines) {
    const existing = map.get(line.date) ?? {
      date: line.date,
      hours: 0,
      overtimeHours: 0,
      earnings: 0,
    };
    existing.hours += line.hours;
    existing.earnings += line.amount;
    if (line.tags.includes('overtime')) existing.overtimeHours += line.hours;
    map.set(line.date, existing);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function weekTotals(lines: PayLine[], weekStartsOn: number): WeekTotal[] {
  const map = new Map<ISODate, WeekTotal>();
  for (const line of lines) {
    const week = startOfWeekISO(line.date, weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6);
    const existing = map.get(week) ?? { weekStart: week, hours: 0, earnings: 0 };
    existing.hours += line.hours;
    existing.earnings += line.amount;
    map.set(week, existing);
  }
  return [...map.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

export interface CalculateShiftOptions {
  /** Apply daily overtime only. Weekly overtime needs the full week (see calculateEarnings). */
  applyDailyOvertime?: boolean;
}

/** Pay for a single shift, including local-day and penalty splits. */
export function calculateShiftPay(
  shift: Shift,
  job: Job,
  context: PayContext,
  options: CalculateShiftOptions = {},
): ShiftPay {
  const prepared = prepareShift(shift, job, context);
  let segments = prepared.segments;
  if (options.applyDailyOvertime !== false && job.overtime.enabled) {
    segments = markDailyOvertime(segments, job.overtime.dailyThresholdHours);
  }
  const lines = segments
    .sort((a, b) => a.startMs - b.startMs)
    .map((segment) => segmentToLine(segment, job));

  return {
    shiftId: shift.id,
    jobId: job.id,
    hours: lines.reduce((sum, line) => sum + line.hours, 0),
    grossHours: prepared.grossHours,
    breakHours: prepared.breakHours,
    earnings: lines.reduce((sum, line) => sum + line.amount, 0),
    overtimeHours: segments
      .filter((segment) => segment.isOvertime)
      .reduce((sum, segment) => sum + segment.hours, 0),
    segments: segments.map((segment) => ({
      date: segment.date,
      startMs: segment.startMs,
      endMs: segment.endMs,
      hours: segment.hours,
      multiplier: finalMultiplier(segment, job),
      tags: finalTags(segment),
      isOvertime: segment.isOvertime,
    })),
    lines,
    byDay: dayTotals(lines),
  };
}

/**
 * Calculates pay for any collection of shifts for one job. Weekly overtime is
 * applied after daily overtime; supply at least a full week of shifts when the
 * weekly rule is enabled.
 */
export function calculateEarnings(
  shifts: Shift[],
  job: Job,
  context: PayContext,
): EarningsResult {
  const prepared = shifts.map((shift) => prepareShift(shift, job, context));
  let segments = prepared.flatMap((item) =>
    item.segments.map((segment) => ({ ...segment, shiftId: item.shift.id })),
  );
  segments.sort((a, b) => a.startMs - b.startMs);

  if (job.overtime.enabled) {
    segments = markDailyOvertime(segments, job.overtime.dailyThresholdHours);
    segments = markWeeklyOvertime(
      segments,
      job.overtime.weeklyThresholdHours,
      job.payPeriod.weekStartsOn,
    );
  }

  const shiftPays: ShiftPay[] = prepared.map((item) => {
    const ownSegments = segments.filter((segment) => segment.shiftId === item.shift.id);
    const lines = ownSegments.map((segment) => segmentToLine(segment, job));
    return {
      shiftId: item.shift.id,
      jobId: job.id,
      hours: lines.reduce((sum, line) => sum + line.hours, 0),
      grossHours: item.grossHours,
      breakHours: item.breakHours,
      earnings: lines.reduce((sum, line) => sum + line.amount, 0),
      overtimeHours: ownSegments
        .filter((segment) => segment.isOvertime)
        .reduce((sum, segment) => sum + segment.hours, 0),
      segments: ownSegments.map((segment) => ({
        date: segment.date,
        startMs: segment.startMs,
        endMs: segment.endMs,
        hours: segment.hours,
        multiplier: finalMultiplier(segment, job),
        tags: finalTags(segment),
        isOvertime: segment.isOvertime,
      })),
      lines,
      byDay: dayTotals(lines),
    };
  });

  const allLines = shiftPays.flatMap((pay) => pay.lines);

  return {
    jobId: job.id,
    hours: allLines.reduce((sum, line) => sum + line.hours, 0),
    overtimeHours: shiftPays.reduce((sum, pay) => sum + pay.overtimeHours, 0),
    gross: allLines.reduce((sum, line) => sum + line.amount, 0),
    shifts: shiftPays,
    lines: allLines,
    byDay: dayTotals(allLines),
    byWeek: weekTotals(allLines, job.payPeriod.weekStartsOn),
  };
}

export function shiftHours(shift: Shift, job: Job, context: PayContext): number {
  return calculateShiftPay(shift, job, context).hours;
}

export function netAfterTax(gross: number, taxPercent: number): number {
  const rate = Math.min(100, Math.max(0, Number(taxPercent) || 0));
  return gross * (1 - rate / 100);
}

export function roundMoney(amount: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

export function safeNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateShift(
  shift: Shift,
  job: Job | undefined,
  context: PayContext,
): string[] {
  const errors: string[] = [];
  if (!job) errors.push('Choose a job for this shift.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shift.date)) errors.push('Enter a valid date.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(shift.startTime)) errors.push('Enter a valid start time.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(shift.endTime)) errors.push('Enter a valid end time.');
  if (!Number.isFinite(shift.breakMinutes) || shift.breakMinutes < 0) {
    errors.push('Break must be zero or more minutes.');
  }
  if (shift.startTime === shift.endTime) {
    errors.push('Start and end times are the same.');
  }
  if (errors.length === 0 && job) {
    const duration = calculateShiftPay(shift, job, context);
    if (duration.grossHours <= 0) errors.push('End time must be after start time.');
    if (duration.breakHours >= duration.grossHours && duration.grossHours > 0) {
      errors.push('Break must be shorter than the shift.');
    }
  }
  return errors;
}

export function validateJob(job: Job): string[] {
  const errors: string[] = [];
  if (!job.name.trim()) errors.push('Job name is required.');
  if (!Number.isFinite(job.hourlyRate) || job.hourlyRate < 0) {
    errors.push('Hourly rate must be zero or more.');
  }
  if (job.overtime.enabled && job.overtime.multiplier < 1) {
    errors.push('Overtime multiplier must be at least 1.');
  }
  for (const rate of [
    job.penalties.weekend,
    job.penalties.publicHoliday,
    job.penalties.night,
  ]) {
    if (!Number.isFinite(rate) || rate < 1) errors.push('Penalty rates must be at least 1.');
  }
  if (job.payPeriod.payLagDays < 0) errors.push('Pay lag cannot be negative.');
  return errors;
}

export function formatMoney(
  amount: number,
  currency: string,
  locale = 'en-GB',
): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'GBP';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCurrency,
      currencyDisplay: 'narrowSymbol',
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${safeCurrency} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export function formatHours(hours: number): string {
  return formatDuration(hours);
}

export function taxLabel(taxPercent: number): string {
  const safe = Math.min(100, Math.max(0, Number(taxPercent) || 0));
  return `${safe % 1 === 0 ? safe : safe.toFixed(1)}%`;
}

export function goalProgress(
  earned: number,
  goal: Settings['earningsGoal'],
): { percent: number; remaining: number; reached: boolean } {
  if (!goal.enabled || goal.amount <= 0) {
    return { percent: 0, remaining: 0, reached: false };
  }
  const percent = Math.max(0, Math.min(100, (earned / goal.amount) * 100));
  return {
    percent,
    remaining: Math.max(0, goal.amount - earned),
    reached: earned >= goal.amount,
  };
}
