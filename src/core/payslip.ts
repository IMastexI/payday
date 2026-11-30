import { roundMoney } from './pay';
import type { ISODate, PayTag } from './types';

/**
 * Payslip explanation engine.
 *
 * Compares what Payday expected to pay for a period with what the payslip
 * actually said, then ranks plausible reasons drawn from the logged shifts.
 * It deliberately never claims underpayment: every reason is a candidate that
 * the worker can check against their contract and payslip.
 */

export interface PayslipExpected {
  gross: number;
  tax: number;
  ni: number;
  net: number;
  /** Paid hours in the period, used for the "hours equivalent" hint. */
  hours: number;
}

export interface PayslipActual {
  /** Take-home pay from the payslip. Required. */
  net: number;
  gross?: number | null;
  tax?: number | null;
  ni?: number | null;
}

export interface PayslipShift {
  shiftId: string;
  date: ISODate;
  /** Paid hours in this period after unpaid breaks. */
  hours: number;
  /** Hours on the clock before breaks. */
  grossHours: number;
  breakHours: number;
  /** Gross pay for the part of the shift inside the period. */
  earnings: number;
  overtimeHours: number;
  hourlyRate: number;
  tags: PayTag[];
}

export interface PayslipActualComparison {
  net: number;
  gross: number | null;
  tax: number | null;
  ni: number | null;
}

export type PayslipDirection = 'matched' | 'under' | 'over';

export type PayslipExplanationKind =
  | 'missing-shift'
  | 'break'
  | 'premium'
  | 'tax'
  | 'ni'
  | 'gross';

export interface PayslipGap {
  /** Payslip net minus expected net. Negative means paid below our estimate. */
  net: number;
  /** Gap as a percentage of expected net, when expected net is above zero. */
  percent: number | null;
  /** Payslip gross minus expected gross, when gross was entered. */
  gross: number | null;
  /** Payslip PAYE minus expected PAYE, when tax was entered. */
  tax: number | null;
  /** Payslip NI minus expected NI, when NI was entered. */
  ni: number | null;
  direction: PayslipDirection;
  /** True when only net pay was entered, so lines cannot be compared. */
  netOnly: boolean;
}

export interface PayslipBreakdownRow {
  key: 'gross' | 'tax' | 'ni' | 'net';
  expected: number;
  actual: number | null;
  difference: number | null;
}

export interface PayslipCandidate {
  id: string;
  kind: PayslipExplanationKind;
  shiftId?: string;
  date?: ISODate;
  /** Gross amount this cause would account for. Signed. */
  grossImpact: number;
  /** The same amount converted to take-home at the period's rate. Signed. */
  netImpact: number;
  /** 0–1 closeness to the actual net gap, used for ranking. */
  score: number;
  tags: PayTag[];
}

export interface PayslipHoursEquivalent {
  /** Paid hours whose take-home value matches the gap. */
  hours: number;
  /** Average gross hourly rate for the period. */
  averageRate: number;
  /** Average take-home hourly rate after the period's deductions. */
  netRate: number;
}

export interface PayslipAnalysis {
  expected: PayslipExpected;
  actual: PayslipActualComparison;
  gap: PayslipGap;
  /** Take-home as a share of gross, used to convert shift amounts. */
  netRatio: number;
  effectiveDeductionRate: number;
  breakdown: PayslipBreakdownRow[];
  /** Plausible causes, best match first. These are alternatives, not additive. */
  candidates: PayslipCandidate[];
  hoursEquivalent: PayslipHoursEquivalent | null;
  assumptions: string[];
}

const EPSILON = 0.005;
/** Pennies of rounding should read as a match, not as an over/under payment. */
const MATCH_TOLERANCE = 0.01;

function safeMoney(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return roundMoney(value);
}

function directionFor(gap: number): PayslipDirection {
  if (Math.abs(gap) <= MATCH_TOLERANCE) return 'matched';
  return gap < 0 ? 'under' : 'over';
}

