/**
 * @fileoverview Unit tests for shift time and worker hours utilities, ensuring correct calculations and formatting.
 * @module tests/unit/shiftTimeAndHours.test.js
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildShiftTimes,
  shiftTimesFromDates,
  formatShiftRange,
  withCurrentValue,
} from '../../src/utils/shiftTime';
import {
  getProjectedHours,
  getHoursStatus,
  getWeekRange,
} from '../../src/utils/workerHours';

describe('shiftTime utilities', () => {
  it('returns null when required shift time inputs are missing', () => {
    expect(buildShiftTimes({ date: '', startHour: '8', startMinute: '0', startPeriod: 'AM', durationHours: '8', durationMinutes: '0' })).toBeNull();
    expect(buildShiftTimes({ date: '2026-12-10', startHour: '', startMinute: '0', startPeriod: 'AM', durationHours: '8', durationMinutes: '0' })).toBeNull();
    expect(buildShiftTimes({ date: '2026-12-10', startHour: '8', startMinute: '0', startPeriod: 'AM', durationHours: '', durationMinutes: '0' })).toBeNull();
  });

  it('converts 12-hour AM/PM selections into accurate start/end Date objects', () => {
    const morning = buildShiftTimes({
      date: '2026-12-10',
      startHour: '12',
      startMinute: '30',
      startPeriod: 'AM',
      durationHours: '8',
      durationMinutes: '15',
    });
    expect(morning.startsAt.getHours()).toBe(0);
    expect(morning.startsAt.getMinutes()).toBe(30);
    expect(morning.endsAt.getTime() - morning.startsAt.getTime()).toBe((8 * 60 + 15) * 60 * 1000);

    const afternoon = buildShiftTimes({
      date: '2026-12-10',
      startHour: '1',
      startMinute: '0',
      startPeriod: 'PM',
      durationHours: '4',
      durationMinutes: '0',
    });
    expect(afternoon.startsAt.getHours()).toBe(13);
    expect(afternoon.endsAt.getHours()).toBe(17);
  });

  it('round-trips Date objects back into dropdown values via shiftTimesFromDates', () => {
    const start = new Date(2026, 11, 10, 14, 15);
    const end = new Date(2026, 11, 10, 20, 45);
    expect(shiftTimesFromDates(start, end)).toEqual({
      date: '2026-12-10',
      startHour: '2',
      startMinute: '15',
      startPeriod: 'PM',
      durationHours: '6',
      durationMinutes: '30',
    });
  });

  it('formats same-day and overnight shift ranges properly', () => {
    const sameStart = new Date(2026, 11, 10, 8, 0);
    const sameEnd = new Date(2026, 11, 10, 16, 0);
    expect(formatShiftRange(sameStart, sameEnd)).not.toContain('next day');

    const overnightEnd = new Date(2026, 11, 11, 4, 0);
    expect(formatShiftRange(sameStart, overnightEnd)).toContain('(next day)');
  });

  it('inserts custom non-standard option values in sorted order', () => {
    expect(withCurrentValue([0, 15, 30, 45], '20')).toEqual([0, 15, 20, 30, 45]);
    expect(withCurrentValue([0, 15, 30, 45], '30')).toEqual([0, 15, 30, 45]);
  });
});

describe('workerHours utilities', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calculates projected hours and under/ok/over capacity status', () => {
    expect(getProjectedHours({ workedHours: 16.25, currentScheduledHours: 8.5 })).toBe(24.75);
    expect(getHoursStatus({ workedHours: 10, currentScheduledHours: 5, weeklyMinHours: 20, weeklyMaxHours: 40 })).toBe('under');
    expect(getHoursStatus({ workedHours: 20, currentScheduledHours: 16, weeklyMinHours: 20, weeklyMaxHours: 40 })).toBe('ok');
    expect(getHoursStatus({ workedHours: 32, currentScheduledHours: 12, weeklyMinHours: 20, weeklyMaxHours: 40 })).toBe('over');
  });

  it('computes Monday 00:00:00.000Z to Sunday 23:59:59.999Z UTC week bounds', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T15:00:00.000Z')); // Wednesday
    const { start, end } = getWeekRange(0);
    expect(start).toBe('2026-12-07T00:00:00.000Z');
    expect(end).toBe('2026-12-13T23:59:59.999Z');
  });
});