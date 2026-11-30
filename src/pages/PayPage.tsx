import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { periodKey, todayISO } from '../core';
import type { Job, PayPeriod, PaymentRecord } from '../core';
import {
  buildJobOverview,
  buildOverview,
  buildPayData,
  deductionsForPeriod,
  periodTotals,
  recentPeriods,
  resolveMainJobId,
  type PeriodTotals,
} from '../lib/calc';
import { paymentsCsv, downloadTextFile } from '../lib/csv';
import { formatDate, formatDuration, formatMoney, formatShortDate } from '../lib/format';
import { buildPayslipAnalysis, type PayslipSource } from '../lib/payslip';
import { useAppStore } from '../store/useAppStore';
import { JobFilter } from '../components/JobFilter';
import { ActualPayModal, type ActualPayTarget } from '../components/ActualPayModal';
import { PayslipCard, PayslipModal } from '../components/PayslipExplainer';
import { Badge, Button, Card, EmptyState, JobDot } from '../components/ui';
import { cn } from '../lib/cn';

interface PeriodRow {
  job: Job;
  period: PayPeriod;
  hours: number;
  gross: number;
  net: number;
  totals: PeriodTotals;
  payment?: PaymentRecord;
  difference: number | null;
}

interface ExplainedRow {
  key: string;
  row: PeriodRow;
  source: PayslipSource;
  analysis: ReturnType<typeof buildPayslipAnalysis>;
}

