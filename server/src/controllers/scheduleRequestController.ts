/**
 * @fileoverview Controller for managing schedule requests, including time-off and swap requests.
 * @module controllers/scheduleRequestController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ScheduleRequest } from '../models/ScheduleRequest';
import { Shift } from '../models/shift';
import { Worker } from '../models/Profiles';

interface AuthRequest extends Request {
  user?: any;
}

// Helper: Extract worker profile ObjectId from authenticated account context
const getWorkerIdFromReq = async (req: AuthRequest): Promise<mongoose.Types.ObjectId | null> => {
  const accountProfile = req.user?.profile;
  if (!accountProfile) return null;
  return new mongoose.Types.ObjectId(String(accountProfile));
};

// Helper: Check if a worker is already scheduled across any shifts during a time window
const isWorkerBookedDuring = async (
  workerId: mongoose.Types.ObjectId,
  startsAt: Date,
  endsAt: Date,
  excludeShiftId?: mongoose.Types.ObjectId
): Promise<boolean> => {
  const filter: Record<string, any> = {
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
    'workstationAssignments.assignments.workerId': workerId,
  };

  if (excludeShiftId) {
    filter._id = { $ne: excludeShiftId };
  }

  const conflictingShift = await Shift.findOne(filter).select('_id').lean();
  return Boolean(conflictingShift);
};

// ---------------------------------------------------------------------------
// 1. GET ELIGIBLE PEERS (Workers free during this shift window)
// ---------------------------------------------------------------------------
export const getEligiblePeersForSwap = async (req: Request, res: Response): Promise<void> => {
  try {
    const { shiftId } = req.query;
    if (!shiftId || !mongoose.Types.ObjectId.isValid(String(shiftId))) {
      res.status(400).json({ message: 'A valid shiftId query parameter is required.' });
      return;
    }

    const shift = await Shift.findById(shiftId).lean();
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    const requesterWorkerId = await getWorkerIdFromReq(req);

    // Find all shifts overlapping this shift window
    const overlappingShifts = await Shift.find({
      startsAt: { $lt: shift.endsAt },
      endsAt: { $gt: shift.startsAt },
    }).lean();

    // Extract all worker IDs occupied during this time
    const busyWorkerIdSet = new Set<string>();
    overlappingShifts.forEach((s) => {
      s.workstationAssignments?.forEach((wa: any) => {
        wa.assignments?.forEach((a: any) => {
          if (a.workerId) {
            busyWorkerIdSet.add(a.workerId.toString());
          }
        });
      });
    });

    if (requesterWorkerId) {
      busyWorkerIdSet.add(requesterWorkerId.toString());
    }

    // Return active workers not in the busy set
    const eligibleWorkers = await Worker.find({
      _id: { $nin: Array.from(busyWorkerIdSet).map((id) => new mongoose.Types.ObjectId(id)) },
      isActive: { $ne: false },
    })
      .select('name email designation userID')
      .lean();

    res.status(200).json({ eligibleWorkers });
  } catch (error: any) {
    console.error('Error fetching eligible peers:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch eligible peers.' });
  }
};

// ---------------------------------------------------------------------------
// 2. SUBMIT TIME-OFF REQUEST
// ---------------------------------------------------------------------------
export const createTimeOffRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const { shiftId, reason } = req.body;
    const requesterWorkerId = await getWorkerIdFromReq(req);

    if (!requesterWorkerId) {
      res.status(403).json({ message: 'Authenticated user has no associated worker profile.' });
      return;
    }

    if (!shiftId || !mongoose.Types.ObjectId.isValid(shiftId)) {
      res.status(400).json({ message: 'Valid shiftId is required.' });
      return;
    }

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Shift not found.' });
      return;
    }

    // Rule 3: Immutability of historical shifts
    if (new Date(shift.startsAt) < new Date()) {
      res.status(400).json({ message: 'Cannot request time off for past shifts.' });
      return;
    }

    // Rule 2: Duplicate pending block
    const existingPending = await ScheduleRequest.findOne({
      requesterWorkerId,
      shiftId,
      status: { $in: ['pending', 'peer_pending'] },
    });
    if (existingPending) {
      res.status(409).json({ message: 'A pending request already exists for this shift.' });
      return;
    }

    // Locate worker's assignments on this shift
    const affectedAssignmentIds: { requirementId: mongoose.Types.ObjectId; assignmentId: mongoose.Types.ObjectId }[] = [];
    shift.workstationAssignments.forEach((wa: any) => {
      wa.assignments.forEach((a: any) => {
        if (a.workerId.toString() === requesterWorkerId.toString()) {
          affectedAssignmentIds.push({
            requirementId: wa._id,
            assignmentId: a._id,
          });
        }
      });
    });

    if (affectedAssignmentIds.length === 0) {
      res.status(400).json({ message: 'You are not assigned to any workstations on this shift.' });
      return;
    }

    const newRequest = await ScheduleRequest.create({
      requestType: 'time_off',
      status: 'pending', // Direct to manager
      requesterWorkerId,
      shiftId,
      affectedAssignmentIds,
      reason: reason || '',
    });

    res.status(201).json({
      message: 'Time-off request submitted successfully.',
      request: newRequest,
    });
  } catch (error: any) {
    console.error('Error creating time-off request:', error);
    res.status(500).json({ message: error.message || 'Failed to submit time-off request.' });
  }
};

// ---------------------------------------------------------------------------
// 3. SUBMIT SHIFT SWAP REQUEST (Two-Step: Starts as peer_pending)
// ---------------------------------------------------------------------------
export const createSwapRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const { shiftId, targetWorkerId, targetShiftId, reason } = req.body;
    const requesterWorkerId = await getWorkerIdFromReq(req);

    if (!requesterWorkerId) {
      res.status(403).json({ message: 'Authenticated user has no associated worker profile.' });
      return;
    }

    if (!shiftId || !targetWorkerId) {
      res.status(400).json({ message: 'shiftId and targetWorkerId are required.' });
      return;
    }

    if (requesterWorkerId.toString() === String(targetWorkerId)) {
      res.status(400).json({ message: 'Cannot initiate a shift swap with yourself.' });
      return;
    }

    const shift = await Shift.findById(shiftId);
    if (!shift) {
      res.status(404).json({ message: 'Requester shift not found.' });
      return;
    }

    // Rule 3: Past shifts check
    if (new Date(shift.startsAt) < new Date()) {
      res.status(400).json({ message: 'Cannot swap shifts that are in the past.' });
      return;
    }

    // Rule 2: Prevent multiple concurrent requests on the same shift
    const existingPending = await ScheduleRequest.findOne({
      requesterWorkerId,
      shiftId,
      status: { $in: ['pending', 'peer_pending'] },
    });
    if (existingPending) {
      res.status(409).json({ message: 'A pending request already exists for this shift.' });
      return;
    }

    // Rule 1: Prevent double-booking target worker during this shift
    const isTargetBusy = await isWorkerBookedDuring(
      new mongoose.Types.ObjectId(String(targetWorkerId)),
      shift.startsAt,
      shift.endsAt,
      shift._id
    );
    if (isTargetBusy) {
      res.status(400).json({ message: 'The selected worker is already scheduled during this shift window.' });
      return;
    }

    // If mutual 2-way swap, verify requester is not busy during target's shift
    if (targetShiftId) {
      const targetShift = await Shift.findById(targetShiftId);
      if (!targetShift) {
        res.status(404).json({ message: 'Target shift not found.' });
        return;
      }

      const isRequesterBusy = await isWorkerBookedDuring(
        requesterWorkerId,
        targetShift.startsAt,
        targetShift.endsAt,
        targetShift._id
      );
      if (isRequesterBusy) {
        res.status(400).json({ message: 'You are already scheduled during the target shift window.' });
        return;
      }
    }

    // Find requester assignments to pass over
    const affectedAssignmentIds: { requirementId: mongoose.Types.ObjectId; assignmentId: mongoose.Types.ObjectId }[] = [];
    shift.workstationAssignments.forEach((wa: any) => {
      wa.assignments.forEach((a: any) => {
        if (a.workerId.toString() === requesterWorkerId.toString()) {
          affectedAssignmentIds.push({
            requirementId: wa._id,
            assignmentId: a._id,
          });
        }
      });
    });

    if (affectedAssignmentIds.length === 0) {
      res.status(400).json({ message: 'You are not assigned to any workstations on this shift.' });
      return;
    }

    // Initialize two-step flow with peer_pending
    const newRequest = await ScheduleRequest.create({
      requestType: 'swap',
      status: 'peer_pending',
      requesterWorkerId,
      shiftId,
      targetWorkerId,
      targetShiftId: targetShiftId || null,
      affectedAssignmentIds,
      reason: reason || '',
    });

    res.status(201).json({
      message: 'Swap offer sent to peer for confirmation.',
      request: newRequest,
    });
  } catch (error: any) {
    console.error('Error creating swap request:', error);
    res.status(500).json({ message: error.message || 'Failed to submit swap request.' });
  }
};

// ---------------------------------------------------------------------------
// 4. PEER ACTION (Target worker accepts or declines swap)
// ---------------------------------------------------------------------------
export const handlePeerAction = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { action } = req.body; // 'accept' | 'decline'
    const currentWorkerId = await getWorkerIdFromReq(req);

    if (!['accept', 'decline'].includes(action)) {
      res.status(400).json({ message: "Action must be either 'accept' or 'decline'." });
      return;
    }

    const requestDoc = await ScheduleRequest.findById(id);
    if (!requestDoc) {
      res.status(404).json({ message: 'Request not found.' });
      return;
    }

    if (requestDoc.status !== 'peer_pending') {
      res.status(400).json({ message: `Cannot act on request with status: ${requestDoc.status}` });
      return;
    }

    // Ensure only designated target worker can accept/decline
    if (requestDoc.targetWorkerId?.toString() !== currentWorkerId?.toString()) {
      res.status(403).json({ message: 'You are not the designated recipient of this swap request.' });
      return;
    }

    if (action === 'decline') {
      requestDoc.status = 'rejected';
      await requestDoc.save();
      res.status(200).json({ message: 'Swap offer declined.', request: requestDoc });
      return;
    }

    // Accepted: Promote to pending manager review
    requestDoc.status = 'pending';
    await requestDoc.save();

    res.status(200).json({
      message: 'Swap offer accepted. Forwarded to manager for final approval.',
      request: requestDoc,
    });
  } catch (error: any) {
    console.error('Error handling peer action:', error);
    res.status(500).json({ message: error.message || 'Failed to process peer response.' });
  }
};

// ---------------------------------------------------------------------------
// 5. GET REQUESTS (Filter by status, role, worker)
// ---------------------------------------------------------------------------
export const getScheduleRequests = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, requestType, mine } = req.query;
    const query: Record<string, any> = {};

    if (status) query.status = status;
    if (requestType) query.requestType = requestType;

    // Filter to only user's requests or requests directed at them
    if (mine === 'true') {
      const workerId = await getWorkerIdFromReq(req);
      if (workerId) {
        query.$or = [{ requesterWorkerId: workerId }, { targetWorkerId: workerId }];
      }
    }

    const requests = await ScheduleRequest.find(query)
      .populate('requesterWorkerId', 'name designation userID')
      .populate('targetWorkerId', 'name designation userID')
      .populate('shiftId', 'name startsAt endsAt')
      .populate('targetShiftId', 'name startsAt endsAt')
      .populate('reviewedBy', 'username accountType')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ count: requests.length, requests });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to fetch schedule requests.' });
  }
};

// ---------------------------------------------------------------------------
// 6. MANAGER REVIEW (Approval triggers atomic schedule mutation)
// ---------------------------------------------------------------------------
export const reviewScheduleRequest = async (req: AuthRequest, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;
    const { decision, managerNotes } = req.body; // decision: 'approved' | 'rejected'
    const reviewerAccountId = req.user?._id || req.user?.id || req.user?.accountId;

    if (!['approved', 'rejected'].includes(decision)) {
      res.status(400).json({ message: "Decision must be either 'approved' or 'rejected'." });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    const requestDoc = await ScheduleRequest.findById(id).session(session);
    if (!requestDoc) {
      res.status(404).json({ message: 'Schedule request not found.' });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    if (requestDoc.status !== 'pending') {
      res.status(400).json({ message: `Cannot review request currently in status: ${requestDoc.status}` });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // Rejection branch
    if (decision === 'rejected') {
      requestDoc.status = 'rejected';
      requestDoc.managerNotes = managerNotes || '';
      requestDoc.reviewedBy = reviewerAccountId;
      requestDoc.reviewedAt = new Date();
      await requestDoc.save({ session });

      await session.commitTransaction();
      session.endSession();
      res.status(200).json({ message: 'Request rejected.', request: requestDoc });
      return;
    }

    // --- APPROVAL BRANCH ---
    const shift = await Shift.findById(requestDoc.shiftId).session(session);
    if (!shift) {
      throw new Error('Associated shift no longer exists.');
    }

    if (requestDoc.requestType === 'time_off') {
      // Remove worker assignments from workstation slots (leaves slot open for replacement)
      shift.workstationAssignments.forEach((wa: any) => {
        wa.assignments = wa.assignments.filter(
          (a: any) => a.workerId.toString() !== requestDoc.requesterWorkerId.toString()
        );
      });
      shift.updatedBy = reviewerAccountId;
      await shift.save({ session });
    } else if (requestDoc.requestType === 'swap') {
      // Transfer requester's assignment slots to targetWorkerId
      shift.workstationAssignments.forEach((wa: any) => {
        wa.assignments.forEach((a: any) => {
          if (a.workerId.toString() === requestDoc.requesterWorkerId.toString()) {
            a.workerId = requestDoc.targetWorkerId;
          }
        });
      });
      shift.updatedBy = reviewerAccountId;
      await shift.save({ session });

      // If mutual swap, update targetShift slots to requesterWorkerId
      if (requestDoc.targetShiftId) {
        const targetShift = await Shift.findById(requestDoc.targetShiftId).session(session);
        if (targetShift) {
          targetShift.workstationAssignments.forEach((wa: any) => {
            wa.assignments.forEach((a: any) => {
              if (a.workerId.toString() === requestDoc.targetWorkerId.toString()) {
                a.workerId = requestDoc.requesterWorkerId;
              }
            });
          });
          targetShift.updatedBy = reviewerAccountId;
          await targetShift.save({ session });
        }
      }
    }

    requestDoc.status = 'approved';
    requestDoc.managerNotes = managerNotes || '';
    requestDoc.reviewedBy = reviewerAccountId;
    requestDoc.reviewedAt = new Date();
    await requestDoc.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      message: `Request approved and schedule updated successfully.`,
      request: requestDoc,
    });
  } catch (error: any) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error reviewing request:', error);
    res.status(500).json({ message: error.message || 'Failed to review schedule request.' });
  }
};