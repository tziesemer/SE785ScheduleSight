/**
 * @fileoverview Unit tests for workedHours utilities (week window resolution, clipped assignment minutes, future scheduled hours, and completed worked hours).
 * @module tests/unit/workedHours.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import {
  resolveFutureWeekWindow,
  getClippedAssignmentMinutes,
  getFutureScheduledHoursForWorker,
  getCompletedHoursForWorker,
} from '../../src/utils/workedHours';
import { Shift } from '../../src/models/shift';

describe('workedHours utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Wednesday, Nov 25, 2026 at 12:00:00.000Z (Monday of that week is Nov 23, 2026)
    vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('resolveFutureWeekWindow', () => {
    it('defaults weekStart and windowStart to Monday 00:00Z, and windowEnd to Sunday 23:59:59.999Z', () => {
      const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow();

      expect(weekStart.toISOString()).toBe('2026-11-23T00:00:00.000Z');
      expect(windowStart.toISOString()).toBe('2026-11-23T00:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-11-29T23:59:59.999Z');
    });

    it('keeps weekStart and windowStart on Monday and windowEnd on Sunday when called on a Sunday', () => {
      vi.setSystemTime(new Date('2026-11-29T09:30:00.000Z'));
      const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow();

      expect(weekStart.toISOString()).toBe('2026-11-23T00:00:00.000Z');
      expect(windowStart.toISOString()).toBe('2026-11-23T00:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-11-29T23:59:59.999Z');
    });

    it('uses startParam for both weekStart and windowStart even when startParam is in the past', () => {
      const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow(
        '2026-11-23T08:00:00.000Z',
        '2026-12-02T23:59:59.999Z'
      );

      expect(weekStart.toISOString()).toBe('2026-11-23T08:00:00.000Z');
      expect(windowStart.toISOString()).toBe('2026-11-23T08:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-12-02T23:59:59.999Z');
    });

    it('sets both weekStart and windowStart to startParam when startParam is in the future', () => {
      const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow(
        '2026-11-30T00:00:00.000Z',
        '2026-12-06T23:59:59.999Z'
      );

      expect(weekStart.toISOString()).toBe('2026-11-30T00:00:00.000Z');
      expect(windowStart.toISOString()).toBe('2026-11-30T00:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-12-06T23:59:59.999Z');
    });
  });

  describe('getClippedAssignmentMinutes', () => {
    const windowStart = new Date('2026-11-25T12:00:00.000Z');
    const windowEnd = new Date('2026-11-29T23:59:59.999Z');

    it('calculates full net minutes minus break for an assignment inside the window', () => {
      const mins = getClippedAssignmentMinutes(
        {
          startsAt: new Date('2026-11-26T09:00:00.000Z'),
          endsAt: new Date('2026-11-26T17:00:00.000Z'),
          breakMinutes: 30,
        },
        windowStart,
        windowEnd
      );

      expect(mins).toBe(450);
    });

    it('clips and prorates breakMinutes when an assignment straddles windowStart', () => {
      const mins = getClippedAssignmentMinutes(
        {
          startsAt: new Date('2026-11-25T08:00:00.000Z'),
          endsAt: new Date('2026-11-25T16:00:00.000Z'),
          breakMinutes: 30,
        },
        windowStart,
        windowEnd
      );

      expect(mins).toBe(225);
    });

    it('returns 0 for invalid durations or assignments outside [windowStart, windowEnd]', () => {
      const invalidRange = getClippedAssignmentMinutes(
        {
          startsAt: new Date('2026-11-26T16:00:00.000Z'),
          endsAt: new Date('2026-11-26T08:00:00.000Z'),
          breakMinutes: 0,
        },
        windowStart,
        windowEnd
      );

      const past = getClippedAssignmentMinutes(
        {
          startsAt: new Date('2026-11-24T08:00:00.000Z'),
          endsAt: new Date('2026-11-24T16:00:00.000Z'),
          breakMinutes: 30,
        },
        windowStart,
        windowEnd
      );

      const future = getClippedAssignmentMinutes(
        {
          startsAt: new Date('2026-12-01T08:00:00.000Z'),
          endsAt: new Date('2026-12-01T16:00:00.000Z'),
          breakMinutes: 30,
        },
        windowStart,
        windowEnd
      );

      expect(invalidRange).toBe(0);
      expect(past).toBe(0);
      expect(future).toBe(0);
    });
  });

  describe('getFutureScheduledHoursForWorker', () => {
    it('returns 0 when windowEnd <= windowStart without querying DB', async () => {
      const findSpy = vi.spyOn(Shift, 'find');
      const result = await getFutureScheduledHoursForWorker(
        new mongoose.Types.ObjectId(),
        new Date('2026-11-29T00:00:00.000Z'),
        new Date('2026-11-25T00:00:00.000Z')
      );

      expect(findSpy).not.toHaveBeenCalled();
      expect(result).toEqual({ futureScheduledMinutes: 0, futureScheduledHours: 0 });
    });

    it('sums active future assignments for the target worker and skips cancelled/completed/other workers', async () => {
      const targetWorkerId = new mongoose.Types.ObjectId();
      const otherWorkerId = new mongoose.Types.ObjectId();
      const windowStart = new Date('2026-11-25T12:00:00.000Z');
      const windowEnd = new Date('2026-11-29T23:59:59.999Z');

      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            workstationAssignments: [
              {
                assignments: [
                  {
                    workerId: targetWorkerId,
                    status: 'scheduled',
                    startsAt: new Date('2026-11-26T09:00:00.000Z'),
                    endsAt: new Date('2026-11-26T17:00:00.000Z'),
                    breakMinutes: 30,
                  },
                  {
                    workerId: targetWorkerId,
                    status: 'cancelled',
                    startsAt: new Date('2026-11-27T09:00:00.000Z'),
                    endsAt: new Date('2026-11-27T17:00:00.000Z'),
                    breakMinutes: 0,
                  },
                  {
                    workerId: targetWorkerId,
                    status: 'completed',
                    startsAt: new Date('2026-11-27T09:00:00.000Z'),
                    endsAt: new Date('2026-11-27T13:00:00.000Z'),
                    breakMinutes: 0,
                  },
                  {
                    workerId: otherWorkerId,
                    status: 'scheduled',
                    startsAt: new Date('2026-11-28T09:00:00.000Z'),
                    endsAt: new Date('2026-11-28T17:00:00.000Z'),
                    breakMinutes: 0,
                  },
                ],
              },
            ],
          },
        ]),
      } as any);

      const result = await getFutureScheduledHoursForWorker(
        targetWorkerId,
        windowStart,
        windowEnd
      );

      expect(result).toEqual({
        futureScheduledMinutes: 450,
        futureScheduledHours: 7.5,
      });
    });
  });

  describe('getCompletedHoursForWorker', () => {
    it('returns 0 when windowEnd <= weekStart without querying DB', async () => {
      const findSpy = vi.spyOn(Shift, 'find');
      const result = await getCompletedHoursForWorker(
        new mongoose.Types.ObjectId(),
        new Date('2026-11-29T00:00:00.000Z'),
        new Date('2026-11-23T00:00:00.000Z')
      );

      expect(findSpy).not.toHaveBeenCalled();
      expect(result).toEqual({ workedMinutes: 0, workedHours: 0 });
    });

    it('sums only completed assignments for the target worker within [weekStart, windowEnd]', async () => {
      const targetWorkerId = new mongoose.Types.ObjectId();
      const otherWorkerId = new mongoose.Types.ObjectId();
      const weekStart = new Date('2026-11-23T00:00:00.000Z');
      const windowEnd = new Date('2026-11-29T23:59:59.999Z');

      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            status: 'completed',
            workstationAssignments: [
              {
                assignments: [
                  {
                    workerId: targetWorkerId,
                    status: 'completed',
                    startsAt: new Date('2026-11-24T08:00:00.000Z'),
                    endsAt: new Date('2026-11-24T16:30:00.000Z'),
                    breakMinutes: 30, // 480 net mins = 8 hrs
                  },
                  {
                    workerId: targetWorkerId,
                    status: 'no_show',
                    startsAt: new Date('2026-11-25T08:00:00.000Z'),
                    endsAt: new Date('2026-11-25T12:00:00.000Z'),
                    breakMinutes: 0,
                  },
                  {
                    workerId: otherWorkerId,
                    status: 'completed',
                    startsAt: new Date('2026-11-24T08:00:00.000Z'),
                    endsAt: new Date('2026-11-24T16:00:00.000Z'),
                    breakMinutes: 0,
                  },
                ],
              },
            ],
          },
        ]),
      } as any);

      const result = await getCompletedHoursForWorker(
        targetWorkerId,
        weekStart,
        windowEnd
      );

      expect(result).toEqual({
        workedMinutes: 480,
        workedHours: 8,
      });
    });
  });
});