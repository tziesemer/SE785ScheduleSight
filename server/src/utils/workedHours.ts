/**
 * @fileoverview Utility helpers for calculating completed worked hours and future scheduled hours within a timeframe.
 * @module utils/workedHours.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import mongoose from 'mongoose';
import { Shift } from '../models/shift';

/**
 * Returns { weekStart, windowStart, windowEnd } for the target week.
 * Current UTC week runs Monday 00:00:00.000Z through Sunday 23:59:59.999Z.
 * - weekStart: Monday 00:00:00.000Z (or custom ?start) — used for completed worked hours.
 * - windowStart: max(now, weekStart) — used for future scheduled hours.
 */
export const resolveFutureWeekWindow = (
  startParam?: unknown,
  endParam?: unknown
): { weekStart: Date; windowStart: Date; windowEnd: Date } => {
  const now = new Date();
  const hasValidStart =
    startParam && !Number.isNaN(new Date(String(startParam)).getTime());

  // Monday 00:00:00.000 UTC of the current week (Mon=1 .. Sun=0 -> offset 0 .. 6)
  const day = now.getUTCDay();
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  const defaultWeekStart = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday,
      0,
      0,
      0,
      0
    )
  );

  const weekStart = hasValidStart ? new Date(String(startParam)) : defaultWeekStart;
  const windowStart = hasValidStart
    ? new Date(Math.max(now.getTime(), weekStart.getTime()))
    : now;

  if (endParam && !Number.isNaN(new Date(String(endParam)).getTime())) {
    return { weekStart, windowStart, windowEnd: new Date(String(endParam)) };
  }

  // Sunday 23:59:59.999 UTC of the current week (Mon=1 .. Sun=0)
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

  return { weekStart, windowStart, windowEnd };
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

/**
 * Calculates completed worked minutes & hours for a single worker within [weekStart, windowEnd].
 */
export const getCompletedHoursForWorker = async (
  workerId: mongoose.Types.ObjectId | string,
  weekStart: Date,
  windowEnd: Date
): Promise<{ workedMinutes: number; workedHours: number }> => {
  if (windowEnd <= weekStart) {
    return { workedMinutes: 0, workedHours: 0 };
  }

  const workerObjectId = new mongoose.Types.ObjectId(String(workerId));

  const shifts = await Shift.find(
    {
      status: 'completed',
      startsAt: { $lt: windowEnd },
      endsAt: { $gt: weekStart },
      'workstationAssignments.assignments': {
        $elemMatch: {
          workerId: workerObjectId,
          status: 'completed',
          endsAt: { $gt: weekStart },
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
          assignment.status === 'completed'
        ) {
          totalMinutes += getClippedAssignmentMinutes(assignment, weekStart, windowEnd);
        }
      }
    }
  }

  return {
    workedMinutes: totalMinutes,
    workedHours: Number((totalMinutes / 60).toFixed(2)),
  };
};