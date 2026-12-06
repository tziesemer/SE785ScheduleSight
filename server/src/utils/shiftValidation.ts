/**
 * @fileoverview Provides utility functions for validating shift assignments, including date range checks, overlap detection, accommodation conflicts, proficiency requirements, and workstation capacity checks.
 * @module utils/shiftValidation
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.5
 */



import mongoose from 'mongoose';
import { Worker } from '../models/Profiles';
import { Workstation } from '../models/Workstation';
import { Shift, IWorkerAssignment } from '../models/shift';

export class ShiftValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ShiftValidationError';
    this.statusCode = statusCode;
  }
}

export const isValidDateRange = (startsAt: any, endsAt: any): boolean => {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start < end;
};

export const rangesOverlap = (startA: any, endA: any, startB: any, endB: any): boolean => {
  return new Date(startA) < new Date(endB) && new Date(endA) > new Date(startB);
};

export const getAssignmentMinutes = (
  assignment: Pick<IWorkerAssignment, 'startsAt' | 'endsAt' | 'breakMinutes'>
): number => {
  const milliseconds = new Date(assignment.endsAt).getTime() - new Date(assignment.startsAt).getTime();
  const totalMinutes = milliseconds / (1000 * 60);
  return Math.max(0, totalMinutes - (assignment.breakMinutes || 0));
};

const normalizeTag = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/^(no|avoid|cannot|restricted from|allergic to)\s+/i, '');

/**
 * Non-overridable check comparing worker accommodations against workstation categoryTags (SHIFT-9).
 */
export const findAccommodationConflict = (worker: any, workstation: any): string | null => {
  const accommodations: string[] = Array.isArray(worker?.accommodations) ? worker.accommodations : [];
  const categoryTags: string[] = Array.isArray(workstation?.categoryTags) ? workstation.categoryTags : [];

  if (accommodations.length === 0 || categoryTags.length === 0) return null;

  const normalizedTags = new Map<string, string>();
  for (const tag of categoryTags) {
    if (typeof tag === 'string' && tag.trim()) {
      normalizedTags.set(normalizeTag(tag), tag.trim());
    }
  }

  for (const acc of accommodations) {
    if (typeof acc !== 'string' || !acc.trim()) continue;
    const matchedTag = normalizedTags.get(normalizeTag(acc));
    if (matchedTag) {
      return matchedTag;
    }
  }

  return null;
};

export const workerMeetsWorkstationRequirements = (worker: any, workstation: any): boolean => {
  const requirements = workstation.requiredProficiencies || [];
  const workerProficiencies: any[] = worker.proficiencies || [];

  return requirements.every((requirement: any) => {
    if (requirement.required === false) return true;

    // Supports matching by ObjectId or populated documents
    const workerProficiency = workerProficiencies.find((p: any) => {
      const pId = p._id ? p._id.toString() : p.toString();
      const reqId = requirement.proficiencyId?._id
        ? requirement.proficiencyId._id.toString()
        : requirement.proficiencyId?.toString() || requirement.toString();
      return pId === reqId;
    });

    if (!workerProficiency) return false;

    if (
      workerProficiency.level !== undefined &&
      requirement.minimumLevel !== undefined &&
      workerProficiency.level < requirement.minimumLevel
    ) {
      return false;
    }

    if (workerProficiency.expiresAt && new Date(workerProficiency.expiresAt) < new Date()) {
      return false;
    }

    return true;
  });
};

export const validateWorkstation = async (workstationId: string | mongoose.Types.ObjectId) => {
  const workstation = await Workstation.findById(workstationId);
  if (!workstation) throw new ShiftValidationError('Workstation not found.', 404);
  if ((workstation as any).isActive === false) {
    throw new ShiftValidationError('Workstation is inactive and cannot be scheduled.', 400);
  }
  return workstation;
};