/** How closely a candidate's net effect matches the actual gap. */
function matchScore(netImpact: number, gap: number): number {
  const target = Math.abs(gap);
  if (target < EPSILON) return 0;
  const distance = Math.abs(Math.abs(netImpact) - target);
  return Math.round(Math.max(0, Math.min(1, 1 - distance / target)) * 1000) / 1000;
}

function roundedHours(value: number): number {
  return Math.round(value * 10) / 10;
}

export function explainPayslip(input: {
  expected: PayslipExpected;
  actual: PayslipActual;
  shifts: PayslipShift[];
  /** Contextual assumptions such as the tax basis, shown before the defaults. */
  extraAssumptions?: string[];
}): PayslipAnalysis {
  const expected: PayslipExpected = {
    gross: roundMoney(Math.max(0, input.expected.gross)),
    tax: roundMoney(Math.max(0, input.expected.tax)),
    ni: roundMoney(Math.max(0, input.expected.ni)),
    net: roundMoney(Math.max(0, input.expected.net)),
    hours: Math.max(0, input.expected.hours),
  };
  const actual: PayslipActualComparison = {
    net: roundMoney(Math.max(0, Number(input.actual.net) || 0)),
    gross: safeMoney(input.actual.gross),
    tax: safeMoney(input.actual.tax),
    ni: safeMoney(input.actual.ni),
  };

  const gapNet = roundMoney(actual.net - expected.net);
  const direction = directionFor(gapNet);
  const netOnly = actual.gross === null && actual.tax === null && actual.ni === null;
  const gap: PayslipGap = {
    net: gapNet,
    percent: expected.net > 0 ? Math.round((gapNet / expected.net) * 1000) / 10 : null,
    gross: actual.gross === null ? null : roundMoney(actual.gross - expected.gross),
    tax: actual.tax === null ? null : roundMoney(actual.tax - expected.tax),
    ni: actual.ni === null ? null : roundMoney(actual.ni - expected.ni),
    direction,
    netOnly,
  };

  const netRatio =
    expected.gross > 0
      ? Math.min(1, Math.max(0, expected.net / expected.gross))
      : 1;
  const effectiveDeductionRate = Math.round((1 - netRatio) * 1000) / 10;

  const breakdown: PayslipBreakdownRow[] = [
    {
      key: 'gross',
      expected: expected.gross,
      actual: actual.gross,
      difference: gap.gross,
    },
    {
      key: 'tax',
      expected: expected.tax,
      actual: actual.tax,
      difference: gap.tax,
    },
    {
      key: 'ni',
      expected: expected.ni,
      actual: actual.ni,
      difference: gap.ni,
    },
    {
      key: 'net',
      expected: expected.net,
      actual: actual.net,
      difference: gap.net,
    },
  ];

  const candidates: PayslipCandidate[] = [];
  const short = direction === 'under';
  const over = direction === 'over';

  const addCandidate = (
    candidate: Omit<PayslipCandidate, 'score' | 'netImpact' | 'grossImpact'> & {
      netImpact: number;
      grossImpact: number;
    },
  ) => {
    if (direction === 'matched') return;
    const netImpact = roundMoney(candidate.netImpact);
    const grossImpact = roundMoney(candidate.grossImpact);
    if (Math.abs(netImpact) < 0.01) return;
    // Only keep causes that move pay in the same direction as the observed gap.
    if (short && netImpact >= 0) return;
    if (over && netImpact <= 0) return;
    candidates.push({
      ...candidate,
      netImpact,
      grossImpact,
      score: matchScore(netImpact, gapNet),
    });
  };

  for (const shift of input.shifts) {
    const base = shift.hours * shift.hourlyRate;
    const premium = Math.max(0, shift.earnings - base);
    const breakValue = Math.max(0, shift.breakHours) * shift.hourlyRate;

    if (short) {
      addCandidate({
        id: `${shift.shiftId}:missing`,
        kind: 'missing-shift',
        shiftId: shift.shiftId,
        date: shift.date,
        grossImpact: -shift.earnings,
        netImpact: -shift.earnings * netRatio,
        tags: shift.tags,
      });
      if (breakValue > EPSILON) {
        addCandidate({
          id: `${shift.shiftId}:break`,
          kind: 'break',
          shiftId: shift.shiftId,
          date: shift.date,
          grossImpact: -breakValue,
          netImpact: -breakValue * netRatio,
          tags: shift.tags,
        });
      }
      if (premium > EPSILON) {
        addCandidate({
          id: `${shift.shiftId}:premium`,
          kind: 'premium',
          shiftId: shift.shiftId,
          date: shift.date,
          grossImpact: -premium,
          netImpact: -premium * netRatio,
          tags: shift.tags,
        });
      }
    } else if (over) {
      addCandidate({
        id: `${shift.shiftId}:unlogged`,
        kind: 'missing-shift',
        shiftId: shift.shiftId,
        date: shift.date,
        grossImpact: shift.earnings,
        netImpact: shift.earnings * netRatio,
        tags: shift.tags,
      });
      if (premium > EPSILON) {
        addCandidate({
          id: `${shift.shiftId}:premium-up`,
          kind: 'premium',
          shiftId: shift.shiftId,
          date: shift.date,
          grossImpact: premium,
          netImpact: premium * netRatio,
          tags: shift.tags,
        });
      }
    }
  }

  // Gross, tax and NI lines are direct explanations when the user entered them.
  // Gross is only offered when tax or NI is missing, otherwise the split lines
  // already explain the arithmetic without double-counting.
  if (gap.gross !== null && Math.abs(gap.gross) >= 0.01 && (actual.tax === null || actual.ni === null)) {
    addCandidate({
      id: 'gross',
      kind: 'gross',
      grossImpact: gap.gross,
      netImpact: gap.gross * netRatio,
      tags: [],
    });
  }
  if (gap.tax !== null && Math.abs(gap.tax) >= 0.01) {
    addCandidate({
      id: 'tax',
      kind: 'tax',
      grossImpact: 0,
      netImpact: -gap.tax,
      tags: [],
    });
  }
  if (gap.ni !== null && Math.abs(gap.ni) >= 0.01) {
    addCandidate({
      id: 'ni',
      kind: 'ni',
      grossImpact: 0,
      netImpact: -gap.ni,
      tags: [],
    });
  }

  candidates.sort(
    (a, b) => b.score - a.score || Math.abs(b.netImpact) - Math.abs(a.netImpact),
  );

  const weightedRate = (() => {
    const hours = input.shifts.reduce((sum, shift) => sum + shift.hours, 0);
    if (hours > 0) {
      return input.shifts.reduce((sum, shift) => sum + shift.earnings, 0) / hours;
    }
    return input.shifts[0]?.hourlyRate ?? 0;
  })();
  const averageRate = expected.hours > 0 ? expected.gross / expected.hours : weightedRate;
  const netRate = averageRate * netRatio;
  const hoursEquivalent =
    direction !== 'matched' && averageRate > 0 && netRate > 0
      ? {
          hours: roundedHours(Math.abs(gap.net) / netRate),
          averageRate: roundMoney(averageRate),
          netRate: roundMoney(netRate),
        }
      : null;

  const assumptions: string[] = [...(input.extraAssumptions ?? [])];
  if (netOnly) {
    assumptions.push(
      'Only take-home pay was entered, so gross, PAYE and NI could not be compared line by line.',
    );
  } else if (actual.tax === null || actual.ni === null) {
    assumptions.push(
      'Some payslip lines are missing, so part of any difference is unexplained.',
    );
  }
  assumptions.push(
    'Based only on the shifts, rates and penalties saved in Payday.',
    'Holiday pay, bonuses, expenses, pension and student loan deductions are not modelled.',
  );
  if (netRatio < 0.999) {
    assumptions.push(
      `Shift amounts are converted to take-home at ${Math.round(netRatio * 1000) / 10}% so the comparison is like for like.`,
    );
  }
  assumptions.push(
    'This is an estimate to help you check your payslip, not proof of underpayment. Always check your contract and payroll.',
  );

  return {
    expected,
    actual,
    gap,
    netRatio,
    effectiveDeductionRate,
    breakdown,
    candidates: candidates.slice(0, 8),
    hoursEquivalent,
    assumptions,
  };
}
