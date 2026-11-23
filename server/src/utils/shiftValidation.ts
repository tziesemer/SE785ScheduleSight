import mongoose from 'mongoose';
import { Worker } from '../models/Profiles';
import { Workstation } from '../models/Workstation';
import { Shift, IWorkerAssignment } from '../models/shift';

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
  if (!workstation) throw new Error('Workstation not found.');
  if ((workstation as any).isActive === false) {
    throw new Error('Workstation is inactive and cannot be scheduled.');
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

  if (!worker) throw new Error('Worker not found.');
  if ((worker as any).isActive === false) {
    throw new Error('Worker is inactive and cannot be assigned.');
  }
  if (!workstation) throw new Error('Workstation not found.');
  if ((workstation as any).isActive === false) {
    throw new Error('Workstation is inactive and cannot be scheduled.');
  }

  if (!workerMeetsWorkstationRequirements(worker, workstation)) {
    throw new Error('Worker does not meet the proficiency requirements for this workstation.');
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