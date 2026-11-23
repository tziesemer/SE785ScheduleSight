/**
 * @fileoverview Utility helpers for calculating future scheduled hours within a timeframe.
 * @module utils/workedHours.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */

import mongoose from 'mongoose';
import { Shift } from '../models/shift';

/**
 * Returns [now, endOfCurrentUtcWeek] unless custom ISO bounds are supplied.
 * Current UTC week runs Monday 00:00:00.000Z through Sunday 23:59:59.999Z.
 */
export const resolveFutureWeekWindow = (
  startParam?: unknown,
  endParam?: unknown
): { windowStart: Date; windowEnd: Date } => {
  const now = new Date();
  const windowStart =
    startParam && !Number.isNaN(new Date(String(startParam)).getTime())
      ? new Date(Math.max(now.getTime(), new Date(String(startParam)).getTime()))
      : now;

  if (endParam && !Number.isNaN(new Date(String(endParam)).getTime())) {
    return { windowStart, windowEnd: new Date(String(endParam)) };
  }

  // Sunday 23:59:59.999 UTC of the current week (Mon=1 .. Sun=0)
  const day = now.getUTCDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  const windowEnd = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysUntilSunday,
      23,
      59,
      59,
      999
    )
  );

  return { windowStart, windowEnd };
};

/**
 * Computes net scheduled minutes for a single assignment clipped to [windowStart, windowEnd].
 */
export const getClippedAssignmentMinutes = (
  assignment: { startsAt: Date; endsAt: Date; breakMinutes?: number },
  windowStart: Date,
  windowEnd: Date
): number => {
  const rawStart = new Date(assignment.startsAt).getTime();
  const rawEnd = new Date(assignment.endsAt).getTime();
  const fullDurationMs = rawEnd - rawStart;
  if (fullDurationMs <= 0) return 0;

  const clippedStart = Math.max(rawStart, windowStart.getTime());
  const clippedEnd = Math.min(rawEnd, windowEnd.getTime());
  const clippedDurationMs = clippedEnd - clippedStart;
  if (clippedDurationMs <= 0) return 0;

  const fullMinutes = fullDurationMs / 60000;
  const clippedMinutes = clippedDurationMs / 60000;
  const breakMins = assignment.breakMinutes ?? 0;

  // Prorate breakMinutes if the assignment straddles `now` or `windowEnd`
  const effectiveBreak =
    clippedMinutes === fullMinutes
      ? breakMins
      : breakMins * (clippedMinutes / fullMinutes);

  return Math.max(0, Math.round(clippedMinutes - effectiveBreak));
};

/**
 * Calculates future scheduled minutes & hours for a single worker within [windowStart, windowEnd].
 */
export const getFutureScheduledHoursForWorker = async (
  workerId: mongoose.Types.ObjectId | string,
  windowStart: Date,
  windowEnd: Date
): Promise<{ futureScheduledMinutes: number; futureScheduledHours: number }> => {
  if (windowEnd <= windowStart) {
    return { futureScheduledMinutes: 0, futureScheduledHours: 0 };
  }

  const workerObjectId = new mongoose.Types.ObjectId(String(workerId));

  const shifts = await Shift.find(
    {
      status: { $nin: ['cancelled', 'completed'] },
      startsAt: { $lt: windowEnd },
      endsAt: { $gt: windowStart },
      'workstationAssignments.assignments': {
        $elemMatch: {
          workerId: workerObjectId,
          status: { $nin: ['cancelled', 'completed', 'no_show'] },
          endsAt: { $gt: windowStart },
          startsAt: { $lt: windowEnd },
        },
      },
    },
    { workstationAssignments: 1 }
  ).lean();

  let totalMinutes = 0;
  for (const shift of shifts) {
    for (const req of shift.workstationAssignments || []) {
      for (const assignment of req.assignments || []) {
        if (
          assignment.workerId?.toString() === workerObjectId.toString() &&
          !['cancelled', 'completed', 'no_show'].includes(assignment.status)
        ) {
          totalMinutes += getClippedAssignmentMinutes(assignment, windowStart, windowEnd);
        }
      }
    }
  }

  return {
    futureScheduledMinutes: totalMinutes,
    futureScheduledHours: Number((totalMinutes / 60).toFixed(2)),
  };
};