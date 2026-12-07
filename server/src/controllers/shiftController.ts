/**
 * @fileoverview Controller for managing shift schedules, workstation assignments, and worker assignments.
 * @module controllers/shiftController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.4
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Shift, IShift } from '../models/shift';
import { recordAudit, flushAuditLogs, discardAuditLogs } from '../utils/auditTrail';
import {
  ShiftValidationError,
  isValidDateRange,
  getAssignmentMinutes,
  validateWorkstation,
  validateWorkerForWorkstation,
  workerHasConflictInOtherShift,
  exceedsWorkstationCapacity,
} from '../utils/shiftValidation';
import { Worker } from '../models/Profiles';
import { triggerShiftPublished } from '../utils/scheduleEventTriggers';

interface AuthRequest extends Request {
  user?: any;
}

const isWorkerCaller = (req: AuthRequest): boolean => req.user?.accountType === 'Worker';

const isPastShift = (shift: Pick<IShift, 'endsAt'>): boolean =>
  new Date(shift.endsAt).getTime() <= Date.now();

const handleControllerError = (res: Response, fallbackMessage: string, error: any): void => {
  if (error instanceof ShiftValidationError) {
    res.status(error.statusCode).json({ message: error.message });
    return;
  }
  res.status(500).json({ message: fallbackMessage, error: error.message });
};

const populateShift = (query: any) => {
  return query
    .populate('createdBy', 'username accountType')
    .populate('updatedBy', 'username accountType')
    .populate('workstationAssignments.workstationId', 'name requiredProficiencies categoryTags')
    .populate('workstationAssignments.assignments.workerId', 'name email proficiencies');
};

export const getShiftById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shift = await populateShift(Shift.findById(req.params.shiftId));
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    // Workers cannot view unpublished draft shifts (PUBLISH-1)
    if (isWorkerCaller(req) && shift.status === 'draft') {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    res.status(200).json(shift);
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to retrieve shift.', error: error.message });
  }
};

export const listShifts = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { start, end, status, siteId } = req.query;
    const filter: Record<string, any> = { status: { $ne: 'cancelled' } };

    // Workers only see published/active shifts; draft shifts remain hidden (PUBLISH-1)
    if (isWorkerCaller(req)) {
      if (status === 'draft') {
        res.status(200).json([]);
        return;
      }
      filter.status = status
        ? status
        : { $in: ['published', 'in_progress', 'completed'] };
    } else if (status) {
      filter.status = status;
    }

    if (siteId) filter.siteId = siteId;
    if (start && end) {
      filter.startsAt = { $lt: new Date(String(end)) };
      filter.endsAt = { $gt: new Date(String(start)) };
    }

    const shifts = await populateShift(Shift.find(filter).sort({ startsAt: 1 }));
    res.status(200).json(shifts);
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to retrieve shifts.', error: error.message });
  }
};

export const createShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { siteId, name, startsAt, endsAt, timezone, workstationAssignments = [] } = req.body;

    if (!isValidDateRange(startsAt, endsAt)) {
      res.status(400).json({ message: 'Shift startsAt must be earlier than endsAt.' });
      return;
    }

    const userId = req.user?._id || req.user?.id;

    const shift = await Shift.create({
      siteId,
      name,
      startsAt,
      endsAt,
      timezone,
      workstationAssignments,
      status: 'draft',
      createdBy: userId,
      updatedBy: userId,
    });

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(201).json(populatedShift);
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to create shift.', error: error.message });
  }
};

export const updateShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shift = await Shift.findById(req.params.shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `A ${shift.status} shift cannot be edited.` });
      return;
    }

    // Past-date shift edit lock (PUBLISH-5)
    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be edited.' });
      return;
    }

    if (shift.status === 'published' && req.body.status === 'draft') {
      res.status(400).json({ message: 'A published shift cannot be changed back to draft.' });
      return;
    }

    const before = shift.toObject();
    const allowedFields: (keyof IShift)[] = ['siteId', 'name', 'startsAt', 'endsAt', 'timezone', 'status'];
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        (shift as any)[field] = req.body[field];
      }
    }

    if (!isValidDateRange(shift.startsAt, shift.endsAt)) {
      res.status(400).json({ message: 'Shift startsAt must be earlier than endsAt.' });
      return;
    }

    if (!isValidDateRange(shift.startsAt, shift.endsAt)) {
      res.status(400).json({ message: 'Shift startsAt must be earlier than endsAt.' });
      return;
    }

    const shiftStart = new Date(shift.startsAt);
    const shiftEnd = new Date(shift.endsAt);

    const outOfBoundsWorkstation = shift.workstationAssignments.some(
      (wsReq: any) =>
        new Date(wsReq.startsAt) < shiftStart || new Date(wsReq.endsAt) > shiftEnd
    );

    if (outOfBoundsWorkstation) {
      res.status(400).json({
        message:
          'Shift time range cannot start after any workstation begins or end before any workstation finishes.',
      });
      return;
    }

    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(200).json(populatedShift);
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to update shift.', error: error.message });
  }
};

export const addWorkstationRequirement = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shift = await Shift.findById(req.params.shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
      return;
    }

    // Past-date shift edit lock (PUBLISH-5)
    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be edited.' });
      return;
    }

    const before = shift.toObject();
    const { workstationId, requiredWorkers = 1, startsAt, endsAt } = req.body;

    if (!isValidDateRange(startsAt, endsAt)) {
      res.status(400).json({ message: 'Workstation requirement startsAt must be before endsAt.' });
      return;
    }

    if (new Date(startsAt) < new Date(shift.startsAt) || new Date(endsAt) > new Date(shift.endsAt)) {
      res.status(400).json({ message: 'Workstation requirement must be within the shift time range.' });
      return;
    }

    await validateWorkstation(workstationId);

    shift.workstationAssignments.push({
      workstationId: new mongoose.Types.ObjectId(String(workstationId)),
      requiredWorkers,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      assignments: [] as any,
    } as any);

    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(201).json(populatedShift);
  } catch (error: any) {
    handleControllerError(res, 'Unable to add workstation requirement.', error);
  }
};

export const updateWorkstationRequirement = async (
      req: AuthRequest,
      res: Response
    ): Promise<void> => {
      try {
        const { shiftId, workstationAssignmentId } = req.params;
        const { workstationId, requiredWorkers, startsAt, endsAt } = req.body;

        const shift = await Shift.findById(shiftId);
        if (!shift) {
          res.status(404).json({ message: 'Shift not found.' });
          return;
        }

        if (['completed', 'cancelled'].includes(shift.status)) {
          res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
          return;
        }

        if (isPastShift(shift)) {
          res.status(400).json({ message: 'Past shifts cannot be edited.' });
          return;
        }

        const workstationAssignment = shift.workstationAssignments.id(workstationAssignmentId);
        if (!workstationAssignment) {
          res.status(404).json({ message: 'Workstation requirement not found in this shift.' });
          return;
        }

        const nextWorkstationId = workstationId || workstationAssignment.workstationId;
        const nextRequiredWorkers =
          requiredWorkers !== undefined ? Number(requiredWorkers) : workstationAssignment.requiredWorkers;
        const nextStartsAt = startsAt ? new Date(startsAt) : new Date(workstationAssignment.startsAt);
        const nextEndsAt = endsAt ? new Date(endsAt) : new Date(workstationAssignment.endsAt);

        if (!Number.isInteger(nextRequiredWorkers) || nextRequiredWorkers < 1) {
          res.status(400).json({ message: 'requiredWorkers must be an integer of at least 1.' });
          return;
        }

        if (!isValidDateRange(nextStartsAt, nextEndsAt)) {
          res.status(400).json({ message: 'Workstation requirement startsAt must be before endsAt.' });
          return;
        }

        if (nextStartsAt < new Date(shift.startsAt) || nextEndsAt > new Date(shift.endsAt)) {
          res.status(400).json({ message: 'Workstation requirement must be within the shift time range.' });
          return;
        }

        await validateWorkstation(nextWorkstationId);

        const activeAssignments = workstationAssignment.assignments.filter(
          (a: any) => !['cancelled', 'no_show'].includes(a.status)
        );

        // Ensure existing worker assignments still fit inside the updated workstation window
        const outOfRangeAssignment = activeAssignments.some(
          (a: any) => new Date(a.startsAt) < nextStartsAt || new Date(a.endsAt) > nextEndsAt
        );
        if (outOfRangeAssignment) {
          res.status(400).json({
            message: 'Existing worker assignments must remain inside the workstation requirement time range.',
          });
          return;
        }

        // If workstation changed, re-verify active workers meet proficiencies/accommodations
        if (String(nextWorkstationId) !== String(workstationAssignment.workstationId)) {
          for (const assign of activeAssignments) {
            await validateWorkerForWorkstation({
              workerId: assign.workerId,
              workstationId: nextWorkstationId,
            });
          }
        }

        // Ensure lowered requiredWorkers does not fall below existing concurrent staffing
        if (activeAssignments.length > 0) {
          const [first, ...rest] = activeAssignments;
          const capacityExceeded = exceedsWorkstationCapacity({
            assignments: rest,
            candidateAssignment: first,
            requiredWorkers: nextRequiredWorkers,
          });
          if (capacityExceeded) {
            res.status(409).json({
              message: 'Existing worker assignments exceed the new workstation staffing capacity.',
            });
            return;
          }
        }

        const before = shift.toObject();
        workstationAssignment.workstationId = new mongoose.Types.ObjectId(String(nextWorkstationId));
        workstationAssignment.requiredWorkers = nextRequiredWorkers;
        workstationAssignment.startsAt = nextStartsAt;
        workstationAssignment.endsAt = nextEndsAt;

        shift.updatedBy = req.user?._id || req.user?.id;
        await shift.save();
        await recordAudit(req, {
          action: 'update',
          resourceType: 'Shift',
          resourceId: String(shift._id),
          before,
          after: shift,
        });

        const populatedShift = await populateShift(Shift.findById(shift._id));
        res.status(200).json(populatedShift);
      } catch (error: any) {
        handleControllerError(res, 'Unable to update workstation requirement.', error);
      }
    };

    export const deleteWorkstationRequirement = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const { shiftId, workstationAssignmentId } = req.params;

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
      return;
    }

    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be edited.' });
      return;
    }

    const workstationAssignment = shift.workstationAssignments.id(workstationAssignmentId);
    if (!workstationAssignment) {
      res.status(404).json({ message: 'Workstation requirement not found in this shift.' });
      return;
    }

    const hasActiveAssignments = workstationAssignment.assignments.some(
      (a: any) => !['cancelled', 'no_show'].includes(a.status)
    );
    if (hasActiveAssignments && req.query.force !== 'true') {
      res.status(409).json({
        message:
          'Cannot remove a workstation with active worker assignments. Remove worker assignments first or pass ?force=true.',
      });
      return;
    }

    const before = shift.toObject();
    workstationAssignment.deleteOne();
    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    res.status(204).send();
  } catch (error: any) {
    handleControllerError(res, 'Unable to remove workstation requirement.', error);
  }
};

  
export const addWorkerAssignment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shiftId, workstationAssignmentId } = req.params;
    const { workerId, startsAt, endsAt, breakMinutes = 0, notes } = req.body;

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
      return;
    }

    // Past-date shift edit lock (PUBLISH-5)
    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be edited.' });
      return;
    }

    const before = shift.toObject();
    const workstationAssignment = shift.workstationAssignments.id(workstationAssignmentId);
    if (!workstationAssignment) {
      res.status(404).json({ message: 'Workstation requirement not found in this shift.' });
      return;
    }

    if (!isValidDateRange(startsAt, endsAt)) {
      res.status(400).json({ message: 'Assignment startsAt must be earlier than endsAt.' });
      return;
    }

    if (breakMinutes < 0) {
      res.status(400).json({ message: 'breakMinutes cannot be negative.' });
      return;
    }

    if (
      new Date(startsAt) < new Date(workstationAssignment.startsAt) ||
      new Date(endsAt) > new Date(workstationAssignment.endsAt)
    ) {
      res.status(400).json({
        message: 'Worker assignment must be inside the workstation requirement time range.',
      });
      return;
    }

    await validateWorkerForWorkstation({
      workerId,
      workstationId: workstationAssignment.workstationId,
    });

    const sameShiftConflict = shift.workstationAssignments.some((wsReq: any) =>
      wsReq.assignments.some((assignment: any) => {
        if (['cancelled', 'no_show'].includes(assignment.status)) return false;
        if (assignment.workerId.toString() !== workerId.toString()) return false;
        return (
          new Date(startsAt) < new Date(assignment.endsAt) &&
          new Date(endsAt) > new Date(assignment.startsAt)
        );
      })
    );

    if (sameShiftConflict) {
      res.status(409).json({ message: 'Worker already has an overlapping assignment in this shift.' });
      return;
    }

    const otherShiftConflict = await workerHasConflictInOtherShift({
      workerId,
      startsAt,
      endsAt,
      currentShiftId: shift._id,
    });

    if (otherShiftConflict) {
      res.status(409).json({ message: 'Worker has an overlapping assignment in another shift.' });
      return;
    }

    const candidateAssignment = {
      workerId: new mongoose.Types.ObjectId(String(workerId)),
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      breakMinutes,
      notes,
      status: 'scheduled',
    };

    const capacityExceeded = exceedsWorkstationCapacity({
      assignments: workstationAssignment.assignments,
      candidateAssignment,
      requiredWorkers: workstationAssignment.requiredWorkers,
    });

    if (capacityExceeded) {
      res.status(409).json({
        message: 'This assignment exceeds the workstation staffing capacity for part of its time range.',
      });
      return;
    }

    workstationAssignment.assignments.push(candidateAssignment as any);
    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(201).json(populatedShift);
  } catch (error: any) {
    handleControllerError(res, 'Unable to add worker assignment.', error);
  }
};

export const updateWorkerAssignment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shiftId, workstationAssignmentId, assignmentId } = req.params;
    const { workerId, startsAt, endsAt, breakMinutes, notes, status } = req.body;

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
      return;
    }

    // Only block past-date edits on unpublished drafts; allow managers to reconcile
    // actual hours (late departures, early leaves, no-shows) on published/in-progress shifts
    if (shift.status === 'draft' && isPastShift(shift)) {
      res.status(400).json({ message: 'Past draft shifts cannot be edited.' });
      return;
    }

    const before = shift.toObject();
    const workstationAssignment = shift.workstationAssignments.id(workstationAssignmentId);
    if (!workstationAssignment) {
      res.status(404).json({ message: 'Workstation requirement not found in this shift.' });
      return;
    }

    const assignment = workstationAssignment.assignments.id(assignmentId);
    if (!assignment) {
      res.status(404).json({ message: 'Worker assignment not found.' });
      return;
    }

    const nextWorkerId = workerId || assignment.workerId;
    const nextStartsAt = startsAt || assignment.startsAt;
    const nextEndsAt = endsAt || assignment.endsAt;
    const nextBreakMinutes = breakMinutes !== undefined ? breakMinutes : assignment.breakMinutes;
    const nextStatus = status || assignment.status;

    if (!isValidDateRange(nextStartsAt, nextEndsAt)) {
      res.status(400).json({ message: 'Assignment startsAt must be earlier than endsAt.' });
      return;
    }

    if (nextBreakMinutes < 0) {
      res.status(400).json({ message: 'breakMinutes cannot be negative.' });
      return;
    }

    if (
      shift.status === 'draft' &&
      (new Date(nextStartsAt) < new Date(workstationAssignment.startsAt) ||
        new Date(nextEndsAt) > new Date(workstationAssignment.endsAt))
    ) {
      res.status(400).json({
        message: 'Worker assignment must be inside the workstation requirement time range.',
      });
      return;
    }

    await validateWorkerForWorkstation({
      workerId: nextWorkerId,
      workstationId: workstationAssignment.workstationId,
    });

    const candidateAssignment = {
      workerId: new mongoose.Types.ObjectId(String(nextWorkerId)),
      startsAt: new Date(nextStartsAt),
      endsAt: new Date(nextEndsAt),
      breakMinutes: nextBreakMinutes,
      notes: notes !== undefined ? notes : assignment.notes,
      status: nextStatus,
    };

    if (!['cancelled', 'no_show'].includes(nextStatus)) {
      const sameShiftConflict = shift.workstationAssignments.some((wsReq: any) =>
        wsReq.assignments.some((existing: any) => {
          if (
            existing._id.toString() === assignmentId ||
            ['cancelled', 'no_show'].includes(existing.status)
          ) {
            return false;
          }
          if (existing.workerId.toString() !== nextWorkerId.toString()) return false;
          return (
            new Date(nextStartsAt) < new Date(existing.endsAt) &&
            new Date(nextEndsAt) > new Date(existing.startsAt)
          );
        })
      );

      if (sameShiftConflict) {
        res.status(409).json({ message: 'Worker already has an overlapping assignment in this shift.' });
        return;
      }

      const otherShiftConflict = await workerHasConflictInOtherShift({
        workerId: nextWorkerId,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        currentShiftId: shift._id,
      });

      if (otherShiftConflict) {
        res.status(409).json({ message: 'Worker has an overlapping assignment in another shift.' });
        return;
      }

      const capacityExceeded = exceedsWorkstationCapacity({
        assignments: workstationAssignment.assignments,
        candidateAssignment,
        requiredWorkers: workstationAssignment.requiredWorkers,
        excludeAssignmentId: assignmentId,
      });

      if (shift.status === 'draft' && capacityExceeded) {
        res.status(409).json({
          message: 'This assignment exceeds the workstation staffing capacity for part of its time range.',
        });
        return;
      }
    }

    assignment.workerId = candidateAssignment.workerId;
    assignment.startsAt = candidateAssignment.startsAt;
    assignment.endsAt = candidateAssignment.endsAt;
    assignment.breakMinutes = candidateAssignment.breakMinutes;
    if (notes !== undefined) assignment.notes = notes;
    if (status !== undefined) assignment.status = status;

    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(200).json(populatedShift);
  } catch (error: any) {
    handleControllerError(res, 'Unable to update worker assignment.', error);
  }
};

export const deleteWorkerAssignment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shiftId, workstationAssignmentId, assignmentId } = req.params;

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (['completed', 'cancelled'].includes(shift.status)) {
      res.status(400).json({ message: `Cannot modify a ${shift.status} shift.` });
      return;
    }

    // Past-date shift edit lock (PUBLISH-5)
    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be edited.' });
      return;
    }

    const workstationAssignment = shift.workstationAssignments.id(workstationAssignmentId);
    if (!workstationAssignment) {
      res.status(404).json({ message: 'Workstation requirement not found in this shift.' });
      return;
    }

    const assignment = workstationAssignment.assignments.id(assignmentId);
    if (!assignment) {
      res.status(404).json({ message: 'Worker assignment not found.' });
      return;
    }

    const before = shift.toObject();
    assignment.deleteOne();
    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to remove worker assignment.', error: error.message });
  }
};

export const publishShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shift = await Shift.findById(req.params.shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (shift.status === 'cancelled') {
      res.status(400).json({ message: 'A cancelled shift cannot be published.' });
      return;
    }

    // Past-date shift edit lock (PUBLISH-5)
    if (isPastShift(shift)) {
      res.status(400).json({ message: 'Past shifts cannot be published or edited.' });
      return;
    }

    const wasDraft = shift.status === 'draft';
    const before = shift.toObject();
    shift.status = 'published';
    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before,
      after: shift,
    });

    if (wasDraft) {
      try {
        await triggerShiftPublished(shift, req.user?.profileId?.toString());
      } catch (notifyErr) {
        console.error('Failed to send shift published notifications:', notifyErr);
      }
    }

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(200).json(populatedShift);
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to publish shift.', error: error.message });
  }
};

export const completeShift = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shift = await Shift.findById(req.params.shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    if (shift.status === 'cancelled') {
      res.status(400).json({ message: 'A cancelled shift cannot be marked complete.' });
      return;
    }

    if (shift.status === 'completed') {
      res.status(400).json({ message: 'Shift is already marked complete.' });
      return;
    }

    if (shift.status === 'draft') {
      res.status(400).json({ message: 'A draft shift must be published before it can be completed.' });
      return;
    }

    const shiftBefore = shift.toObject();

    // Mark every active (non-cancelled, non-no_show) assignment as completed
    for (const workstationReq of shift.workstationAssignments) {
      for (const assignment of workstationReq.assignments) {
        if (['cancelled', 'no_show'].includes(assignment.status)) {
          continue;
        }
        assignment.status = 'completed';
      }
    }

    shift.status = 'completed';
    shift.updatedBy = req.user?._id || req.user?.id;
    await shift.save();

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: String(shift._id),
      before: shiftBefore,
      after: shift,
    });

    const populatedShift = await populateShift(Shift.findById(shift._id));
    res.status(200).json({
      message: 'Shift marked complete.',
      shift: populatedShift,
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to complete shift.', error: error.message });
  }
};

export const getWorkerSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { workerId } = req.params;
    const { start, end } = req.query;

    if (!workerId || !mongoose.Types.ObjectId.isValid(workerId)) {
      res.status(400).json({ message: 'Provide a valid workerId.' });
      return;
    }

    if (!start || !end || !isValidDateRange(start, end)) {
      res.status(400).json({ message: 'Provide valid start and end query parameters.' });
      return;
    }

    // Workers only see published/active shifts on their schedule (PUBLISH-1)
    const statusFilter = isWorkerCaller(req)
      ? { $in: ['published', 'in_progress', 'completed'] }
      : { $nin: ['cancelled'] };

    const shifts = await Shift.find({
      status: statusFilter,
      startsAt: { $lt: new Date(String(end)) },
      endsAt: { $gt: new Date(String(start)) },
      'workstationAssignments.assignments': {
        $elemMatch: {
          workerId: new mongoose.Types.ObjectId(workerId),
          status: { $nin: ['cancelled'] },
        },
      },
    })
      .populate('workstationAssignments.workstationId', 'name')
      .sort({ startsAt: 1 });

    let grandTotalScheduledMinutes = 0;
    const allAssignments: any[] = [];

    const scheduledShifts = shifts.map((shift: any) => {
      let shiftWorkerMinutes = 0;
      const workerAssignmentsOnShift: any[] = [];

      for (const workstationRequirement of shift.workstationAssignments) {
        for (const assignment of workstationRequirement.assignments) {
          if (
            assignment.workerId?.toString() === workerId &&
            assignment.status !== 'cancelled'
          ) {
            const workstationData: any = workstationRequirement.workstationId;
            const scheduledMins = getAssignmentMinutes(assignment);

            shiftWorkerMinutes += scheduledMins;

            const assignmentPayload = {
              shiftId: shift._id,
              shiftName: shift.name,
              shiftStatus: shift.status,
              requirementId: workstationRequirement._id,
              workstationId: workstationData?._id || workstationRequirement.workstationId,
              workstationName: workstationData?.name || 'Unassigned Station',
              assignmentId: assignment._id,
              startsAt: assignment.startsAt,
              endsAt: assignment.endsAt,
              breakMinutes: assignment.breakMinutes,
              scheduledMinutes: scheduledMins,
              status: assignment.status,
              notes: assignment.notes || '',
            };

            workerAssignmentsOnShift.push(assignmentPayload);
            allAssignments.push(assignmentPayload);
          }
        }
      }

      grandTotalScheduledMinutes += shiftWorkerMinutes;

      return {
        shiftId: shift._id,
        shiftName: shift.name,
        shiftStatus: shift.status,
        timezone: shift.timezone,
        startsAt: shift.startsAt,
        endsAt: shift.endsAt,
        workerScheduledMinutes: shiftWorkerMinutes,
        workerScheduledHours: Number((shiftWorkerMinutes / 60).toFixed(2)),
        assignments: workerAssignmentsOnShift,
      };
    });

    res.status(200).json({
      workerId,
      range: { start, end },
      totalScheduledMinutes: grandTotalScheduledMinutes,
      totalScheduledHours: Number((grandTotalScheduledMinutes / 60).toFixed(2)),
      shifts: scheduledShifts,
      assignments: allAssignments,
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Unable to retrieve worker schedule.', error: error.message });
  }
};