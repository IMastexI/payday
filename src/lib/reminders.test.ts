import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATIONS } from '../core';
import type { NotificationSettings } from '../core';
import {
  planPaydayReminders,
  planReminders,
  planShiftReminders,
  previewPaydayReminder,
  renderTemplate,
  reminderContext,
  stableNotificationId,
} from './reminders';

const settings = (patch: Partial<NotificationSettings> = {}): NotificationSettings => ({
  ...DEFAULT_NOTIFICATIONS,
  paydayReminderOffsets: [1],
  ...patch,
});

const context = reminderContext({
  today: '2026-01-05',
  nextPayday: '2026-01-10',
  nextPaydayDays: 5,
  earned: 420.5,
  currency: 'GBP',
  locale: 'en-GB',
  period: { start: '2026-01-05', end: '2026-01-11' },
});

describe('reminder planning', () => {
  it('renders all supported placeholders', () => {
    expect(
      renderTemplate('Payday {when}: {payday} ({date}) — {earned} for {period} in {days}d', context, 2),
    ).toBe('Payday in 2 days: 10 Jan (Saturday 10 January) — £420.50 for 5 Jan – 11 Jan in 2d');
  });

  it('sends a shift reminder at the chosen time, starting tomorrow if today has passed', () => {
    const now = new Date(2026, 0, 5, 22, 0, 0);
    const planned = planShiftReminders(
      now,
      settings({ shiftReminderTime: '21:00', shiftReminderTitle: 'Shifts?', shiftReminderBody: 'Log them.' }),
      context,
      2,
    );
    expect(planned).toHaveLength(1);
    expect(planned[0].key).toBe('shift:2026-01-06');
    expect(planned[0].at.getDate()).toBe(6);
    expect(planned[0].title).toBe('Shifts?');
  });

  it('schedules one nudge per payday offset and skips ones already past', () => {
    const now = new Date(2026, 0, 8, 12, 0, 0);
    const planned = planPaydayReminders(
      now,
      settings({ paydayReminderOffsets: [3, 1, 0], paydayReminderTime: '09:00' }),
      context,
    );
    expect(planned.map((item) => item.key)).toEqual(['payday:2026-01-10:1', 'payday:2026-01-10:0']);
    expect(planned[0].title).toBe('Payday tomorrow');
    expect(planned[1].title).toBe('Payday today');
  });

  it('renders a preview using the first offset', () => {
    const preview = previewPaydayReminder(
      settings({ paydayReminderOffsets: [3] }),
      context,
    );
    expect(preview.title).toBe('Payday in 3 days');
    expect(preview.body).toContain('£420.50');
  });

  it('combines and sorts reminders chronologically', () => {
    const now = new Date(2026, 0, 5, 8, 0, 0);
    const planned = planReminders(
      now,
      settings({ shiftReminderTime: '21:00', paydayReminderOffsets: [1, 0] }),
      context,
      { shiftDays: 2 },
    );
    expect(planned.length).toBe(4);
    expect(planned[0].kind).toBe('shift');
    expect(planned[planned.length - 1].kind).toBe('payday');
  });

  it('produces stable ids in the reserved native range', () => {
    const first = stableNotificationId('payday:2026-01-10:1');
    const second = stableNotificationId('payday:2026-01-10:1');
    expect(first).toBe(second);
    expect(first).toBeGreaterThanOrEqual(5000);
    expect(first).toBeLessThan(905_001);
  });
});
