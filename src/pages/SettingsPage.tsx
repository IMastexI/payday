import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarHeart,
  ChevronRight,
  Coins,
  DatabaseBackup,
  Download,
  Gift,
  Globe2,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { createId, isValidTimeZone, todayISO } from '../core';
import type {
  Holiday,
  Job,
  NotificationSettings,
  PaymentRecord,
  SavingsPot,
  Settings,
  Shift,
  ShiftTemplate,
  TaxMode,
} from '../core';
import {
  buildOverview,
  buildPayData,
  deductionsForPeriod,
  periodTotals,
  resolveMainJobId,
} from '../lib/calc';
import { createBackup, parseBackup, backupFilename } from '../lib/backup';
import { downloadTextFile, paymentsCsv, saveShiftCsv } from '../lib/csv';
import {
  notificationPermission,
  notificationsSupported,
  requestNotificationPermission,
} from '../lib/notifications';
import {
  isNativeApp,
  nativeNotificationStatus,
  notificationPermissionLabel,
  requestNativeNotificationPermission,
  sendTestNotification,
} from '../lib/native';
import {
  previewPaydayReminder,
  previewShiftReminder,
  reminderContext,
} from '../lib/reminders';
import { formatDate, formatMoney } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { APP_VERSION } from '../lib/privacy';
import { Badge, Button, Field, Modal, Segmented, Toggle } from '../components/ui';
import { Section } from '../components/Section';
import { AccountSection } from '../components/AccountSection';
import { PrivacySection } from '../components/PrivacySection';
import { JobEditor } from '../components/JobEditor';
import { cn } from '../lib/cn';

const CURRENCIES = ['GBP', 'USD', 'EUR', 'AUD', 'NZD', 'CAD', 'CHF', 'JPY', 'SEK', 'INR'];
const TIMEZONES = [
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Brisbane',
  'Australia/Perth',
  'Pacific/Auckland',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Dubai',
  'UTC',
];

