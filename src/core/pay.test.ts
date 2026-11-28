import { describe, expect, it } from 'vitest';
import {
  calculateEarnings,
  calculateShiftPay,
  goalProgress,
  netAfterTax,
  validateShift,
} from './pay';
import { LONDON, NEW_YORK, holiday, makeJob, makeShift } from './fixtures';

const close = (actual: number, expected: number) => expect(actual).toBeCloseTo(expected, 6);

describe('hours and overnight shifts', () => {
  it('calculates a simple day shift with an unpaid break', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-04', '09:00', '17:00', 30),
      makeJob(),
      LONDON,
    );
    close(pay.hours, 7.5);
    close(pay.grossHours, 8);
    close(pay.breakHours, 0.5);
    close(pay.earnings, 150);
    expect(pay.byDay).toHaveLength(1);
  });

  it('splits an overnight shift across the two local days', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-01', '22:00', '06:00'),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      LONDON,
    );
    close(pay.hours, 8);
    expect(pay.byDay.map((d) => d.date)).toEqual(['2026-05-01', '2026-05-02']);
    close(pay.byDay[0].hours, 2);
    close(pay.byDay[1].hours, 6);
  });

  it('allocates an unpaid break proportionally across the overnight split', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-01', '22:00', '06:00', 30),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      LONDON,
    );
    close(pay.hours, 7.5);
    close(pay.byDay[0].hours, 1.875);
    close(pay.byDay[1].hours, 5.625);
  });

  it('handles a shift just after midnight', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-01', '23:30', '00:15'),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      LONDON,
    );
    close(pay.hours, 0.75);
    close(pay.byDay[0].hours, 0.5);
    close(pay.byDay[1].hours, 0.25);
  });
});

describe('DST handling', () => {
  it('pays 7 real hours for a spring-forward overnight shift', () => {
    const pay = calculateShiftPay(
      makeShift('2026-03-07', '22:00', '06:00'),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      NEW_YORK,
    );
    close(pay.hours, 7);
    close(pay.byDay[0].hours, 2);
    close(pay.byDay[1].hours, 5);
  });

  it('pays 9 real hours for a fall-back overnight shift', () => {
    const pay = calculateShiftPay(
      makeShift('2026-10-31', '22:00', '06:00'),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      NEW_YORK,
    );
    close(pay.hours, 9);
    close(pay.byDay[0].hours, 2);
    close(pay.byDay[1].hours, 7);
  });

  it('pays real elapsed time for a shift inside the spring-forward gap', () => {
    const pay = calculateShiftPay(
      makeShift('2026-03-08', '01:00', '04:00'),
      makeJob({ penalties: { ...makeJob().penalties, night: 1 } }),
      NEW_YORK,
    );
    close(pay.hours, 2);
  });

  it('keeps overnight hours in the correct pay period across DST', () => {
    const job = makeJob({
      penalties: { ...makeJob().penalties, night: 1 },
      payPeriod: {
        ...makeJob().payPeriod,
        anchorDate: '2026-03-02',
        weekStartsOn: 1,
      },
    });
    // Sunday 29 March 2026 is the UK spring-forward date and the last day of
    // the pay period starting Monday 23 March.
    const shift = makeShift('2026-03-28', '22:00', '06:00');
    const pay = calculateEarnings([shift], job, LONDON);
    close(pay.hours, 7);
    close(pay.byDay[0].hours, 2);
    close(pay.byDay[1].hours, 5);
  });
});

describe('penalty rates', () => {
  it('applies the highest applicable penalty across weekend and night', () => {
    const job = makeJob({
      penalties: {
        ...makeJob().penalties,
        weekend: 1.5,
        night: 1.25,
        publicHoliday: 2.5,
        weekendDays: [0, 6],
      },
    });
    const pay = calculateShiftPay(
      makeShift('2026-05-01', '22:00', '06:00'),
      job,
      LONDON,
    );
    close(pay.hours, 8);
    close(pay.earnings, 230);
    const friday = pay.lines.find((line) => line.date === '2026-05-01');
    const saturday = pay.lines.find((line) => line.date === '2026-05-02');
    expect(friday?.multiplier).toBe(1.25);
    expect(friday?.tags).toContain('night');
    expect(saturday?.multiplier).toBe(1.5);
    expect(saturday?.tags).toEqual(expect.arrayContaining(['weekend', 'night']));
  });

  it('pays a public holiday at the holiday rate', () => {
    const job = makeJob({
      penalties: { ...makeJob().penalties, publicHoliday: 2.5 },
    });
    const pay = calculateShiftPay(
      makeShift('2026-05-04', '09:00', '17:00', 30),
      job,
      { ...LONDON, holidays: [holiday('2026-05-04', 'Early May')] },
    );
    close(pay.earnings, 375);
    expect(pay.lines[0].multiplier).toBe(2.5);
    expect(pay.lines[0].tags).toContain('holiday');
  });

  it('uses the highest rate when a holiday falls on a weekend', () => {
    const job = makeJob({
      penalties: {
        ...makeJob().penalties,
        weekend: 1.5,
        publicHoliday: 2.5,
      },
    });
    const pay = calculateShiftPay(
      makeShift('2026-05-02', '09:00', '17:00'),
      job,
      { ...LONDON, holidayDates: ['2026-05-02'] },
    );
    close(pay.earnings, 400);
    expect(pay.lines[0].multiplier).toBe(2.5);
    expect(pay.lines[0].tags).toEqual(expect.arrayContaining(['weekend', 'holiday']));
  });

  it('supports custom weekend days', () => {
    const job = makeJob({
      penalties: { ...makeJob().penalties, weekend: 2, weekendDays: [5, 6] },
    });
    const pay = calculateShiftPay(
      makeShift('2026-05-01', '09:00', '17:00'),
      job,
      LONDON,
    );
    expect(pay.lines[0].multiplier).toBe(2);
  });
});

