import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import type { PayslipAnalysis } from '../core';
import { downloadTextFile } from '../lib/csv';
import { formatDate, formatMoney } from '../lib/format';
import {
  candidateDetail,
  candidateTitle,
  payslipEvidenceText,
  type PayslipSource,
} from '../lib/payslip';
import { Badge, Button, Card, Modal } from './ui';
import { cn } from '../lib/cn';

function money(amount: number, source: PayslipSource): string {
  return formatMoney(amount, source.settings);
}

function signedMoney(amount: number, source: PayslipSource): string {
  const text = money(amount, source);
  return amount > 0 ? `+${text}` : text;
}

function directionLabel(direction: PayslipAnalysis['gap']['direction']): string {
  if (direction === 'under') return 'below our estimate';
  if (direction === 'over') return 'above our estimate';
  return 'in line with our estimate';
}

function gapTone(direction: PayslipAnalysis['gap']['direction']) {
  if (direction === 'under') return 'amber' as const;
  if (direction === 'over') return 'accent' as const;
  return 'green' as const;
}

function gapText(direction: PayslipAnalysis['gap']['direction']) {
  if (direction === 'under') return 'Paid below estimate';
  if (direction === 'over') return 'Paid above estimate';
  return 'In line with estimate';
}

function gapColour(direction: PayslipAnalysis['gap']['direction']) {
  if (direction === 'under') return 'text-amber-500';
  if (direction === 'over') return 'text-accent';
  return 'text-emerald-500';
}

function DirectionIcon({ direction }: { direction: PayslipAnalysis['gap']['direction'] }) {
  if (direction === 'under') return <ArrowDownRight size={16} className="text-amber-500" />;
  if (direction === 'over') return <ArrowUpRight size={16} className="text-accent" />;
  return <CheckCircle2 size={16} className="text-emerald-500" />;
}

const BREAKDOWN_LABELS: Record<PayslipAnalysis['breakdown'][number]['key'], string> = {
  gross: 'Gross',
  tax: 'PAYE',
  ni: 'NI',
  net: 'Net',
};

