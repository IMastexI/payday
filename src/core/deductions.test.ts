import { describe, expect, it } from 'vitest';
import {
  UK_TAX_RULES,
  calculateDeductions,
  nationalInsuranceFor,
  periodsPerYear,
  personalAllowanceFor,
  taxOnTaxable,
  taxYearFor,
} from './deductions';

const close = (actual: number, expected: number, epsilon = 0.01) =>
  expect(Math.abs(actual - expected)).toBeLessThan(epsilon);

describe('UK tax years', () => {
  it('starts on 6 April and ends on 5 April', () => {
    expect(taxYearFor('2026-04-05')).toEqual({
      start: '2025-04-06',
      end: '2026-04-05',
      label: '2025/26',
    });
    expect(taxYearFor('2026-04-06')).toEqual({
      start: '2026-04-06',
      end: '2027-04-05',
      label: '2026/27',
    });
  });
});

describe('personal allowance', () => {
  it('is full below £100,000 and tapers by £1 per £2', () => {
    close(personalAllowanceFor(30_000), UK_TAX_RULES.personalAllowance);
    close(personalAllowanceFor(100_000), UK_TAX_RULES.personalAllowance);
    close(personalAllowanceFor(110_000), 7_570);
    close(personalAllowanceFor(125_140), 0);
    close(personalAllowanceFor(200_000), 0);
  });
});

describe('income tax bands', () => {
  it('taxes the basic band at 20%', () => {
    close(taxOnTaxable(0, 'ruk'), 0);
    close(taxOnTaxable(10_000, 'ruk'), 2_000);
    close(taxOnTaxable(UK_TAX_RULES.basicRateLimit, 'ruk'), 7_540);
  });

  it('adds the higher and additional bands', () => {
    close(taxOnTaxable(60_000, 'ruk'), 0.2 * 37_700 + 0.4 * 22_300);
    close(taxOnTaxable(200_000, 'ruk'), 0.2 * 37_700 + 0.4 * 87_440 + 0.45 * 74_860);
  });

  it('uses the Scottish starter and intermediate bands', () => {
    close(taxOnTaxable(20_000, 'scotland'), 2_827 * 0.19 + 12_094 * 0.2 + 5_079 * 0.21);
    expect(taxOnTaxable(2_000, 'scotland')).toBeLessThan(taxOnTaxable(2_000, 'ruk'));
  });
});

describe('National Insurance', () => {
  it('charges nothing below the primary threshold', () => {
    close(nationalInsuranceFor(200, 52), 0);
  });

  it('charges 8% between the primary and upper limits, then 2%', () => {
    const perWeekPrimary = UK_TAX_RULES.niPrimaryThreshold / 52;
    const perWeekUpper = UK_TAX_RULES.niUpperEarningsLimit / 52;
    close(nationalInsuranceFor(perWeekPrimary, 52), 0);
    close(
      nationalInsuranceFor(perWeekUpper, 52),
      (perWeekUpper - perWeekPrimary) * 0.08,
    );
    close(
      nationalInsuranceFor(1_000, 52),
      (perWeekUpper - perWeekPrimary) * 0.08 + (1_000 - perWeekUpper) * 0.02,
    );
  });

  it('scales thresholds by pay frequency', () => {
    const monthlyPrimary = UK_TAX_RULES.niPrimaryThreshold / 12;
    close(nationalInsuranceFor(monthlyPrimary, 12), 0);
    close(
      nationalInsuranceFor(3_000, 12),
      (3_000 - monthlyPrimary) * 0.08,
    );
  });
});

describe('cumulative PAYE', () => {
  it('replays earlier periods and taxes the latest period incrementally', () => {
    const result = calculateDeductions({
      grossByPeriod: [500, 1_500],
      frequency: 52,
      region: 'ruk',
      cumulative: true,
    });

    const first = calculateDeductions({
      grossByPeriod: [500],
      frequency: 52,
      region: 'ruk',
      cumulative: true,
    });

    close(result.grossYtd, 2_000);
    close(result.allowanceYtd, (UK_TAX_RULES.personalAllowance * 2) / 52);
    close(result.incomeTax, result.taxableYtd * 0.2 - first.incomeTax);
    close(result.nationalInsurance, nationalInsuranceFor(1_500, 52));
    close(result.total, result.incomeTax + result.nationalInsurance);
  });

  it('does not tax the same pay twice across periods', () => {
    const steady = calculateDeductions({
      grossByPeriod: [1_000, 1_000, 1_000, 1_000],
      frequency: 52,
      region: 'ruk',
      cumulative: true,
    });
    const single = calculateDeductions({
      grossByPeriod: [1_000],
      frequency: 52,
      region: 'ruk',
      cumulative: true,
    });
    close(steady.incomeTax, single.incomeTax);
  });

  it('gives a secondary job no allowance and a flat 20%', () => {
    const result = calculateDeductions({
      grossByPeriod: [1_000],
      frequency: 52,
      region: 'ruk',
      cumulative: false,
    });
    close(result.incomeTax, 200);
    close(result.allowanceYtd, 0);
    close(result.taxableYtd, 1_000);
  });
});

describe('pay frequency', () => {
  it('maps cadence to periods per year', () => {
    expect(periodsPerYear('weekly')).toBe(52);
    expect(periodsPerYear('fortnightly')).toBe(26);
    expect(periodsPerYear('monthly')).toBe(12);
  });
});
