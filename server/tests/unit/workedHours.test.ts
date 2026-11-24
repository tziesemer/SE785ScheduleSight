/**
 * @fileoverview  Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import {
  resolveFutureWeekWindow,
  getClippedAssignmentMinutes,
  getFutureScheduledHoursForWorker,
} from '../../src/utils/workedHours';
import { Shift } from '../../src/models/shift';

describe('workedHours utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Wednesday, Nov 25, 2026 at 12:00:00.000Z
    vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('resolveFutureWeekWindow', () => {
    it('defaults to [now, Sunday 23:59:59.999Z of current UTC week]', () => {
      const { windowStart, windowEnd } = resolveFutureWeekWindow();

      expect(windowStart.toISOString()).toBe('2026-11-25T12:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-11-29T23:59:59.999Z');
    });

    it('keeps windowEnd on the same Sunday when called on a Sunday', () => {
      vi.setSystemTime(new Date('2026-11-29T09:30:00.000Z'));
      const { windowStart, windowEnd } = resolveFutureWeekWindow();

      expect(windowStart.toISOString()).toBe('2026-11-29T09:30:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-11-29T23:59:59.999Z');
    });

    it('clamps custom startParam to now if startParam is in the past', () => {
      const { windowStart, windowEnd } = resolveFutureWeekWindow(
        '2026-11-23T08:00:00.000Z',
        '2026-12-02T23:59:59.999Z'
      );

      expect(windowStart.toISOString()).toBe('2026-11-25T12:00:00.000Z');
      expect(windowEnd.toISOString()).toBe('2026-12-02T23:59:59.999Z');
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

    it('returns 0 for assignments outside [windowStart, windowEnd]', () => {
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

      expect(past).toBe(0);
      expect(future).toBe(0);
    });
  });

  describe('getFutureScheduledHoursForWorker', () => {
    it('sums active future assignments for the target worker and skips cancelled/other workers', async () => {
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
});