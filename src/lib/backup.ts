import type {
  Holiday,
  Job,
  PaymentRecord,
  SavingsPot,
  Settings,
  Shift,
  ShiftTemplate,
} from '../core';

export interface BackupData {
  jobs: Job[];
  shifts: Shift[];
  holidays: Holiday[];
  templates: ShiftTemplate[];
  payments: PaymentRecord[];
  savingsPots: SavingsPot[];
  settings: Settings;
}

export interface BackupFile {
  app: 'payday';
  version: 1;
  exportedAt: string;
  data: BackupData;
}

export function createBackup(data: BackupData): string {
  const backup: BackupFile = {
    app: 'payday',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(backup, null, 2);
}

export function backupFilename(): string {
  return `payday-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

export function parseBackup(text: string): BackupData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const candidate = parsed as Partial<BackupFile> & { data?: Partial<BackupData> };
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('That file is not a Payday backup.');
  }
  if (candidate.app !== 'payday' && !candidate.data) {
    throw new Error('That file is not a Payday backup.');
  }
  const data = candidate.data;
  if (!data || typeof data !== 'object') throw new Error('The backup has no data.');
  for (const key of ['jobs', 'shifts', 'holidays', 'templates', 'payments'] as const) {
    if (!Array.isArray(data[key])) {
      throw new Error(`The backup is missing ${key}.`);
    }
  }
  if (!data.settings || typeof data.settings !== 'object') {
    throw new Error('The backup is missing settings.');
  }
  if (data.savingsPots !== undefined && !Array.isArray(data.savingsPots)) {
    throw new Error('The backup contains invalid savings pots.');
  }
  if (!data.jobs.every((job) => job && typeof job.id === 'string' && typeof job.name === 'string')) {
    throw new Error('The backup contains invalid jobs.');
  }
  if (!data.shifts.every((shift) => shift && typeof shift.id === 'string' && typeof shift.jobId === 'string')) {
    throw new Error('The backup contains invalid shifts.');
  }
  return { ...data, savingsPots: data.savingsPots ?? [] } as BackupData;
}
