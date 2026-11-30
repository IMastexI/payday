import { useEffect, useState } from 'react';
import { periodKey, roundMoney } from '../core';
import type { Job, PayPeriod, PaymentRecord } from '../core';
import { formatMoney } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { Button, Field, Modal } from './ui';

export interface ActualPayTarget {
  job: Job;
  period: PayPeriod;
  gross: number;
  tax: number;
  nationalInsurance: number;
  net: number;
  payment?: PaymentRecord;
}

function parseOptional(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function invalidOptional(value: string): boolean {
  if (value.trim() === '') return false;
  const parsed = Number(value);
  return !Number.isFinite(parsed) || parsed < 0;
}

export function ActualPayModal({
  target,
  onClose,
}: {
  target: ActualPayTarget | null;
  onClose: () => void;
}) {
  const savePayment = useAppStore((state) => state.savePayment);
  const deletePayment = useAppStore((state) => state.deletePayment);
  const settings = useAppStore((state) => state.settings);
  const pushToast = useAppStore((state) => state.pushToast);
  const [net, setNet] = useState('');
  const [gross, setGross] = useState('');
  const [tax, setTax] = useState('');
  const [ni, setNi] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!target) return;
    setNet(target.payment ? String(target.payment.actualAmount) : '');
    setGross(
      target.payment?.actualGross === undefined ? '' : String(target.payment.actualGross),
    );
    setTax(target.payment?.actualTax === undefined ? '' : String(target.payment.actualTax));
    setNi(target.payment?.actualNi === undefined ? '' : String(target.payment.actualNi));
    setNotes(target.payment?.notes ?? '');
  }, [target]);

  if (!target) return null;

  const netValue = parseOptional(net);
  const grossValue = parseOptional(gross);
  const taxValue = parseOptional(tax);
  const niValue = parseOptional(ni);
  const netValid = net.trim() !== '' && netValue !== null && netValue >= 0;
  const optionalValid = !invalidOptional(gross) && !invalidOptional(tax) && !invalidOptional(ni);
  const canSave = netValid && optionalValid;

  const difference = netValid ? roundMoney((netValue ?? 0) - target.net) : null;
  const grossDifference =
    grossValue !== null && grossValue >= 0 ? roundMoney(grossValue - target.gross) : null;
  const partsTotal =
    grossValue !== null && taxValue !== null && niValue !== null
      ? roundMoney(grossValue - taxValue - niValue)
      : null;
  const partsMismatch =
    partsTotal !== null && netValid ? Math.abs(partsTotal - (netValue ?? 0)) > 0.02 : false;

  const currency = target.job.currency ?? settings.currency;

  const handleSave = () => {
    if (!canSave || netValue === null) return;
    const record: PaymentRecord = {
      id: periodKey(target.job.id, target.period.start),
      jobId: target.job.id,
      periodStart: target.period.start,
      periodEnd: target.period.end,
      payday: target.period.payday,
      actualAmount: roundMoney(netValue),
      notes: notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    if (grossValue !== null) record.actualGross = roundMoney(grossValue);
    if (taxValue !== null) record.actualTax = roundMoney(taxValue);
    if (niValue !== null) record.actualNi = roundMoney(niValue);
    savePayment(record);
    pushToast({ message: 'Actual pay saved.' });
    onClose();
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Record actual pay"
      description={`${target.job.name} · period ${target.period.start} to ${target.period.end}`}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            {target.payment ? (
              <Button
                variant="danger"
                onClick={() => {
                  deletePayment(target.payment!.id);
                  pushToast({ message: 'Actual pay removed.' });
                  onClose();
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={!canSave}>
              Save actual pay
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface-2/60 p-4 sm:grid-cols-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted">Calc. gross</div>
            <div className="mt-1 text-sm font-semibold text-ink">
              {formatMoney(target.gross, { currency, locale: settings.locale })}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted">Calc. PAYE</div>
            <div className="mt-1 text-sm font-semibold text-ink">
              {formatMoney(target.tax, { currency, locale: settings.locale })}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted">Calc. NI</div>
            <div className="mt-1 text-sm font-semibold text-ink">
              {formatMoney(target.nationalInsurance, { currency, locale: settings.locale })}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted">Calc. net</div>
            <div className="mt-1 text-sm font-semibold text-ink">
              {formatMoney(target.net, { currency, locale: settings.locale })}
            </div>
          </div>
        </div>

        <Field
          label={`Actual net received (${currency})`}
          hint="Take-home pay. Add gross, PAYE and NI below to compare line by line."
        >
          <input
            type="number"
            min={0}
            step={0.01}
            inputMode="decimal"
            className="input text-lg font-semibold"
            placeholder="0.00"
            value={net}
            onChange={(event) => setNet(event.target.value)}
            autoFocus
          />
        </Field>

        <div className="rounded-2xl border border-line bg-surface-2/40 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Payslip details (optional)
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Enter what the payslip says. Payday will show which line explains any
            difference.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={`Gross (${currency})`}>
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                className="input"
                placeholder="0.00"
                value={gross}
                onChange={(event) => setGross(event.target.value)}
              />
            </Field>
            <Field label={`PAYE (${currency})`}>
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                className="input"
                placeholder="0.00"
                value={tax}
                onChange={(event) => setTax(event.target.value)}
              />
            </Field>
            <Field label={`NI (${currency})`}>
              <input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                className="input"
                placeholder="0.00"
                value={ni}
                onChange={(event) => setNi(event.target.value)}
              />
            </Field>
          </div>
          {!optionalValid ? (
            <p className="mt-2 text-[11px] text-red-400">
              Optional amounts must be zero or more.
            </p>
          ) : null}
          {partsTotal !== null && netValid ? (
            <div
              className={
                partsMismatch
                  ? 'mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-500'
                  : 'mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-500'
              }
            >
              {partsMismatch
                ? `Gross − PAYE − NI = ${formatMoney(partsTotal, { currency, locale: settings.locale })}, which differs from net by ${formatMoney(Math.abs(partsTotal - (netValue ?? 0)), { currency, locale: settings.locale })}. Check the payslip lines.`
                : 'Gross − PAYE − NI matches the net pay entered.'}
            </div>
          ) : null}
        </div>

        {difference !== null ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
              <span className="text-muted">Difference vs calculated net</span>
              <span
                className={
                  Math.abs(difference) < 0.01
                    ? 'font-semibold text-emerald-500'
                    : difference > 0
                      ? 'font-semibold text-emerald-500'
                      : 'font-semibold text-amber-500'
                }
              >
                {difference > 0 ? '+' : ''}
                {formatMoney(difference, { currency, locale: settings.locale })}
              </span>
            </div>
            {grossDifference !== null ? (
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
                <span className="text-muted">Difference vs calculated gross</span>
                <span
                  className={
                    Math.abs(grossDifference) < 0.01
                      ? 'font-semibold text-emerald-500'
                      : grossDifference > 0
                        ? 'font-semibold text-emerald-500'
                        : 'font-semibold text-amber-500'
                  }
                >
                  {grossDifference > 0 ? '+' : ''}
                  {formatMoney(grossDifference, { currency, locale: settings.locale })}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        <Field label="Notes (optional)">
          <input
            className="input"
            placeholder="e.g. payslip reference"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
        <p className="text-[11px] leading-relaxed text-muted">
          {(settings.taxMode ?? 'uk') === 'uk'
            ? 'Calculated net uses cumulative PAYE plus employee National Insurance from Settings. Stored per pay period and synced with your account.'
            : `Tax is applied at ${settings.taxPercent}% in Settings. Stored per pay period and synced with your account.`}
        </p>
      </div>
    </Modal>
  );
}
