import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  SAVINGS_COLORS,
  createId,
  createSavingsPot,
  potBalance,
  potProgress,
  potRemaining,
  projectPot,
  roundMoney,
  sortPots,
  summarisePots,
  suggestedSaving,
} from '../core';
import type { ISODate, SavingsPot } from '../core';
import { buildOverview, buildPayData } from '../lib/calc';
import { formatDate, formatMoney, formatShortDate } from '../lib/format';
import { useToday } from '../lib/useToday';
import { useAppStore } from '../store/useAppStore';
import { Badge, Button, Card, EmptyState, Field, Modal, Progress } from '../components/ui';
import { cn } from '../lib/cn';

type EditorTarget = SavingsPot | 'new' | null;
type Transaction = { potId: string; mode: 'add' | 'remove' } | null;

export function SavingsPage() {
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const holidays = useAppStore((state) => state.holidays);
  const payments = useAppStore((state) => state.payments);
  const pots = useAppStore((state) => state.savingsPots);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);

  const [editor, setEditor] = useState<EditorTarget>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [transaction, setTransaction] = useState<Transaction>(null);

  const today = useToday();
  const activePots = useMemo(
    () => sortPots(pots.filter((pot) => !pot.archived)),
    [pots],
  );
  const summary = useMemo(() => summarisePots(pots), [pots]);

  const payData = useMemo(
    () => buildPayData(jobs, shifts, holidays, settings.timeZone),
    [jobs, shifts, holidays, settings.timeZone],
  );
  const overview = useMemo(
    () =>
      buildOverview(
        jobs.filter((job) => !job.archived),
        payData,
        payments,
        today,
        settings,
        settings.earningsGoal.amount,
        settings.earningsGoal.enabled,
      ),
    [jobs, payData, payments, today, settings],
  );

  const nextPayday = overview.nextPayday?.period.payday ?? null;
  const cadence =
    overview.nextPayday?.job.payPeriod.cadence ??
    overview.jobs[0]?.job.payPeriod.cadence ??
    'weekly';
  const suggested = suggestedSaving(overview.currentNet, settings.savingsRate);
  const currency = settings.currency;

  const selectedPot = pots.find((pot) => pot.id === detailId) ?? null;
  const transactionPot = transaction
    ? pots.find((pot) => pot.id === transaction.potId) ?? null
    : null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Future you
          </p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
            Savings pots
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
            Set a target, add or take out money, and see how many paydays it will take.
          </p>
        </div>
        <Button variant="primary" onClick={() => setEditor('new')}>
          <Plus size={16} /> New pot
        </Button>
      </div>

      <Card className="mt-5 overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Saved so far
            </p>
            <p className="mt-1 text-[clamp(2.1rem,5vw,3rem)] font-semibold leading-none tracking-[-0.045em] text-ink">
              {formatMoney(summary.totalSaved, { currency, locale: settings.locale })}
            </p>
            <p className="mt-2 text-sm text-muted">
              of {formatMoney(summary.totalTarget, { currency, locale: settings.locale })} across{' '}
              {summary.potCount} {summary.potCount === 1 ? 'pot' : 'pots'}
              {summary.reachedCount > 0
                ? ` · ${summary.reachedCount} reached`
                : ''}
            </p>
          </div>

          <div className="w-full rounded-2xl border border-line bg-surface-2/60 p-3.5 sm:w-auto sm:min-w-[260px]">
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <Sparkles size={14} className="text-accent" />
              Could put away from this pay
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-ink">
                {formatMoney(suggested, { currency, locale: settings.locale })}
              </span>
              <span className="text-xs text-muted">at {settings.savingsRate}%</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                aria-label="Savings suggestion percentage"
                className="input h-8 w-16 px-2 py-0 text-xs"
                value={settings.savingsRate}
                onChange={(event) =>
                  updateSettings({
                    savingsRate: Math.min(100, Math.max(0, Number(event.target.value))),
                  })
                }
              />
              <span className="text-[11px] text-muted">% of take-home</span>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
              Based on {formatMoney(overview.currentNet, { currency, locale: settings.locale })} net
              this period.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
            <span>{Math.round(summary.percent)}% of all targets</span>
            <span>
              {formatMoney(summary.totalRemaining, { currency, locale: settings.locale })} to go
            </span>
          </div>
          <Progress
            value={summary.percent}
            tone={summary.percent >= 100 ? 'green' : 'accent'}
            className="h-2.5"
          />
        </div>
      </Card>

      {activePots.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon={<PiggyBank size={22} />}
            title="Start a savings pot"
            description="A holiday, a new phone, an emergency fund — give it a target and add money from each payday."
            action={
              <Button variant="primary" onClick={() => setEditor('new')}>
                <Plus size={16} /> Create a pot
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {activePots.map((pot) => (
            <PotCard
              key={pot.id}
              pot={pot}
              currency={currency}
              locale={settings.locale}
              today={today}
              nextPayday={nextPayday}
              cadence={cadence}
              onOpen={() => setDetailId(pot.id)}
              onAdd={() => setTransaction({ potId: pot.id, mode: 'add' })}
              onRemove={() => setTransaction({ potId: pot.id, mode: 'remove' })}
            />
          ))}
        </div>
      )}

      <p className="mt-4 text-[10px] leading-relaxed text-muted">
        Savings pots are a plan, not a bank account. The app never moves real money — it tracks what
        you have set aside so you can see progress at a glance.
      </p>

      <PotEditor
        key={editor === 'new' ? 'new' : editor?.id ?? 'closed'}
        target={editor}
        currency={currency}
        locale={settings.locale}
        today={today}
        onClose={() => setEditor(null)}
        onSaved={(pot, created) => {
          setEditor(null);
          if (!created) setDetailId(pot.id);
        }}
      />

      {selectedPot ? (
        <PotDetail
          pot={selectedPot}
          currency={currency}
          locale={settings.locale}
          today={today}
          nextPayday={nextPayday}
          cadence={cadence}
          onClose={() => setDetailId(null)}
          onAdd={() => setTransaction({ potId: selectedPot.id, mode: 'add' })}
          onRemove={() => setTransaction({ potId: selectedPot.id, mode: 'remove' })}
          onEdit={() => {
            setDetailId(null);
            setEditor(selectedPot);
          }}
        />
      ) : null}

      {transaction && transactionPot ? (
        <TransactionModal
          pot={transactionPot}
          mode={transaction.mode}
          currency={currency}
          locale={settings.locale}
          suggested={suggested}
          today={today}
          onClose={() => setTransaction(null)}
        />
      ) : null}
    </div>
  );
}

