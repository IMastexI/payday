import type { Job, PaymentRecord, Settings, Shift } from '../core';
import type { PayData } from './calc';

function escapeCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(escapeCell).join(',')).join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function shiftsCsv(
  shifts: Shift[],
  jobs: Job[],
  payData: PayData,
  _settings?: Settings,
): string {
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const rows: unknown[][] = [
    [
      'Date',
      'Job',
      'Start',
      'End',
      'Break minutes',
      'Paid hours',
      'Hourly rate',
      'Gross pay',
      'Rates applied',
      'Notes',
    ],
  ];
  const sorted = [...shifts].sort((a, b) =>
    `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`),
  );
  for (const shift of sorted) {
    const job = jobById.get(shift.jobId);
    const pay = payData.shiftPays.get(shift.id);
    const tags = [...new Set(pay?.lines.flatMap((line) => line.tags) ?? [])]
      .filter((tag) => tag !== 'ordinary')
      .join(' + ');
    rows.push([
      shift.date,
      job?.name ?? shift.jobId,
      shift.startTime,
      shift.endTime,
      shift.breakMinutes,
      (pay?.hours ?? 0).toFixed(2),
      (job?.hourlyRate ?? 0).toFixed(2),
      (pay?.earnings ?? 0).toFixed(2),
      tags,
      shift.notes ?? '',
    ]);
  }
  return `\ufeff${toCsv(rows)}`;
}

export function paymentsCsv(
  payments: PaymentRecord[],
  jobs: Job[],
  calculated: Map<string, { gross: number; net: number }>,
): string {
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const rows: unknown[][] = [
    [
      'Payday',
      'Job',
      'Period start',
      'Period end',
      'Calculated gross',
      'Calculated net',
      'Actual gross',
      'Actual PAYE',
      'Actual NI',
      'Actual net',
      'Difference',
      'Notes',
    ],
  ];
  for (const payment of [...payments].sort((a, b) => b.payday.localeCompare(a.payday))) {
    const calc = calculated.get(payment.id);
    const difference = calc ? payment.actualAmount - calc.net : null;
    rows.push([
      payment.payday,
      jobById.get(payment.jobId)?.name ?? payment.jobId,
      payment.periodStart,
      payment.periodEnd,
      calc ? calc.gross.toFixed(2) : '',
      calc ? calc.net.toFixed(2) : '',
      payment.actualGross === undefined ? '' : payment.actualGross.toFixed(2),
      payment.actualTax === undefined ? '' : payment.actualTax.toFixed(2),
      payment.actualNi === undefined ? '' : payment.actualNi.toFixed(2),
      payment.actualAmount.toFixed(2),
      difference === null ? '' : difference.toFixed(2),
      payment.notes ?? '',
    ]);
  }
  return `\ufeff${toCsv(rows)}`;
}

export function saveShiftCsv(
  shifts: Shift[],
  jobs: Job[],
  payData: PayData,
  settings: Settings,
): void {
  downloadTextFile(
    `payday-shifts-${new Date().toISOString().slice(0, 10)}.csv`,
    shiftsCsv(shifts, jobs, payData, settings),
    'text/csv;charset=utf-8',
  );
}
