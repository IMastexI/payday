import { useEffect, useState } from 'react';
import { Archive, Briefcase, Check, RotateCcw, Trash2 } from 'lucide-react';
import {
  createJob,
  getPayPeriod,
  normalizePeriodConfig,
  todayISO,
  validateJob,
} from '../core';
import type { Job, PayCadence, WeekStart } from '../core';
import { formatDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { Button, Field, Modal, Segmented, Toggle } from './ui';
import { cn } from '../lib/cn';

const COLORS = ['#8b7cf6', '#4ade80', '#38bdf8', '#f59e0b', '#fb7185', '#e879f9'];
const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

export function JobEditor({
  open,
  job,
  onClose,
}: {
  open: boolean;
  job?: Job;
  onClose: () => void;
}) {
  const addJob = useAppStore((state) => state.addJob);
  const updateJob = useAppStore((state) => state.updateJob);
  const archiveJob = useAppStore((state) => state.archiveJob);
  const shifts = useAppStore((state) => state.shifts);
  const settings = useAppStore((state) => state.settings);
  const pushToast = useAppStore((state) => state.pushToast);
  const [form, setForm] = useState<Job>(() =>
    createJob({ name: '', hourlyRate: 15, weekStartsOn: 1 }),
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (job) {
      setForm({
        ...job,
        overtime: { ...job.overtime },
        penalties: { ...job.penalties, weekendDays: [...job.penalties.weekendDays] },
        payPeriod: { ...job.payPeriod },
      });
    } else {
      setForm(createJob({ name: '', hourlyRate: 15, weekStartsOn: 1 }));
    }
    setError('');
  }, [open, job]);

  const setPenalty = <K extends keyof Job['penalties']>(key: K, value: Job['penalties'][K]) =>
    setForm((current) => ({
      ...current,
      penalties: { ...current.penalties, [key]: value },
    }));

  const setPeriod = <K extends keyof Job['payPeriod']>(key: K, value: Job['payPeriod'][K]) =>
    setForm((current) => ({
      ...current,
      payPeriod: { ...current.payPeriod, [key]: value },
    }));

  const setOvertime = <K extends keyof Job['overtime']>(key: K, value: Job['overtime'][K]) =>
    setForm((current) => ({
      ...current,
      overtime: { ...current.overtime, [key]: value },
    }));

  const previewPeriod = (() => {
    try {
      return getPayPeriod(todayISO(), normalizePeriodConfig(form.payPeriod));
    } catch {
      return null;
    }
  })();

  const handleSave = () => {
    const errors = validateJob(form);
    if (!form.payPeriod.anchorDate) errors.push('Choose a pay period start date.');
    if (errors.length > 0) {
      setError(errors[0]);
      return;
    }
    if (job) {
      updateJob(job.id, form);
      pushToast({ message: 'Job updated.' });
    } else {
      addJob(form);
      pushToast({ message: 'Job added.' });
    }
    onClose();
  };

  const jobShiftCount = job ? shifts.filter((shift) => shift.jobId === job.id).length : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={job ? 'Edit job' : 'Add a job'}
      description="Rates, penalties and the pay cycle for this job."
      size="lg"
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {job ? (
              <Button
                variant={form.archived ? 'secondary' : 'danger'}
                className="w-full sm:w-auto"
                onClick={() => {
                  archiveJob(job.id, !form.archived);
                  pushToast({
                    message: form.archived ? 'Job restored.' : 'Job archived.',
                  });
                  onClose();
                }}
              >
                {form.archived ? (
                  <>
                    <RotateCcw size={15} /> Restore
                  </>
                ) : (
                  <>
                    <Archive size={15} /> Archive
                  </>
                )}
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" className="flex-1 sm:flex-none" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" className="flex-1 sm:flex-none" onClick={handleSave}>
              {job ? 'Save changes' : 'Add job'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-[1.4fr_0.8fr]">
          <Field label="Job name">
            <input
              className="input"
              placeholder="e.g. Café on the corner"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              autoFocus
            />
          </Field>
          <Field label={`Hourly rate (${settings.currency})`}>
            <input
              type="number"
              min={0}
              step={0.01}
              inputMode="decimal"
              className="input"
              value={form.hourlyRate}
              onChange={(event) =>
                setForm((current) => ({ ...current, hourlyRate: Number(event.target.value) }))
              }
            />
          </Field>
          <div className="sm:col-span-2">
            <span className="label">Colour</span>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Use colour ${color}`}
                  onClick={() => setForm((current) => ({ ...current, color }))}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full border-2 transition',
                    form.color === color ? 'border-ink' : 'border-transparent',
                  )}
                  style={{ background: color }}
                >
                  {form.color === color ? <Check size={14} className="text-white" /> : null}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line pt-5">
          <div className="mb-4 flex items-center gap-2">
            <Briefcase size={15} className="text-accent" />
            <h3 className="text-sm font-semibold text-ink">Pay cycle</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cadence" className="sm:col-span-2">
              <Segmented<PayCadence>
                value={form.payPeriod.cadence}
                onChange={(value) => setPeriod('cadence', value)}
                options={[
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'fortnightly', label: 'Fortnightly' },
                  { value: 'monthly', label: 'Monthly' },
                ]}
                className="w-full sm:w-auto"
              />
            </Field>
            <Field
              label="Pay period start date"
              hint={
                form.payPeriod.cadence === 'monthly'
                  ? 'Repeats monthly from this day (clamped to month end).'
                  : 'A known period start; weeks align to the weekday below.'
              }
            >
              <input
                type="date"
                className="input"
                value={form.payPeriod.anchorDate}
                onChange={(event) => setPeriod('anchorDate', event.target.value)}
              />
            </Field>
            <Field label="Pay lag (days after period ends)">
              <input
                type="number"
                min={0}
                step={1}
                className="input"
                value={form.payPeriod.payLagDays}
                onChange={(event) => setPeriod('payLagDays', Math.max(0, Number(event.target.value)))}
              />
            </Field>
            {form.payPeriod.cadence !== 'monthly' ? (
              <Field label="Week starts on" className="sm:col-span-2">
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => setPeriod('weekStartsOn', day.value as WeekStart)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                        form.payPeriod.weekStartsOn === day.value
                          ? 'border-accent/50 bg-accent/10 text-accent'
                          : 'border-line bg-surface-2 text-muted hover:text-ink',
                      )}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>
              </Field>
            ) : null}
          </div>
          {previewPeriod ? (
            <div className="mt-4 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3 text-xs text-muted">
              Current period <span className="font-medium text-ink">{previewPeriod.start}</span> to{' '}
              <span className="font-medium text-ink">{previewPeriod.end}</span>, paid{' '}
              <span className="font-medium text-ink">{formatDate(previewPeriod.payday, 'EEE d MMM')}</span>
              .
            </div>
          ) : null}
        </section>

        <section className="border-t border-line pt-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">Penalty rates</h3>
          <p className="mb-4 text-xs leading-relaxed text-muted">
            Multipliers on the base rate. When several apply, the highest one wins. Holiday
            dates come from the calendar in Settings.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Weekend">
              <input
                type="number"
                min={1}
                step={0.05}
                className="input"
                value={form.penalties.weekend}
                onChange={(event) => setPenalty('weekend', Number(event.target.value))}
              />
            </Field>
            <Field label="Public holiday">
              <input
                type="number"
                min={1}
                step={0.05}
                className="input"
                value={form.penalties.publicHoliday}
                onChange={(event) => setPenalty('publicHoliday', Number(event.target.value))}
              />
            </Field>
            <Field label="Night">
              <input
                type="number"
                min={1}
                step={0.05}
                className="input"
                value={form.penalties.night}
                onChange={(event) => setPenalty('night', Number(event.target.value))}
              />
            </Field>
            <Field label="Night starts">
              <input
                type="time"
                className="input"
                value={form.penalties.nightStart}
                onChange={(event) => setPenalty('nightStart', event.target.value)}
              />
            </Field>
            <Field label="Night ends">
              <input
                type="time"
                className="input"
                value={form.penalties.nightEnd}
                onChange={(event) => setPenalty('nightEnd', event.target.value)}
              />
            </Field>
            <Field label="Weekend days">
              <div className="flex flex-wrap gap-1.5 pt-1">
                {WEEKDAYS.map((day) => {
                  const active = form.penalties.weekendDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() =>
                        setPenalty(
                          'weekendDays',
                          active
                            ? form.penalties.weekendDays.filter((item) => item !== day.value)
                            : [...form.penalties.weekendDays, day.value],
                        )
                      }
                      className={cn(
                        'rounded-lg border px-2 py-1 text-[10px] font-semibold transition',
                        active
                          ? 'border-accent/50 bg-accent/10 text-accent'
                          : 'border-line bg-surface-2 text-muted',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>
        </section>

        <section className="border-t border-line pt-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Overtime</h3>
              <p className="mt-0.5 text-xs text-muted">Off by default. Enable daily and/or weekly thresholds.</p>
            </div>
            <Toggle
              checked={form.overtime.enabled}
              onChange={(checked) => setOvertime('enabled', checked)}
              label="Overtime"
            />
          </div>

          {form.overtime.enabled ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Daily threshold (hours)" hint="Blank disables daily overtime.">
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  className="input"
                  value={form.overtime.dailyThresholdHours ?? ''}
                  onChange={(event) =>
                    setOvertime(
                      'dailyThresholdHours',
                      event.target.value === '' ? null : Number(event.target.value),
                    )
                  }
                />
              </Field>
              <Field label="Weekly threshold (hours)" hint="Applied after daily overtime.">
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  className="input"
                  value={form.overtime.weeklyThresholdHours ?? ''}
                  onChange={(event) =>
                    setOvertime(
                      'weeklyThresholdHours',
                      event.target.value === '' ? null : Number(event.target.value),
                    )
                  }
                />
              </Field>
              <Field label="Overtime multiplier">
                <input
                  type="number"
                  min={1}
                  step={0.05}
                  className="input"
                  value={form.overtime.multiplier}
                  onChange={(event) => setOvertime('multiplier', Number(event.target.value))}
                />
              </Field>
              <Field label="When a penalty also applies">
                <select
                  className="input"
                  value={form.overtime.combine}
                  onChange={(event) =>
                    setOvertime('combine', event.target.value as Job['overtime']['combine'])
                  }
                >
                  <option value="highest">Highest rate wins</option>
                  <option value="additive">Add multipliers</option>
                </select>
              </Field>
            </div>
          ) : null}
        </section>

        {job ? (
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-xs text-muted">
            <span>
              {jobShiftCount} {jobShiftCount === 1 ? 'shift' : 'shifts'} logged for this job
            </span>
            <span className="inline-flex items-center gap-1">
              <Trash2 size={12} /> Archiving keeps history
            </span>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
            {error}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
