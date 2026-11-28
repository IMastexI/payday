import { useMemo, useState } from 'react';
import { ArchiveRestore, Briefcase, ChevronRight, Plus } from 'lucide-react';
import { getPayPeriod, todayISO } from '../core';
import type { Job } from '../core';
import { buildJobOverview, buildPayData, resolveMainJobId } from '../lib/calc';
import { formatDate, formatDuration, formatMoney, initials } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { Button, Card, EmptyState, JobDot } from '../components/ui';
import { JobEditor } from '../components/JobEditor';

export function JobsPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const payments = useAppStore((state) => state.payments);
  const settings = useAppStore((state) => state.settings);
  const archiveJob = useAppStore((state) => state.archiveJob);
  const pushToast = useAppStore((state) => state.pushToast);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | undefined>();
  const today = todayISO();

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );

  const activeJobs = jobs.filter((job) => !job.archived);
  const archivedJobs = jobs.filter((job) => job.archived);
  const mainJobId = resolveMainJobId(jobs, settings);

  const openNew = () => {
    setEditingJob(undefined);
    setEditorOpen(true);
  };

  const openEdit = (job: Job) => {
    setEditingJob(job);
    setEditorOpen(true);
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Rates & rules</p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Jobs</h1>
        </div>
        <Button variant="primary" className="h-9 px-3.5 py-0 text-xs" onClick={openNew}>
          <Plus size={14} /> Add job
        </Button>
      </div>

      {activeJobs.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            icon={<Briefcase size={20} />}
            title="No active jobs"
            description="Add a job to set its rate, pay cycle and penalty rules."
            action={
              <Button variant="primary" onClick={openNew}>
                <Plus size={16} /> Add your first job
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {activeJobs.map((job) => {
            const overview = buildJobOverview(
              job,
              payData.byJob.get(job.id),
              payments,
              today,
              settings,
              mainJobId,
            );
            const period = getPayPeriod(today, job.payPeriod);
            const currency = job.currency ?? settings.currency;
            const rules = [
              { label: 'Weekend', rate: job.penalties.weekend },
              { label: 'Holiday', rate: job.penalties.publicHoliday },
              { label: 'Night', rate: job.penalties.night },
            ].filter((rule) => rule.rate > 1);
            return (
              <Card key={job.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white"
                      style={{ background: job.color ?? '#8b7cf6' }}
                    >
                      {initials(job.name)}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-ink">{job.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <JobDot color={job.color} className="h-1.5 w-1.5" />
                        {formatMoney(job.hourlyRate, { currency, locale: settings.locale })}/hour
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    className="h-8 px-2 py-0 text-xs"
                    onClick={() => openEdit(job)}
                  >
                    Edit <ChevronRight size={13} />
                  </Button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-surface-2/70 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-muted">This period</div>
                    <div className="mt-1 text-lg font-semibold tracking-tight text-ink">
                      {formatMoney(overview.current.gross, { currency, locale: settings.locale })}
                    </div>
                    <div className="text-[10px] text-muted">{formatDuration(overview.current.hours)}</div>
                  </div>
                  <div className="rounded-xl bg-surface-2/70 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-muted">Next payday</div>
                    <div className="mt-1 text-lg font-semibold tracking-tight text-ink">
                      {overview.next.daysUntil === 0 ? 'Today' : `${overview.next.daysUntil}d`}
                    </div>
                    <div className="text-[10px] text-muted">
                      {formatDate(overview.next.period.payday, 'EEE d MMM')}
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-muted">
                  <div className="flex items-center justify-between gap-3">
                    <span>Pay cycle</span>
                    <span className="text-right font-medium text-ink">
                      {job.payPeriod.cadence === 'monthly'
                        ? `Monthly from ${formatDate(period.start, 'd MMM')}`
                        : `${job.payPeriod.cadence === 'weekly' ? 'Weekly' : 'Fortnightly'} · ${formatDate(period.start, 'd MMM')} – ${formatDate(period.end, 'd MMM')}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Pay lag</span>
                    <span className="font-medium text-ink">{job.payPeriod.payLagDays} days</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Overtime</span>
                    <span className="font-medium text-ink">
                      {job.overtime.enabled ? `On · ${job.overtime.multiplier}×` : 'Off'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {rules.length === 0 ? (
                    <span className="chip">Base rate only</span>
                  ) : (
                    rules.map((rule) => (
                      <span key={rule.label} className="chip">
                        {rule.label} <span className="font-semibold text-ink">{rule.rate}×</span>
                      </span>
                    ))
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
                  <span>{shifts.filter((shift) => shift.jobId === job.id).length} shifts logged</span>
                  <button
                    type="button"
                    onClick={() => {
                      archiveJob(job.id, true);
                      pushToast({
                        message: 'Job archived.',
                        actionLabel: 'Undo',
                        onAction: () => archiveJob(job.id, false),
                      });
                    }}
                    className="inline-flex items-center gap-1 font-medium transition hover:text-ink"
                  >
                    <ArchiveRestore size={12} /> Archive
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {archivedJobs.length > 0 ? (
        <div className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">Archived jobs</h2>
          <div className="space-y-2">
            {archivedJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <JobDot color={job.color} />
                  <span className="truncate text-sm font-medium text-ink">{job.name}</span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {shifts.filter((shift) => shift.jobId === job.id).length} shifts
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" className="h-8 px-2 py-0 text-xs" onClick={() => openEdit(job)}>
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-8 px-2 py-0 text-xs"
                    onClick={() => {
                      archiveJob(job.id, false);
                      pushToast({ message: 'Job restored.' });
                    }}
                  >
                    Restore
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <JobEditor open={editorOpen} job={editingJob} onClose={() => setEditorOpen(false)} />
    </div>
  );
}
