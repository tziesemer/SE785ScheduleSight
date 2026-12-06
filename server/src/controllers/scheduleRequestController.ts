/**
 * @fileoverview Controller for managing schedule requests (time-off & peer swaps).
 * @module controllers/scheduleRequestController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ScheduleRequest } from '../models/ScheduleRequest';
import { Shift } from '../models/shift';
import { Worker } from '../models/Profiles';
import { ScheduleMutationService } from '../utils/scheduleMutationService';
import { recordAudit } from '../utils/auditTrail';
import {
  triggerTimeOffCreated,
  triggerSwapInitiated,
  triggerPeerSwapResponse
} from '../utils/scheduleEventTriggers';
import { validateWorkerForWorkstation, workerHasAssignmentConflict } from '../utils/shiftValidation';

// ---------------------------------------------------------------------------
// 1. GET ELIGIBLE PEERS FOR SWAP
// ---------------------------------------------------------------------------
export const getEligiblePeersForSwap = async (req: Request, res: Response): Promise<void> => {
  try {
    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    // Lookup active workers excluding the requesting worker
    const currentWorker = await Worker.findOne({ _id: account.profile }).lean();
    if (!currentWorker) {
      res.status(404).json({ message: 'Worker profile not found.' });
      return;
    }

    const eligiblePeers = await Worker.find(
      { _id: { $ne: currentWorker._id }, isActive: true },
      'userID name email designation'
    ).lean();

    res.status(200).json({ peers: eligiblePeers });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to fetch eligible peers.' });
  }
};

// ---------------------------------------------------------------------------
// 2. CREATE TIME-OFF REQUEST
// ---------------------------------------------------------------------------
export const createTimeOffRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const { shiftId, affectedAssignmentIds, reason } = req.body;
    if (
      !mongoose.Types.ObjectId.isValid(shiftId) ||
      !Array.isArray(affectedAssignmentIds) ||
      affectedAssignmentIds.length === 0
    ) {
      res.status(400).json({
        message: 'shiftId and affectedAssignmentIds are required for a time-off request.',
      });
      return;
    }

    const requesterWorker = await Worker.findOne({ _id: account.profile });
    if (!requesterWorker) {
      res.status(404).json({ message: 'Worker profile associated with this account not found.' });
      return;
    }

    const normalizedAssignments = affectedAssignmentIds.map((item: any) => {
      const requirementId = item.requirementId || item.workstationAssignmentId;
      const assignmentId = item.assignmentId;
      if (
        !mongoose.Types.ObjectId.isValid(requirementId) ||
        !mongoose.Types.ObjectId.isValid(assignmentId)
      ) {
        throw new Error('Each affected assignment must contain valid requirementId and assignmentId values.');
      }
      return {
        requirementId: new mongoose.Types.ObjectId(requirementId),
        assignmentId: new mongoose.Types.ObjectId(assignmentId),
      };
    });

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    for (const item of normalizedAssignments) {
      const requirement = shift.workstationAssignments.id(item.requirementId);
      const assignment = requirement?.assignments.id(item.assignmentId);
      if (
        !requirement ||
        !assignment ||
        assignment.workerId.toString() !== requesterWorker._id.toString()
      ) {
        res.status(400).json({
          message: 'One or more affected assignments do not belong to this worker on the requested shift.',
        });
        return;
      }
    }

    // Time-off requests route directly to 'pending' for manager review
    const newRequest = await ScheduleRequest.create({
      requestType: 'time_off',
      requesterWorkerId: requesterWorker._id,
      shiftId: new mongoose.Types.ObjectId(shiftId),
      affectedAssignmentIds: normalizedAssignments,
      reason: typeof reason === 'string' ? reason : '',
      status: 'pending',
    });

    await recordAudit(req, {
      action: 'create',
      resourceType: 'ScheduleRequest',
      resourceId: String(newRequest._id),
      after: newRequest,
    });

    // Notify all active managers asynchronously
    await triggerTimeOffCreated(newRequest);

    res.status(201).json({
      message: 'Time-off request submitted successfully.',
      request: newRequest
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to create time-off request.' });
  }
};

// ---------------------------------------------------------------------------
// 3. CREATE SWAP REQUEST
// ---------------------------------------------------------------------------
export const createSwapRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const { targetWorkerId, requesterAssignment, targetAssignment, reason } = req.body;

    if (!targetWorkerId || !requesterAssignment || !targetAssignment) {
      res.status(400).json({
        message: 'Missing required swap payload fields (targetWorkerId, requesterAssignment, targetAssignment).'
      });
      return;
    }

    const requesterWorker = await Worker.findOne({ _id: account.profile });
    if (!requesterWorker) {
      res.status(404).json({ message: 'Requester worker profile not found.' });
      return;
    }

    // Resolve target worker profile by Mongo _id or custom userID
    const targetQuery = mongoose.Types.ObjectId.isValid(targetWorkerId)
      ? { _id: targetWorkerId }
      : { userID: targetWorkerId };
    
    const targetWorker = await Worker.findOne(targetQuery);
    if (!targetWorker) {
      res.status(404).json({ message: 'Target worker profile not found.' });
      return;
    }

    const requesterShiftId =
      requesterAssignment.shiftId || requesterAssignment.shiftID;
    const targetShiftId =
      targetAssignment.shiftId || targetAssignment.shiftID;
    const requesterRequirementId =
      requesterAssignment.requirementId ||
      requesterAssignment.workstationAssignmentId;
    const targetRequirementId =
      targetAssignment.requirementId ||
      targetAssignment.workstationAssignmentId;

    if (
      !mongoose.Types.ObjectId.isValid(requesterShiftId) ||
      !mongoose.Types.ObjectId.isValid(targetShiftId) ||
      !mongoose.Types.ObjectId.isValid(requesterRequirementId) ||
      !mongoose.Types.ObjectId.isValid(requesterAssignment.assignmentId) ||
      !mongoose.Types.ObjectId.isValid(targetRequirementId) ||
      !mongoose.Types.ObjectId.isValid(targetAssignment.assignmentId)
    ) {
      res.status(400).json({ message: 'Swap payload contains invalid shift or assignment identifiers.' });
      return;
    }

    

    const [requesterShift, targetShift] = await Promise.all([
      Shift.findById(requesterShiftId),
      Shift.findById(targetShiftId),
    ]);
    if (!requesterShift || !targetShift) {
      res.status(404).json({ message: 'One or both shifts for the swap were not found.' });
      return;
    }

    const requesterRequirement =
      requesterShift.workstationAssignments.id(requesterRequirementId);
    const requesterAssignmentRecord =
      requesterRequirement?.assignments.id(requesterAssignment.assignmentId);
    const targetRequirement =
      targetShift.workstationAssignments.id(targetRequirementId);
    const targetAssignmentRecord =
      targetRequirement?.assignments.id(targetAssignment.assignmentId);

    if (
      !requesterRequirement ||
      !requesterAssignmentRecord ||
      requesterAssignmentRecord.workerId.toString() !== requesterWorker._id.toString() ||
      !targetRequirement ||
      !targetAssignmentRecord ||
      targetAssignmentRecord.workerId.toString() !== targetWorker._id.toString()
    ) {
      res.status(400).json({
        message: 'The requester and target assignments must belong to the selected workers.',
      });
      return;
    }

    if (String(requesterWorker._id) === String(targetWorker._id)) {
  res.status(400).json({ message: 'Cannot swap shifts with yourself.' });
  return;
}

// 1. Validate workstation proficiencies & accommodations for both workers
await Promise.all([
  validateWorkerForWorkstation({
    workerId: targetWorker._id,
    workstationId: requesterRequirement.workstationId,
  }),
  validateWorkerForWorkstation({
    workerId: requesterWorker._id,
    workstationId: targetRequirement.workstationId,
  }),
]);

// 2. Ensure neither worker ends up with an overlapping shift or workstation assignment
const [targetConflict, requesterConflict] = await Promise.all([
  workerHasAssignmentConflict({
    workerId: targetWorker._id,
    startsAt: requesterAssignmentRecord.startsAt,
    endsAt: requesterAssignmentRecord.endsAt,
    excludeAssignmentIds: [targetAssignmentRecord._id],
  }),
  workerHasAssignmentConflict({
    workerId: requesterWorker._id,
    startsAt: targetAssignmentRecord.startsAt,
    endsAt: targetAssignmentRecord.endsAt,
    excludeAssignmentIds: [requesterAssignmentRecord._id],
  }),
]);

if (targetConflict) {
  res.status(409).json({
    message: 'Target worker already has an overlapping assignment during the requested shift.',
  });
  return;
}

if (requesterConflict) {
  res.status(409).json({
    message: 'You already have an overlapping assignment during the target shift.',
  });
  return;
}

    // Swaps begin in 'peer_pending' status until accepted by peer
    const newSwap = await ScheduleRequest.create({
      requestType: 'swap',
      requesterWorkerId: requesterWorker._id,
      shiftId: requesterShift._id,
      targetWorkerId: targetWorker._id,
      targetShiftId: targetShift._id,
      status: 'peer_pending',
      affectedAssignmentIds: [
        {
          requirementId: requesterRequirement._id,
          assignmentId: new mongoose.Types.ObjectId(requesterAssignment.assignmentId),
          targetRequirementId: targetRequirement._id,
          targetAssignmentId: new mongoose.Types.ObjectId(targetAssignment.assignmentId),
        },
      ],
      reason: typeof reason === 'string' ? reason : '',
    });

    await recordAudit(req, {
      action: 'create',
      resourceType: 'ScheduleRequest',
      resourceId: String(newSwap._id),
      after: newSwap,
    });

    // Notify target peer about the trade invitation
    await triggerSwapInitiated(newSwap);

    res.status(201).json({
      message: 'Swap request initiated. Waiting for peer acceptance.',
      request: newSwap
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to initiate swap request.' });
  }
};

// ---------------------------------------------------------------------------
// 4. HANDLE PEER ACTION (Accept / Decline)
// ---------------------------------------------------------------------------
export const handlePeerAction = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { action } = req.body; // 'accept' or 'decline'

    if (!['accept', 'decline'].includes(action)) {
      res.status(400).json({ message: 'Invalid action. Must be "accept" or "decline".' });
      return;
    }

    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const currentWorker = await Worker.findOne({ _id: account.profile });
    if (!currentWorker) {
      res.status(404).json({ message: 'Worker profile not found.' });
      return;
    }

    const request = await ScheduleRequest.findById(id);
    if (!request) {
      res.status(404).json({ message: 'Schedule request not found.' });
      return;
    }

    if (request.requestType !== 'swap') {
      res.status(400).json({ message: 'Peer action only applies to SWAP requests.' });
      return;
    }

    if (request.status !== 'peer_pending') {
      res.status(400).json({ message: `Cannot perform peer action on request in status: ${request.status}` });
      return;
    }

    // Ensure only the designated target worker can accept/decline
    if (request.targetWorkerId?.toString() !== currentWorker._id.toString()) {
      res.status(403).json({ message: 'You are not authorized to respond to this swap request.' });
      return;
    }

    const accepted = action === 'accept';

    // Transition status: peer acceptance moves request to 'pending' (manager review), decline sets to 'rejected'
    const before = request.toObject();
    request.status = accepted ? 'pending' : 'rejected';
    if (!accepted) {
      request.managerNotes = 'Declined by peer worker';
    }
    await request.save();
    await recordAudit(req, {
      action: 'update',
      resourceType: 'ScheduleRequest',
      resourceId: String(request._id),
      before,
      after: request,
    });

    // Trigger notification: notifies managers if accepted, or requester if declined
    await triggerPeerSwapResponse(request, accepted);

    res.status(200).json({
      message: accepted ? 'Swap accepted and forwarded to manager for approval.' : 'Swap request declined.',
      request
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to handle peer action.' });
  }
};

// ---------------------------------------------------------------------------
// 5. GET SCHEDULE REQUESTS
// ---------------------------------------------------------------------------
export const getScheduleRequests = async (req: Request, res: Response): Promise<void> => {
  try {
    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const { status, type } = req.query;
    const query: Record<string, any> = {};

    if (status) query.status = status;
    if (type) {
      if (!['time_off', 'swap'].includes(String(type))) {
        res.status(400).json({ message: 'type must be time_off or swap.' });
        return;
      }
      query.requestType = type;
    }

    // Workers see requests where they are requester or target; Managers see all requests
    if (account.accountType === 'Worker') {
      const worker = await Worker.findOne({ _id: account.profile });
      if (worker) {
        query.$or = [{ requesterWorkerId: worker._id }, { targetWorkerId: worker._id }];
      }
    }

    const requests = await ScheduleRequest.find(query)
      .sort({ createdAt: -1 })
      .populate('requesterWorkerId', 'userID name email designation')
      .populate('targetWorkerId', 'userID name email designation')
      .populate('reviewedBy', 'username accountType')
      .lean();

    res.status(200).json({ count: requests.length, requests });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to retrieve schedule requests.' });
  }
};

// ---------------------------------------------------------------------------
// 6. REVIEW SCHEDULE REQUEST (Manager Decision)
// ---------------------------------------------------------------------------
export const reviewScheduleRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { decision, rejectionReason } = req.body; // 'approve' or 'reject'

    if (!['approve', 'reject'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be "approve" or "reject".' });
      return;
    }

    const account = req.user;
    if (!account) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    if (decision === 'approve') {
      // Execute atomic schedule mutation transaction (pull worker or swap assignments)
      const updatedRequest = await ScheduleMutationService.approveRequest(
        id,
        account._id.toString(),
        req
      );
      res.status(200).json({ message: 'Schedule request approved and schedule updated.', request: updatedRequest });
    } else {
      const request = await ScheduleRequest.findById(id);
      if (!request) {
        res.status(404).json({ message: 'Request not found.' });
        return;
      }

      const before = request.toObject();
      request.status = 'rejected';
      request.reviewedBy = new mongoose.Types.ObjectId(account._id.toString());
      request.reviewedAt = new Date();
      request.managerNotes = rejectionReason || 'Rejected by manager';
      await request.save();
      await recordAudit(req, {
        action: 'update',
        resourceType: 'ScheduleRequest',
        resourceId: String(request._id),
        before,
        after: request,
      });

      res.status(200).json({ message: 'Schedule request rejected.', request });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to review schedule request.' });
  }
};