describe('overtime', () => {
  const overtimeJob = makeJob({
    overtime: {
      enabled: true,
      dailyThresholdHours: 8,
      weeklyThresholdHours: null,
      multiplier: 1.5,
      combine: 'highest',
    },
    penalties: { ...makeJob().penalties, night: 1, weekend: 1 },
  });

  it('applies daily overtime only to hours over the threshold', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-04', '08:00', '18:00'),
      overtimeJob,
      LONDON,
    );
    close(pay.hours, 10);
    close(pay.overtimeHours, 2);
    close(pay.earnings, 220);
    expect(pay.lines.map((line) => line.multiplier).sort()).toEqual([1, 1.5]);
  });

  it('does not apply daily overtime to a shift under the threshold', () => {
    const pay = calculateShiftPay(
      makeShift('2026-05-04', '09:00', '17:00', 30),
      overtimeJob,
      LONDON,
    );
    close(pay.overtimeHours, 0);
    close(pay.earnings, 150);
  });

  it('applies weekly overtime after daily overtime', () => {
    const job = makeJob({
      overtime: {
        enabled: true,
        dailyThresholdHours: 8,
        weeklyThresholdHours: 38,
        multiplier: 1.5,
        combine: 'highest',
      },
      penalties: { ...makeJob().penalties, night: 1, weekend: 1 },
    });
    const shifts = [
      makeShift('2026-05-04', '09:00', '17:00'),
      makeShift('2026-05-05', '09:00', '17:00'),
      makeShift('2026-05-06', '09:00', '17:00'),
      makeShift('2026-05-07', '09:00', '17:00'),
      makeShift('2026-05-08', '09:00', '17:00'),
      makeShift('2026-05-09', '09:00', '13:00'),
    ];
    const pay = calculateEarnings(shifts, job, LONDON);
    close(pay.hours, 44);
    close(pay.overtimeHours, 6);
    close(pay.gross, 940);
    // Saturday's 4h plus the last 2h of Friday are overtime.
    const otByDay = new Map<string, number>();
    for (const line of pay.lines.filter((l) => l.tags.includes('overtime'))) {
      otByDay.set(line.date, (otByDay.get(line.date) ?? 0) + line.hours);
    }
    close(otByDay.get('2026-05-08') ?? 0, 2);
    close(otByDay.get('2026-05-09') ?? 0, 4);
  });

  it('does not count daily overtime twice in the weekly threshold', () => {
    const job = makeJob({
      overtime: {
        enabled: true,
        dailyThresholdHours: 8,
        weeklyThresholdHours: 38,
        multiplier: 1.5,
        combine: 'highest',
      },
      penalties: { ...makeJob().penalties, night: 1, weekend: 1 },
    });
    const shifts = [
      makeShift('2026-05-04', '08:00', '20:00'), // 12h => 4h daily OT
      makeShift('2026-05-05', '09:00', '17:00'),
      makeShift('2026-05-06', '09:00', '17:00'),
      makeShift('2026-05-07', '09:00', '17:00'),
      makeShift('2026-05-08', '09:00', '17:00'),
      makeShift('2026-05-09', '09:00', '13:00'),
    ];
    const pay = calculateEarnings(shifts, job, LONDON);
    close(pay.hours, 48);
    // 4 daily OT + 6 weekly OT (44 ordinary hours - 38)
    close(pay.overtimeHours, 10);
    close(pay.gross, 38 * 20 + 10 * 30);
  });

  it('keeps overtime disabled by default', () => {
    const job = makeJob();
    expect(job.overtime.enabled).toBe(false);
    const pay = calculateShiftPay(
      makeShift('2026-05-04', '08:00', '20:00'),
      job,
      LONDON,
    );
    close(pay.overtimeHours, 0);
    close(pay.earnings, 240);
  });
});

describe('tax, goals and validation', () => {
  it('calculates net pay', () => {
    close(netAfterTax(1000, 20), 800);
    close(netAfterTax(1000, 0), 1000);
    close(netAfterTax(1000, 150), 0);
  });

  it('calculates earnings goal progress', () => {
    expect(goalProgress(250, { enabled: true, amount: 1000 })).toEqual({
      percent: 25,
      remaining: 750,
      reached: false,
    });
    expect(goalProgress(1200, { enabled: true, amount: 1000 }).reached).toBe(true);
    expect(goalProgress(1200, { enabled: false, amount: 1000 }).percent).toBe(0);
  });

  it('rejects equal start and end times', () => {
    const errors = validateShift(
      makeShift('2026-05-04', '09:00', '09:00'),
      makeJob(),
      LONDON,
    );
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a break longer than the shift', () => {
    const errors = validateShift(
      makeShift('2026-05-04', '09:00', '10:00', 90),
      makeJob(),
      LONDON,
    );
    expect(errors.some((error) => error.includes('Break'))).toBe(true);
  });
});
