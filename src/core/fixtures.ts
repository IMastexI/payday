import { createJob } from './defaults';
import type { Holiday, Job, Shift } from './types';
import type { PayContext } from './pay';

export function makeJob(overrides: Partial<Job> = {}): Job {
  const base = createJob({
    name: 'Test Job',
    hourlyRate: 20,
    anchorDate: '2026-01-05',
    weekStartsOn: 1,
    payLagDays: 3,
  });
  return {
    ...base,
    ...overrides,
    id: overrides.id ?? 'job_test',
    penalties: { ...base.penalties, ...(overrides.penalties ?? {}) },
    overtime: { ...base.overtime, ...(overrides.overtime ?? {}) },
    payPeriod: { ...base.payPeriod, ...(overrides.payPeriod ?? {}) },
  };
}

export function makeShift(
  date: string,
  startTime: string,
  endTime: string,
  breakMinutes = 0,
  jobId = 'job_test',
): Shift {
  return {
    id: `shift_${date}_${startTime.replace(':', '')}`,
    jobId,
    date,
    startTime,
    endTime,
    breakMinutes,
  };
}

export const LONDON: PayContext = { timeZone: 'Europe/London' };
export const NEW_YORK: PayContext = { timeZone: 'America/New_York' };

export function holiday(date: string, name = 'Holiday'): Holiday {
  return { id: `hol_${date}`, date, name };
}
