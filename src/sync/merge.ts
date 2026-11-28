import { normaliseSettings } from '../core';
import type {
  Holiday,
  Job,
  PaymentRecord,
  SavingsPot,
  Settings,
  Shift,
  ShiftTemplate,
} from '../core';

export type RecordKind =
  | 'job'
  | 'shift'
  | 'holiday'
  | 'template'
  | 'payment'
  | 'pot'
  | 'settings';

export interface RemoteRecord {
  kind: RecordKind;
  id: string;
  updatedAt: string;
  deleted: boolean;
  data: unknown;
}

export interface LocalSnapshot {
  jobs: Job[];
  shifts: Shift[];
  holidays: Holiday[];
  templates: ShiftTemplate[];
  payments: PaymentRecord[];
  savingsPots: SavingsPot[];
  settings: Settings;
  tombstones: Record<string, string>;
}

export const EPOCH = '1970-01-01T00:00:00.000Z';

function timeValue(value: string | undefined | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function entityTime(value: { updatedAt?: string; createdAt?: string } | undefined): string {
  return value?.updatedAt ?? value?.createdAt ?? EPOCH;
}

export function tombstoneKey(kind: string, id: string): string {
  return `${kind}:${id}`;
}

/** Flattens the local store into rows shaped like the `payday_records` table. */
export function toRemoteRecords(snapshot: LocalSnapshot): RemoteRecord[] {
  const records: RemoteRecord[] = [];
  for (const job of snapshot.jobs) {
    records.push({
      kind: 'job',
      id: job.id,
      updatedAt: entityTime(job),
      deleted: false,
      data: job,
    });
  }
  for (const shift of snapshot.shifts) {
    records.push({
      kind: 'shift',
      id: shift.id,
      updatedAt: entityTime(shift),
      deleted: false,
      data: shift,
    });
  }
  for (const holiday of snapshot.holidays) {
    records.push({
      kind: 'holiday',
      id: holiday.id,
      updatedAt: entityTime(holiday),
      deleted: false,
      data: holiday,
    });
  }
  for (const template of snapshot.templates) {
    records.push({
      kind: 'template',
      id: template.id,
      updatedAt: entityTime(template),
      deleted: false,
      data: template,
    });
  }
  for (const payment of snapshot.payments) {
    records.push({
      kind: 'payment',
      id: payment.id,
      updatedAt: entityTime(payment),
      deleted: false,
      data: payment,
    });
  }
  for (const pot of snapshot.savingsPots) {
    records.push({
      kind: 'pot',
      id: pot.id,
      updatedAt: entityTime(pot),
      deleted: false,
      data: pot,
    });
  }
  records.push({
    kind: 'settings',
    id: 'settings',
    updatedAt: entityTime(snapshot.settings),
    deleted: false,
    data: snapshot.settings,
  });
  for (const [key, updatedAt] of Object.entries(snapshot.tombstones)) {
    const separator = key.indexOf(':');
    if (separator <= 0) continue;
    const kind = key.slice(0, separator) as RecordKind;
    const id = key.slice(separator + 1);
    records.push({ kind, id, updatedAt, deleted: true, data: null });
  }
  return records;
}

interface Upsertable {
  id: string;
  updatedAt?: string;
  createdAt?: string;
}

function upsert<T extends Upsertable>(list: T[], record: RemoteRecord): T[] {
  const incoming = {
    ...(record.data as T),
    id: record.id,
    updatedAt: record.updatedAt,
  };
  const index = list.findIndex((item) => item.id === record.id);
  if (index === -1) return [...list, incoming];
  const next = [...list];
  next[index] = incoming;
  return next;
}

export interface MergeResult {
  data: LocalSnapshot;
  changed: number;
  /** The merged snapshot flattened for the next push. */
  records: RemoteRecord[];
}

/**
 * Last-write-wins merge. A remote row only replaces local state when its
 * `updatedAt` is strictly newer; local edits and tombstones win ties.
 */
export function applyRemote(
  local: LocalSnapshot,
  remote: RemoteRecord[],
): MergeResult {
  const data: LocalSnapshot = {
    jobs: [...local.jobs],
    shifts: [...local.shifts],
    holidays: [...local.holidays],
    templates: [...local.templates],
    payments: [...local.payments],
    savingsPots: [...local.savingsPots],
    settings: local.settings,
    tombstones: { ...local.tombstones },
  };

  let changed = 0;

  const entityTimeFor = (kind: RecordKind, id: string): number => {
    if (kind === 'settings') return timeValue(data.settings.updatedAt);
    const list: Upsertable[] =
      kind === 'job'
        ? data.jobs
        : kind === 'shift'
          ? data.shifts
          : kind === 'holiday'
            ? data.holidays
            : kind === 'template'
              ? data.templates
              : kind === 'payment'
                ? data.payments
                : data.savingsPots;
    return timeValue(entityTime(list.find((item) => item.id === id)));
  };

  for (const record of remote) {
    if (
      !record ||
      typeof record.id !== 'string' ||
      record.id.length === 0 ||
      typeof record.kind !== 'string'
    ) {
      continue;
    }
    const localTime = Math.max(
      entityTimeFor(record.kind, record.id),
      timeValue(data.tombstones[tombstoneKey(record.kind, record.id)]),
    );
    const remoteTime = timeValue(record.updatedAt);
    if (remoteTime <= localTime) continue;
    changed += 1;

    if (record.deleted) {
      if (record.kind === 'job') data.jobs = data.jobs.filter((item) => item.id !== record.id);
      else if (record.kind === 'shift') data.shifts = data.shifts.filter((item) => item.id !== record.id);
      else if (record.kind === 'holiday') data.holidays = data.holidays.filter((item) => item.id !== record.id);
      else if (record.kind === 'template') data.templates = data.templates.filter((item) => item.id !== record.id);
      else if (record.kind === 'payment') data.payments = data.payments.filter((item) => item.id !== record.id);
      else if (record.kind === 'pot') data.savingsPots = data.savingsPots.filter((item) => item.id !== record.id);
      else if (record.kind === 'settings') data.settings = normaliseSettings(undefined);
      data.tombstones[tombstoneKey(record.kind, record.id)] = record.updatedAt;
      continue;
    }

    if (record.kind === 'job') data.jobs = upsert(data.jobs, record);
    else if (record.kind === 'shift') data.shifts = upsert(data.shifts, record);
    else if (record.kind === 'holiday') data.holidays = upsert(data.holidays, record);
    else if (record.kind === 'template') data.templates = upsert(data.templates, record);
    else if (record.kind === 'payment') data.payments = upsert(data.payments, record);
    else if (record.kind === 'pot') data.savingsPots = upsert(data.savingsPots, record);
    else if (record.kind === 'settings') data.settings = normaliseSettings(record.data as Settings);

    delete data.tombstones[tombstoneKey(record.kind, record.id)];
  }

  return { data, changed, records: toRemoteRecords(data) };
}
