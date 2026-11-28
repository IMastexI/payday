import { useEffect, useState } from 'react';
import { periodKey } from '../core';
import type { Job, PayPeriod, PaymentRecord } from '../core';
import { formatMoney } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { Button, Field, Modal } from './ui';

export interface ActualPayTarget {
  job: Job;
  period: PayPeriod;
  gross: number;
  net: number;
  payment?: PaymentRecord;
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
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!target) return;
    setAmount(target.payment ? String(target.payment.actualAmount) : '');
    setNotes(target.payment?.notes ?? '');
  }, [target]);

  if (!target) return null;

  const actual = Number(amount);
  const difference = amount.trim() === '' || !Number.isFinite(actual) ? null : actual - target.net;
  const currency = target.job.currency ?? settings.currency;

  const handleSave = () => {
    if (!Number.isFinite(actual) || actual < 0) return;
    savePayment({
      id: periodKey(target.job.id, target.period.start),
      jobId: target.job.id,
      periodStart: target.period.start,
      periodEnd: target.period.end,
      payday: target.period.payday,
      actualAmount: actual,
      notes: notes.trim(),
      updatedAt: new Date().toISOString(),
    });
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
            <Button variant="primary" onClick={handleSave} disabled={amount.trim() === '' || !Number.isFinite(actual)}>
              Save actual pay
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface-2/60 p-4">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted">Calculated gross</div>
            <div className="mt-1 text-lg font-semibold text-ink">
              {formatMoney(target.gross, { currency, locale: settings.locale })}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted">Calculated net</div>
            <div className="mt-1 text-lg font-semibold text-ink">
              {formatMoney(target.net, { currency, locale: settings.locale })}
            </div>
          </div>
        </div>
        <Field
          label={`Actual amount received (${currency})`}
          hint="Use take-home pay to compare like-for-like with calculated net."
        >
          <input
            type="number"
            min={0}
            step={0.01}
            inputMode="decimal"
            className="input text-lg font-semibold"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            autoFocus
          />
        </Field>
        {difference !== null ? (
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
            <span className="text-muted">Difference vs calculated net</span>
            <span
              className={
                Math.abs(difference) < 0.01
                  ? 'font-semibold text-emerald-500'
                  : difference > 0
                    ? 'font-semibold text-emerald-500'
                    : 'font-semibold text-red-400'
              }
            >
              {difference > 0 ? '+' : ''}
              {formatMoney(difference, { currency, locale: settings.locale })}
            </span>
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
            ? 'Calculated net uses cumulative PAYE plus employee National Insurance from Settings. Actual pay is stored per pay period and syncs with your account.'
            : `Tax is applied at ${settings.taxPercent}% in Settings. Actual pay is stored per pay period and syncs with your account.`}
        </p>
      </div>
    </Modal>
  );
}
