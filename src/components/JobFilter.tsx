import { useAppStore } from '../store/useAppStore';
import { JobDot } from './ui';

export function JobFilter({ className }: { className?: string }) {
  const jobs = useAppStore((state) => state.jobs);
  const selectedJobId = useAppStore((state) => state.selectedJobId);
  const setSelectedJob = useAppStore((state) => state.setSelectedJob);
  const activeJobs = jobs.filter((job) => !job.archived);
  const selected = activeJobs.find((job) => job.id === selectedJobId);

  return (
    <div className={className}>
      <div className="relative inline-flex items-center">
        {selected ? (
          <JobDot color={selected.color} className="pointer-events-none absolute left-3" />
        ) : (
          <span className="pointer-events-none absolute left-3 h-2 w-2 rounded-full bg-accent" />
        )}
        <select
          value={selectedJobId}
          onChange={(event) => setSelectedJob(event.target.value)}
          className="h-9 cursor-pointer appearance-none rounded-xl border border-line bg-surface py-0 pl-8 pr-8 text-xs font-semibold text-ink outline-none transition hover:bg-surface-2 focus:border-accent"
        >
          <option value="all">All jobs</option>
          {activeJobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.name}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-2.5 text-[9px] text-muted">▼</span>
      </div>
    </div>
  );
}
