import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, Plus, RotateCcw, Trash2, Zap } from 'lucide-react';
import {
  addDaysISO,
  calculateShiftPay,
  createId,
  formatDuration,
  todayISO,
  validateShift,
} from '../core';
import type { Shift, ShiftTemplate } from '../core';
import { formatDate, formatMoney } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { Button, Field, Modal } from './ui';
import { cn } from '../lib/cn';

interface FormState {
  jobId: string;
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  notes: string;
}

function templateToForm(template: ShiftTemplate): Partial<FormState> {
  return {
    jobId: template.jobId,
    startTime: template.startTime,
    endTime: template.endTime,
    breakMinutes: template.breakMinutes,
    notes: template.notes ?? '',
  };
}

export function ShiftEditor() {
  const editor = useAppStore((state) => state.editor);
  const close = useAppStore((state) => state.closeShiftEditor);
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const templates = useAppStore((state) => state.templates);
  const settings = useAppStore((state) => state.settings);
  const addShift = useAppStore((state) => state.addShift);
  const updateShift = useAppStore((state) => state.updateShift);
  const deleteShift = useAppStore((state) => state.deleteShift);
  const addTemplate = useAppStore((state) => state.addTemplate);
  const pushToast = useAppStore((state) => state.pushToast);
  const setPage = useAppStore((state) => state.setPage);

  const activeJobs = jobs.filter((job) => !job.archived);
  const [form, setForm] = useState<FormState>({
    jobId: '',
    date: todayISO(),
    startTime: '09:00',
    endTime: '17:00',
    breakMinutes: 30,
    notes: '',
  });
  const [error, setError] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  useEffect(() => {
    if (!editor.open) return;
    const store = useAppStore.getState();
    const openJobs = store.jobs.filter((item) => !item.archived);
    const shift = editor.shift;
    if (shift) {
      setForm({
        jobId: shift.jobId,
        date: shift.date,
        startTime: shift.startTime,
        endTime: shift.endTime,
        breakMinutes: shift.breakMinutes,
        notes: shift.notes ?? '',
      });
    } else {
      const template = store.templates.find((item) => item.id === editor.templateId);
      const defaultJobId =
        template?.jobId ??
        (openJobs.some((job) => job.id === store.selectedJobId)
          ? store.selectedJobId
          : openJobs[0]?.id ?? '');
      setForm({
        jobId: defaultJobId,
        date: editor.initialDate ?? todayISO(),
        startTime: template?.startTime ?? '09:00',
        endTime: template?.endTime ?? '17:00',
        breakMinutes: template?.breakMinutes ?? 30,
        notes: template?.notes ?? '',
      });
      setSelectedTemplateId(template?.id ?? '');
    }
    setError('');
    setShowSaveTemplate(false);
    setTemplateName('');
    // Reset only when the editor target changes, never on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.open, editor.shift?.id, editor.initialDate, editor.templateId]);

  const job = activeJobs.find((item) => item.id === form.jobId);
  const jobTemplates = templates.filter((template) => template.jobId === form.jobId);

  const draft: Shift = useMemo(
    () => ({
      id: editor.shift?.id ?? 'preview',
      jobId: form.jobId,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      breakMinutes: Number(form.breakMinutes) || 0,
      notes: form.notes,
    }),
    [editor.shift?.id, form],
  );

  const preview = useMemo(() => {
    if (!job) return null;
    try {
      return calculateShiftPay(draft, job, {
        timeZone: settings.timeZone,
        holidays,
      });
    } catch {
      return null;
    }
  }, [draft, job, settings.timeZone, holidays]);

  const overnight = form.endTime <= form.startTime;
  const currency = job?.currency ?? settings.currency;

  const lastShift = useMemo(() => {
    if (editor.shift) return null;
    const activeIds = new Set(activeJobs.map((item) => item.id));
    return (
      [...shifts]
        .filter((shift) => activeIds.has(shift.jobId))
        .sort((a, b) => `${b.date}${b.endTime}`.localeCompare(`${a.date}${a.endTime}`))[0] ?? null
    );
    // activeJobs is derived from jobs on every render; jobs is the real input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shifts, jobs, editor.shift]);

  const applyTemplate = (template: ShiftTemplate) => {
    setForm((current) => ({ ...current, ...templateToForm(template) }));
    setSelectedTemplateId(template.id);
    setError('');
  };

  const handleSave = () => {
    if (!job) {
      setError('Choose a job first.');
      return;
    }
    const errors = validateShift(draft, job, {
      timeZone: settings.timeZone,
      holidays,
    });
    if (errors.length > 0) {
      setError(errors[0]);
      return;
    }
    if (editor.shift) {
      updateShift(editor.shift.id, {
        jobId: form.jobId,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        breakMinutes: Number(form.breakMinutes) || 0,
        notes: form.notes.trim(),
      });
      pushToast({ message: 'Shift updated.' });
    } else {
      const id = createId('shift');
      addShift({
        id,
        jobId: form.jobId,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        breakMinutes: Number(form.breakMinutes) || 0,
        notes: form.notes.trim(),
      });
      pushToast({
        message: 'Shift added.',
        actionLabel: 'Undo',
        onAction: () => useAppStore.getState().deleteShift(id),
      });
    }
    close();
  };

  const handleSaveTemplate = () => {
    if (!job || !templateName.trim()) return;
    addTemplate({
      id: createId('tpl'),
      name: templateName.trim(),
      jobId: form.jobId,
      startTime: form.startTime,
      endTime: form.endTime,
      breakMinutes: Number(form.breakMinutes) || 0,
      notes: form.notes.trim(),
    });
    setShowSaveTemplate(false);
    setTemplateName('');
    pushToast({ message: 'Template saved.' });
  };

  const handleDelete = () => {
    if (!editor.shift) return;
    deleteShift(editor.shift.id);
    close();
  };

  return (
    <Modal
      open={editor.open}
      onClose={close}
      title={editor.shift ? 'Edit shift' : 'Log a shift'}
      description={
        overnight
          ? 'Overnight shift — hours after midnight stay on the next day and in the correct pay period.'
          : 'Hours and pay are calculated automatically.'
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {editor.shift ? (
              <Button variant="danger" className="w-full sm:w-auto" onClick={handleDelete}>
                <Trash2 size={15} /> Delete
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" className="flex-1 sm:flex-none" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              className="flex-1 sm:flex-none"
              onClick={handleSave}
              disabled={!job}
            >
              {editor.shift ? 'Save changes' : 'Add shift'}
            </Button>
          </div>
        </div>
      }
    >
      {activeJobs.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface-2 p-5 text-center">
          <p className="text-sm text-muted">Add a job and hourly rate before logging shifts.</p>
          <Button
            variant="primary"
            className="mt-4"
            onClick={() => {
              close();
              setPage('jobs');
            }}
          >
            <Plus size={16} /> Add a job
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {lastShift ? (
            <button
              type="button"
              onClick={() => {
                setForm((current) => ({
                  ...current,
                  jobId: lastShift.jobId,
                  startTime: lastShift.startTime,
                  endTime: lastShift.endTime,
                  breakMinutes: lastShift.breakMinutes,
                  notes: lastShift.notes ?? '',
                }));
                setSelectedTemplateId('');
                setError('');
              }}
              className="flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-left text-xs text-muted transition hover:border-accent/40 hover:text-accent active:scale-[0.99]"
            >
              <RotateCcw size={13} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">
                Repeat last shift · {formatDate(lastShift.date, 'd MMM')} · {lastShift.startTime}–
                {lastShift.endTime}
              </span>
            </button>
          ) : null}

          {jobTemplates.length > 0 ? (
            <div>
              <span className="label">Templates</span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {jobTemplates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => applyTemplate(template)}
                    className={cn(
                      'chip shrink-0 transition hover:border-accent/40 hover:text-ink',
                      selectedTemplateId === template.id && 'border-accent/50 bg-accent/10 text-accent',
                    )}
                  >
                    <Zap size={12} />
                    {template.name}
                    <span className="text-[10px] opacity-70">
                      {template.startTime}–{template.endTime}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-4">
            <Field label="Job" className="col-span-2">
              <select
                className="input"
                value={form.jobId}
                onChange={(event) => {
                  setForm((current) => ({ ...current, jobId: event.target.value }));
                  setSelectedTemplateId('');
                }}
              >
                {activeJobs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatMoney(item.hourlyRate, { currency: item.currency ?? settings.currency, locale: settings.locale })}/h
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date" className="col-span-2">
              <div className="relative">
                <CalendarDays
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="date"
                  className="input pl-9"
                  value={form.date}
                  onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                />
              </div>
              <div className="mt-2 flex gap-1.5">
                {[
                  { label: 'Today', value: todayISO() },
                  { label: 'Yesterday', value: addDaysISO(todayISO(), -1) },
                ].map((quick) => (
                  <button
                    key={quick.label}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, date: quick.value }))}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                      form.date === quick.value
                        ? 'border-accent/50 bg-accent/10 text-accent'
                        : 'border-line text-muted hover:text-ink',
                    )}
                  >
                    {quick.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Start">
              <input
                type="time"
                className="input"
                value={form.startTime}
                onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))}
              />
            </Field>
            <Field label="End" hint={overnight ? 'Next day' : undefined}>
              <input
                type="time"
                className="input"
                value={form.endTime}
                onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))}
              />
            </Field>
            <Field label="Unpaid break (minutes)" className="col-span-2">
              <input
                type="number"
                min={0}
                step={5}
                className="input"
                value={form.breakMinutes}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    breakMinutes: Math.max(0, Number(event.target.value)),
                  }))
                }
              />
            </Field>
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-muted">Estimated pay</div>
                <div className="mt-1 text-3xl font-semibold tracking-tight text-ink">
                  {preview ? formatMoney(preview.earnings, { currency, locale: settings.locale }) : '—'}
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-right">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-muted">Paid hours</div>
                  <div className="text-sm font-semibold text-ink">
                    {preview ? formatDuration(preview.hours) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-muted">Break</div>
                  <div className="text-sm font-semibold text-ink">
                    {preview ? `${Math.round(preview.breakHours * 60)}m` : '—'}
                  </div>
                </div>
              </div>
            </div>
            {preview && preview.byDay.length > 1 ? (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3 text-xs text-muted">
                {preview.byDay.map((day) => (
                  <span key={day.date} className="chip">
                    {formatDate(day.date, 'd MMM')} · {formatDuration(day.hours)}
                  </span>
                ))}
              </div>
            ) : null}
            {preview && preview.lines.some((line) => line.multiplier > 1) ? (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3 text-xs text-muted">
                {[...new Set(preview.lines.flatMap((line) => line.tags))].map((tag) => (
                  <span key={tag} className="chip text-accent">
                    {tag} rate
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <Field label="Notes (optional)">
            <textarea
              className="input min-h-[76px] resize-y"
              placeholder="Anything worth remembering?"
              value={form.notes}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            />
          </Field>

          {error ? (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
              {error}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            {showSaveTemplate ? (
              <div className="flex w-full items-center gap-2">
                <input
                  className="input flex-1"
                  placeholder="Template name"
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  autoFocus
                />
                <Button variant="primary" onClick={handleSaveTemplate} disabled={!templateName.trim()}>
                  Save
                </Button>
                <Button variant="ghost" onClick={() => setShowSaveTemplate(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSaveTemplate(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-accent"
              >
                <Clock3 size={13} /> Save these hours as a template
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
