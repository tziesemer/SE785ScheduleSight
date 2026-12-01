/**
 * @fileoverview Provides utility functions for triggering notifications based on schedule events, including time-off requests, shift swaps, and shift updates, with support for notifying relevant managers and workers.
 * @module utils/scheduleEventTriggers
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose from 'mongoose';
import { IScheduleRequest } from '../models/ScheduleRequest';
import { NotificationService } from './notificationService';
import { Manager, Worker } from '../models/Profiles';

export const triggerTimeOffCreated = async (request: IScheduleRequest): Promise<void> => {
  const managers = await Manager.find({}, '_id').lean();

  for (const mgr of managers) {
    await NotificationService.dispatch({
      recipientID: mgr._id.toString(),
      recipientModel: 'Manager',
      actorID: request.requesterWorkerId.toString(),
      actorModel: 'Worker',
      type: 'TIME_OFF_REQUESTED',
      title: 'New Time-Off Request',
      message: 'A team member has submitted a time-off request for review.',
      targetRef: { modelType: 'ScheduleRequest', id: request._id }
    });
  }
};

export const triggerSwapInitiated = async (request: IScheduleRequest): Promise<void> => {
  if (!request.targetWorkerId) return;

  await NotificationService.dispatch({
    recipientID: request.targetWorkerId.toString(),
    recipientModel: 'Worker',
    actorID: request.requesterWorkerId.toString(),
    actorModel: 'Worker',
    type: 'SWAP_RECEIVED',
    title: 'Shift Swap Request',
    message: 'A coworker has requested to trade a shift with you.',
    targetRef: { modelType: 'ScheduleRequest', id: request._id }
  });
};

export const triggerPeerSwapResponse = async (request: IScheduleRequest, accepted: boolean): Promise<void> => {
  if (accepted) {
    const managers = await Manager.find({}, '_id').lean();
    for (const mgr of managers) {
      await NotificationService.dispatch({
        recipientID: mgr._id.toString(),
        recipientModel: 'Manager',
        actorID: request.targetWorkerId?.toString(),
        actorModel: 'Worker',
        type: 'SWAP_PENDING_MANAGER',
        title: 'Swap Request Pending Approval',
        message: 'Both workers have accepted a shift trade. Manager approval required.',
        targetRef: { modelType: 'ScheduleRequest', id: request._id }
      });
    }
  } else {
    await NotificationService.dispatch({
      recipientID: request.requesterWorkerId.toString(),
      recipientModel: 'Worker',
      actorID: request.targetWorkerId?.toString(),
      actorModel: 'Worker',
      type: 'SWAP_DECLINED_BY_PEER',
      title: 'Swap Request Declined',
      message: 'Your coworker declined the shift swap request.',
      targetRef: { modelType: 'ScheduleRequest', id: request._id }
    });
  }
};

// D. Schedule Published / Shift Changed
export const triggerShiftUpdated = async (
  shiftId: string, 
  affectedWorkers: { _id?: mongoose.Types.ObjectId; userID?: string }[]
): Promise<void> => {
  const recipientIDs = affectedWorkers.map((worker) =>
    worker._id?.toString() || worker.userID
  ).filter((recipientID): recipientID is string => Boolean(recipientID));

  const resolvedWorkers = await Worker.find({
    $or: [
      { _id: { $in: recipientIDs.filter((id) => mongoose.Types.ObjectId.isValid(id)).map((id) => new mongoose.Types.ObjectId(id)) } },
      { userID: { $in: recipientIDs } },
    ],
  }, '_id').lean();

  const recipients = resolvedWorkers.map((worker) => ({
    recipientID: worker._id.toString(),
    recipientModel: 'Worker' as const,
  }));

  await NotificationService.dispatchBulk(recipients, {
    type: 'SHIFT_UPDATED',
    title: 'Shift Schedule Modified',
    message: 'One of your scheduled shift times or workstation assignments has been updated.',
    targetRef: { modelType: 'Shift', id: shiftId }
  });

};

// E. Shift Published
export const triggerShiftPublished = async (
  shift: {
    _id: mongoose.Types.ObjectId | string;
    name?: string;
    startsAt: Date;
    endsAt: Date;
    workstationAssignments?: Array<{
      assignments?: Array<{
        workerId?: mongoose.Types.ObjectId | { _id?: mongoose.Types.ObjectId };
        status?: string;
      }>;
    }>;
  },
  actorProfileId?: string
): Promise<void> => {
  const uniqueWorkerIds = new Set<string>();

  for (const wsReq of shift.workstationAssignments || []) {
    for (const assignment of wsReq.assignments || []) {
      if (assignment.status && ['cancelled', 'no_show'].includes(assignment.status)) {
        continue;
      }
      const rawId = (assignment.workerId as any)?._id || assignment.workerId;
      if (rawId) {
        uniqueWorkerIds.add(rawId.toString());
      }
    }
  }

  if (uniqueWorkerIds.size === 0) return;

  const recipients = Array.from(uniqueWorkerIds).map((recipientID) => ({
    recipientID,
    recipientModel: 'Worker' as const,
  }));

  const shiftLabel = shift.name ? `"${shift.name}"` : 'A shift';

  await NotificationService.dispatchBulk(recipients, {
    ...(actorProfileId ? { actorID: actorProfileId, actorModel: 'Manager' as const } : {}),
    type: 'SCHEDULE_PUBLISHED',
    title: 'New Shift Published',
    message: `${shiftLabel} has been published to your schedule.`,
    targetRef: { modelType: 'Shift', id: shift._id },
  });
};