export const validateWorkerForWorkstation = async ({
  workerId,
  workstationId,
}: {
  workerId: string | mongoose.Types.ObjectId;
  workstationId: string | mongoose.Types.ObjectId;
}) => {
  const [worker, workstation] = await Promise.all([
    Worker.findById(workerId),
    Workstation.findById(workstationId),
  ]);

  if (!worker) throw new ShiftValidationError('Worker not found.', 404);
  if ((worker as any).isActive === false) {
    throw new ShiftValidationError('Worker is inactive and cannot be assigned.', 400);
  }
  if (!workstation) throw new ShiftValidationError('Workstation not found.', 404);
  if ((workstation as any).isActive === false) {
    throw new ShiftValidationError('Workstation is inactive and cannot be scheduled.', 400);
  }

  // Non-overridable accommodation conflict check (SHIFT-9)
  const conflictingTag = findAccommodationConflict(worker, workstation);
  if (conflictingTag) {
    throw new ShiftValidationError(
      `Worker cannot be assigned to workstation "${workstation.name}" due to an accommodation restriction (${conflictingTag}). This conflict cannot be overridden.`,
      409
    );
  }

  if (!workerMeetsWorkstationRequirements(worker, workstation)) {
    throw new ShiftValidationError(
      'Worker does not meet the proficiency requirements for this workstation.',
      400
    );
  }

  return { worker, workstation };
};

export const workerHasConflictInOtherShift = async ({
  workerId,
  startsAt,
  endsAt,
  currentShiftId,
}: {
  workerId: string | mongoose.Types.ObjectId;
  startsAt: string | Date;
  endsAt: string | Date;
  currentShiftId?: string | mongoose.Types.ObjectId;
}): Promise<boolean> => {
  const conflictingShift = await Shift.findOne({
    _id: { $ne: currentShiftId },
    status: { $nin: ['cancelled'] },
    workstationAssignments: {
      $elemMatch: {
        assignments: {
          $elemMatch: {
            workerId: new mongoose.Types.ObjectId(String(workerId)),
            status: { $nin: ['cancelled'] },
            startsAt: { $lt: new Date(endsAt) },
            endsAt: { $gt: new Date(startsAt) },
          },
        },
      },
    },
  }).select('_id');

  return Boolean(conflictingShift);
};

export const workerHasAssignmentConflict = async ({
  workerId,
  startsAt,
  endsAt,
  excludeAssignmentIds = [],
  session,
}: {
  workerId: string | mongoose.Types.ObjectId;
  startsAt: string | Date;
  endsAt: string | Date;
  excludeAssignmentIds?: (string | mongoose.Types.ObjectId)[];
  session?: mongoose.ClientSession;
}): Promise<boolean> => {
  const excludedSet = new Set(excludeAssignmentIds.map((id) => String(id)));

  const query = Shift.find({
    status: { $nin: ['cancelled'] },
    'workstationAssignments.assignments': {
      $elemMatch: {
        workerId: new mongoose.Types.ObjectId(String(workerId)),
        status: { $nin: ['cancelled', 'no_show'] },
        startsAt: { $lt: new Date(endsAt) },
        endsAt: { $gt: new Date(startsAt) },
      },
    },
  }).select('workstationAssignments.assignments');

  if (session) query.session(session);
  const candidateShifts = await query;

  for (const shift of candidateShifts) {
    for (const wsReq of shift.workstationAssignments) {
      for (const assign of wsReq.assignments) {
        if (excludedSet.has(String(assign._id))) continue;
        if (['cancelled', 'no_show'].includes(assign.status)) continue;
        if (String(assign.workerId) !== String(workerId)) continue;
        if (rangesOverlap(startsAt, endsAt, assign.startsAt, assign.endsAt)) {
          return true;
        }
      }
    }
  }

  return false;
};

export const exceedsWorkstationCapacity = ({
  assignments,
  candidateAssignment,
  requiredWorkers,
  excludeAssignmentId,
}: {
  assignments: any[];
  candidateAssignment: any;
  requiredWorkers: number;
  excludeAssignmentId?: string | mongoose.Types.ObjectId;
}): boolean => {
  const activeAssignments = assignments
    .filter((assignment) => {
      if (assignment.status === 'cancelled') return false;
      if (
        excludeAssignmentId &&
        assignment._id.toString() === excludeAssignmentId.toString()
      ) {
        return false;
      }
      return true;
    })
    .concat(candidateAssignment);

  const boundaryTimes = [
    ...new Set(
      activeAssignments.flatMap((assignment) => [
        new Date(assignment.startsAt).getTime(),
        new Date(assignment.endsAt).getTime(),
      ])
    ),
  ].sort((a, b) => a - b);

  for (let index = 0; index < boundaryTimes.length - 1; index += 1) {
    const segmentStart = new Date(boundaryTimes[index]);
    const segmentEnd = new Date(boundaryTimes[index + 1]);

    const workersScheduled = activeAssignments.filter((assignment) =>
      rangesOverlap(assignment.startsAt, assignment.endsAt, segmentStart, segmentEnd)
    ).length;

    if (workersScheduled > requiredWorkers) {
      return true;
    }
  }

  return false;
};