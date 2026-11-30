import { describe, expect, it } from 'vitest';
import {
  explainPayslip,
  type PayslipActual,
  type PayslipExpected,
  type PayslipShift,
} from './payslip';

function expected(overrides: Partial<PayslipExpected> = {}): PayslipExpected {
  return {
    gross: 1000,
    tax: 150,
    ni: 100,
    net: 750,
    hours: 80,
    ...overrides,
  };
}

function shift(overrides: Partial<PayslipShift> = {}): PayslipShift {
  return {
    shiftId: 'shift_1',
    date: '2026-11-18',
    hours: 8,
    grossHours: 8.5,
    breakHours: 0.5,
    earnings: 100,
    overtimeHours: 0,
    hourlyRate: 12.5,
    tags: ['ordinary'],
    ...overrides,
  };
}

function run(
  actual: PayslipActual,
  shifts: PayslipShift[] = [],
  exp: PayslipExpected = expected(),
) {
  return explainPayslip({ expected: exp, actual, shifts });
}

describe('payslip explainer', () => {
  it('treats a penny of rounding as a match', () => {
    const analysis = run({ net: 750.01 });
    expect(analysis.gap.direction).toBe('matched');
    expect(analysis.gap.net).toBe(0.01);
    expect(analysis.gap.percent).toBe(0);
    expect(analysis.candidates).toHaveLength(0);
    expect(analysis.hoursEquivalent).toBeNull();
  });

  it('builds a line-by-line breakdown when gross, tax and NI are entered', () => {
    const analysis = run({ net: 675, gross: 900, tax: 150, ni: 75 }, [shift()], expected());
    expect(analysis.gap.net).toBe(-75);
    expect(analysis.gap.gross).toBe(-100);
    expect(analysis.gap.tax).toBe(0);
    expect(analysis.gap.ni).toBe(-25);
    expect(analysis.gap.percent).toBe(-10);
    expect(analysis.gap.direction).toBe('under');
    expect(analysis.gap.netOnly).toBe(false);
    expect(analysis.breakdown.map((row) => row.key)).toEqual(['gross', 'tax', 'ni', 'net']);
    expect(analysis.breakdown.find((row) => row.key === 'ni')).toMatchObject({
      expected: 100,
      actual: 75,
      difference: -25,
    });
  });

  it('flags a net-only entry and explains the missing lines', () => {
    const analysis = run({ net: 675 }, [shift()]);
    expect(analysis.gap.netOnly).toBe(true);
    expect(analysis.breakdown.find((row) => row.key === 'gross')).toMatchObject({
      actual: null,
      difference: null,
    });
    expect(analysis.assumptions.some((line) => line.includes('Only take-home pay'))).toBe(
      true,
    );
  });

  it('ranks a missing shift when its take-home value matches the gap', () => {
    const analysis = run({ net: 675 }, [shift()]);
    const top = analysis.candidates[0];
    expect(top.kind).toBe('missing-shift');
    expect(top.score).toBe(1);
    expect(top.grossImpact).toBe(-100);
    expect(top.netImpact).toBe(-75);
    expect(analysis.hoursEquivalent).toEqual({
      hours: 8,
      averageRate: 12.5,
      netRate: 9.38,
    });
  });

  it('prefers a break explanation over an implausibly large whole shift', () => {
    const analysis = run(
      { net: 86.4 },
      [
        shift({
          hours: 10,
          grossHours: 10,
          breakHours: 1,
          hourlyRate: 12,
          earnings: 120,
        }),
      ],
      expected({ gross: 120, tax: 12, ni: 12, net: 96, hours: 10 }),
    );
    const top = analysis.candidates[0];
    expect(top.kind).toBe('break');
    expect(top.score).toBe(1);
    expect(top.netImpact).toBe(-9.6);
  });

  it('surfaces an unapplied premium when it matches the gap', () => {
    const analysis = run(
      { net: 60 },
      [
        shift({
          hours: 5,
          grossHours: 5,
          breakHours: 0,
          hourlyRate: 10,
          earnings: 75,
          tags: ['weekend'],
        }),
      ],
      expected({ gross: 100, tax: 10, ni: 10, net: 80, hours: 10 }),
    );
    const top = analysis.candidates[0];
    expect(top.kind).toBe('premium');
    expect(top.score).toBe(1);
    expect(top.grossImpact).toBe(-25);
    expect(top.tags).toContain('weekend');
  });

  it('points at PAYE when the payslip deducted more tax than estimated', () => {
    const analysis = run({ net: 700, gross: 1000, tax: 200, ni: 100 });
    const top = analysis.candidates[0];
    expect(top.kind).toBe('tax');
    expect(top.score).toBe(1);
    expect(top.netImpact).toBe(-50);
    expect(analysis.gap.tax).toBe(50);
  });

  it('only offers explanations that move pay in the observed direction', () => {
    const analysis = run(
      { net: 800 },
      [shift({ earnings: 66.67, hours: 8, hourlyRate: 8.33375 })],
    );
    expect(analysis.gap.direction).toBe('over');
    expect(analysis.candidates.length).toBeGreaterThan(0);
    expect(analysis.candidates.every((candidate) => candidate.netImpact > 0)).toBe(true);
    expect(analysis.candidates[0].kind).toBe('missing-shift');
    expect(analysis.hoursEquivalent?.hours).toBeGreaterThan(0);
  });

  it('keeps a short but honest set of assumptions', () => {
    const analysis = run({ net: 675 }, [shift()]);
    const text = analysis.assumptions.join(' ');
    expect(text).toContain('Holiday pay, bonuses');
    expect(text).toContain('not proof of underpayment');
    expect(text).toContain('converted to take-home');
  });

  it('handles an empty period without inventing reasons', () => {
    const analysis = run({ net: 700 });
    expect(analysis.candidates).toHaveLength(0);
    expect(analysis.gap.direction).toBe('under');
    expect(analysis.gap.percent).toBe(-6.7);
    expect(analysis.hoursEquivalent?.hours).toBeGreaterThan(0);
  });

  it('adds caller assumptions before its own defaults', () => {
    const analysis = explainPayslip({
      expected: expected(),
      actual: { net: 750 },
      shifts: [],
      extraAssumptions: ['UK PAYE estimate using England, Wales and Northern Ireland bands.'],
    });
    expect(analysis.assumptions[0]).toContain('UK PAYE');
    expect(analysis.assumptions.length).toBeGreaterThan(2);
  });
});
