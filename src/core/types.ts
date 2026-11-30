/**
 * Core domain types for Payday. This module is intentionally free of React,
 * DOM and persistence concerns so the same pay engine runs in the web build,
 * Electron and Capacitor.
 */

export type ISODate = string; // yyyy-MM-dd
export type ISOTime = string; // HH:mm (24h)
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
export type PayCadence = 'weekly' | 'fortnightly' | 'monthly';
export type ThemeMode = 'dark' | 'light';
export type OvertimeCombine = 'highest' | 'additive';
/** How take-home pay is estimated. */
export type TaxMode = 'flat' | 'uk';
/** Scottish income tax bands differ from England, Wales and Northern Ireland. */
export type TaxRegion = 'ruk' | 'scotland';

export interface OvertimeRule {
  enabled: boolean;
  /** Paid hours per local day before overtime starts. `null` disables the daily rule. */
  dailyThresholdHours: number | null;
  /** Paid ordinary hours per week before overtime starts. `null` disables the weekly rule. */
  weeklyThresholdHours: number | null;
  multiplier: number;
  /** How overtime combines with penalty rates when both apply. */
  combine: OvertimeCombine;
}

export interface PenaltyRules {
  /** Multiplier for weekend days (1 = no penalty). */
  weekend: number;
  /** Multiplier for dates in the holiday calendar. */
  publicHoliday: number;
  /** Multiplier for night hours (1 = no penalty). */
  night: number;
  nightStart: ISOTime;
  nightEnd: ISOTime;
  /** Local weekdays treated as weekend. Defaults to Saturday + Sunday. */
  weekendDays: number[];
}

export interface PayPeriodConfig {
  cadence: PayCadence;
  /**
   * Start date of a known pay period. Weekly/fortnightly periods are aligned
   * to `weekStartsOn`; monthly periods repeat from this day of the month.
   */
  anchorDate: ISODate;
  /** Weekday used for weekly/fortnightly periods and weekly overtime. */
  weekStartsOn: WeekStart;
  /** Days between the end of the work period and payday. */
  payLagDays: number;
}

export interface Job {
  id: string;
  name: string;
  hourlyRate: number;
  /** Optional per-job currency override. Defaults to the app currency. */
  currency?: string;
  color?: string;
  overtime: OvertimeRule;
  penalties: PenaltyRules;
  payPeriod: PayPeriodConfig;
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Shift {
  id: string;
  jobId: string;
  /** Local calendar date on which the shift starts. */
  date: ISODate;
  startTime: ISOTime;
  endTime: ISOTime;
  breakMinutes: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Holiday {
  id: string;
  date: ISODate;
  name: string;
  updatedAt?: string;
}

export interface NotificationSettings {
  shiftReminderEnabled: boolean;
  /** Local time of day, e.g. "21:00". */
  shiftReminderTime: ISOTime;
  /** Message title. Supports {date}, {when} and {days}. */
  shiftReminderTitle: string;
  /** Message body. Supports {date}, {when} and {days}. */
  shiftReminderBody: string;
  paydayReminderEnabled: boolean;
  /** Local time of day the payday nudge arrives. */
  paydayReminderTime: ISOTime;
  /** Days before payday to send a reminder. 0 means on payday itself. */
  paydayReminderOffsets: number[];
  /** Message title. Supports {when}, {days}, {payday}, {date}, {earned}, {period}. */
  paydayReminderTitle: string;
  /** Message body. Supports {when}, {days}, {payday}, {date}, {earned}, {period}. */
  paydayReminderBody: string;
  /** @deprecated migrated into paydayReminderOffsets. */
  paydayReminderDaysBefore?: number;
}

export interface SavingsEntry {
  id: string;
  /** Positive for money added, negative for money taken out. */
  amount: number;
  date: ISODate;
  note?: string;
  createdAt?: string;
}

/**
 * A savings pot. The balance is always derived from `entries`, so deposits and
 * withdrawals stay auditable and the total can never drift out of sync.
 */
export interface SavingsPot {
  id: string;
  name: string;
  /** The amount being saved towards. */
  target: number;
  /** Planned amount set aside each payday, used for the goal projection. */
  contribution: number;
  color?: string;
  /** Optional goal date, e.g. a holiday. */
  targetDate?: ISODate;
  entries: SavingsEntry[];
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface EarningsGoal {
  enabled: boolean;
  amount: number;
}

export interface Settings {
  currency: string;
  /** Flat total deduction percentage. Only used when `taxMode` is `flat`. */
  taxPercent: number;
  taxMode?: TaxMode;
  taxRegion?: TaxRegion;
  /** Job that carries the personal allowance. */
  mainJobId?: string;
  theme: ThemeMode;
  timeZone: string;
  locale?: string;
  notifications: NotificationSettings;
  earningsGoal: EarningsGoal;
  /** Percentage of take-home pay suggested for savings each period. */
  savingsRate: number;
  updatedAt?: string;
}

export interface PayPeriod {
  start: ISODate;
  end: ISODate;
  /** Work-period earnings are attributed to this date. */
  payday: ISODate;
  cadence: PayCadence;
  index?: number;
}

export type PayTag = 'ordinary' | 'overtime' | 'weekend' | 'holiday' | 'night';

export interface PaySegment {
  date: ISODate;
  /** Epoch milliseconds, local-zone aware. */
  startMs: number;
  endMs: number;
  hours: number;
  multiplier: number;
  tags: PayTag[];
  isOvertime: boolean;
}

export interface PayLine {
  date: ISODate;
  hours: number;
  multiplier: number;
  tags: PayTag[];
  amount: number;
}

export interface DayTotal {
  date: ISODate;
  hours: number;
  overtimeHours: number;
  earnings: number;
}

export interface WeekTotal {
  weekStart: ISODate;
  hours: number;
  earnings: number;
}

export interface ShiftPay {
  shiftId: string;
  jobId: string;
  /** Paid hours after unpaid breaks. */
  hours: number;
  /** Hours on the clock before breaks. */
  grossHours: number;
  breakHours: number;
  earnings: number;
  overtimeHours: number;
  segments: PaySegment[];
  lines: PayLine[];
  byDay: DayTotal[];
}

export interface EarningsResult {
  jobId: string;
  hours: number;
  overtimeHours: number;
  gross: number;
  shifts: ShiftPay[];
  lines: PayLine[];
  byDay: DayTotal[];
  byWeek: WeekTotal[];
}

export interface PaymentRecord {
  /** Stable key: jobId + period start. */
  id: string;
  jobId: string;
  periodStart: ISODate;
  periodEnd: ISODate;
  payday: ISODate;
  actualAmount: number;
  /** Optional payslip gross, used by the payslip explainer. */
  actualGross?: number;
  /** Optional PAYE from the payslip. */
  actualTax?: number;
  /** Optional employee National Insurance from the payslip. */
  actualNi?: number;
  notes?: string;
  updatedAt: string;
}

export interface ShiftTemplate {
  id: string;
  name: string;
  jobId: string;
  startTime: ISOTime;
  endTime: ISOTime;
  breakMinutes: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}