export function PayPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const payments = useAppStore((state) => state.payments);
  const settings = useAppStore((state) => state.settings);
  const selectedJobId = useAppStore((state) => state.selectedJobId);
  const pushToast = useAppStore((state) => state.pushToast);

  const [target, setTarget] = useState<ActualPayTarget | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const today = todayISO();

  const activeJobs = jobs.filter((job) => !job.archived);
  const scopeJobs =
    selectedJobId === 'all'
      ? activeJobs
      : activeJobs.filter((job) => job.id === selectedJobId);
  const mainJobId = resolveMainJobId(jobs, settings);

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

  const rowsByJob = useMemo(() => {
    return scopeJobs.map((job) => {
      const result = payData.byJob.get(job.id);
      const rows: PeriodRow[] = recentPeriods(job, today, 6).map((period) => {
        const totals = periodTotals(
          result,
          period,
          settings.taxPercent,
          deductionsForPeriod(job, result, period, settings, mainJobId),
        );
        const payment = payments.find((item) => item.id === periodKey(job.id, period.start));
        return {
          job,
          period,
          hours: totals.hours,
          gross: totals.gross,
          net: totals.net,
          totals,
          payment,
          difference: payment ? payment.actualAmount - totals.net : null,
        };
      });
      return { job, rows };
    });
  }, [scopeJobs, payData, payments, today, settings, mainJobId]);

  const explainedRows = useMemo<ExplainedRow[]>(() => {
    const list: ExplainedRow[] = [];
    for (const { job, rows } of rowsByJob) {
      const result = payData.byJob.get(job.id);
      for (const row of rows) {
        if (!row.payment) continue;
        const source: PayslipSource = {
          job,
          period: row.period,
          totals: row.totals,
          payment: row.payment,
          shifts,
          result,
          settings,
        };
        list.push({
          key: row.payment.id,
          row,
          source,
          analysis: buildPayslipAnalysis(source),
        });
      }
    }
    return list.sort((a, b) => b.row.period.payday.localeCompare(a.row.period.payday));
  }, [rowsByJob, payData, shifts, settings]);

  const focus =
    explainedRows.find((item) => item.key === focusKey) ?? explainedRows[0] ?? null;

  const recorded = useMemo(() => {
    let actual = 0;
    let calculated = 0;
    let count = 0;
    for (const group of rowsByJob) {
      for (const row of group.rows) {
        if (!row.payment) continue;
        actual += row.payment.actualAmount;
        calculated += row.net;
        count += 1;
      }
    }
    return { actual, calculated, difference: actual - calculated, count };
  }, [rowsByJob]);

  const exportPayments = () => {
    const calculated = new Map<string, { gross: number; net: number }>();
    for (const job of scopeJobs) {
      const result = payData.byJob.get(job.id);
      for (const payment of payments.filter((item) => item.jobId === job.id)) {
        const totals = periodTotals(
          result,
          {
            start: payment.periodStart,
            end: payment.periodEnd,
            payday: payment.payday,
            cadence: job.payPeriod.cadence,
          },
          settings.taxPercent,
          deductionsForPeriod(
            job,
            result,
            {
              start: payment.periodStart,
              end: payment.periodEnd,
              payday: payment.payday,
              cadence: job.payPeriod.cadence,
            },
            settings,
            mainJobId,
          ),
        );
        calculated.set(payment.id, { gross: totals.gross, net: totals.net });
      }
    }
    const scoped = payments.filter((payment) =>
      scopeJobs.some((job) => job.id === payment.jobId),
    );
    if (scoped.length === 0) {
      pushToast({ message: 'No actual pay entries to export yet.' });
      return;
    }
    downloadTextFile(
      `payday-payments-${today}.csv`,
      paymentsCsv(scoped, jobs, calculated),
      'text/csv;charset=utf-8',
    );
    pushToast({ message: 'Payments CSV exported.' });
  };

  const openPayment = (row: PeriodRow) => {
    setTarget({
      job: row.job,
      period: row.period,
      gross: row.gross,
      tax: row.totals.incomeTax,
      nationalInsurance: row.totals.nationalInsurance,
      net: row.net,
      payment: row.payment,
    });
  };

  const openExplanation = (row: PeriodRow) => {
    if (!row.payment) return;
    setFocusKey(row.payment.id);
    setExplainOpen(true);
  };

  const currency = scopeJobs[0]?.currency ?? settings.currency;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Earned vs paid</p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Pay</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JobFilter />
          <Button variant="secondary" className="h-9 px-3 py-0 text-xs" onClick={exportPayments}>
            <Download size={14} /> Payments CSV
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Earned this period</span>
            <ReceiptText size={15} className="text-accent" />
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-ink">
            {formatMoney(overview.currentEarned, { currency, locale: settings.locale })}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {formatDuration(overview.currentHours)} · {formatMoney(overview.currentNet, { currency, locale: settings.locale })} net
          </div>
          <div className="mt-1 text-[10px] text-muted/80">
            {(settings.taxMode ?? 'uk') === 'uk'
              ? `PAYE ${formatMoney(overview.currentIncomeTax, { currency, locale: settings.locale })} · NI ${formatMoney(overview.currentNationalInsurance, { currency, locale: settings.locale })}`
              : `Flat ${settings.taxPercent}% deduction`}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Next payday</span>
            <Wallet size={15} className="text-accent" />
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-ink">
            {overview.nextPayday ? `${overview.nextPayday.daysUntil}d` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {overview.nextPayday
              ? `${formatShortDate(overview.nextPayday.period.payday)} · ${formatMoney(overview.nextPayday.totals.net, { currency, locale: settings.locale })} est. net`
              : 'No job configured'}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Last paid</span>
            <CheckCircle2 size={15} className="text-emerald-500" />
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight text-ink">
            {overview.lastPaid
              ? formatMoney(overview.lastPaid.actual ?? overview.lastPaid.totals.net, {
                  currency,
                  locale: settings.locale,
                })
              : '—'}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {overview.lastPaid
              ? `${formatShortDate(overview.lastPaid.period.payday)} · ${overview.lastPaid.actual === null ? 'calculated net' : 'actual'}`
              : 'Nothing recorded yet'}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Actual vs calculated</span>
            {recorded.difference >= 0 ? (
              <ArrowUpRight size={15} className="text-emerald-500" />
            ) : (
              <ArrowDownRight size={15} className="text-amber-500" />
            )}
          </div>
          <div
            className={cn(
              'mt-3 text-2xl font-semibold tracking-tight',
              recorded.difference >= 0 ? 'text-emerald-500' : 'text-amber-500',
            )}
          >
            {recorded.count === 0
              ? '—'
              : `${recorded.difference > 0 ? '+' : ''}${formatMoney(recorded.difference, {
                  currency,
                  locale: settings.locale,
                })}`}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {recorded.count === 0
              ? 'Record actual pay to compare'
              : `${recorded.count} period${recorded.count === 1 ? '' : 's'} · ${formatMoney(recorded.actual, { currency, locale: settings.locale })} received`}
          </div>
        </Card>
      </div>

      {focus ? (
        <div className="mt-6 space-y-2">
          {explainedRows.length > 1 ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <label htmlFor="payslip-period" className="text-[11px] text-muted">
                Recorded period
              </label>
              <select
                id="payslip-period"
                value={focus.key}
                onChange={(event) => setFocusKey(event.target.value)}
                className="input h-9 w-auto max-w-[18rem] py-0 text-xs"
              >
                {explainedRows.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.source.job.name} · {formatDate(item.row.period.payday, 'd MMM')}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <PayslipCard
            source={focus.source}
            analysis={focus.analysis}
            onOpen={() => setExplainOpen(true)}
            onEdit={() => {
              setExplainOpen(false);
              openPayment(focus.row);
            }}
          />
        </div>
      ) : null}

      <div className="mt-6 space-y-4">
        {scopeJobs.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Wallet size={20} />}
              title="No jobs yet"
              description="Add a job and pay cycle to start tracking earned and paid amounts."
            />
          </Card>
        ) : (
          rowsByJob.map(({ job, rows }) => {
            const jobCurrency = job.currency ?? settings.currency;
            const overviewForJob = buildJobOverview(
              job,
              payData.byJob.get(job.id),
              payments,
              today,
              settings,
              mainJobId,
            );
            return (
              <Card key={job.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                  <div className="flex items-center gap-2.5">
                    <JobDot color={job.color} />
                    <h2 className="text-sm font-semibold text-ink">{job.name}</h2>
                    <Badge>{job.payPeriod.cadence}</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted">
                    <span>
                      Earned{' '}
                      <span className="font-semibold text-ink">
                        {formatMoney(overviewForJob.current.gross, {
                          currency: jobCurrency,
                          locale: settings.locale,
                        })}
                      </span>
                    </span>
                    <span>
                      Paid{' '}
                      <span className="font-semibold text-ink">
                        {formatMoney(overviewForJob.lastPaid.actual ?? overviewForJob.lastPaid.totals.net, {
                          currency: jobCurrency,
                          locale: settings.locale,
                        })}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-line/70 text-[10px] uppercase tracking-wider text-muted">
                        <th className="px-5 py-2.5 font-medium">Work period</th>
                        <th className="px-3 py-2.5 font-medium">Payday</th>
                        <th className="px-3 py-2.5 text-right font-medium">Hours</th>
                        <th className="px-3 py-2.5 text-right font-medium">Gross</th>
                        <th className="px-3 py-2.5 text-right font-medium">Net</th>
                        <th className="px-3 py-2.5 text-right font-medium">Actual</th>
                        <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                        <th className="px-5 py-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {rows.map((row, index) => {
                        const isCurrent = index === 0;
                        const difference = row.difference;
                        return (
                          <tr key={row.period.start} className="transition hover:bg-surface-2/40">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-ink">
                                  {formatDate(row.period.start, 'd MMM')} – {formatDate(row.period.end, 'd MMM')}
                                </span>
                                {isCurrent ? <Badge tone="accent">Current</Badge> : null}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-muted">{formatDate(row.period.payday, 'd MMM')}</td>
                            <td className="px-3 py-3 text-right text-muted">{formatDuration(row.hours)}</td>
                            <td className="px-3 py-3 text-right text-muted">
                              {formatMoney(row.gross, { currency: jobCurrency, locale: settings.locale })}
                            </td>
                            <td className="px-3 py-3 text-right font-medium text-ink">
                              {formatMoney(row.net, { currency: jobCurrency, locale: settings.locale })}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {row.payment ? (
                                <span className="font-semibold text-ink">
                                  {formatMoney(row.payment.actualAmount, {
                                    currency: jobCurrency,
                                    locale: settings.locale,
                                  })}
                                </span>
                              ) : (
                                <span className="text-muted/50">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {difference === null ? (
                                <span className="text-muted/50">—</span>
                              ) : (
                                <span
                                  className={cn(
                                    'font-medium',
                                    Math.abs(difference) < 0.01
                                      ? 'text-emerald-500'
                                      : difference > 0
                                        ? 'text-emerald-500'
                                        : 'text-amber-500',
                                  )}
                                >
                                  {difference > 0 ? '+' : ''}
                                  {formatMoney(difference, {
                                    currency: jobCurrency,
                                    locale: settings.locale,
                                  })}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {row.payment ? (
                                  <button
                                    type="button"
                                    onClick={() => openExplanation(row)}
                                    className="rounded-lg px-2 py-1 text-[11px] font-semibold text-accent transition hover:bg-accent/10"
                                  >
                                    Explain
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => openPayment(row)}
                                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-accent transition hover:bg-accent/10"
                                >
                                  {row.payment ? 'Edit' : 'Record'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-line/60 sm:hidden">
                  {rows.map((row, index) => {
                    const isCurrent = index === 0;
                    return (
                      <div key={`m-${row.period.start}`} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            {formatDate(row.period.start, 'd MMM')} –{' '}
                            {formatDate(row.period.end, 'd MMM')}
                          </span>
                          {isCurrent ? <Badge tone="accent">Current</Badge> : null}
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <div className="text-muted">Hours</div>
                            <div className="mt-0.5 font-medium text-ink">
                              {formatDuration(row.hours)}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted">Net</div>
                            <div className="mt-0.5 font-medium text-ink">
                              {formatMoney(row.net, {
                                currency: jobCurrency,
                                locale: settings.locale,
                              })}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted">Actual</div>
                            <div className="mt-0.5 font-medium text-ink">
                              {row.payment
                                ? formatMoney(row.payment.actualAmount, {
                                    currency: jobCurrency,
                                    locale: settings.locale,
                                  })
                                : '—'}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] text-muted">
                            Paid {formatDate(row.period.payday, 'd MMM')}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.payment ? (
                              <button
                                type="button"
                                onClick={() => openExplanation(row)}
                                className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-accent transition active:scale-95"
                              >
                                Explain
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => openPayment(row)}
                              className="rounded-lg bg-accent/10 px-2.5 py-1.5 text-[11px] font-semibold text-accent transition active:scale-95"
                            >
                              {row.payment ? 'Edit actual pay' : 'Record actual pay'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-line/60 px-5 py-2.5 text-[10px] text-muted">
                  {(settings.taxMode ?? 'uk') === 'uk'
                    ? 'Net estimates cumulative PAYE plus employee National Insurance. Actual pay is what you received, so the difference is like-for-like against net.'
                    : `Net uses the flat ${settings.taxPercent}% deduction in Settings. Actual pay is what you received, so the difference is like-for-like against net.`}
                </div>
              </Card>
            );
          })
        )}
      </div>

      <ActualPayModal target={target} onClose={() => setTarget(null)} />
      <PayslipModal
        open={explainOpen && Boolean(focus)}
        source={focus?.source ?? null}
        analysis={focus?.analysis ?? null}
        onClose={() => setExplainOpen(false)}
        onEdit={() => {
          setExplainOpen(false);
          if (focus) openPayment(focus.row);
        }}
        onToast={(message) => pushToast({ message })}
      />
    </div>
  );
}
