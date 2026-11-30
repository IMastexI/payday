import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CircleDollarSign,
  PiggyBank,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  createId,
  formatDuration,
  potRemaining,
  projectPot,
  sortPots,
  summarisePots,
  suggestedSaving,
  todayISO,
} from '../core';
import type { Shift, ShiftTemplate } from '../core';
import { buildOverview, buildPayData, resolveMainJobId, weeklySeries } from '../lib/calc';
import { formatDate, formatLongDate, formatMoney, formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { JobFilter } from '../components/JobFilter';
import { ActualPayModal, type ActualPayTarget } from '../components/ActualPayModal';
import { Badge, Button, Card, EmptyState, JobDot, Progress } from '../components/ui';
import { cn } from '../lib/cn';

const WeeklyChart = lazy(() =>
  import('../components/WeeklyChart').then((module) => ({ default: module.WeeklyChart })),
);

export function DashboardPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const payments = useAppStore((state) => state.payments);
  const savingsPots = useAppStore((state) => state.savingsPots);
  const settings = useAppStore((state) => state.settings);
  const selectedJobId = useAppStore((state) => state.selectedJobId);
  const setPage = useAppStore((state) => state.setPage);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const templates = useAppStore((state) => state.templates);
  const addShift = useAppStore((state) => state.addShift);
  const deleteShift = useAppStore((state) => state.deleteShift);
  const pushToast = useAppStore((state) => state.pushToast);

  const [payTarget, setPayTarget] = useState<ActualPayTarget | null>(null);
  const today = todayISO();

  const activeJobs = jobs.filter((job) => !job.archived);
  const scopeJobs =
    selectedJobId === 'all'
      ? activeJobs
      : activeJobs.filter((job) => job.id === selectedJobId);
  const mainJobId = resolveMainJobId(activeJobs, settings);

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );

  const overview = useMemo(
    () =>
      buildOverview(
        scopeJobs,
        payData,
        payments,
        today,
        settings,
        settings.earningsGoal.amount,
        settings.earningsGoal.enabled,
        mainJobId,
      ),
    [scopeJobs, payData, payments, today, settings, mainJobId],
  );

  const series = useMemo(
    () => weeklySeries(payData, jobs, today, selectedJobId, 8),
    [payData, jobs, today, selectedJobId],
  );

  const recentShifts = useMemo(() => {
    return [...shifts]
      .filter((shift) => selectedJobId === 'all' || shift.jobId === selectedJobId)
      .sort((a, b) => {
        const left = `${a.date}${a.startTime}`;
        const right = `${b.date}${b.startTime}`;
        return right.localeCompare(left);
      })
      .slice(0, 5);
  }, [shifts, selectedJobId]);

  const quickTemplates = templates.filter(
    (template) =>
      activeJobs.some((job) => job.id === template.jobId) &&
      (selectedJobId === 'all' || template.jobId === selectedJobId),
  );

  const comparison =
    overview.previousEarned > 0
      ? ((overview.currentEarned - overview.previousEarned) / overview.previousEarned) * 100
      : null;
  const selectedJob = activeJobs.find((job) => job.id === selectedJobId);
  const currency = selectedJob?.currency ?? settings.currency;
  const goalEnabled = settings.earningsGoal.enabled && settings.earningsGoal.amount > 0;
  const otherPaydays = overview.jobs.filter(
    (item) => item.next.period.payday !== overview.nextPayday?.period.payday,
  );
  const activePots = sortPots(savingsPots.filter((pot) => !pot.archived));
  const savingsSummary = summarisePots(savingsPots);
  const savingsSuggestion = suggestedSaving(overview.currentNet, settings.savingsRate);
  const focusPot = activePots.find((pot) => potRemaining(pot) > 0) ?? activePots[0];
  const focusProjection = focusPot
    ? projectPot(
        focusPot,
        overview.nextPayday?.period.payday ?? null,
        overview.nextPayday?.job.payPeriod.cadence ?? 'weekly',
        today,
      )
    : null;

  const quickLog = (template: ShiftTemplate) => {
    const job = activeJobs.find((item) => item.id === template.jobId);
    if (!job) return;
    const shift: Shift = {
      id: createId('shift'),
      jobId: template.jobId,
      date: today,
      startTime: template.startTime,
      endTime: template.endTime,
      breakMinutes: template.breakMinutes,
      notes: template.notes ?? '',
    };
    addShift(shift);
    pushToast({
      message: `Logged ${template.name} for today.`,
      actionLabel: 'Undo',
      onAction: () => deleteShift(shift.id),
    });
  };

  if (activeJobs.length === 0) {
    return (
      <div>
        <PageHeading today={today} />
        <Card className="mt-6 overflow-hidden">
          <EmptyState
            icon={<CircleDollarSign size={22} />}
            title="Set up your first job"
            description="Add a job, its hourly rate and pay cycle. Then log shifts and let the app work out the rest."
            action={
              <Button variant="primary" onClick={() => setPage('jobs')}>
                <Plus size={16} /> Add a job
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeading today={today} />

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col p-5 sm:p-6 lg:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Earned this period
              </p>
              <p className="mt-1 text-xs text-muted">
                {overview.jobs.length === 1
                  ? `${formatShortDate(overview.jobs[0].current.period.start)} – ${formatShortDate(overview.jobs[0].current.period.end)}`
                  : 'Each job’s current work period'}
              </p>
            </div>
            <Badge tone="accent">{selectedJob ? selectedJob.name : 'All jobs'}</Badge>
          </div>

          <div className="mt-7 text-[clamp(2.35rem,5vw,3.5rem)] font-semibold leading-none tracking-[-0.045em] text-ink">
            {formatMoney(overview.currentEarned, { currency, locale: settings.locale })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <CalendarClock size={15} className="text-muted" />
              {formatDuration(overview.currentHours)}
            </span>
            <span className="text-line">•</span>
            <span>
              {formatMoney(overview.currentNet, { currency, locale: settings.locale })} net
            </span>
          </div>
          <div className="mt-2 text-[11px] text-muted">
            {(settings.taxMode ?? 'uk') === 'uk' ? (
              <>
                PAYE {formatMoney(overview.currentIncomeTax, { currency, locale: settings.locale })}
                {' · '}
                NI {formatMoney(overview.currentNationalInsurance, { currency, locale: settings.locale })}
              </>
            ) : (
              <>Flat {settings.taxPercent}% deduction applied to gross</>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs">
            {comparison === null ? (
              <span className="text-muted">No previous period to compare yet</span>
            ) : (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
                  comparison >= 0
                    ? 'bg-emerald-500/10 text-emerald-500'
                    : 'bg-red-500/10 text-red-400',
                )}
              >
                {comparison >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {Math.abs(comparison).toFixed(0)}%
              </span>
            )}
            {comparison !== null ? (
              <span className="text-muted">
                vs {formatMoney(overview.previousEarned, { currency, locale: settings.locale })} last
                period
              </span>
            ) : null}
          </div>

          {goalEnabled ? (
            <div className="mt-auto pt-7">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-muted">Period goal</span>
                <span className="font-semibold text-ink">
                  {formatMoney(overview.currentEarned, { currency, locale: settings.locale })}
                  <span className="font-normal text-muted">
                    {' '}
                    / {formatMoney(settings.earningsGoal.amount, { currency, locale: settings.locale })}
                  </span>
                </span>
              </div>
              <Progress value={overview.goal.percent} tone={overview.goal.percent >= 100 ? 'green' : 'accent'} />
              <p className="mt-1.5 text-[11px] text-muted">
                {overview.goal.percent >= 100
                  ? 'Goal reached — nice work.'
                  : `${formatMoney(settings.earningsGoal.amount - overview.currentEarned, { currency, locale: settings.locale })} to go`}
              </p>
            </div>
          ) : null}
        </Card>

        <Card className="flex flex-col p-5 sm:p-6 lg:p-7">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Next payday</p>
              <p className="mt-1 text-xs text-muted">
                {overview.nextPayday ? overview.nextPayday.job.name : 'No upcoming payday'}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Wallet size={17} />
            </span>
          </div>

          {overview.nextPayday ? (
            <>
              <div className="mt-7 flex items-baseline gap-2">
                <span className="text-[clamp(2.35rem,5vw,3.5rem)] font-semibold leading-none tracking-[-0.045em] text-ink">
                  {overview.nextPayday.daysUntil}
                </span>
                <span className="pb-1 text-sm font-medium text-muted">
                  {overview.nextPayday.daysUntil === 1 ? 'day' : 'days'}
                </span>
              </div>
              <p className="mt-2 text-sm text-muted">
                {formatDate(overview.nextPayday.period.payday, 'EEEE d MMMM')}
              </p>

              <div className="mt-auto rounded-2xl border border-line bg-surface-2/60 p-3.5 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Expected gross</span>
                  <span className="font-semibold text-ink">
                    {formatMoney(overview.nextPayday.totals.gross, { currency, locale: settings.locale })}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-muted">Take-home estimate</span>
                  <span className="font-semibold text-ink">
                    {formatMoney(overview.nextPayday.totals.net, { currency, locale: settings.locale })}
                  </span>
                </div>
                {otherPaydays.length > 0 ? (
                  <p className="mt-2 text-[11px] text-muted">
                    {otherPaydays.length} other {otherPaydays.length === 1 ? 'job pays' : 'jobs pay'} on a
                    different date
                  </p>
                ) : null}
              </div>
            </>
          ) : (
            <div className="mt-7 text-sm text-muted">Add a pay cycle to see your next payday.</div>
          )}
        </Card>

        <Card className="flex flex-col p-5 sm:p-6 lg:p-7">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Last paid</p>
              <p className="mt-1 text-xs text-muted">
                {overview.lastPaid
                  ? `${overview.lastPaid.job.name} · ${formatShortDate(overview.lastPaid.period.payday)}`
                  : 'Nothing paid yet'}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <TrendingUp size={17} />
            </span>
          </div>

          {overview.lastPaid ? (
            <>
              <div className="mt-7 text-[clamp(2.35rem,5vw,3.5rem)] font-semibold leading-none tracking-[-0.045em] text-ink">
                {formatMoney(
                  overview.lastPaid.actual ?? overview.lastPaid.totals.net,
                  { currency, locale: settings.locale },
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                <Badge tone={overview.lastPaid.actual === null ? 'neutral' : 'green'}>
                  {overview.lastPaid.actual === null ? 'Calculated net' : 'Actual pay'}
                </Badge>
                <span>
                  {formatMoney(overview.lastPaid.totals.gross, { currency, locale: settings.locale })} gross
                </span>
              </div>
              {overview.lastPaid.difference !== null ? (
                <p
                  className={cn(
                    'mt-3 text-xs font-medium',
                    Math.abs(overview.lastPaid.difference) < 0.01
                      ? 'text-emerald-500'
                      : overview.lastPaid.difference > 0
                        ? 'text-emerald-500'
                        : 'text-amber-500',
                  )}
                >
                  {overview.lastPaid.difference > 0 ? '+' : ''}
                  {formatMoney(overview.lastPaid.difference, { currency, locale: settings.locale })} vs
                  calculated net
                </p>
              ) : null}

              <div className="mt-auto flex items-center gap-2 pt-5">
                <Button
                  variant="secondary"
                  className="h-9 flex-1 py-0 text-xs"
                  onClick={() =>
                    setPayTarget({
                      job: overview.lastPaid!.job,
                      period: overview.lastPaid!.period,
                      gross: overview.lastPaid!.totals.gross,
                      tax: overview.lastPaid!.totals.incomeTax,
                      nationalInsurance: overview.lastPaid!.totals.nationalInsurance,
                      net: overview.lastPaid!.totals.net,
                      payment: overview.lastPaid!.payment,
                    })
                  }
                >
                  {overview.lastPaid.actual === null ? 'Record actual pay' : 'Edit actual pay'}
                </Button>
                <Button
                  variant="ghost"
                  className="h-9 px-2.5 py-0"
                  onClick={() => setPage('pay')}
                  aria-label="Open pay history"
                >
                  <ArrowRight size={15} />
                </Button>
              </div>
            </>
          ) : (
            <div className="mt-7 flex flex-1 flex-col justify-between gap-4">
              <p className="text-sm leading-relaxed text-muted">
                Your first payday will appear here once a pay period is complete.
              </p>
              <Button variant="secondary" className="h-9 py-0 text-xs" onClick={() => setPage('jobs')}>
                Check pay cycles
              </Button>
            </div>
          )}
        </Card>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <Card className="p-5 sm:p-6">
          <Suspense
            fallback={
              <div className="h-[312px] animate-pulse rounded-2xl bg-surface-2/60" aria-hidden="true" />
            }
          >
            <WeeklyChart data={series} settings={settings} />
          </Suspense>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight text-ink">Pay cycle</h2>
              <button
                type="button"
                onClick={() => setPage('pay')}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-accent"
              >
                Details <ChevronRight size={13} />
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {overview.jobs.map((item) => (
                <button
                  key={item.job.id}
                  type="button"
                  onClick={() => setPage('pay')}
                  className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition hover:bg-surface-2"
                >
                  <JobDot color={item.job.color} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{item.job.name}</div>
                    <div className="mt-0.5 text-[11px] text-muted">
                      Paid {formatShortDate(item.next.period.payday)} · {item.next.daysUntil}d
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-ink">
                      {formatMoney(item.current.gross, {
                        currency: item.job.currency ?? settings.currency,
                        locale: settings.locale,
                      })}
                    </div>
                    <div className="text-[10px] text-muted">earned</div>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight text-ink">Quick log</h2>
              <Zap size={15} className="text-accent" />
            </div>
            {quickTemplates.length > 0 ? (
              <div className="mt-4 space-y-2">
                {quickTemplates.slice(0, 3).map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => quickLog(template)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-left transition hover:border-accent/40 hover:bg-accent/5"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent">
                      <Sparkles size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{template.name}</div>
                      <div className="text-[11px] text-muted">
                        {template.startTime}–{template.endTime} · today
                      </div>
                    </div>
                    <ArrowUpRight size={14} className="text-muted transition group-hover:text-accent" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Save a shift as a template and it will appear here for one-tap logging.
              </p>
            )}
            <button
              type="button"
              onClick={() => setPage('settings')}
              className="mt-4 text-xs font-medium text-muted transition hover:text-accent"
            >
              Manage templates
            </button>
          </Card>

          <Card className="p-5 sm:col-span-2 sm:p-6 lg:col-span-1">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight text-ink">Savings</h2>
              <PiggyBank size={15} className="text-accent" />
            </div>
            {savingsSummary.potCount === 0 ? (
              <>
                <p className="mt-4 text-sm leading-relaxed text-muted">
                  Start a pot for something worth looking forward to — a trip, a deposit, a rainy
                  day.
                </p>
                <Button
                  variant="secondary"
                  className="mt-4 h-9 w-full py-0 text-xs"
                  onClick={() => setPage('savings')}
                >
                  Create a pot
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPage('savings')}
                  className="mt-4 w-full text-left"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-semibold tracking-tight text-ink">
                      {formatMoney(savingsSummary.totalSaved, {
                        currency,
                        locale: settings.locale,
                      })}
                    </span>
                    <span className="text-[11px] text-muted">
                      of {formatMoney(savingsSummary.totalTarget, { currency, locale: settings.locale })}
                    </span>
                  </div>
                  <Progress
                    value={savingsSummary.percent}
                    tone={savingsSummary.percent >= 100 ? 'green' : 'accent'}
                    className="mt-3"
                  />
                  {focusPot ? (
                    <div className="mt-2 text-[11px] text-muted">
                      <span className="font-medium text-ink">{focusPot.name}</span>
                      {' · '}
                      {formatMoney(potRemaining(focusPot), { currency, locale: settings.locale })} to go
                      {focusProjection?.paydays ? ` · ${focusProjection.paydays} paydays` : ''}
                    </div>
                  ) : null}
                  <div className="mt-1.5 text-[11px] text-muted">
                    Could put away {formatMoney(savingsSuggestion, { currency, locale: settings.locale })}{' '}
                    from this pay at {settings.savingsRate}%.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPage('savings')}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-accent"
                >
                  Open pots <ChevronRight size={13} />
                </button>
              </>
            )}
          </Card>
        </div>
      </section>

      <section className="mt-4">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink">Recent shifts</h2>
              <p className="mt-0.5 text-xs text-muted">Tap a shift to edit it.</p>
            </div>
            <button
              type="button"
              onClick={() => setPage('shifts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-accent"
            >
              View all <ChevronRight size={13} />
            </button>
          </div>

          {recentShifts.length === 0 ? (
            <EmptyState
              icon={<CalendarClock size={20} />}
              title="No shifts yet"
              description="Log your first shift to see hours and earnings build up."
              action={
                <Button variant="primary" onClick={() => openEditor()}>
                  <Plus size={16} /> Log a shift
                </Button>
              }
            />
          ) : (
            <div className="mt-3 divide-y divide-line/70">
              {recentShifts.map((shift) => {
                const job = jobs.find((item) => item.id === shift.jobId);
                const pay = payData.shiftPays.get(shift.id);
                return (
                  <button
                    key={shift.id}
                    type="button"
                    onClick={() => openEditor({ shift })}
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-surface-2/60 sm:px-6"
                  >
                    <div className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-surface-2 py-1.5">
                      <span className="text-[10px] font-semibold uppercase text-muted">
                        {formatDate(shift.date, 'MMM')}
                      </span>
                      <span className="text-sm font-bold leading-tight text-ink">
                        {formatDate(shift.date, 'd')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                        <JobDot color={job?.color} />
                        {job?.name ?? 'Unknown job'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {shift.startTime}–{shift.endTime}
                        {shift.endTime <= shift.startTime ? ' (+1 day)' : ''} ·{' '}
                        {formatDuration(pay?.hours ?? 0)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-ink">
                        {formatMoney(pay?.earnings ?? 0, {
                          currency: job?.currency ?? settings.currency,
                          locale: settings.locale,
                        })}
                      </div>
                      {pay && pay.lines.some((line) => line.multiplier > 1) ? (
                        <div className="text-[10px] font-medium text-accent">penalty</div>
                      ) : null}
                    </div>
                    <ChevronRight size={15} className="hidden shrink-0 text-muted sm:block" />
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </section>

      <ActualPayModal target={payTarget} onClose={() => setPayTarget(null)} />
    </div>
  );
}

function PageHeading({ today }: { today: string }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          {formatLongDate(today)}
        </p>
        <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
          Your pay, at a glance.
        </h1>
      </div>
      <JobFilter />
    </div>
  );
}
