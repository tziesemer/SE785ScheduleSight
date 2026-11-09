// utils/scheduleEventTriggers.ts
import { IScheduleRequest } from '../models/ScheduleRequest';
import { NotificationService } from './notificationService';
import { Manager } from '../models/Profiles';

export const triggerTimeOffCreated = async (request: IScheduleRequest): Promise<void> => {
  const managers = await Manager.find({}, 'userID').lean();

  for (const mgr of managers) {
    await NotificationService.dispatch({
      recipientID: mgr.userID,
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
    const managers = await Manager.find({}, 'userID').lean();
    for (const mgr of managers) {
      await NotificationService.dispatch({
        recipientID: mgr.userID,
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
  affectedWorkers: { userID: string }[]
): Promise<void> => {
  const recipients = affectedWorkers.map(w => ({
    recipientID: w.userID,
    recipientModel: 'Worker' as const
  }));

  await NotificationService.dispatchBulk(recipients, {
    type: 'SHIFT_UPDATED',
    title: 'Shift Schedule Modified',
    message: 'One of your scheduled shift times or workstation assignments has been updated.',
    targetRef: { modelType: 'Shift', id: shiftId }
  });
};