export function SettingsPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const templates = useAppStore((state) => state.templates);
  const payments = useAppStore((state) => state.payments);
  const savingsPots = useAppStore((state) => state.savingsPots);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const setPage = useAppStore((state) => state.setPage);
  const setSelectedJob = useAppStore((state) => state.setSelectedJob);

  const activeJobs = jobs.filter((job) => !job.archived);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | undefined>();
  const [holidayEditor, setHolidayEditor] = useState<Holiday | 'new' | null>(null);
  const [templateEditor, setTemplateEditor] = useState<ShiftTemplate | 'new' | null>(null);
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [customOffset, setCustomOffset] = useState('2');
  const native = isNativeApp();
  const [permission, setPermission] = useState<string>(() =>
    native ? 'prompt' : notificationPermission(),
  );

  useEffect(() => setTimeZone(settings.timeZone), [settings.timeZone]);

  useEffect(() => {
    if (!native) return;
    void nativeNotificationStatus().then(setPermission);
  }, [native]);

  const reminderCtx = useMemo(() => {
    const pay = buildPayData(jobs, shifts, holidays, settings.timeZone);
    const overview = buildOverview(
      jobs.filter((job) => !job.archived),
      pay,
      payments,
      todayISO(),
      settings,
      settings.earningsGoal.amount,
      settings.earningsGoal.enabled,
    );
    return reminderContext({
      nextPayday: overview.nextPayday?.period.payday ?? null,
      nextPaydayDays: overview.nextPayday?.daysUntil ?? null,
      earned: overview.currentEarned,
      currency: overview.jobs[0]?.job.currency ?? settings.currency,
      locale: settings.locale,
      period: overview.nextPayday?.period ?? overview.jobs[0]?.current.period ?? null,
    });
  }, [jobs, shifts, holidays, payments, settings]);

  const notifications = settings.notifications;
  const updateNotifications = (patch: Partial<NotificationSettings>) =>
    updateSettings({ notifications: { ...notifications, ...patch } });

  const runTest = async (kind: 'shift' | 'payday') => {
    const preview =
      kind === 'shift'
        ? previewShiftReminder(notifications, reminderCtx)
        : previewPaydayReminder(notifications, reminderCtx);
    const ok = await sendTestNotification(preview.title, preview.body);
    setTestStatus(ok ? 'Test notification sent.' : 'Allow notifications first.');
    if (native) {
      const status = await nativeNotificationStatus();
      setPermission(status);
    } else {
      setPermission(notificationPermission());
    }
  };

  const saveTimeZone = () => {
    if (isValidTimeZone(timeZone)) {
      updateSettings({ timeZone });
    } else {
      setTimeZone(settings.timeZone);
    }
  };

  const askPermission = async () => {
    const result = native
      ? await requestNativeNotificationPermission()
      : await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      // Re-emit the current settings so the scheduler runs now that we can post.
      updateSettings({ notifications: { ...useAppStore.getState().settings.notifications } });
    }
  };

  const openJob = (job: Job) => {
    setEditingJob(job);
    setEditorOpen(true);
  };

  const defaultCurrency = settings.currency;

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Make it yours</p>
        <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Settings</h1>
      </div>

      <div className="mt-6 space-y-4">
        <AccountSection />
        <PrivacySection />

        <Section
          icon={<Coins size={17} />}
          title="General"
          description="Currency, deductions and how the app looks."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Currency">
              <select
                className="input"
                value={settings.currency}
                onChange={(event) => updateSettings({ currency: event.target.value })}
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Deductions"
              hint={
                (settings.taxMode ?? 'uk') === 'uk'
                  ? 'Cumulative PAYE and employee NI, estimated from your shifts.'
                  : 'A flat percentage taken from every period.'
              }
            >
              <Segmented<TaxMode>
                value={settings.taxMode ?? 'uk'}
                onChange={(taxMode) => updateSettings({ taxMode })}
                options={[
                  { value: 'uk', label: 'UK PAYE + NI' },
                  { value: 'flat', label: 'Flat %' },
                ]}
                className="w-full"
              />
            </Field>
            {(settings.taxMode ?? 'uk') === 'uk' ? (
              <>
                <Field label="Tax region" hint="Scottish bands differ from the rest of the UK.">
                  <select
                    className="input"
                    value={settings.taxRegion ?? 'ruk'}
                    onChange={(event) =>
                      updateSettings({ taxRegion: event.target.value as Settings['taxRegion'] })
                    }
                  >
                    <option value="ruk">England, Wales &amp; Northern Ireland</option>
                    <option value="scotland">Scotland</option>
                  </select>
                </Field>
                <Field
                  label="Main job"
                  hint="This job gets the personal allowance on a cumulative code; other jobs are taxed BR."
                >
                  <select
                    className="input"
                    value={resolveMainJobId(activeJobs, settings) ?? ''}
                    onChange={(event) => updateSettings({ mainJobId: event.target.value })}
                  >
                    {activeJobs.length === 0 ? <option value="">No active jobs</option> : null}
                    {activeJobs.map((job) => (
                      <option key={job.id} value={job.id}>
                        {job.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            ) : (
              <Field
                label="Tax / deductions (%)"
                hint={`Net pay is gross less ${settings.taxPercent}%.`}
              >
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  className="input"
                  value={settings.taxPercent}
                  onChange={(event) =>
                    updateSettings({
                      taxPercent: Math.min(100, Math.max(0, Number(event.target.value))),
                    })
                  }
                />
              </Field>
            )}
            <Field
              label="Time zone"
              hint="Used for overnight shifts, DST and daily totals."
            >
              <input
                className="input"
                list="payday-timezones"
                value={timeZone}
                onChange={(event) => setTimeZone(event.target.value)}
                onBlur={saveTimeZone}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') saveTimeZone();
                }}
              />
              <datalist id="payday-timezones">
                {[...new Set([settings.timeZone, ...TIMEZONES])].map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
            </Field>
            <Field label="Theme">
              <Segmented<Settings['theme']>
                value={settings.theme}
                onChange={(theme) => updateSettings({ theme })}
                options={[
                  { value: 'dark', label: 'Dark', icon: <Moon size={13} /> },
                  { value: 'light', label: 'Light', icon: <Sun size={13} /> },
                ]}
                className="w-full"
              />
            </Field>
          </div>
          {(settings.taxMode ?? 'uk') === 'uk' ? (
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Estimates use 2026/27 PAYE bands (frozen to 2027/28) and Class 1 employee NI.
              Cumulative pay is rebuilt from your shifts each time, so editing an old shift can
              change a later period’s tax. This is a guide, not a payslip.
            </p>
          ) : null}
          <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Globe2 size={14} />
              All times are local to this time zone.
            </div>
            <span className="text-[11px] font-medium text-ink">{settings.timeZone}</span>
          </div>
        </Section>

        <Section
          icon={<Briefcase size={17} />}
          title="Jobs & rates"
          description="Rates, penalty rules and pay cycles."
          action={
            <Button
              variant="secondary"
              className="h-8 px-2.5 py-0 text-xs"
              onClick={() => {
                setEditingJob(undefined);
                setEditorOpen(true);
              }}
            >
              <Plus size={13} /> Add job
            </Button>
          }
        >
          <div className="space-y-2">
            {activeJobs.length === 0 ? (
              <p className="text-sm text-muted">No active jobs yet.</p>
            ) : (
              activeJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
                >
                  <span
                    className="h-8 w-8 shrink-0 rounded-lg"
                    style={{ background: job.color ?? '#8b7cf6' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{job.name}</div>
                    <div className="text-[11px] text-muted">
                      {formatMoney(job.hourlyRate, { currency: job.currency ?? defaultCurrency, locale: settings.locale })}/h ·{' '}
                      {job.payPeriod.cadence} · {job.payPeriod.payLagDays}d lag
                    </div>
                  </div>
                  <Button variant="ghost" className="h-8 px-2 py-0 text-xs" onClick={() => openJob(job)}>
                    Edit
                  </Button>
                </div>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setPage('jobs');
              setSelectedJob('all');
            }}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-accent"
          >
            Manage all jobs <ChevronRight size={13} />
          </button>
        </Section>

        <Section
          icon={<Gift size={17} />}
          title="Earnings goal"
          description="A target to aim for each pay period. Shown on the dashboard."
        >
          <Toggle
            checked={settings.earningsGoal.enabled}
            onChange={(enabled) =>
              updateSettings({ earningsGoal: { ...settings.earningsGoal, enabled } })
            }
            label="Show a per-period earnings goal"
          />
          {settings.earningsGoal.enabled ? (
            <Field label={`Goal amount (${settings.currency})`} className="mt-3 max-w-xs">
              <input
                type="number"
                min={0}
                step={50}
                className="input"
                value={settings.earningsGoal.amount}
                onChange={(event) =>
                  updateSettings({
                    earningsGoal: {
                      ...settings.earningsGoal,
                      amount: Math.max(0, Number(event.target.value)),
                    },
                  })
                }
              />
            </Field>
          ) : null}
          <Field
            label="Savings suggestion (% of take-home)"
            hint="Used to suggest how much of each pay packet could go into a savings pot."
            className="mt-3 max-w-xs"
          >
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              className="input"
              value={settings.savingsRate}
              onChange={(event) =>
                updateSettings({
                  savingsRate: Math.min(100, Math.max(0, Number(event.target.value))),
                })
              }
            />
          </Field>
        </Section>

        <Section
          icon={<Bell size={17} />}
          title="Notifications"
          description="Your own payday countdown and “log your shift” nudges."
        >
          <div className="space-y-3">
            <div className="rounded-2xl border border-line bg-surface-2/40 p-3.5">
              <Toggle
                checked={notifications.shiftReminderEnabled}
                onChange={(shiftReminderEnabled) => {
                  updateNotifications({ shiftReminderEnabled });
                  if (shiftReminderEnabled && permission !== 'granted' && permission !== 'unsupported') {
                    void askPermission();
                  }
                }}
                label="Have you updated your shifts?"
                description="A daily nudge at a time you choose."
              />
              {notifications.shiftReminderEnabled ? (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Reminder time">
                      <input
                        type="time"
                        className="input"
                        value={notifications.shiftReminderTime}
                        onChange={(event) =>
                          updateNotifications({ shiftReminderTime: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Message title">
                      <input
                        className="input"
                        value={notifications.shiftReminderTitle}
                        onChange={(event) =>
                          updateNotifications({ shiftReminderTitle: event.target.value })
                        }
                      />
                    </Field>
                    <Field
                      label="Message body"
                      hint="Placeholders: {when}, {days}, {date}."
                      className="sm:col-span-2"
                    >
                      <textarea
                        className="input min-h-[64px] resize-y"
                        rows={2}
                        value={notifications.shiftReminderBody}
                        onChange={(event) =>
                          updateNotifications({ shiftReminderBody: event.target.value })
                        }
                      />
                    </Field>
                  </div>
                  <ReminderPreview
                    preview={previewShiftReminder(notifications, reminderCtx)}
                    accent="Shift reminder"
                  />
                  <Button
                    variant="secondary"
                    className="h-8 px-2.5 py-0 text-xs"
                    onClick={() => void runTest('shift')}
                  >
                    Send test
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-line bg-surface-2/40 p-3.5">
              <Toggle
                checked={notifications.paydayReminderEnabled}
                onChange={(paydayReminderEnabled) => {
                  updateNotifications({ paydayReminderEnabled });
                  if (paydayReminderEnabled && permission !== 'granted' && permission !== 'unsupported') {
                    void askPermission();
                  }
                }}
                label="Payday countdown"
                description="“Payday in 3 days”, “Payday tomorrow”, or a message on the day."
              />
              {notifications.paydayReminderEnabled ? (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Reminder time">
                      <input
                        type="time"
                        className="input"
                        value={notifications.paydayReminderTime}
                        onChange={(event) =>
                          updateNotifications({ paydayReminderTime: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Message title">
                      <input
                        className="input"
                        value={notifications.paydayReminderTitle}
                        onChange={(event) =>
                          updateNotifications({ paydayReminderTitle: event.target.value })
                        }
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {['Payday {when}', 'Payday!', 'Payday in {days} days'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateNotifications({ paydayReminderTitle: preset })}
                            className={cn(
                              'rounded-full border px-2.5 py-1 text-[10px] font-medium transition',
                              notifications.paydayReminderTitle === preset
                                ? 'border-accent/50 bg-accent/15 text-accent'
                                : 'border-line bg-surface text-muted hover:text-ink',
                            )}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field
                      label="Message body"
                      hint="Placeholders: {when}, {days}, {payday}, {date}, {earned}, {period}."
                      className="sm:col-span-2"
                    >
                      <textarea
                        className="input min-h-[64px] resize-y"
                        rows={2}
                        value={notifications.paydayReminderBody}
                        onChange={(event) =>
                          updateNotifications({ paydayReminderBody: event.target.value })
                        }
                      />
                    </Field>
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-medium text-ink">When to remind</div>
                    <div className="flex flex-wrap gap-1.5">
                      {[0, 1, 3, 7].map((offset) => {
                        const selected = notifications.paydayReminderOffsets.includes(offset);
                        return (
                          <button
                            key={offset}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              const next = selected
                                ? notifications.paydayReminderOffsets.filter((item) => item !== offset)
                                : [...notifications.paydayReminderOffsets, offset];
                              updateNotifications({
                                paydayReminderOffsets: next.length > 0 ? next : [0],
                              });
                            }}
                            className={cn(
                              'rounded-full border px-3 py-1.5 text-[11px] font-medium transition',
                              selected
                                ? 'border-accent/50 bg-accent/15 text-accent'
                                : 'border-line bg-surface text-muted hover:text-ink',
                            )}
                          >
                            {offset === 0
                              ? 'On the day'
                              : offset === 1
                                ? '1 day before'
                                : offset === 7
                                  ? '1 week before'
                                  : `${offset} days before`}
                          </button>
                        );
                      })}
                      {notifications.paydayReminderOffsets
                        .filter((offset) => ![0, 1, 3, 7].includes(offset))
                        .map((offset) => (
                          <button
                            key={offset}
                            type="button"
                            aria-pressed
                            onClick={() =>
                              updateNotifications({
                                paydayReminderOffsets:
                                  notifications.paydayReminderOffsets.filter(
                                    (item) => item !== offset,
                                  ).length > 0
                                    ? notifications.paydayReminderOffsets.filter(
                                        (item) => item !== offset,
                                      )
                                    : [0],
                              })
                            }
                            className="rounded-full border border-accent/50 bg-accent/15 px-3 py-1.5 text-[11px] font-medium text-accent"
                          >
                            {offset} days before ×
                          </button>
                        ))}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        className="input h-8 w-20 px-2 py-0 text-xs"
                        value={customOffset}
                        onChange={(event) => setCustomOffset(event.target.value)}
                        aria-label="Custom days before payday"
                      />
                      <Button
                        variant="ghost"
                        className="h-8 px-2 py-0 text-xs"
                        onClick={() => {
                          const value = Math.min(60, Math.max(0, Number(customOffset)));
                          if (!Number.isFinite(value)) return;
                          updateNotifications({
                            paydayReminderOffsets: [
                              ...notifications.paydayReminderOffsets,
                              Math.trunc(value),
                            ],
                          });
                        }}
                      >
                        <Plus size={12} /> Add days
                      </Button>
                    </div>
                  </div>

                  <ReminderPreview
                    preview={previewPaydayReminder(notifications, reminderCtx)}
                    accent="Payday reminder"
                  />
                  <Button
                    variant="secondary"
                    className="h-8 px-2.5 py-0 text-xs"
                    onClick={() => void runTest('payday')}
                  >
                    Send test
                  </Button>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
            <div className="text-xs text-muted">
              {!native && !notificationsSupported()
                ? 'Notifications are not supported in this browser.'
                : notificationPermissionLabel(permission)}
            </div>
            {permission !== 'granted' && permission !== 'unsupported' ? (
              <Button variant="secondary" className="h-8 px-2.5 py-0 text-xs" onClick={askPermission}>
                Allow
              </Button>
            ) : null}
          </div>
          {testStatus ? <p className="mt-2 text-[11px] text-emerald-500">{testStatus}</p> : null}
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            {native
              ? 'Android schedules these as native local notifications, even when the app is closed. Times use your device clock.'
              : 'On the web, reminders arrive while the app is open or minimised. Android schedules them in the background.'}
          </p>
        </Section>

        <HolidaysSection
          holidays={holidays}
          onEdit={(holiday) => setHolidayEditor(holiday)}
          onAdd={() => setHolidayEditor('new')}
        />

        <TemplatesSection
          templates={templates}
          jobs={activeJobs}
          currency={defaultCurrency}
          onEdit={(template) => setTemplateEditor(template)}
          onAdd={() => setTemplateEditor('new')}
        />

        <DataSection
          jobs={jobs}
          shifts={shifts}
          holidays={holidays}
          templates={templates}
          payments={payments}
          savingsPots={savingsPots}
          settings={settings}
          updateTargets={setSelectedJob}
        />

        <p className="pb-2 text-center text-[10px] text-muted">
          Version {APP_VERSION} · Works offline
        </p>
      </div>

      <JobEditor open={editorOpen} job={editingJob} onClose={() => setEditorOpen(false)} />
      <HolidayEditor
        holiday={holidayEditor}
        onClose={() => setHolidayEditor(null)}
      />
      <TemplateEditor
        template={templateEditor}
        jobs={activeJobs}
        currency={defaultCurrency}
        onClose={() => setTemplateEditor(null)}
      />
    </div>
  );
}

function ReminderPreview({
  preview,
  accent,
}: {
  preview: { title: string; body: string };
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{accent}</div>
      <div className="mt-1 truncate text-sm font-medium text-ink">{preview.title}</div>
      <div className="mt-0.5 text-[11px] leading-relaxed text-muted">{preview.body}</div>
    </div>
  );
}

function HolidaysSection({
  holidays,
  onEdit,
  onAdd,
}: {
  holidays: Holiday[];
  onEdit: (holiday: Holiday) => void;
  onAdd: () => void;
}) {
  const today = todayISO();
  const sorted = useMemo(
    () =>
      [...holidays].sort((a, b) => {
        const aFuture = a.date >= today;
        const bFuture = b.date >= today;
        if (aFuture !== bFuture) return aFuture ? -1 : 1;
        return a.date.localeCompare(b.date);
      }),
    [holidays, today],
  );
  const upcoming = sorted.filter((holiday) => holiday.date >= today).length;

  return (
    <Section
      icon={<CalendarHeart size={17} />}
      title="Public holidays"
      description="Holiday dates used for penalty rates. Add your own or edit seeded ones."
      action={
        <Button variant="secondary" className="h-8 px-2.5 py-0 text-xs" onClick={onAdd}>
          <Plus size={13} /> Add date
        </Button>
      }
    >
      <div className="mb-3 flex items-center gap-2">
        <Badge>{upcoming} upcoming</Badge>
        <Badge>{holidays.length} total</Badge>
      </div>
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted">No holidays yet.</p>
        ) : (
          sorted.map((holiday) => (
            <div
              key={holiday.id}
              className={cn(
                'group flex items-center gap-3 rounded-lg px-2.5 py-2 transition hover:bg-surface-2',
                holiday.date < today && 'opacity-50',
              )}
            >
              <span className="w-16 shrink-0 text-xs font-semibold text-ink">
                {formatDate(holiday.date, 'd MMM yy')}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{holiday.name}</span>
              <button
                type="button"
                onClick={() => onEdit(holiday)}
                className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-muted opacity-0 transition hover:text-accent group-hover:opacity-100"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  useAppStore.getState().deleteHoliday(holiday.id);
                  useAppStore.getState().pushToast({ message: 'Holiday removed.' });
                }}
                className="rounded-md p-1 text-muted opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                aria-label="Delete holiday"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))
        )}
      </div>
    </Section>
  );
}

function HolidayEditor({
  holiday,
  onClose,
}: {
  holiday: Holiday | 'new' | null;
  onClose: () => void;
}) {
  const addHoliday = useAppStore((state) => state.addHoliday);
  const updateHoliday = useAppStore((state) => state.updateHoliday);
  const pushToast = useAppStore((state) => state.pushToast);
  const existing = holiday && holiday !== 'new' ? holiday : undefined;
  const [date, setDate] = useState(todayISO());
  const [name, setName] = useState('');

  useEffect(() => {
    if (!holiday) return;
    setDate(existing?.date ?? todayISO());
    setName(existing?.name ?? '');
  }, [holiday, existing?.date, existing?.name]);

  if (!holiday) return null;

  const save = () => {
    if (!date || !name.trim()) return;
    if (existing) {
      updateHoliday(existing.id, { date, name: name.trim() });
      pushToast({ message: 'Holiday updated.' });
    } else {
      addHoliday({ id: createId('hol'), date, name: name.trim() });
      pushToast({ message: 'Holiday added.' });
    }
    onClose();
  };

  return (
    <Modal
      open={Boolean(holiday)}
      onClose={onClose}
      title={existing ? 'Edit public holiday' : 'Add public holiday'}
      description="Shifts on this date can earn the holiday penalty rate."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim() || !date}>
            Save
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input type="date" className="input" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Name">
          <input
            className="input"
            placeholder="e.g. Christmas Day"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </Field>
      </div>
    </Modal>
  );
}

function TemplatesSection({
  templates,
  jobs,
  currency,
  onEdit,
  onAdd,
}: {
  templates: ShiftTemplate[];
  jobs: Job[];
  currency: string;
  onEdit: (template: ShiftTemplate) => void;
  onAdd: () => void;
}) {
  return (
    <Section
      icon={<Zap size={17} />}
      title="Shift templates"
      description="One-tap logging for your common shifts."
      action={
        <Button variant="secondary" className="h-8 px-2.5 py-0 text-xs" onClick={onAdd} disabled={jobs.length === 0}>
          <Plus size={13} /> New template
        </Button>
      }
    >
      {templates.length === 0 ? (
        <p className="text-sm text-muted">No templates yet. Save one from the shift editor, or add one here.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {templates.map((template) => {
            const job = jobs.find((item) => item.id === template.jobId);
            return (
              <div
                key={template.id}
                className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  <Zap size={13} />
                </span>
                <button type="button" onClick={() => onEdit(template)} className="min-w-0 flex-1 text-left">
                  <div className="truncate text-sm font-medium text-ink">{template.name}</div>
                  <div className="text-[11px] text-muted">
                    {job?.name ?? 'No job'} · {template.startTime}–{template.endTime}
                    {template.breakMinutes > 0 ? ` · ${template.breakMinutes}m` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useAppStore.getState().deleteTemplate(template.id);
                    useAppStore.getState().pushToast({ message: 'Template removed.' });
                  }}
                  className="rounded-md p-1 text-muted opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                  aria-label="Delete template"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-[10px] text-muted">Currency: {currency}. Templates appear on the dashboard quick log.</p>
    </Section>
  );
}

function TemplateEditor({
  template,
  jobs,
  currency,
  onClose,
}: {
  template: ShiftTemplate | 'new' | null;
  jobs: Job[];
  currency: string;
  onClose: () => void;
}) {
  const addTemplate = useAppStore((state) => state.addTemplate);
  const updateTemplate = useAppStore((state) => state.updateTemplate);
  const pushToast = useAppStore((state) => state.pushToast);
  const existing = template && template !== 'new' ? template : undefined;
  const [name, setName] = useState('');
  const [jobId, setJobId] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [breakMinutes, setBreakMinutes] = useState(30);

  useEffect(() => {
    if (!template) return;
    setName(existing?.name ?? '');
    setJobId(existing?.jobId ?? jobs[0]?.id ?? '');
    setStartTime(existing?.startTime ?? '09:00');
    setEndTime(existing?.endTime ?? '17:00');
    setBreakMinutes(existing?.breakMinutes ?? 30);
    // Initialise only when the target changes; `jobs` is recreated by the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, existing?.id]);

  if (!template) return null;

  const save = () => {
    if (!name.trim() || !jobId) return;
    if (existing) {
      updateTemplate(existing.id, { name: name.trim(), jobId, startTime, endTime, breakMinutes });
      pushToast({ message: 'Template updated.' });
    } else {
      addTemplate({
        id: createId('tpl'),
        name: name.trim(),
        jobId,
        startTime,
        endTime,
        breakMinutes,
        notes: '',
      });
      pushToast({ message: 'Template added.' });
    }
    onClose();
  };

  return (
    <Modal
      open={Boolean(template)}
      onClose={onClose}
      title={existing ? 'Edit template' : 'New template'}
      description={`Times use your local zone. Currency ${currency}.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim() || !jobId}>
            Save template
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Template name" className="sm:col-span-2">
          <input className="input" placeholder="e.g. Opening shift" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        </Field>
        <Field label="Job" className="sm:col-span-2">
          <select className="input" value={jobId} onChange={(event) => setJobId(event.target.value)}>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start">
          <input type="time" className="input" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
        </Field>
        <Field label="End" hint={endTime <= startTime ? 'Finishes next day.' : undefined}>
          <input type="time" className="input" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
        </Field>
        <Field label="Unpaid break (minutes)">
          <input
            type="number"
            min={0}
            step={5}
            className="input"
            value={breakMinutes}
            onChange={(event) => setBreakMinutes(Math.max(0, Number(event.target.value)))}
          />
        </Field>
      </div>
    </Modal>
  );
}

function DataSection({
  jobs,
  shifts,
  holidays,
  templates,
  payments,
  savingsPots,
  settings,
  updateTargets,
}: {
  jobs: Job[];
  shifts: Shift[];
  holidays: Holiday[];
  templates: ShiftTemplate[];
  payments: PaymentRecord[];
  savingsPots: SavingsPot[];
  settings: Settings;
  updateTargets: (jobId: string) => void;
}) {
  const restoreBackup = useAppStore((state) => state.restoreBackup);
  const pushToast = useAppStore((state) => state.pushToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );

  const exportShifts = () => {
    if (shifts.length === 0) {
      pushToast({ message: 'No shifts to export yet.' });
      return;
    }
    saveShiftCsv(shifts, jobs, payData, settings);
    pushToast({ message: 'Shifts CSV exported.' });
  };

  const exportPayments = () => {
    if (payments.length === 0) {
      pushToast({ message: 'No actual pay entries to export yet.' });
      return;
    }
    const calculated = new Map<string, { gross: number; net: number }>();
    const mainJobId = resolveMainJobId(jobs, settings);
    for (const payment of payments) {
      const job = jobs.find((item) => item.id === payment.jobId);
      if (!job) continue;
      const period = {
        start: payment.periodStart,
        end: payment.periodEnd,
        payday: payment.payday,
        cadence: job.payPeriod.cadence,
      } as const;
      const totals = periodTotals(
        payData.byJob.get(job.id),
        period,
        settings.taxPercent,
        deductionsForPeriod(job, payData.byJob.get(job.id), period, settings, mainJobId),
      );
      calculated.set(payment.id, { gross: totals.gross, net: totals.net });
    }
    downloadTextFile(
      `payday-payments-${todayISO()}.csv`,
      paymentsCsv(payments, jobs, calculated),
      'text/csv;charset=utf-8',
    );
    pushToast({ message: 'Payments CSV exported.' });
  };

  const exportBackup = () => {
    downloadTextFile(
      backupFilename(),
      createBackup({ jobs, shifts, holidays, templates, payments, savingsPots, settings }),
      'application/json',
    );
    pushToast({ message: 'Backup downloaded.' });
  };

  const handleRestore = async (file: File) => {
    setRestoring(true);
    try {
      const text = await file.text();
      const data = parseBackup(text);
      const confirmed = window.confirm(
        `Replace all local app data with this backup?\n\n${data.jobs.length} jobs · ${data.shifts.length} shifts · ${data.payments.length} payments · ${data.savingsPots.length} pots`,
      );
      if (!confirmed) return;
      restoreBackup(data);
      updateTargets('all');
      pushToast({ message: 'Backup restored.' });
    } catch (error) {
      pushToast({
        message: error instanceof Error ? error.message : 'Could not restore that backup.',
      });
    } finally {
      setRestoring(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Section
      icon={<DatabaseBackup size={17} />}
      title="Data & backup"
      description="Your data lives on this device. Take a backup before switching devices or uninstalling."
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <Button variant="secondary" className="justify-start" onClick={exportShifts}>
          <Download size={15} /> Shifts CSV
        </Button>
        <Button variant="secondary" className="justify-start" onClick={exportPayments}>
          <Download size={15} /> Payments CSV
        </Button>
        <Button variant="secondary" className="justify-start" onClick={exportBackup}>
          <Download size={15} /> JSON backup
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
        <div>
          <div className="text-xs font-medium text-ink">Restore from backup</div>
          <div className="mt-0.5 text-[11px] text-muted">
            Replaces jobs, shifts, settings and templates on this device.
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleRestore(file);
          }}
        />
        <Button
          variant="secondary"
          className="h-8 px-2.5 py-0 text-xs"
          disabled={restoring}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={13} /> {restoring ? 'Restoring…' : 'Choose file'}
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Jobs" value={jobs.length} />
        <Stat label="Shifts" value={shifts.length} />
        <Stat
          label="Records"
          value={
            jobs.length +
            shifts.length +
            payments.length +
            holidays.length +
            templates.length +
            savingsPots.length
          }
        />
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-muted">
        CSV uses UTF-8 and includes paid hours, gross pay and applied rates. JSON restores
        everything exactly.
      </p>
      <button
        type="button"
        onClick={() => useAppStore.getState().replayOnboarding()}
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-accent"
      >
        <Sparkles size={13} /> Show the welcome guide again
      </button>
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-surface-2/60 px-2 py-2">
      <div className="text-sm font-semibold text-ink">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
    </div>
  );
}