function PotCard({
  pot,
  currency,
  locale,
  today,
  nextPayday,
  cadence,
  onOpen,
  onAdd,
  onRemove,
}: {
  pot: SavingsPot;
  currency: string;
  locale?: string;
  today: ISODate;
  nextPayday: ISODate | null;
  cadence: 'weekly' | 'fortnightly' | 'monthly';
  onOpen: () => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const balance = potBalance(pot);
  const progress = potProgress(pot);
  const projection = projectPot(pot, nextPayday, cadence, today);
  const reached = projection.reached;
  const remaining = potRemaining(pot);

  return (
    <Card className="flex flex-col p-5">
      <button type="button" onClick={onOpen} className="group text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: pot.color ?? SAVINGS_COLORS[0] }}
              />
              <h2 className="truncate text-base font-semibold tracking-tight text-ink">
                {pot.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted">
              {formatMoney(balance, { currency, locale })} of{' '}
              {formatMoney(pot.target, { currency, locale })}
            </p>
          </div>
          <Badge tone={reached ? 'green' : 'neutral'}>
            {reached ? 'Reached' : `${Math.round(progress)}%`}
          </Badge>
        </div>

        <div className="mt-4">
          <Progress value={progress} tone={reached ? 'green' : 'accent'} />
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
          <Target size={12} />
          {reached ? (
            <span className="text-emerald-500">Goal reached — treat yourself.</span>
          ) : (
            <span>{formatMoney(remaining, { currency, locale })} to go</span>
          )}
        </div>

        <div className="mt-2 min-h-[32px] text-[11px] leading-relaxed text-muted">
          {projection.paydays !== null && projection.date ? (
            <>
              <span className="font-medium text-ink">
                {formatMoney(projection.contribution, { currency, locale })}
              </span>{' '}
              per payday · {projection.paydays}{' '}
              {projection.paydays === 1 ? 'payday' : 'paydays'} ·{' '}
              {formatShortDate(projection.date)}
            </>
          ) : (
            <>Set a per-payday amount to see how long this will take.</>
          )}
        </div>

        {pot.targetDate && projection.requiredPerPayday !== null ? (
          <div className="mt-1 text-[10px] text-muted">
            {projection.onTrackForTargetDate ? (
              <span className="text-emerald-500">
                On track for {formatShortDate(pot.targetDate)}
              </span>
            ) : (
              <span className="text-amber-500">
                Needs {formatMoney(projection.requiredPerPayday, { currency, locale })}/payday for{' '}
                {formatShortDate(pot.targetDate)}
              </span>
            )}
          </div>
        ) : null}
      </button>

      <div className="mt-4 flex gap-2 pt-1">
        <Button variant="primary" className="h-9 flex-1 py-0 text-xs" onClick={onAdd}>
          <Plus size={14} /> Add money
        </Button>
        <Button
          variant="secondary"
          className="h-9 flex-1 py-0 text-xs"
          onClick={onRemove}
          disabled={balance <= 0}
        >
          <ArrowDownLeft size={14} /> Take out
        </Button>
      </div>
    </Card>
  );
}

function PotEditor({
  target,
  currency,
  locale,
  today,
  onClose,
  onSaved,
}: {
  target: EditorTarget;
  currency: string;
  locale?: string;
  today: ISODate;
  onClose: () => void;
  onSaved: (pot: SavingsPot, created: boolean) => void;
}) {
  const addSavingsPot = useAppStore((state) => state.addSavingsPot);
  const updateSavingsPot = useAppStore((state) => state.updateSavingsPot);
  const deleteSavingsPot = useAppStore((state) => state.deleteSavingsPot);
  const pushToast = useAppStore((state) => state.pushToast);

  const existing = target && target !== 'new' ? target : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(existing ? String(existing.target) : '');
  const [contribution, setContribution] = useState(
    existing ? String(existing.contribution) : '',
  );
  const [targetDate, setTargetDate] = useState(existing?.targetDate ?? '');
  const [color, setColor] = useState(existing?.color ?? SAVINGS_COLORS[0]);
  const [starting, setStarting] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!target) return null;

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give the pot a name.');
      return;
    }
    const amount = Math.max(0, Number(targetAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Set a target above zero.');
      return;
    }
    if (existing) {
      updateSavingsPot(existing.id, {
        name: trimmed,
        target: amount,
        contribution: Math.max(0, Number(contribution) || 0),
        targetDate: targetDate || undefined,
        color,
      });
      pushToast({ message: 'Savings pot updated.' });
      onSaved({ ...existing, name: trimmed, target: amount, color }, false);
    } else {
      const pot = createSavingsPot({
        name: trimmed,
        target: amount,
        contribution: Math.max(0, Number(contribution) || 0),
        targetDate: targetDate || undefined,
        color,
        initialAmount: Math.max(0, Number(starting) || 0),
        date: today,
      });
      addSavingsPot(pot);
      pushToast({ message: 'Savings pot created.' });
      onSaved(pot, true);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={existing ? 'Edit savings pot' : 'New savings pot'}
      description={
        existing
          ? 'Change the target, plan or colour. Add or remove money from the pot itself.'
          : 'Give your goal a name, a target and a plan for each payday.'
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          {existing ? (
            <Button
              variant="ghost"
              className="text-red-400 hover:text-red-300"
              onClick={() => {
                if (
                  window.confirm(
                    `Delete “${existing.name}” and its savings history? You can undo from the toast.`,
                  )
                ) {
                  deleteSavingsPot(existing.id);
                  onClose();
                }
              }}
            >
              <Trash2 size={14} /> Delete pot
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              {existing ? 'Save changes' : 'Create pot'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pot name" className="sm:col-span-2">
          <input
            className="input"
            placeholder="e.g. Holiday fund"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </Field>
        <Field label={`Target (${currency})`}>
          <input
            type="number"
            min={1}
            step={10}
            className="input"
            placeholder="1000"
            value={targetAmount}
            onChange={(event) => setTargetAmount(event.target.value)}
          />
        </Field>
        <Field label={`Each payday (${currency})`} hint="Used to estimate the finish date.">
          <input
            type="number"
            min={0}
            step={5}
            className="input"
            placeholder="50"
            value={contribution}
            onChange={(event) => setContribution(event.target.value)}
          />
        </Field>
        <Field label="Target date (optional)">
          <input
            type="date"
            className="input"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
          />
        </Field>
        {!existing ? (
          <Field label={`Already saved (${currency})`}>
            <input
              type="number"
              min={0}
              step={10}
              className="input"
              placeholder="0"
              value={starting}
              onChange={(event) => setStarting(event.target.value)}
            />
          </Field>
        ) : (
          <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
            Balance:{' '}
            <span className="font-semibold text-ink">
              {formatMoney(potBalance(existing), { currency, locale })}
            </span>
            . Use “Add money” on the pot to change it.
          </div>
        )}
        <Field label="Colour" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {SAVINGS_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={`Use colour ${option}`}
                aria-pressed={color === option}
                onClick={() => setColor(option)}
                className={cn(
                  'h-8 w-8 rounded-full border-2 transition',
                  color === option ? 'border-ink scale-110' : 'border-transparent',
                )}
                style={{ background: option }}
              />
            ))}
          </div>
        </Field>
      </div>
      {error ? <p className="mt-3 text-xs text-red-400">{error}</p> : null}
    </Modal>
  );
}

function PotDetail({
  pot,
  currency,
  locale,
  today,
  nextPayday,
  cadence,
  onClose,
  onAdd,
  onRemove,
  onEdit,
}: {
  pot: SavingsPot;
  currency: string;
  locale?: string;
  today: ISODate;
  nextPayday: ISODate | null;
  cadence: 'weekly' | 'fortnightly' | 'monthly';
  onClose: () => void;
  onAdd: () => void;
  onRemove: () => void;
  onEdit: () => void;
}) {
  const deleteSavingsEntry = useAppStore((state) => state.deleteSavingsEntry);
  const projection = projectPot(pot, nextPayday, cadence, today);
  const balance = potBalance(pot);
  const entries = [...pot.entries].sort((a, b) => b.date.localeCompare(a.date));
  const reached = projection.reached;

  return (
    <Modal
      open
      onClose={onClose}
      title={pot.name}
      description={`${formatMoney(balance, { currency, locale })} of ${formatMoney(pot.target, { currency, locale })}`}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={onEdit}>
            Edit pot
          </Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onRemove} disabled={balance <= 0}>
              <ArrowDownLeft size={14} /> Take out
            </Button>
            <Button variant="primary" onClick={onAdd}>
              <Plus size={14} /> Add money
            </Button>
          </div>
        </div>
      }
    >
      <div className="rounded-2xl border border-line bg-surface-2/50 p-4">
        <div className="flex items-center justify-between gap-3">
          <Badge tone={reached ? 'green' : 'accent'}>
            {reached ? 'Goal reached' : `${Math.round(potProgress(pot))}%`}
          </Badge>
          <span className="text-xs text-muted">
            {formatMoney(potRemaining(pot), { currency, locale })} to go
          </span>
        </div>
        <Progress
          value={potProgress(pot)}
          tone={reached ? 'green' : 'accent'}
          className="mt-3 h-2.5"
        />
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-surface px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-muted">Per payday</div>
            <div className="mt-0.5 font-semibold text-ink">
              {formatMoney(pot.contribution, { currency, locale })}
            </div>
          </div>
          <div className="rounded-xl bg-surface px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-muted">Paydays left</div>
            <div className="mt-0.5 font-semibold text-ink">
              {projection.paydays ?? '—'}
            </div>
          </div>
          <div className="rounded-xl bg-surface px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-muted">Estimated finish</div>
            <div className="mt-0.5 font-semibold text-ink">
              {projection.date ? formatShortDate(projection.date) : '—'}
            </div>
          </div>
        </div>
        {pot.targetDate ? (
          <p
            className={cn(
              'mt-3 text-[11px]',
              projection.onTrackForTargetDate ? 'text-emerald-500' : 'text-amber-500',
            )}
          >
            Target date {formatDate(pot.targetDate, 'd MMM yyyy')}
            {projection.requiredPerPayday !== null
              ? ` · ${formatMoney(projection.requiredPerPayday, { currency, locale })} per payday needed`
              : ''}
          </p>
        ) : null}
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">History</h3>
          <span className="text-[11px] text-muted">{entries.length} entries</span>
        </div>
        {entries.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface-2/40 px-3 py-4 text-sm text-muted">
            No money added yet. Use “Add money” to make the first deposit.
          </p>
        ) : (
          <div className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3 px-3 py-2.5">
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    entry.amount >= 0
                      ? 'bg-emerald-500/10 text-emerald-500'
                      : 'bg-amber-500/10 text-amber-500',
                  )}
                >
                  {entry.amount >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-ink">
                    {entry.note?.trim() || (entry.amount >= 0 ? 'Added to pot' : 'Taken out')}
                  </div>
                  <div className="text-[10px] text-muted">
                    {formatDate(entry.date, 'EEE d MMM yyyy')}
                  </div>
                </div>
                <div
                  className={cn(
                    'text-sm font-semibold',
                    entry.amount >= 0 ? 'text-emerald-500' : 'text-amber-500',
                  )}
                >
                  {entry.amount >= 0 ? '+' : '−'}
                  {formatMoney(Math.abs(entry.amount), { currency, locale })}
                </div>
                <button
                  type="button"
                  onClick={() => deleteSavingsEntry(pot.id, entry.id)}
                  aria-label="Remove this savings entry"
                  className="rounded-md p-1 text-muted transition hover:text-red-400"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function TransactionModal({
  pot,
  mode,
  currency,
  locale,
  suggested,
  today,
  onClose,
}: {
  pot: SavingsPot;
  mode: 'add' | 'remove';
  currency: string;
  locale?: string;
  suggested: number;
  today: ISODate;
  onClose: () => void;
}) {
  const addSavingsEntry = useAppStore((state) => state.addSavingsEntry);
  const pushToast = useAppStore((state) => state.pushToast);
  const balance = potBalance(pot);
  const [amount, setAmount] = useState(() =>
    mode === 'add' && suggested > 0 ? String(Math.round(suggested)) : '',
  );
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const value = roundMoney(Math.abs(Number(amount)));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter an amount above zero.');
      return;
    }
    if (mode === 'remove' && value > balance) {
      setError(`You only have ${formatMoney(balance, { currency, locale })} in this pot.`);
      return;
    }
    addSavingsEntry(pot.id, {
      id: createId('save'),
      amount: mode === 'add' ? value : -value,
      date: date || today,
      note: note.trim() || undefined,
    });
    pushToast({
      message:
        mode === 'add'
          ? `Added ${formatMoney(value, { currency, locale })} to ${pot.name}.`
          : `Took ${formatMoney(value, { currency, locale })} out of ${pot.name}.`,
    });
    onClose();
  };

  const quick = [10, 20, 25, 50, 100];

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'add' ? `Add money to ${pot.name}` : `Take money out of ${pot.name}`}
      description={`Balance ${formatMoney(balance, { currency, locale })} of ${formatMoney(pot.target, { currency, locale })}.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={mode === 'add' ? 'primary' : 'secondary'} onClick={submit}>
            {mode === 'add' ? 'Add money' : 'Take out'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Amount (${currency})`} className="sm:col-span-2">
          <input
            type="number"
            min={0}
            step={5}
            className="input text-lg font-semibold"
            placeholder="0"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(null);
            }}
            autoFocus
          />
        </Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {quick.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setAmount(String(value));
                setError(null);
              }}
              className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-muted transition hover:text-ink"
            >
              {formatMoney(value, { currency, locale })}
            </button>
          ))}
          {mode === 'add' && suggested > 0 ? (
            <button
              type="button"
              onClick={() => setAmount(String(suggested))}
              className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent"
            >
              <Wallet size={12} /> Suggested {formatMoney(suggested, { currency, locale })}
            </button>
          ) : null}
          {mode === 'remove' && balance > 0 ? (
            <button
              type="button"
              onClick={() => setAmount(String(balance))}
              className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-muted transition hover:text-ink"
            >
              All {formatMoney(balance, { currency, locale })}
            </button>
          ) : null}
        </div>
        <Field label="Date">
          <input
            type="date"
            className="input"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Note (optional)">
          <input
            className="input"
            placeholder={mode === 'add' ? 'e.g. Friday payday' : 'e.g. car repair'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>
      {error ? <p className="mt-3 text-xs text-red-400">{error}</p> : null}
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-[11px] text-muted">
        <CalendarClock size={13} />
        {mode === 'add'
          ? `After this, you would have ${formatMoney(balance + Math.abs(Number(amount) || 0), { currency, locale })} saved.`
          : `After this, you would have ${formatMoney(Math.max(0, balance - Math.abs(Number(amount) || 0)), { currency, locale })} saved.`}
      </div>
    </Modal>
  );
}
