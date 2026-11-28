import { addDaysISO, addMonthsISO, diffDaysISO } from './dates';
import { roundMoney } from './pay';
import type { ISODate, PayCadence, SavingsPot } from './types';

export const SAVINGS_COLORS = [
  '#8b7cf6',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#38bdf8',
  '#fb7185',
  '#a3e635',
  '#c084fc',
];

export function potBalance(pot: Pick<SavingsPot, 'entries'>): number {
  return roundMoney(
    (pot.entries ?? []).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
  );
}

export function potDeposited(pot: Pick<SavingsPot, 'entries'>): number {
  return roundMoney(
    (pot.entries ?? [])
      .filter((entry) => entry.amount > 0)
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
}

export function potWithdrawn(pot: Pick<SavingsPot, 'entries'>): number {
  return roundMoney(
    (pot.entries ?? [])
      .filter((entry) => entry.amount < 0)
      .reduce((sum, entry) => sum + Math.abs(entry.amount), 0),
  );
}

export function potRemaining(pot: Pick<SavingsPot, 'target' | 'entries'>): number {
  return roundMoney(Math.max(0, pot.target - potBalance(pot)));
}

/** 0–100, capped so an over-funded pot still renders sensibly. */
export function potProgress(pot: Pick<SavingsPot, 'target' | 'entries'>): number {
  if (!Number.isFinite(pot.target) || pot.target <= 0) return 0;
  return Math.min(100, Math.max(0, (potBalance(pot) / pot.target) * 100));
}

export function potReached(pot: Pick<SavingsPot, 'target' | 'entries'>): boolean {
  return pot.target > 0 && potBalance(pot) >= pot.target;
}

/** What a period's take-home pay could contribute at a given rate. */
export function suggestedSaving(netPay: number, ratePercent: number): number {
  if (!Number.isFinite(netPay) || netPay <= 0) return 0;
  const rate = Math.min(100, Math.max(0, Number(ratePercent) || 0));
  return roundMoney((netPay * rate) / 100);
}

/** Adds whole pay cycles to a payday date. */
export function addPayCycles(date: ISODate, cycles: number, cadence: PayCadence): ISODate {
  if (cycles <= 0) return date;
  if (cadence === 'monthly') return addMonthsISO(date, cycles);
  return addDaysISO(date, (cadence === 'fortnightly' ? 14 : 7) * cycles);
}

/** Inclusive count of paydays between the next payday and a target date. */
export function paydaysUntil(
  nextPayday: ISODate | null,
  targetDate: ISODate | null | undefined,
  cadence: PayCadence,
): number | null {
  if (!nextPayday || !targetDate) return null;
  if (targetDate < nextPayday) return 0;
  let date = nextPayday;
  let count = 0;
  while (date <= targetDate && count < 600) {
    count += 1;
    date = addPayCycles(date, 1, cadence);
  }
  return count;
}

export interface PotProjection {
  remaining: number;
  contribution: number;
  /** Whole paydays needed at the current contribution, or null if none set. */
  paydays: number | null;
  /** Estimated payday when the goal is reached. */
  date: ISODate | null;
  reached: boolean;
  /** True when the estimate lands on or before the pot's target date. */
  onTrackForTargetDate: boolean | null;
  /** Contribution per payday needed to hit the target date. */
  requiredPerPayday: number | null;
  daysUntilTargetDate: number | null;
}

export function projectPot(
  pot: SavingsPot,
  nextPayday: ISODate | null,
  cadence: PayCadence,
  today: ISODate,
): PotProjection {
  const remaining = potRemaining(pot);
  const contribution = roundMoney(Math.max(0, pot.contribution || 0));
  const daysUntilTargetDate = pot.targetDate ? diffDaysISO(pot.targetDate, today) : null;

  if (remaining <= 0) {
    return {
      remaining: 0,
      contribution,
      paydays: 0,
      date: null,
      reached: true,
      onTrackForTargetDate: true,
      requiredPerPayday: 0,
      daysUntilTargetDate,
    };
  }

  const paydays =
    contribution > 0 ? Math.max(1, Math.ceil(remaining / contribution - 1e-9)) : null;
  const date =
    nextPayday && paydays !== null
      ? addPayCycles(nextPayday, paydays - 1, cadence)
      : null;

  const availablePaydays = paydaysUntil(nextPayday, pot.targetDate, cadence);
  const requiredPerPayday =
    pot.targetDate && availablePaydays !== null
      ? availablePaydays > 0
        ? roundMoney(remaining / availablePaydays)
        : null
      : null;

  return {
    remaining,
    contribution,
    paydays,
    date,
    reached: false,
    onTrackForTargetDate:
      pot.targetDate && date ? date <= pot.targetDate : pot.targetDate ? null : null,
    requiredPerPayday,
    daysUntilTargetDate,
  };
}

export interface SavingsSummary {
  totalSaved: number;
  totalTarget: number;
  totalRemaining: number;
  percent: number;
  potCount: number;
  reachedCount: number;
}

export function summarisePots(pots: SavingsPot[]): SavingsSummary {
  const active = pots.filter((pot) => !pot.archived);
  const totalSaved = roundMoney(active.reduce((sum, pot) => sum + potBalance(pot), 0));
  const totalTarget = roundMoney(active.reduce((sum, pot) => sum + Math.max(0, pot.target), 0));
  const totalRemaining = roundMoney(Math.max(0, totalTarget - totalSaved));
  return {
    totalSaved,
    totalTarget,
    totalRemaining,
    percent: totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0,
    potCount: active.length,
    reachedCount: active.filter((pot) => potReached(pot)).length,
  };
}

export function sortPots(pots: SavingsPot[]): SavingsPot[] {
  return [...pots].sort((a, b) => {
    const aReached = potReached(a);
    const bReached = potReached(b);
    if (aReached !== bReached) return aReached ? 1 : -1;
    return (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '');
  });
}
