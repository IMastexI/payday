import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, createJob, getPayPeriod } from '../core';
import type { Settings, Shift } from '../core';
import {
  buildPayData,
  deductionsForPeriod,
  periodTotals,
  resolveMainJobId,
} from './calc';

const job = createJob({
  name: 'Main job',
  hourlyRate: 100,
  cadence: 'weekly',
  weekStartsOn: 1,
  payLagDays: 7,
});

const otherJob = createJob({
  name: 'Second job',
  hourlyRate: 100,
  cadence: 'weekly',
  weekStartsOn: 1,
  payLagDays: 7,
});

const shifts: Shift[] = [
  {
    id: 'shift-prior',
    jobId: job.id,
    date: '2026-04-07',
    startTime: '09:00',
    endTime: '19:00',
    breakMinutes: 0,
  },
  {
    id: 'shift-current',
    jobId: job.id,
    date: '2026-04-14',
    startTime: '09:00',
    endTime: '19:00',
    breakMinutes: 0,
  },
];

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  taxMode: 'uk',
  taxRegion: 'ruk',
  mainJobId: job.id,
  timeZone: 'Europe/London',
};

describe('deductions in period totals', () => {
  const payData = buildPayData([job], shifts, [], settings.timeZone);
  const period = getPayPeriod('2026-04-14', job.payPeriod);

  it('resolves the configured main job and falls back to the first job', () => {
    expect(resolveMainJobId([otherJob, job], settings)).toBe(job.id);
    expect(resolveMainJobId([otherJob], settings)).toBe(otherJob.id);
    expect(resolveMainJobId([], settings)).toBeNull();
  });

  it('replays the tax year for the main job', () => {
    const deductions = deductionsForPeriod(
      job,
      payData.byJob.get(job.id),
      period,
      settings,
      job.id,
    );
    expect(deductions.incomeTax).toBeGreaterThan(0);
    expect(deductions.nationalInsurance).toBeGreaterThan(0);
    expect(deductions.net).toBeCloseTo(1000 - deductions.incomeTax - deductions.nationalInsurance, 2);
  });

  it('taxes a secondary job at basic rate with no allowance', () => {
    const deductions = deductionsForPeriod(
      otherJob,
      payData.byJob.get(job.id),
      period,
      settings,
      job.id,
    );
    expect(deductions.incomeTax).toBeCloseTo(200, 2);
  });

  it('carries deductions through periodTotals', () => {
    const result = payData.byJob.get(job.id);
    const deductions = deductionsForPeriod(job, result, period, settings, job.id);
    const totals = periodTotals(result, period, settings.taxPercent, deductions);
    expect(totals.gross).toBeCloseTo(1000, 2);
    expect(totals.incomeTax).toBeCloseTo(deductions.incomeTax, 2);
    expect(totals.nationalInsurance).toBeCloseTo(deductions.nationalInsurance, 2);
    expect(totals.net).toBeCloseTo(deductions.net, 2);
  });

  it('uses the flat percentage when the mode is flat', () => {
    const result = payData.byJob.get(job.id);
    const flat: Settings = { ...settings, taxMode: 'flat', taxPercent: 20 };
    const deductions = deductionsForPeriod(job, result, period, flat, job.id);
    expect(deductions.incomeTax).toBeCloseTo(200, 2);
    expect(deductions.nationalInsurance).toBe(0);
    expect(deductions.net).toBeCloseTo(800, 2);
  });
});
