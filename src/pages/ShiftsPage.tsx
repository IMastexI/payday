import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronRight,
  Copy,
  Download,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { addDaysISO, getPayPeriod, todayISO } from '../core';
import type { ISODate, Shift } from '../core';
import {
  buildPayData,
  deductionsForPeriod,
  periodGross,
  resolveMainJobId,
} from '../lib/calc';
import { saveShiftCsv } from '../lib/csv';
import { formatDuration, formatHours, formatLongDate, formatMoney } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { JobFilter } from '../components/JobFilter';
import { Button, Card, EmptyState, JobDot, Segmented } from '../components/ui';

type Period = 'month' | '30' | 'all';

export function ShiftsPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const settings = useAppStore((state) => state.settings);
  const selectedJobId = useAppStore((state) => state.selectedJobId);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const duplicateShift = useAppStore((state) => state.duplicateShift);
  const deleteShift = useAppStore((state) => state.deleteShift);
  const pushToast = useAppStore((state) => state.pushToast);

  const [period, setPeriod] = useState<Period>('month');
  const today = todayISO();

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );

  const rangeStart: ISODate | null =
    period === 'all'
      ? null
      : period === '30'
        ? addDaysISO(today, -29)
        : `${today.slice(0, 8)}01`;

  const filtered = useMemo(() => {
    return shifts
      .filter((shift) => selectedJobId === 'all' || shift.jobId === selectedJobId)
      .filter((shift) => (rangeStart ? shift.date >= rangeStart : true))
      .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));
  }, [shifts, selectedJobId, rangeStart]);

  const totals = useMemo(() => {
    let hours = 0;
    let gross = 0;
    const rangeByJobPeriod = new Map<string, number>();
    for (const shift of filtered) {
      const pay = payData.shiftPays.get(shift.id);
      hours += pay?.hours ?? 0;
      gross += pay?.earnings ?? 0;
      const job = jobs.find((item) => item.id === shift.jobId);
      if (!job || !pay) continue;
      const period = getPayPeriod(shift.date, job.payPeriod);
      const key = `${job.id}:${period.start}`;
      rangeByJobPeriod.set(key, (rangeByJobPeriod.get(key) ?? 0) + pay.earnings);
    }

    const mainJobId = resolveMainJobId(jobs, settings);
    let net = 0;
    for (const job of jobs) {
      const result = payData.byJob.get(job.id);
      if (!result) continue;
      for (const [key, rangeGross] of rangeByJobPeriod) {
        if (!key.startsWith(`${job.id}:`)) continue;
        const periodStart = key.slice(job.id.length + 1);
        const period = getPayPeriod(periodStart, job.payPeriod);
        const fullGross = periodGross(result, period);
        if (fullGross <= 0) continue;
        const deductions = deductionsForPeriod(job, result, period, settings, mainJobId);
        net += (rangeGross / fullGross) * deductions.net;
      }
    }

    return { hours, gross, net };
  }, [filtered, payData, jobs, settings]);

  const groups = useMemo(() => {
    const map = new Map<ISODate, Shift[]>();
    for (const shift of filtered) {
      const list = map.get(shift.date) ?? [];
      list.push(shift);
      map.set(shift.date, list);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const currency =
    jobs.find((job) => job.id === selectedJobId)?.currency ?? settings.currency;

  const exportCsv = () => {
    if (filtered.length === 0) {
      pushToast({ message: 'No shifts to export in this range.' });
      return;
    }
    saveShiftCsv(filtered, jobs, payData, settings);
    pushToast({ message: 'CSV exported.' });
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Every hour counts</p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Shifts</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JobFilter />
          <Button variant="secondary" className="h-9 px-3 py-0 text-xs" onClick={exportCsv}>
            <Download size={14} /> CSV
          </Button>
          <Button variant="primary" className="h-9 px-3.5 py-0 text-xs" onClick={() => openEditor()}>
            <Plus size={14} /> Log shift
          </Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: 'This month' },
            { value: '30', label: '30 days' },
            { value: 'all', label: 'All time' },
          ]}
        />
        <p className="text-xs text-muted">
          {filtered.length} {filtered.length === 1 ? 'shift' : 'shifts'}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="Paid hours" value={formatHours(totals.hours)} />
        <Summary label="Gross" value={formatMoney(totals.gross, { currency, locale: settings.locale })} />
        <Summary label="Net" value={formatMoney(totals.net, { currency, locale: settings.locale })} />
        <Summary label="Shifts" value={String(filtered.length)} />
      </div>

      <div className="mt-4 space-y-3">
        {groups.length === 0 ? (
          <Card>
            <EmptyState
              icon={<ListChecks size={20} />}
              title="No shifts in this range"
              description="Change the filter, or log a shift to get started."
              action={
                <Button variant="primary" onClick={() => openEditor()}>
                  <Plus size={16} /> Log a shift
                </Button>
              }
            />
          </Card>
        ) : (
          groups.map(([date, dayShifts]) => {
            const dayHours = dayShifts.reduce(
              (sum, shift) => sum + (payData.shiftPays.get(shift.id)?.hours ?? 0),
              0,
            );
            const dayEarnings = dayShifts.reduce(
              (sum, shift) => sum + (payData.shiftPays.get(shift.id)?.earnings ?? 0),
              0,
            );
            return (
              <Card key={date} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="truncate text-sm font-semibold text-ink">{formatLongDate(date)}</h2>
                    <span className="text-[11px] text-muted">
                      {formatDuration(dayHours)} ·{' '}
                      {formatMoney(dayEarnings, { currency, locale: settings.locale })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditor({ initialDate: date })}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted transition hover:bg-surface-2 hover:text-accent"
                  >
                    <CalendarPlus size={13} /> Add
                  </button>
                </div>

                <div className="divide-y divide-line/70 border-t border-line/70">
                  {dayShifts.map((shift) => {
                    const job = jobs.find((item) => item.id === shift.jobId);
                    const pay = payData.shiftPays.get(shift.id);
                    return (
                      <div
                        key={shift.id}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2/40 sm:px-5"
                      >
                        <button
                          type="button"
                          onClick={() => openEditor({ shift })}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            className="hidden h-9 w-1 shrink-0 rounded-full sm:block"
                            style={{ background: job?.color ?? 'rgb(var(--accent))' }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
                              <JobDot color={job?.color} className="sm:hidden" />
                              <span className="truncate">{job?.name ?? 'Unknown job'}</span>
                              {shift.notes ? (
                                <span className="hidden truncate text-[11px] font-normal text-muted sm:inline">
                                  · {shift.notes}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                              <span>
                                {shift.startTime}–{shift.endTime}
                                {shift.endTime <= shift.startTime ? ' (+1 day)' : ''}
                              </span>
                              {shift.breakMinutes > 0 ? <span>· {shift.breakMinutes}m break</span> : null}
                              {pay && pay.lines.some((line) => line.multiplier > 1) ? (
                                <span className="font-medium text-accent">
                                  · {[...new Set(pay.lines.flatMap((line) => line.tags))]
                                    .filter((tag) => tag !== 'ordinary' && tag !== 'overtime')
                                    .join(' + ') || 'penalty'}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="hidden w-20 text-right text-xs text-muted sm:block">
                            {formatDuration(pay?.hours ?? 0)}
                          </div>
                          <div className="w-20 text-right text-sm font-semibold text-ink">
                            {formatMoney(pay?.earnings ?? 0, {
                              currency: job?.currency ?? settings.currency,
                              locale: settings.locale,
                            })}
                          </div>
                          <ChevronRight size={14} className="hidden shrink-0 text-muted sm:block" />
                        </button>
                        <div className="flex shrink-0 items-center">
                          <button
                            type="button"
                            aria-label="Duplicate shift"
                            onClick={() => duplicateShift(shift.id)}
                            className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-accent active:scale-95"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label="Edit shift"
                            onClick={() => openEditor({ shift })}
                            className="hidden rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-accent active:scale-95 sm:inline-flex"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete shift"
                            onClick={() => deleteShift(shift.id)}
                            className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-red-400 active:scale-95"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold tracking-tight text-ink">{value}</div>
    </div>
  );
}
