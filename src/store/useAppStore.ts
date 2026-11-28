import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_SETTINGS,
  UK_BANK_HOLIDAYS_2026,
  createId,
  createJob,
  createShiftTemplate,
  normaliseSettings,
  systemTimeZone,
} from '../core';
import type {
  Holiday,
  ISODate,
  Job,
  PaymentRecord,
  SavingsEntry,
  SavingsPot,
  Settings,
  Shift,
  ShiftTemplate,
} from '../core';
import { idbStateStorage } from '../lib/storage';

export type Page =
  | 'dashboard'
  | 'calendar'
  | 'shifts'
  | 'pay'
  | 'savings'
  | 'jobs'
  | 'settings';
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface Toast {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ShiftEditorState {
  open: boolean;
  shift?: Shift;
  initialDate?: ISODate;
  templateId?: string;
}

interface AppState {
  hydrated: boolean;
  seeded: boolean;
  onboarded: boolean;
  page: Page;
  jobs: Job[];
  shifts: Shift[];
  holidays: Holiday[];
  templates: ShiftTemplate[];
  payments: PaymentRecord[];
  savingsPots: SavingsPot[];
  settings: Settings;
  tombstones: Record<string, string>;
  selectedJobId: string;
  lastSyncedAt: string | null;
  syncStatus: SyncStatus;
  syncEmail: string | null;
  syncError: string | null;
  editor: ShiftEditorState;
  toasts: Toast[];

  setHydrated: (hydrated: boolean) => void;
  seed: () => void;
  completeOnboarding: () => void;
  replayOnboarding: () => void;
  setPage: (page: Page) => void;
  setSelectedJob: (jobId: string) => void;

  openShiftEditor: (options?: {
    shift?: Shift;
    initialDate?: ISODate;
    templateId?: string;
  }) => void;
  closeShiftEditor: () => void;

  addJob: (job: Job) => void;
  updateJob: (id: string, patch: Partial<Job>) => void;
  archiveJob: (id: string, archived: boolean) => void;

  addShift: (shift: Shift) => void;
  updateShift: (id: string, patch: Partial<Shift>) => void;
  duplicateShift: (id: string) => void;
  deleteShift: (id: string) => void;
  restoreShift: (shift: Shift) => void;
  resetLocalData: () => void;

  addHoliday: (holiday: Holiday) => void;
  updateHoliday: (id: string, patch: Partial<Holiday>) => void;
  deleteHoliday: (id: string) => void;
  replaceHolidays: (holidays: Holiday[]) => void;

  addTemplate: (template: ShiftTemplate) => void;
  updateTemplate: (id: string, patch: Partial<ShiftTemplate>) => void;
  deleteTemplate: (id: string) => void;

  savePayment: (payment: PaymentRecord) => void;
  deletePayment: (id: string) => void;

  addSavingsPot: (pot: SavingsPot) => void;
  saveSavingsPot: (pot: SavingsPot) => void;
  updateSavingsPot: (id: string, patch: Partial<SavingsPot>) => void;
  deleteSavingsPot: (id: string) => void;
  restoreSavingsPot: (pot: SavingsPot) => void;
  addSavingsEntry: (potId: string, entry: SavingsEntry) => void;
  deleteSavingsEntry: (potId: string, entryId: string) => void;

  updateSettings: (patch: Partial<Settings>) => void;
  replaceSyncData: (data: {
    jobs: Job[];
    shifts: Shift[];
    holidays: Holiday[];
    templates: ShiftTemplate[];
    payments: PaymentRecord[];
    savingsPots: SavingsPot[];
    settings: Settings;
    tombstones: Record<string, string>;
  }) => void;
  restoreBackup: (data: {
    jobs: Job[];
    shifts: Shift[];
    holidays: Holiday[];
    templates: ShiftTemplate[];
    payments: PaymentRecord[];
    savingsPots: SavingsPot[];
    settings: Settings;
  }) => void;
  setLastSyncedAt: (value: string | null) => void;
  setSyncState: (patch: {
    status?: SyncStatus;
    email?: string | null;
    error?: string | null;
  }) => void;

  pushToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const nowISO = () => new Date().toISOString();
export const tombstoneKey = (kind: string, id: string) => `${kind}:${id}`;

const initialSettings: Settings = {
  ...DEFAULT_SETTINGS,
  timeZone: systemTimeZone(),
  notifications: {
    ...DEFAULT_SETTINGS.notifications,
    paydayReminderOffsets: [...DEFAULT_SETTINGS.notifications.paydayReminderOffsets],
  },
  earningsGoal: { ...DEFAULT_SETTINGS.earningsGoal },
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      seeded: false,
      onboarded: false,
      page: 'dashboard',
      jobs: [],
      shifts: [],
      holidays: [],
      templates: [],
      payments: [],
      savingsPots: [],
      settings: initialSettings,
      tombstones: {},
      selectedJobId: 'all',
      lastSyncedAt: null,
      syncStatus: 'local',
      syncEmail: null,
      syncError: null,
      editor: { open: false },
      toasts: [],

      setHydrated: (hydrated) => set({ hydrated }),
      completeOnboarding: () => set({ onboarded: true }),
      replayOnboarding: () => set({ onboarded: false, page: 'dashboard' }),
      setPage: (page) => set({ page }),
      setSelectedJob: (jobId) => set({ selectedJobId: jobId }),

      seed: () => {
        if (get().seeded) return;
        const job = createJob({
          name: 'My job',
          hourlyRate: 15,
          cadence: 'weekly',
          weekStartsOn: 1,
          payLagDays: 3,
        });
        const holidays: Holiday[] = UK_BANK_HOLIDAYS_2026.map((holiday) => ({
          id: createId('hol'),
          ...holiday,
          updatedAt: nowISO(),
        }));
        const templates: ShiftTemplate[] = [
          createShiftTemplate({
            name: 'Day shift',
            jobId: job.id,
            startTime: '09:00',
            endTime: '17:00',
            breakMinutes: 30,
          }),
          createShiftTemplate({
            name: 'Evening',
            jobId: job.id,
            startTime: '17:00',
            endTime: '22:00',
            breakMinutes: 0,
          }),
        ];
        set({
          jobs: [job],
          holidays,
          templates,
          seeded: true,
          selectedJobId: job.id,
          settings: { ...get().settings, mainJobId: job.id },
        });
      },

      openShiftEditor: (options = {}) =>
        set({
          editor: {
            open: true,
            shift: options.shift,
            initialDate: options.initialDate,
            templateId: options.templateId,
          },
        }),
      closeShiftEditor: () => set({ editor: { open: false } }),

      addJob: (job) =>
        set((state) => ({
          jobs: [...state.jobs, { ...job, updatedAt: nowISO() }],
          tombstones: omitTombs(state.tombstones, 'job', job.id),
        })),
      updateJob: (id, patch) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id ? { ...job, ...patch, updatedAt: nowISO() } : job,
          ),
        })),
      archiveJob: (id, archived) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id ? { ...job, archived, updatedAt: nowISO() } : job,
          ),
        })),

      addShift: (shift) =>
        set((state) => ({
          shifts: [
            ...state.shifts,
            {
              ...shift,
              createdAt: shift.createdAt ?? nowISO(),
              updatedAt: nowISO(),
            },
          ],
          tombstones: omitTombs(state.tombstones, 'shift', shift.id),
        })),
      updateShift: (id, patch) =>
        set((state) => ({
          shifts: state.shifts.map((shift) =>
            shift.id === id ? { ...shift, ...patch, updatedAt: nowISO() } : shift,
          ),
        })),
      duplicateShift: (id) => {
        const source = get().shifts.find((item) => item.id === id);
        if (!source) return;
        const copy: Shift = {
          ...source,
          id: createId('shift'),
          createdAt: nowISO(),
          updatedAt: nowISO(),
        };
        set((state) => ({
          shifts: [...state.shifts, copy],
          tombstones: omitTombs(state.tombstones, 'shift', copy.id),
        }));
        get().pushToast({
          message: 'Shift duplicated.',
          actionLabel: 'Undo',
          onAction: () => get().deleteShift(copy.id),
        });
      },
      deleteShift: (id) => {
        const shift = get().shifts.find((item) => item.id === id);
        if (!shift) return;
        const deletedAt = nowISO();
        set((state) => ({
          shifts: state.shifts.filter((item) => item.id !== id),
          tombstones: {
            ...state.tombstones,
            [tombstoneKey('shift', id)]: deletedAt,
          },
        }));
        get().pushToast({
          message: 'Shift deleted.',
          actionLabel: 'Undo',
          onAction: () => get().restoreShift(shift),
        });
      },
      restoreShift: (shift) =>
        set((state) => ({
          shifts: [
            ...state.shifts,
            { ...shift, updatedAt: nowISO() },
          ],
          tombstones: omitTombs(state.tombstones, 'shift', shift.id),
        })),

      addHoliday: (holiday) =>
        set((state) => ({
          holidays: [...state.holidays, { ...holiday, updatedAt: nowISO() }],
          tombstones: omitTombs(state.tombstones, 'holiday', holiday.id),
        })),
      updateHoliday: (id, patch) =>
        set((state) => ({
          holidays: state.holidays.map((holiday) =>
            holiday.id === id ? { ...holiday, ...patch, updatedAt: nowISO() } : holiday,
          ),
        })),
      deleteHoliday: (id) =>
        set((state) => ({
          holidays: state.holidays.filter((holiday) => holiday.id !== id),
          tombstones: {
            ...state.tombstones,
            [tombstoneKey('holiday', id)]: nowISO(),
          },
        })),
      replaceHolidays: (holidays) => set({ holidays }),

      addTemplate: (template) =>
        set((state) => ({
          templates: [
            ...state.templates,
            { ...template, createdAt: template.createdAt ?? nowISO(), updatedAt: nowISO() },
          ],
          tombstones: omitTombs(state.tombstones, 'template', template.id),
        })),
      updateTemplate: (id, patch) =>
        set((state) => ({
          templates: state.templates.map((template) =>
            template.id === id
              ? { ...template, ...patch, updatedAt: nowISO() }
              : template,
          ),
        })),
      deleteTemplate: (id) =>
        set((state) => ({
          templates: state.templates.filter((template) => template.id !== id),
          tombstones: {
            ...state.tombstones,
            [tombstoneKey('template', id)]: nowISO(),
          },
        })),

      savePayment: (payment) =>
        set((state) => ({
          payments: [
            ...state.payments.filter((item) => item.id !== payment.id),
            { ...payment, updatedAt: nowISO() },
          ],
          tombstones: omitTombs(state.tombstones, 'payment', payment.id),
        })),
      deletePayment: (id) =>
        set((state) => ({
          payments: state.payments.filter((payment) => payment.id !== id),
          tombstones: {
            ...state.tombstones,
            [tombstoneKey('payment', id)]: nowISO(),
          },
        })),

      addSavingsPot: (pot) =>
        set((state) => ({
          savingsPots: [{ ...pot, updatedAt: nowISO() }, ...state.savingsPots],
          tombstones: omitTombs(state.tombstones, 'pot', pot.id),
        })),
      saveSavingsPot: (pot) =>
        set((state) => ({
          savingsPots: [
            { ...pot, updatedAt: nowISO() },
            ...state.savingsPots.filter((item) => item.id !== pot.id),
          ],
          tombstones: omitTombs(state.tombstones, 'pot', pot.id),
        })),
      updateSavingsPot: (id, patch) =>
        set((state) => ({
          savingsPots: state.savingsPots.map((pot) =>
            pot.id === id ? { ...pot, ...patch, updatedAt: nowISO() } : pot,
          ),
        })),
      deleteSavingsPot: (id) => {
        const pot = get().savingsPots.find((item) => item.id === id);
        if (!pot) return;
        set((state) => ({
          savingsPots: state.savingsPots.filter((item) => item.id !== id),
          tombstones: {
            ...state.tombstones,
            [tombstoneKey('pot', id)]: nowISO(),
          },
        }));
        get().pushToast({
          message: 'Savings pot deleted.',
          actionLabel: 'Undo',
          onAction: () => get().restoreSavingsPot(pot),
        });
      },
      restoreSavingsPot: (pot) =>
        set((state) => ({
          savingsPots: [
            { ...pot, updatedAt: nowISO() },
            ...state.savingsPots.filter((item) => item.id !== pot.id),
          ],
          tombstones: omitTombs(state.tombstones, 'pot', pot.id),
        })),
      addSavingsEntry: (potId, entry) =>
        set((state) => ({
          savingsPots: state.savingsPots.map((pot) =>
            pot.id === potId
              ? {
                  ...pot,
                  entries: [
                    ...pot.entries,
                    { ...entry, createdAt: entry.createdAt ?? nowISO() },
                  ],
                  updatedAt: nowISO(),
                }
              : pot,
          ),
          tombstones: omitTombs(state.tombstones, 'pot', potId),
        })),
      deleteSavingsEntry: (potId, entryId) => {
        const before = get().savingsPots.find((pot) => pot.id === potId);
        if (!before || !before.entries.some((entry) => entry.id === entryId)) return;
        const after: SavingsPot = {
          ...before,
          entries: before.entries.filter((entry) => entry.id !== entryId),
          updatedAt: nowISO(),
        };
        get().saveSavingsPot(after);
        get().pushToast({
          message: 'Savings entry removed.',
          actionLabel: 'Undo',
          onAction: () => get().saveSavingsPot(before),
        });
      },

      updateSettings: (patch) =>
        set((state) => ({
          settings: normaliseSettings({
            ...state.settings,
            ...patch,
            notifications: {
              ...state.settings.notifications,
              ...(patch.notifications ?? {}),
            },
            earningsGoal: {
              ...state.settings.earningsGoal,
              ...(patch.earningsGoal ?? {}),
            },
            updatedAt: nowISO(),
          }),
          tombstones: omitTombs(state.tombstones, 'settings', 'settings'),
        })),

      replaceSyncData: (data) =>
        set({
          jobs: data.jobs,
          shifts: data.shifts,
          holidays: data.holidays,
          templates: data.templates,
          payments: data.payments,
          savingsPots: data.savingsPots ?? [],
          settings: normaliseSettings(data.settings),
          tombstones: data.tombstones,
          seeded: true,
          lastSyncedAt: nowISO(),
        }),
      restoreBackup: (data) =>
        set({
          jobs: data.jobs,
          shifts: data.shifts,
          holidays: data.holidays,
          templates: data.templates,
          payments: data.payments,
          savingsPots: data.savingsPots ?? [],
          settings: normaliseSettings(data.settings),
          tombstones: {},
          seeded: true,
          selectedJobId: 'all',
        }),
      resetLocalData: () =>
        set((state) => ({
          jobs: [],
          shifts: [],
          holidays: [],
          templates: [],
          payments: [],
          savingsPots: [],
          tombstones: {},
          seeded: true,
          selectedJobId: 'all',
          editor: { open: false },
          toasts: [],
          lastSyncedAt: null,
          settings: {
            ...state.settings,
            mainJobId: undefined,
          },
        })),
      setLastSyncedAt: (value) => set({ lastSyncedAt: value }),
      setSyncState: (patch) =>
        set((state) => ({
          syncStatus: patch.status ?? state.syncStatus,
          syncEmail: patch.email === undefined ? state.syncEmail : patch.email,
          syncError: patch.error === undefined ? state.syncError : patch.error,
        })),

      pushToast: (toast) => {
        const id = createId('toast');
        set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
        if (typeof window !== 'undefined') {
          window.setTimeout(() => get().dismissToast(id), 6500);
        }
      },
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
    }),
    {
      name: 'payday-store-v1',
      version: 3,
      storage: createJSONStorage(() => idbStateStorage),
      migrate: (persisted, version) => {
        const data = { ...(persisted as Partial<AppState>) };
        // Devices that already hold data should not see the first-run guide.
        if (version < 2 && !data.onboarded) data.onboarded = true;
        // v3 adds richer notification copy and savings pots.
        data.settings = normaliseSettings(data.settings);
        if (!Array.isArray(data.savingsPots)) data.savingsPots = [];
        return data;
      },
      partialize: (state) => ({
        seeded: state.seeded,
        onboarded: state.onboarded,
        jobs: state.jobs,
        shifts: state.shifts,
        holidays: state.holidays,
        templates: state.templates,
        payments: state.payments,
        savingsPots: state.savingsPots,
        settings: state.settings,
        tombstones: state.tombstones,
        selectedJobId: state.selectedJobId,
        lastSyncedAt: state.lastSyncedAt,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

function omitTombs(
  tombstones: Record<string, string>,
  kind: string,
  id: string,
): Record<string, string> {
  const key = tombstoneKey(kind, id);
  if (!(key in tombstones)) return tombstones;
  const next = { ...tombstones };
  delete next[key];
  return next;
}
