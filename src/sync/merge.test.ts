import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../core';
import type { Job, Shift } from '../core';
import {
  applyRemote,
  toRemoteRecords,
  type LocalSnapshot,
  type RemoteRecord,
} from './merge';

const job: Job = {
  id: 'job-1',
  name: 'Cafe',
  hourlyRate: 15,
  overtime: {
    enabled: false,
    dailyThresholdHours: null,
    weeklyThresholdHours: null,
    multiplier: 1.5,
    combine: 'highest',
  },
  penalties: {
    weekend: 1,
    publicHoliday: 1,
    night: 1,
    nightStart: '22:00',
    nightEnd: '06:00',
    weekendDays: [0, 6],
  },
  payPeriod: { cadence: 'weekly', anchorDate: '2026-01-05', weekStartsOn: 1, payLagDays: 2 },
  createdAt: '2025-12-01T00:00:00.000Z',
  updatedAt: '2025-12-01T00:00:00.000Z',
};

const shift: Shift = {
  id: 'shift-1',
  jobId: 'job-1',
  date: '2026-01-07',
  startTime: '09:00',
  endTime: '17:00',
  breakMinutes: 30,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeSnapshot(): LocalSnapshot {
  return {
    jobs: [job],
    shifts: [shift],
    holidays: [],
    templates: [],
    payments: [],
    savingsPots: [],
    settings: { ...DEFAULT_SETTINGS, updatedAt: '2026-01-01T00:00:00.000Z' },
    tombstones: {},
  };
}

function remote(overrides: Partial<RemoteRecord>): RemoteRecord {
  return {
    kind: 'shift',
    id: 'shift-1',
    updatedAt: '2026-01-02T00:00:00.000Z',
    deleted: false,
    data: { ...shift, updatedAt: '2026-01-02T00:00:00.000Z', notes: 'Server edit' },
    ...overrides,
  };
}

describe('last-write-wins merge', () => {
  it('applies a newer remote edit', () => {
    const result = applyRemote(makeSnapshot(), [remote({})]);
    expect(result.changed).toBe(1);
    expect(result.data.shifts[0]?.notes).toBe('Server edit');
    expect(result.data.shifts[0]?.updatedAt).toBe('2026-01-02T00:00:00.000Z');
  });

  it('keeps a newer local edit and pushes it instead', () => {
    const snapshot = makeSnapshot();
    snapshot.shifts = [{ ...shift, notes: 'Local edit', updatedAt: '2026-01-03T00:00:00.000Z' }];
    const result = applyRemote(snapshot, [remote({})]);
    expect(result.changed).toBe(0);
    expect(result.data.shifts[0]?.notes).toBe('Local edit');
    expect(result.records.find((record) => record.id === 'shift-1')?.updatedAt).toBe(
      '2026-01-03T00:00:00.000Z',
    );
  });

  it('treats equal timestamps as a local win', () => {
    const snapshot = makeSnapshot();
    const result = applyRemote(snapshot, [
      remote({ updatedAt: '2026-01-01T00:00:00.000Z', data: { ...shift, notes: 'Tie' } }),
    ]);
    expect(result.changed).toBe(0);
    expect(result.data.shifts[0]?.notes).toBeUndefined();
  });

  it('applies a newer remote tombstone and removes the entity', () => {
    const result = applyRemote(makeSnapshot(), [remote({ deleted: true, data: null })]);
    expect(result.changed).toBe(1);
    expect(result.data.shifts).toHaveLength(0);
    expect(result.data.tombstones['shift:shift-1']).toBe('2026-01-02T00:00:00.000Z');
  });

  it('keeps a local edit newer than a remote tombstone', () => {
    const snapshot = makeSnapshot();
    snapshot.shifts = [{ ...shift, updatedAt: '2026-01-04T00:00:00.000Z' }];
    const result = applyRemote(snapshot, [remote({ deleted: true, data: null })]);
    expect(result.data.shifts).toHaveLength(1);
    expect(result.data.tombstones['shift:shift-1']).toBeUndefined();
  });

  it('does not resurrect a row deleted more recently on this device', () => {
    const snapshot = makeSnapshot();
    snapshot.shifts = [];
    snapshot.tombstones = { 'shift:shift-1': '2026-01-05T00:00:00.000Z' };
    const result = applyRemote(snapshot, [remote({})]);
    expect(result.data.shifts).toHaveLength(0);
    expect(result.records.find((record) => record.id === 'shift-1')?.deleted).toBe(true);
  });

  it('merges settings and fills missing nested values', () => {
    const result = applyRemote(makeSnapshot(), [
      {
        kind: 'settings',
        id: 'settings',
        updatedAt: '2026-02-01T00:00:00.000Z',
        deleted: false,
        data: { ...DEFAULT_SETTINGS, currency: 'USD', notifications: undefined },
      },
    ]);
    expect(result.data.settings.currency).toBe('USD');
    expect(result.data.settings.notifications.shiftReminderEnabled).toBe(
      DEFAULT_SETTINGS.notifications.shiftReminderEnabled,
    );
  });

  it('flattens tombstones into deleted rows for the next push', () => {
    const snapshot = makeSnapshot();
    snapshot.tombstones = { 'shift:old-shift': '2026-01-08T00:00:00.000Z' };
    const records = toRemoteRecords(snapshot);
    const tombstone = records.find((record) => record.id === 'old-shift');
    expect(tombstone?.deleted).toBe(true);
    expect(tombstone?.kind).toBe('shift');
    expect(tombstone?.updatedAt).toBe('2026-01-08T00:00:00.000Z');
  });

  it('syncs savings pots and their ledger entries', () => {
    const pot = {
      id: 'pot-1',
      name: 'Holiday',
      target: 1000,
      contribution: 50,
      color: '#8b7cf6',
      entries: [
        { id: 'save-1', amount: 25, date: '2026-01-02' },
        { id: 'save-2', amount: -5, date: '2026-01-03' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
    };
    const snapshot = { ...makeSnapshot(), savingsPots: [pot] };
    const pushed = toRemoteRecords(snapshot).find((record) => record.id === 'pot-1');
    expect(pushed?.kind).toBe('pot');

    const result = applyRemote(makeSnapshot(), [
      remote({ kind: 'pot', id: 'pot-1', data: { ...pot, name: 'Holiday fund' } }),
    ]);
    expect(result.changed).toBe(1);
    expect(result.data.savingsPots[0]?.name).toBe('Holiday fund');
    expect(result.data.savingsPots[0]?.entries).toHaveLength(2);
  });

  it('ignores malformed remote rows', () => {
    const result = applyRemote(makeSnapshot(), [
      { kind: 'shift', id: '', updatedAt: '2026-01-02T00:00:00.000Z', deleted: false, data: {} },
      null as unknown as RemoteRecord,
    ]);
    expect(result.changed).toBe(0);
  });
});
