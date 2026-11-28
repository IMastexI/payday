import { describe, expect, it } from 'vitest';
import {
  daysUntilPayday,
  getNextPayPeriod,
  getNextPayday,
  getPayPeriod,
  getPeriodPaidOn,
  getPreviousPayPeriod,
  normalizePeriodConfig,
  periodKey,
} from './payPeriod';
import type { PayPeriodConfig } from './types';

function config(overrides: Partial<PayPeriodConfig> = {}): PayPeriodConfig {
  return {
    cadence: 'weekly',
    anchorDate: '2026-01-05',
    weekStartsOn: 1,
    payLagDays: 3,
    ...overrides,
  };
}

describe('weekly and fortnightly period boundaries', () => {
  it('finds the Monday-Sunday period containing a date', () => {
    const period = getPayPeriod('2026-05-07', config());
    expect(period.start).toBe('2026-05-04');
    expect(period.end).toBe('2026-05-10');
    expect(period.payday).toBe('2026-05-13');
  });

  it('handles the first day and the last day inclusively', () => {
    expect(getPayPeriod('2026-05-04', config()).start).toBe('2026-05-04');
    expect(getPayPeriod('2026-05-10', config()).start).toBe('2026-05-04');
    expect(getPayPeriod('2026-05-11', config()).start).toBe('2026-05-11');
  });

  it('handles dates before the anchor', () => {
    const period = getPayPeriod('2025-12-31', config());
    expect(period.start).toBe('2025-12-29');
    expect(period.end).toBe('2026-01-04');
  });

  it('aligns the anchor to the chosen week start', () => {
    const normalized = normalizePeriodConfig(
      config({ anchorDate: '2026-01-07', weekStartsOn: 1 }),
    );
    expect(normalized.anchorDate).toBe('2026-01-05');
  });

  it('supports a Sunday week start', () => {
    const period = getPayPeriod('2026-05-06', config({ anchorDate: '2026-01-04', weekStartsOn: 0 }));
    expect(period.start).toBe('2026-05-03');
    expect(period.end).toBe('2026-05-09');
  });

  it('builds fortnightly periods', () => {
    const fortnightly = config({ cadence: 'fortnightly' });
    const first = getPayPeriod('2026-01-18', fortnightly);
    expect(first.start).toBe('2026-01-05');
    expect(first.end).toBe('2026-01-18');
    const second = getPayPeriod('2026-01-19', fortnightly);
    expect(second.start).toBe('2026-01-19');
    expect(second.end).toBe('2026-02-01');
  });

  it('moves forwards and backwards between periods', () => {
    const period = getPayPeriod('2026-05-07', config());
    expect(getNextPayPeriod(period, config()).start).toBe('2026-05-11');
    expect(getPreviousPayPeriod(period, config()).start).toBe('2026-04-27');
  });
});

describe('monthly period boundaries', () => {
  const monthly = config({ cadence: 'monthly', anchorDate: '2026-01-31' });

  it('clamps the anchor day to the month length', () => {
    const january = getPayPeriod('2026-01-31', monthly);
    expect(january.start).toBe('2026-01-31');
    expect(january.end).toBe('2026-02-27');
    expect(january.payday).toBe('2026-03-02');

    const february = getPayPeriod('2026-02-28', monthly);
    expect(february.start).toBe('2026-02-28');
    expect(february.end).toBe('2026-03-30');

    const march = getPayPeriod('2026-03-31', monthly);
    expect(march.start).toBe('2026-03-31');
    expect(march.end).toBe('2026-04-29');
  });

  it('leaves no gaps or overlaps between consecutive months', () => {
    let period = getPayPeriod('2026-01-01', monthly);
    for (let i = 0; i < 12; i += 1) {
      const next = getNextPayPeriod(period, monthly);
      expect(next.start).toBe(
        new Date(Date.parse(`${period.end}T00:00:00Z`) + 86_400_000)
          .toISOString()
          .slice(0, 10),
      );
      period = next;
    }
  });

  it('handles a leap-year February anchor', () => {
    const leap = getPayPeriod('2024-02-29', config({ cadence: 'monthly', anchorDate: '2024-01-31' }));
    expect(leap.start).toBe('2024-02-29');
    expect(leap.end).toBe('2024-03-30');
  });
});

describe('payday lag and earned vs paid', () => {
  it('adds the configured lag to the period end', () => {
    const period = getPayPeriod('2026-05-07', config({ payLagDays: 7 }));
    expect(period.end).toBe('2026-05-10');
    expect(period.payday).toBe('2026-05-17');
  });

  it('finds the next payday including today', () => {
    const result = getNextPayday(config(), '2026-05-13');
    expect(result.period.start).toBe('2026-05-11');
    expect(result.period.payday).toBe('2026-05-20');
    expect(result.daysUntil).toBe(7);
  });

  it('returns the period paid on a given payday', () => {
    const paid = getPeriodPaidOn('2026-05-13', config());
    expect(paid.start).toBe('2026-05-04');
    expect(paid.end).toBe('2026-05-10');
  });

  it('counts days until payday', () => {
    expect(daysUntilPayday('2026-05-10', '2026-05-13')).toBe(3);
    expect(daysUntilPayday('2026-05-14', '2026-05-13')).toBe(-1);
  });

  it('creates a stable payment record key', () => {
    expect(periodKey('job_1', '2026-05-04')).toBe('job_1:2026-05-04');
  });

  it('rolls over the year correctly', () => {
    const period = getPayPeriod('2025-12-29', config());
    expect(period.start).toBe('2025-12-29');
    expect(period.end).toBe('2026-01-04');
    expect(period.payday).toBe('2026-01-07');
  });
});
