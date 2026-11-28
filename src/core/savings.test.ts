import { describe, expect, it } from 'vitest';
import type { SavingsPot } from './types';
import {
  addPayCycles,
  paydaysUntil,
  potBalance,
  potProgress,
  potRemaining,
  projectPot,
  suggestedSaving,
  summarisePots,
} from './savings';

function pot(overrides: Partial<SavingsPot> = {}): SavingsPot {
  return {
    id: 'pot_1',
    name: 'Holiday',
    target: 1000,
    contribution: 50,
    entries: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('savings pots', () => {
  it('derives the balance from deposits and withdrawals', () => {
    const savings = pot({
      entries: [
        { id: 'a', amount: 120, date: '2026-01-02' },
        { id: 'b', amount: -20.55, date: '2026-01-03' },
      ],
    });
    expect(potBalance(savings)).toBe(99.45);
    expect(potRemaining(savings)).toBe(900.55);
  });

  it('stops progress at 100% but keeps the balance intact', () => {
    const savings = pot({ entries: [{ id: 'a', amount: 1200, date: '2026-01-02' }] });
    expect(potBalance(savings)).toBe(1200);
    expect(potProgress(savings)).toBe(100);
    expect(potRemaining(savings)).toBe(0);
  });

  it('suggests a share of take-home pay', () => {
    expect(suggestedSaving(1840.5, 10)).toBe(184.05);
    expect(suggestedSaving(1840.5, 0)).toBe(0);
    expect(suggestedSaving(-5, 20)).toBe(0);
  });

  it('projects weekly paydays and a completion date', () => {
    const savings = pot({
      target: 200,
      contribution: 25,
      entries: [{ id: 'a', amount: 100, date: '2026-01-02' }],
    });
    const projection = projectPot(savings, '2026-01-05', 'weekly', '2026-01-02');
    expect(projection.remaining).toBe(100);
    expect(projection.paydays).toBe(4);
    expect(projection.date).toBe('2026-01-26');
    expect(projection.reached).toBe(false);
  });

  it('projects monthly paydays', () => {
    const savings = pot({ target: 300, contribution: 100, entries: [] });
    const projection = projectPot(savings, '2026-01-31', 'monthly', '2026-01-10');
    expect(projection.paydays).toBe(3);
    expect(projection.date).toBe('2026-03-31');
  });

  it('flags a completed goal', () => {
    const savings = pot({ entries: [{ id: 'a', amount: 1000, date: '2026-01-02' }] });
    const projection = projectPot(savings, '2026-01-05', 'weekly', '2026-01-02');
    expect(projection.reached).toBe(true);
    expect(projection.paydays).toBe(0);
  });

  it('calculates the per-payday amount needed for a target date', () => {
    const savings = pot({
      target: 500,
      contribution: 25,
      targetDate: '2026-02-02',
      entries: [],
    });
    const projection = projectPot(savings, '2026-01-05', 'weekly', '2026-01-02');
    expect(projection.requiredPerPayday).toBe(100);
    expect(projection.onTrackForTargetDate).toBe(false);
  });

  it('counts paydays inclusively and adds cycles safely', () => {
    expect(paydaysUntil('2026-01-05', '2026-01-26', 'weekly')).toBe(4);
    expect(addPayCycles('2026-01-31', 1, 'monthly')).toBe('2026-02-28');
    expect(addPayCycles('2026-01-31', 2, 'monthly')).toBe('2026-03-31');
  });

  it('summarises several pots', () => {
    const summary = summarisePots([
      pot({ id: 'a', target: 100, entries: [{ id: 'e', amount: 25, date: '2026-01-01' }] }),
      pot({ id: 'b', target: 300, entries: [{ id: 'e', amount: 300, date: '2026-01-01' }] }),
      pot({ id: 'c', archived: true, target: 999, entries: [] }),
    ]);
    expect(summary.potCount).toBe(2);
    expect(summary.totalSaved).toBe(325);
    expect(summary.totalTarget).toBe(400);
    expect(summary.totalRemaining).toBe(75);
    expect(summary.reachedCount).toBe(1);
  });
});
