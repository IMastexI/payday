import {
  explainPayslip,
  isDateInRange,
  type EarningsResult,
  type Job,
  type PayPeriod,
  type PaymentRecord,
  type PayslipAnalysis,
  type PayslipExplanationKind,
  type PayslipShift,
  type PayTag,
  type Settings,
  type Shift,
} from '../core';
import type { PeriodTotals } from './calc';
import { formatDate, formatMoney } from './format';

export interface PayslipSource {
  job: Job;
  period: PayPeriod;
  totals: PeriodTotals;
  payment: PaymentRecord;
  shifts: Shift[];
  result: EarningsResult | undefined;
  settings: Settings;
}

/** Collapses a job's calculated shift pay into the period being checked. */
export function payslipShifts(
  job: Job,
  result: EarningsResult | undefined,
  period: PayPeriod,
  shifts: Shift[],
): PayslipShift[] {
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
  const list: PayslipShift[] = [];

  for (const pay of result?.shifts ?? []) {
    const lines = pay.lines.filter((line) =>
      isDateInRange(line.date, period.start, period.end),
    );
    if (lines.length === 0) continue;
    const original = shiftById.get(pay.shiftId);
    list.push({
      shiftId: pay.shiftId,
      date: original?.date ?? lines[0].date,
      hours: lines.reduce((sum, line) => sum + line.hours, 0),
      grossHours: pay.grossHours,
      breakHours: pay.breakHours,
      earnings: lines.reduce((sum, line) => sum + line.amount, 0),
      overtimeHours: lines
        .filter((line) => line.tags.includes('overtime'))
        .reduce((sum, line) => sum + line.hours, 0),
      hourlyRate: job.hourlyRate,
      tags: [...new Set(lines.flatMap((line) => line.tags))],
    });
  }

  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildPayslipAnalysis(source: PayslipSource): PayslipAnalysis {
  const taxMode = source.settings.taxMode ?? 'uk';
  const extraAssumptions: string[] = [];
  if (taxMode === 'uk') {
    const region =
      (source.settings.taxRegion ?? 'ruk') === 'scotland'
        ? 'Scottish bands'
        : 'England, Wales and Northern Ireland bands';
    extraAssumptions.push(`UK PAYE and National Insurance estimate using ${region}.`);
    extraAssumptions.push('Your tax code is estimated cumulatively from your logged shifts.');
  } else {
    extraAssumptions.push(`Flat ${source.settings.taxPercent}% deduction from Settings.`);
  }

  return explainPayslip({
    expected: {
      gross: source.totals.gross,
      tax: source.totals.incomeTax,
      ni: source.totals.nationalInsurance,
      net: source.totals.net,
      hours: source.totals.hours,
    },
    actual: {
      net: source.payment.actualAmount,
      gross: source.payment.actualGross ?? null,
      tax: source.payment.actualTax ?? null,
      ni: source.payment.actualNi ?? null,
    },
    shifts: payslipShifts(source.job, source.result, source.period, source.shifts),
    extraAssumptions,
  });
}

const PREMIUM_TAGS: PayTag[] = ['weekend', 'holiday', 'night', 'overtime'];

export function candidateTitle(kind: PayslipExplanationKind): string {
  switch (kind) {
    case 'missing-shift':
      return 'A shift may not match the payslip';
    case 'break':
      return 'Break time may be treated differently';
    case 'premium':
      return 'A premium may not be applied';
    case 'tax':
      return 'PAYE may differ from our estimate';
    case 'ni':
      return 'National Insurance may differ';
    case 'gross':
      return 'Payslip gross differs from logged shifts';
  }
}

export function candidateDetail(
  candidate: PayslipAnalysis['candidates'][number],
): string {
  const date = candidate.date ? formatDate(candidate.date, 'EEE d MMM') : null;
  switch (candidate.kind) {
    case 'missing-shift':
      return date
        ? `${date}: this shift may be missing from the payslip, or paid at a different rate.`
        : 'A logged shift may be missing from the payslip, or paid at a different rate.';
    case 'break':
      return date
        ? `${date}: the logged break may have been deducted differently.`
        : 'Break time may have been deducted differently.';
    case 'premium': {
      const labels = candidate.tags
        .filter((tag) => PREMIUM_TAGS.includes(tag))
        .map((tag) => (tag === 'holiday' ? 'public holiday' : tag));
      const premium = labels.length > 0 ? `${labels.join(' + ')} premium` : 'A premium';
      return date
        ? `${date}: the ${premium} may not match your job settings.`
        : `${premium} may not match your job settings.`;
    }
    case 'tax':
      return 'The PAYE on the payslip is different from our estimate. A different tax code or a change of job can cause this.';
    case 'ni':
      return 'The National Insurance on the payslip is different from our estimate.';
    case 'gross':
      return 'The gross pay on the payslip is different from the gross of your logged shifts.';
  }
}

function signedMoney(amount: number, settings: Settings): string {
  const text = formatMoney(amount, settings);
  return amount > 0 ? `+${text}` : text;
}

function directionLabel(direction: PayslipAnalysis['gap']['direction']): string {
  if (direction === 'under') return 'below our estimate';
  if (direction === 'over') return 'above our estimate';
  return 'in line with our estimate';
}

const BREAKDOWN_LABELS: Record<PayslipAnalysis['breakdown'][number]['key'], string> = {
  gross: 'Gross pay',
  tax: 'PAYE',
  ni: 'National Insurance',
  net: 'Net pay',
};

/**
 * Plain-text summary that can be copied or saved as evidence. It is careful to
 * say the comparison is an estimate, not a legal finding.
 */
export function payslipEvidenceText(
  source: PayslipSource,
  analysis: PayslipAnalysis,
): string {
  const money = (amount: number) => formatMoney(amount, source.settings);
  const lines: string[] = [];
  lines.push('PAYDAY PAYSLIP CHECK');
  lines.push('====================');
  lines.push(`Job: ${source.job.name}`);
  lines.push(`Work period: ${formatDate(source.period.start, 'd MMM yyyy')} to ${formatDate(source.period.end, 'd MMM yyyy')}`);
  lines.push(`Payday: ${formatDate(source.period.payday, 'd MMM yyyy')}`);
  lines.push(`Saved: ${new Date().toISOString()}`);
  lines.push('');
  lines.push(`Expected net: ${money(analysis.expected.net)}`);
  lines.push(`Payslip net:  ${money(analysis.actual.net)}`);
  const percent =
    analysis.gap.percent === null ? '' : ` (${Math.abs(analysis.gap.percent).toFixed(1)}%)`;
  lines.push(
    `Difference:   ${signedMoney(analysis.gap.net, source.settings)}${percent} ${directionLabel(analysis.gap.direction)}`,
  );
  lines.push('');
  lines.push('LINE BY LINE');
  for (const row of analysis.breakdown) {
    const actual = row.actual === null ? 'not entered' : money(row.actual);
    const difference =
      row.difference === null ? '—' : signedMoney(row.difference, source.settings);
    lines.push(
      `${BREAKDOWN_LABELS[row.key]}: expected ${money(row.expected)}, payslip ${actual}, difference ${difference}`,
    );
  }
  lines.push('');

  if (analysis.candidates.length > 0) {
    lines.push('POSSIBLE REASONS (ranked, alternatives rather than amounts to add up)');
    analysis.candidates.slice(0, 5).forEach((candidate, index) => {
      lines.push(
        `${index + 1}. ${candidateTitle(candidate.kind)} — ${signedMoney(candidate.netImpact, source.settings)} take-home (${signedMoney(candidate.grossImpact, source.settings)} gross)`,
      );
      lines.push(`   ${candidateDetail(candidate)}`);
    });
    lines.push('');
  }

  if (analysis.hoursEquivalent) {
    lines.push(
      `The difference is about ${analysis.hoursEquivalent.hours} paid hours at ${money(analysis.hoursEquivalent.averageRate)}/hour before deductions.`,
    );
    lines.push('');
  }

  lines.push('ASSUMPTIONS');
  for (const assumption of analysis.assumptions) lines.push(`- ${assumption}`);
  lines.push('');
  lines.push('Generated offline by Payday. Check the figures against your contract and payslip.');
  return lines.join('\n');
}
