import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addDaysISO,
  addMonthsISO,
  endOfMonthISO,
  makeISODate,
  monthGrid,
  parseISODate,
  startOfWeekISO,
  todayISO,
} from '../core';
import type { ISODate } from '../core';
import {
  buildDayIndex,
  buildPayData,
  shiftsOverlappingDay,
} from '../lib/calc';
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
  formatMonth,
  formatShortDate,
} from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { JobFilter } from '../components/JobFilter';
import { Badge, Button, Card, EmptyState, JobDot, Segmented } from '../components/ui';
import { cn } from '../lib/cn';

type View = 'month' | 'week';

export function CalendarPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const settings = useAppStore((state) => state.settings);
  const selectedJobId = useAppStore((state) => state.selectedJobId);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const duplicateShift = useAppStore((state) => state.duplicateShift);
  const deleteShift = useAppStore((state) => state.deleteShift);

  const today = todayISO();
  const [view, setView] = useState<View>('month');
  const [selectedDate, setSelectedDate] = useState<ISODate>(today);
  const [monthCursor, setMonthCursor] = useState<ISODate>(
    makeISODate(parseISODate(today).year, parseISODate(today).month, 1),
  );

  const activeJobs = jobs.filter((job) => !job.archived);
  const selectedJob = activeJobs.find((job) => job.id === selectedJobId);
  const weekStartsOn = selectedJob?.payPeriod.weekStartsOn ?? 1;
  const currency = selectedJob?.currency ?? settings.currency;

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );
  const dayIndex = useMemo(
    () => buildDayIndex(payData, shifts, selectedJobId),
    [payData, shifts, selectedJobId],
  );

  const monthStart = monthCursor;
  const monthEnd = endOfMonthISO(monthCursor);
  const gridStart = startOfWeekISO(makeISODate(parseISODate(monthCursor).year, parseISODate(monthCursor).month, 1), weekStartsOn);
  const gridDays = useMemo(
    () => monthGrid(monthStart, weekStartsOn),
    [monthStart, weekStartsOn],
  );

  const weekStart = startOfWeekISO(selectedDate, weekStartsOn);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));

  const monthTotal = useMemo(() => {
    let hours = 0;
    let earnings = 0;
    let count = 0;
    for (const day of [...dayIndex.values()]) {
      if (day.date < monthStart || day.date > monthEnd) continue;
      hours += day.hours;
      earnings += day.earnings;
      count += day.shiftIds.size;
    }
    return { hours, earnings, count };
  }, [dayIndex, monthStart, monthEnd]);

  const weekTotal = useMemo(() => {
    let hours = 0;
    let earnings = 0;
    for (const day of weekDays) {
      const entry = dayIndex.get(day);
      if (!entry) continue;
      hours += entry.hours;
      earnings += entry.earnings;
    }
    return { hours, earnings };
  }, [dayIndex, weekDays]);

  const selectedShifts = useMemo(
    () => shiftsOverlappingDay(shifts, payData, selectedDate, selectedJobId),
    [shifts, payData, selectedDate, selectedJobId],
  );

  const shiftPayForDay = (shiftId: string) => {
    const pay = payData.shiftPays.get(shiftId);
    return pay?.byDay.find((day) => day.date === selectedDate);
  };

  const goMonth = (delta: number) => {
    const nextDate = addMonthsISO(selectedDate, delta);
    setSelectedDate(nextDate);
    const parts = parseISODate(nextDate);
    setMonthCursor(makeISODate(parts.year, parts.month, 1));
  };

  const goWeek = (delta: number) => {
    const nextDate = addDaysISO(selectedDate, delta * 7);
    setSelectedDate(nextDate);
    const parts = parseISODate(nextDate);
    setMonthCursor(makeISODate(parts.year, parts.month, 1));
  };

  const goToday = () => {
    setSelectedDate(today);
    const parts = parseISODate(today);
    setMonthCursor(makeISODate(parts.year, parts.month, 1));
  };

  const navigate = (delta: number) => (view === 'month' ? goMonth(delta) : goWeek(delta));

  const title =
    view === 'month'
      ? formatMonth(monthStart)
      : `${formatShortDate(weekDays[0])} – ${formatShortDate(weekDays[6])}`;

  const weekShiftCount = weekDays.reduce(
    (sum, day) => sum + (dayIndex.get(day)?.shiftIds.size ?? 0),
    0,
  );

  const dayShiftsForCell = (date: ISODate) => {
    const ids = dayIndex.get(date)?.shiftIds ?? new Set<string>();
    return shifts
      .filter((shift) => ids.has(shift.id))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Plan your weeks</p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Calendar</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: 'Month' },
              { value: 'week', label: 'Week' },
            ]}
          />
          <JobFilter />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:text-ink active:scale-95"
            aria-label="Previous"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:text-ink active:scale-95"
            aria-label="Next"
          >
            <ChevronRight size={17} />
          </button>
          <Button variant="secondary" className="h-9 px-3 py-0 text-xs" onClick={goToday}>
            Today
          </Button>
          <h2 className="ml-2 text-lg font-semibold tracking-tight text-ink">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{formatDuration(view === 'month' ? monthTotal.hours : weekTotal.hours)}</Badge>
          <Badge tone="accent">
            {formatMoney(view === 'month' ? monthTotal.earnings : weekTotal.earnings, {
              currency,
              locale: settings.locale,
            })}
          </Badge>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.75fr_0.9fr]">
        <Card className="overflow-hidden p-2 sm:p-3">
          {view === 'month' ? (
            <div>
              <div className="grid grid-cols-7 gap-1 pb-2">
                {Array.from({ length: 7 }, (_, i) => {
                  const date = addDaysISO(gridStart, i);
                  return (
                    <div key={date} className="px-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted">
                      {formatDate(date, 'EEE')}
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {gridDays.map((date) => {
                  const entry = dayIndex.get(date);
                  const inMonth = date >= monthStart && date <= monthEnd;
                  const isToday = date === today;
                  const isSelected = date === selectedDate;
                  const dayShifts = dayShiftsForCell(date);
                  const jobColors = [
                    ...new Set(
                      dayShifts
                        .map((shift) => jobs.find((job) => job.id === shift.jobId)?.color)
                        .filter((color): color is string => Boolean(color)),
                    ),
                  ].slice(0, 4);
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => {
                        setSelectedDate(date);
                        if (!inMonth) {
                          const parts = parseISODate(date);
                          setMonthCursor(makeISODate(parts.year, parts.month, 1));
                        }
                      }}
                      onDoubleClick={() => openEditor({ initialDate: date })}
                      className={cn(
                        'group relative flex min-h-[76px] flex-col rounded-xl border p-1.5 text-left transition sm:min-h-[92px] sm:p-2',
                        isSelected
                          ? 'border-accent/60 bg-accent/5'
                          : 'border-transparent hover:border-line hover:bg-surface-2/60',
                        !inMonth && 'opacity-35',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold',
                          isToday ? 'bg-accent text-white' : 'text-ink',
                        )}
                      >
                        {formatDate(date, 'd')}
                      </span>
                      <div className="mt-auto space-y-1">
                        {entry ? (
                          <>
                            <div className="flex items-center gap-1">
                              {jobColors.map((color, index) => (
                                <span
                                  key={`${color}-${index}`}
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ background: color }}
                                />
                              ))}
                            </div>
                            <div className="text-[10px] font-medium text-muted sm:text-[11px]">
                              {formatHours(entry.hours)}
                            </div>
                            <div className="hidden text-[10px] text-muted/80 sm:block">
                              {formatMoney(entry.earnings, { currency, locale: settings.locale })}
                            </div>
                          </>
                        ) : null}
                      </div>
                      {isSelected ? (
                        <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="sm:overflow-x-auto">
              <div className="sm:min-w-[720px]">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
                  {weekDays.map((date) => {
                    const entry = dayIndex.get(date);
                    const isToday = date === today;
                    const isSelected = date === selectedDate;
                    const dayShifts = dayShiftsForCell(date);
                    return (
                      <div
                        key={date}
                        className={cn(
                          'rounded-2xl border p-2 sm:min-h-[300px]',
                          isSelected ? 'border-accent/50 bg-accent/5' : 'border-line bg-surface-2/30',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedDate(date)}
                          className="mb-2 flex w-full items-center justify-between px-1"
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                            {formatDate(date, 'EEE')}
                          </span>
                          <span
                            className={cn(
                              'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold',
                              isToday ? 'bg-accent text-white' : 'text-ink',
                            )}
                          >
                            {formatDate(date, 'd')}
                          </span>
                        </button>
                        <div className="space-y-1.5">
                          {dayShifts.map((shift) => {
                            const job = jobs.find((item) => item.id === shift.jobId);
                            const pay = payData.shiftPays.get(shift.id);
                            return (
                              <button
                                key={shift.id}
                                type="button"
                                onClick={() => openEditor({ shift })}
                                className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-left transition hover:border-accent/40"
                              >
                                <div className="flex items-center gap-1.5">
                                  <JobDot color={job?.color} className="h-1.5 w-1.5" />
                                  <span className="truncate text-[10px] font-semibold text-ink">
                                    {job?.name}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[10px] text-muted">
                                  {shift.startTime}–{shift.endTime}
                                </div>
                                <div className="mt-0.5 text-[10px] font-medium text-accent">
                                  {formatMoney(pay?.earnings ?? 0, {
                                    currency: job?.currency ?? settings.currency,
                                    locale: settings.locale,
                                  })}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {entry ? (
                          <div className="mt-2 border-t border-line pt-2 text-[10px] font-medium text-muted">
                            {formatHours(entry.hours)}
                            <span className="block font-normal">
                              {formatMoney(entry.earnings, { currency, locale: settings.locale })}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditor({ initialDate: date })}
                            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-line py-2 text-[10px] text-muted transition hover:border-accent/40 hover:text-accent"
                          >
                            <Plus size={11} /> Add
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2 text-xs">
                  <span className="font-medium text-muted">Week total · {weekShiftCount} shifts</span>
                  <span className="font-semibold text-ink">
                    {formatHours(weekTotal.hours)} ·{' '}
                    {formatMoney(weekTotal.earnings, { currency, locale: settings.locale })}
                  </span>
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card className="h-fit p-5 sm:p-6 lg:sticky lg:top-24">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {formatDate(selectedDate, 'EEEE')}
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                {formatDate(selectedDate, 'd MMMM')}
              </h2>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CalendarDays size={18} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Badge>{formatDuration(dayIndex.get(selectedDate)?.hours ?? 0)}</Badge>
            <Badge tone="accent">
              {formatMoney(dayIndex.get(selectedDate)?.earnings ?? 0, {
                currency,
                locale: settings.locale,
              })}
            </Badge>
            {dayIndex.get(selectedDate)?.overtimeHours ? (
              <Badge tone="amber">
                {formatDuration(dayIndex.get(selectedDate)?.overtimeHours ?? 0)} OT
              </Badge>
            ) : null}
          </div>

          <div className="mt-5 space-y-2">
            {selectedShifts.length === 0 ? (
              <EmptyState
                icon={<Clock3 size={18} />}
                title="Nothing on this day"
                description="Add a shift or pick a template."
                className="py-7"
                action={
                  <Button
                    variant="primary"
                    className="h-9 px-3 py-0 text-xs"
                    onClick={() => openEditor({ initialDate: selectedDate })}
                  >
                    <Plus size={14} /> Add shift
                  </Button>
                }
              />
            ) : (
              selectedShifts.map((shift) => {
                const job = jobs.find((item) => item.id === shift.jobId);
                const pay = payData.shiftPays.get(shift.id);
                const dayPay = shiftPayForDay(shift.id);
                return (
                  <div
                    key={shift.id}
                    className="group flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => openEditor({ shift })}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                        <JobDot color={job?.color} />
                        {job?.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {shift.startTime}–{shift.endTime}
                        {shift.endTime <= shift.startTime ? ' (+1)' : ''} ·{' '}
                        {formatDuration(dayPay?.hours ?? pay?.hours ?? 0)} this day
                      </div>
                      {shift.notes ? (
                        <div className="mt-1 truncate text-[10px] text-muted/80">{shift.notes}</div>
                      ) : null}
                    </button>
                    <div className="text-right">
                      <div className="text-xs font-semibold text-ink">
                        {formatMoney(pay?.earnings ?? 0, {
                          currency: job?.currency ?? settings.currency,
                          locale: settings.locale,
                        })}
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          aria-label="Duplicate shift"
                          onClick={() => duplicateShift(shift.id)}
                          className="rounded-lg p-2 text-muted transition hover:text-accent active:scale-95"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Edit shift"
                          onClick={() => openEditor({ shift })}
                          className="rounded-lg p-2 text-muted transition hover:text-accent active:scale-95"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete shift"
                          onClick={() => deleteShift(shift.id)}
                          className="rounded-lg p-2 text-muted transition hover:text-red-400 active:scale-95"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {selectedShifts.length > 0 ? (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => openEditor({ initialDate: selectedDate })}
            >
              <Plus size={15} /> Add another shift
            </Button>
          ) : null}

          <div className="mt-5 rounded-2xl border border-line bg-surface-2/50 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted">
                Week of {formatShortDate(weekStart)}
              </span>
              <span className="font-semibold text-ink">
                {formatHours(weekTotal.hours)} ·{' '}
                {formatMoney(weekTotal.earnings, { currency, locale: settings.locale })}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent"
                style={{
                  width: `${Math.min(100, (weekTotal.hours / 40) * 100)}%`,
                }}
              />
            </div>
            <p className="mt-1.5 text-[10px] text-muted">
              {weekShiftCount} {weekShiftCount === 1 ? 'shift' : 'shifts'} this week
            </p>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 lg:hidden">
        <MiniStat label="Month hours" value={formatHours(monthTotal.hours)} />
        <MiniStat
          label="Month pay"
          value={formatMoney(monthTotal.earnings, { currency, locale: settings.locale })}
        />
        <MiniStat label="Shifts" value={String(monthTotal.count)} />
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 text-sm font-semibold text-ink">{value}</div>
    </div>
  );
}