export function PayslipCard({
  source,
  analysis,
  onOpen,
  onEdit,
}: {
  source: PayslipSource;
  analysis: PayslipAnalysis;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const summary = payslipEvidenceText(source, analysis);
  const top = analysis.candidates.slice(0, 2);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck size={16} className="text-accent" />
            <h2 className="text-sm font-semibold text-ink">Payslip check</h2>
            <Badge tone={gapTone(analysis.gap.direction)}>
              {gapText(analysis.gap.direction)}
            </Badge>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {source.job.name} · {formatDate(source.period.start, 'd MMM')} –{' '}
            {formatDate(source.period.end, 'd MMM')} · paid{' '}
            {formatDate(source.period.payday, 'd MMM')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" className="h-9 px-3 py-0 text-xs" onClick={onEdit}>
            <Pencil size={13} /> Edit payslip
          </Button>
          <Button variant="primary" className="h-9 px-3 py-0 text-xs" onClick={onOpen}>
            View explanation
          </Button>
        </div>
      </div>

      <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1.15fr_1fr] sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <DirectionIcon direction={analysis.gap.direction} />
            <span
              className={cn(
                'text-2xl font-semibold tracking-tight',
                gapColour(analysis.gap.direction),
              )}
            >
              {signedMoney(analysis.gap.net, source)}
            </span>
            {analysis.gap.percent !== null && analysis.gap.direction !== 'matched' ? (
              <span className="text-xs font-medium text-muted">
                {Math.abs(analysis.gap.percent).toFixed(1)}%
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Payslip net {money(analysis.actual.net, source)} vs{' '}
            {money(analysis.expected.net, source)} expected —{' '}
            {directionLabel(analysis.gap.direction)}.
          </p>
          {analysis.hoursEquivalent ? (
            <p className="mt-2 text-[11px] text-muted">
              About {analysis.hoursEquivalent.hours} paid hours at{' '}
              {money(analysis.hoursEquivalent.averageRate, source)}/hour before
              deductions.
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Closest matches
            </span>
            <span className="text-[10px] text-muted">alternatives, not a total</span>
          </div>
          {top.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {top.map((candidate) => (
                <li
                  key={candidate.id}
                  className="flex items-start justify-between gap-2 text-[11px]"
                >
                  <span className="min-w-0 text-muted">
                    <span className="block truncate font-medium text-ink">
                      {candidateTitle(candidate.kind)}
                    </span>
                    {candidate.date ? formatDate(candidate.date, 'EEE d MMM') : null}
                  </span>
                  <span className="shrink-0 font-semibold text-ink">
                    {signedMoney(candidate.netImpact, source)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              {analysis.gap.direction === 'matched'
                ? 'No gap to explain. Your logged shifts match the payslip.'
                : 'No single shift explains the gap. Check tax code, pension, holiday pay or a missing shift.'}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 px-4 py-2.5 sm:px-5">
        <span className="text-[10px] text-muted">
          Estimate only — not proof of underpayment.
        </span>
        <button
          type="button"
          onClick={() => {
            downloadTextFile(
              `payday-payslip-${source.period.payday}.txt`,
              summary,
              'text/plain;charset=utf-8',
            );
          }}
          className="text-[10px] font-semibold text-accent transition hover:underline"
        >
          Save evidence
        </button>
      </div>
    </Card>
  );
}

export function PayslipModal({
  open,
  source,
  analysis,
  onClose,
  onEdit,
  onToast,
}: {
  open: boolean;
  source: PayslipSource | null;
  analysis: PayslipAnalysis | null;
  onClose: () => void;
  onEdit: () => void;
  onToast: (message: string) => void;
}) {
  if (!source || !analysis) return null;

  const summary = payslipEvidenceText(source, analysis);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      onToast('Payslip summary copied.');
    } catch {
      onToast('Could not copy — save the evidence file instead.');
    }
  };

  const save = () => {
    downloadTextFile(
      `payday-payslip-${source.period.payday}.txt`,
      summary,
      'text/plain;charset=utf-8',
    );
    onToast('Payslip summary saved.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Payslip check"
      description={`${source.job.name} · ${formatDate(source.period.start, 'd MMM')} – ${formatDate(source.period.end, 'd MMM')} · paid ${formatDate(source.period.payday, 'd MMM')}`}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={onEdit}>
            <Pencil size={14} /> Edit payslip
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={copy}>
              <ClipboardCopy size={14} /> Copy summary
            </Button>
            <Button variant="primary" onClick={save}>
              <Download size={14} /> Save as evidence
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-line bg-surface-2/50 p-4">
          <div className="flex items-center gap-2">
            <DirectionIcon direction={analysis.gap.direction} />
            <span
              className={cn(
                'text-3xl font-semibold tracking-tight',
                gapColour(analysis.gap.direction),
              )}
            >
              {signedMoney(analysis.gap.net, source)}
            </span>
            {analysis.gap.percent !== null && analysis.gap.direction !== 'matched' ? (
              <span className="text-sm font-medium text-muted">
                {Math.abs(analysis.gap.percent).toFixed(1)}%
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The payslip says <strong className="text-ink">{money(analysis.actual.net, source)}</strong>{' '}
            take-home. Payday estimated{' '}
            <strong className="text-ink">{money(analysis.expected.net, source)}</strong>. That is{' '}
            {directionLabel(analysis.gap.direction)}.
          </p>
          {analysis.hoursEquivalent ? (
            <p className="mt-2 text-xs text-muted">
              Roughly {analysis.hoursEquivalent.hours} paid hours at{' '}
              {money(analysis.hoursEquivalent.averageRate, source)}/hour before
              deductions, or {money(analysis.hoursEquivalent.netRate, source)}/hour
              after them.
            </p>
          ) : null}
        </div>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Line by line
          </h3>
          <div className="mt-2 overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[340px] text-left text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-line bg-surface-2/60 text-[10px] uppercase tracking-wider text-muted">
                  <th className="px-3 py-2 font-medium">Line</th>
                  <th className="px-3 py-2 text-right font-medium">Expected</th>
                  <th className="px-3 py-2 text-right font-medium">Payslip</th>
                  <th className="px-3 py-2 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {analysis.breakdown.map((row) => (
                  <tr key={row.key}>
                    <td className="px-3 py-2 font-medium text-ink">
                      {BREAKDOWN_LABELS[row.key]}
                    </td>
                    <td className="px-3 py-2 text-right text-muted">
                      {money(row.expected, source)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted">
                      {row.actual === null ? '—' : money(row.actual, source)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-2 text-right font-medium',
                        row.difference === null
                          ? 'text-muted/50'
                          : Math.abs(row.difference) <= 0.01
                            ? 'text-emerald-500'
                            : row.difference > 0
                              ? 'text-accent'
                              : 'text-amber-500',
                      )}
                    >
                      {row.difference === null
                        ? '—'
                        : signedMoney(row.difference, source)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {analysis.gap.netOnly ? (
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Add gross, PAYE and NI from your payslip to see which line caused the
              difference.
            </p>
          ) : null}
        </section>

        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Possible reasons
            </h3>
            <span className="text-[10px] text-muted">ranked · alternatives, not added up</span>
          </div>
          {analysis.candidates.length > 0 ? (
            <ol className="mt-2 space-y-2">
              {analysis.candidates.slice(0, 5).map((candidate, index) => (
                <li
                  key={candidate.id}
                  className="rounded-xl border border-line bg-surface-2/40 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-bold text-accent">
                          {index + 1}
                        </span>
                        <span className="text-xs font-semibold text-ink">
                          {candidateTitle(candidate.kind)}
                        </span>
                        {index === 0 && candidate.score >= 0.7 ? (
                          <Badge tone="accent">Closest match</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted">
                        {candidateDetail(candidate)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold text-ink">
                        {signedMoney(candidate.netImpact, source)}
                      </div>
                      <div className="text-[10px] text-muted">take-home</div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 rounded-xl border border-line bg-surface-2/40 p-3 text-[11px] leading-relaxed text-muted">
              {analysis.gap.direction === 'matched'
                ? 'Nothing to explain — the payslip is within a penny of the estimate.'
                : 'No single logged shift explains the gap. Check your tax code, pension, holiday pay, bonuses or a shift you have not logged.'}
            </p>
          )}
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Assumptions
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-muted">
            {analysis.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
