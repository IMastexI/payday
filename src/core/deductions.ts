import { addDaysISO, parseISODate } from './dates';
import type { ISODate, PayCadence, TaxRegion } from './types';

/** UK tax years run 6 April to 5 April. Thresholds below are frozen to 2027/28. */
export const UK_TAX_RULES = {
  personalAllowance: 12_570,
  allowanceTaperStart: 100_000,
  allowanceTaperEnd: 125_140,
  basicRateLimit: 37_700,
  higherRateLimit: 125_140,
  niPrimaryThreshold: 12_570,
  niUpperEarningsLimit: 50_270,
  niMainRate: 0.08,
  niUpperRate: 0.02,
  basicRate: 0.2,
} as const;

export interface TaxBand {
  width: number;
  rate: number;
}

const RUK_BANDS: TaxBand[] = [
  { width: UK_TAX_RULES.basicRateLimit, rate: 0.2 },
  { width: UK_TAX_RULES.higherRateLimit - UK_TAX_RULES.basicRateLimit, rate: 0.4 },
  { width: Number.POSITIVE_INFINITY, rate: 0.45 },
];

const SCOTLAND_BANDS: TaxBand[] = [
  { width: 2_827, rate: 0.19 },
  { width: 12_094, rate: 0.2 },
  { width: 16_171, rate: 0.21 },
  { width: 31_338, rate: 0.42 },
  { width: 50_140, rate: 0.45 },
  { width: Number.POSITIVE_INFINITY, rate: 0.48 },
];

export function periodsPerYear(cadence: PayCadence): number {
  if (cadence === 'weekly') return 52;
  if (cadence === 'fortnightly') return 26;
  return 12;
}

export function taxYearFor(date: ISODate): { start: ISODate; end: ISODate; label: string } {
  const { year, month } = parseISODate(date);
  const startYear = month > 4 || (month === 4 && Number(date.slice(8, 10)) >= 6) ? year : year - 1;
  const start = `${startYear}-04-06`;
  const end = addDaysISO(`${startYear + 1}-04-06`, -1);
  return { start, end, label: `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}` };
}

export function personalAllowanceFor(annualIncome: number): number {
  if (annualIncome <= UK_TAX_RULES.allowanceTaperStart) return UK_TAX_RULES.personalAllowance;
  if (annualIncome >= UK_TAX_RULES.allowanceTaperEnd) return 0;
  return Math.max(
    0,
    UK_TAX_RULES.personalAllowance - (annualIncome - UK_TAX_RULES.allowanceTaperStart) / 2,
  );
}

export function taxOnTaxable(taxable: number, region: TaxRegion): number {
  const bands = region === 'scotland' ? SCOTLAND_BANDS : RUK_BANDS;
  let remaining = Math.max(0, taxable);
  let total = 0;
  for (const band of bands) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, band.width);
    total += slice * band.rate;
    remaining -= slice;
  }
  return total;
}

export function nationalInsuranceFor(gross: number, frequency: number): number {
  const primaryThreshold = UK_TAX_RULES.niPrimaryThreshold / frequency;
  const upperLimit = UK_TAX_RULES.niUpperEarningsLimit / frequency;
  if (gross <= primaryThreshold) return 0;
  const main = Math.min(gross, upperLimit) - primaryThreshold;
  const upper = Math.max(0, gross - upperLimit);
  return Math.max(0, main) * UK_TAX_RULES.niMainRate + upper * UK_TAX_RULES.niUpperRate;
}

export interface DeductionInput {
  /** Gross pay per pay period, oldest first. The last entry is the period being calculated. */
  grossByPeriod: number[];
  frequency: number;
  region: TaxRegion;
  /** True for the job that carries the personal allowance; false = BR-style flat basic rate. */
  cumulative: boolean;
}

export interface DeductionResult {
  incomeTax: number;
  nationalInsurance: number;
  total: number;
  gross: number;
  grossYtd: number;
  taxableYtd: number;
  allowanceYtd: number;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Estimates PAYE and employee Class 1 NI for one pay period.
 *
 * Cumulative jobs accrue the personal allowance and tax bands across the tax
 * year, then subtract tax already calculated for earlier periods - the same
 * shape as a cumulative PAYE code. Secondary jobs are treated as BR (20% on
 * everything, no allowance). NI is always per period and per job.
 */
export function calculateDeductions(input: DeductionInput): DeductionResult {
  const grossByPeriod = input.grossByPeriod.length > 0 ? input.grossByPeriod : [0];
  const targetGross = grossByPeriod[grossByPeriod.length - 1] ?? 0;

  let incomeTax = 0;
  let grossYtd = 0;
  let taxableYtd = 0;
  let allowanceYtd = 0;

  if (input.cumulative) {
    let taxPaidSoFar = 0;
    for (let index = 0; index < grossByPeriod.length; index += 1) {
      const periodGross = grossByPeriod[index] ?? 0;
      grossYtd += periodGross;
      const elapsed = index + 1;
      const projectedAnnual = (grossYtd / elapsed) * input.frequency;
      const annualAllowance = personalAllowanceFor(projectedAnnual);
      allowanceYtd = annualAllowance * Math.min(1, elapsed / input.frequency);
      taxableYtd = Math.max(0, grossYtd - allowanceYtd);
      const taxDueYtd = taxOnTaxable(taxableYtd, input.region);
      const periodTax = taxDueYtd - taxPaidSoFar;
      taxPaidSoFar += periodTax;
      if (index === grossByPeriod.length - 1) incomeTax = periodTax;
    }
  } else {
    grossYtd = targetGross;
    taxableYtd = targetGross;
    allowanceYtd = 0;
    incomeTax = targetGross * UK_TAX_RULES.basicRate;
  }

  const nationalInsurance = nationalInsuranceFor(targetGross, input.frequency);
  const roundedTax = round2(incomeTax);
  const roundedNi = round2(nationalInsurance);

  return {
    incomeTax: roundedTax,
    nationalInsurance: roundedNi,
    total: round2(roundedTax + roundedNi),
    gross: round2(targetGross),
    grossYtd: round2(grossYtd),
    taxableYtd: round2(taxableYtd),
    allowanceYtd: round2(allowanceYtd),
  };
}
