/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import * as validation from '../../src/utils/shiftValidation';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendManagerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../src/utils/scheduleEventTriggers', () => ({
  triggerTimeOffCreated: vi.fn().mockResolvedValue(undefined),
  triggerSwapInitiated: vi.fn().mockResolvedValue(undefined),
  triggerPeerSwapResponse: vi.fn().mockResolvedValue(undefined),
}));

import {
  getEligiblePeersForSwap,
  createTimeOffRequest,
  createSwapRequest,
  handlePeerAction,
  getScheduleRequests,
  reviewScheduleRequest,
} from '../../src/controllers/scheduleRequestController';
import { ScheduleRequest } from '../../src/models/ScheduleRequest';
import { Shift } from '../../src/models/shift';
import { Worker } from '../../src/models/Profiles';
import { ScheduleMutationService } from '../../src/utils/scheduleMutationService';
import * as auditTrail from '../../src/utils/auditTrail';
import * as triggers from '../../src/utils/scheduleEventTriggers';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('scheduleRequestController', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
  });

  describe('getEligiblePeersForSwap', () => {
    it('returns active workers excluding the authenticated requester', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const peerId = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: workerId, name: 'Jordan' }),
      } as any);

      const findSpy = vi.spyOn(Worker, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          { _id: peerId, userID: 'WRK-002', name: 'Alex Rivera', designation: 'Operator' },
        ]),
      } as any);

      const req = { user: { profile: workerId } } as unknown as Request;
      const res = createMockRes();

      await getEligiblePeersForSwap(req, res);

      expect(findSpy).toHaveBeenCalledWith(
        { _id: { $ne: workerId }, isActive: true },
        'userID name email designation'
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        peers: [expect.objectContaining({ userID: 'WRK-002' })],
      });
    });
  });

  describe('createTimeOffRequest', () => {
    it('creates a pending time-off request when assignment belongs to requester', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const shiftId = new mongoose.Types.ObjectId();
      const requirementId = new mongoose.Types.ObjectId();
      const assignmentId = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: workerId } as any);
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            _id: requirementId,
            assignments: {
              id: vi.fn().mockReturnValue({
                _id: assignmentId,
                workerId,
              }),
            },
          }),
        },
      } as any);

      const createdDoc = {
        _id: new mongoose.Types.ObjectId(),
        requestType: 'time_off',
        status: 'pending',
      };
      vi.spyOn(ScheduleRequest, 'create').mockResolvedValue(createdDoc as any);

      const req = {
        user: { _id: new mongoose.Types.ObjectId(), profile: workerId, accountType: 'Worker' },
        body: {
          shiftId: shiftId.toString(),
          affectedAssignmentIds: [
            { requirementId: requirementId.toString(), assignmentId: assignmentId.toString() },
          ],
          reason: 'Doctor appointment',
        },
      } as unknown as Request;
      const res = createMockRes();

      await createTimeOffRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(triggers.triggerTimeOffCreated).toHaveBeenCalledWith(createdDoc);
    });

    it('returns 400 when assignment belongs to a different worker', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const otherWorkerId = new mongoose.Types.ObjectId();
      const shiftId = new mongoose.Types.ObjectId();
      const requirementId = new mongoose.Types.ObjectId();
      const assignmentId = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: workerId } as any);
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            assignments: {
              id: vi.fn().mockReturnValue({ workerId: otherWorkerId }),
            },
          }),
        },
      } as any);

      const req = {
        user: { profile: workerId },
        body: {
          shiftId: shiftId.toString(),
          affectedAssignmentIds: [
            { requirementId: requirementId.toString(), assignmentId: assignmentId.toString() },
          ],
        },
      } as unknown as Request;
      const res = createMockRes();

      await createTimeOffRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe('createSwapRequest', () => {
    it('creates a swap request in peer_pending status and notifies the peer', async () => {
      const requesterId = new mongoose.Types.ObjectId();
      const targetId = new mongoose.Types.ObjectId();
      const reqShiftId = new mongoose.Types.ObjectId();
      const tgtShiftId = new mongoose.Types.ObjectId();
      const reqReqId = new mongoose.Types.ObjectId();
      const reqAssignId = new mongoose.Types.ObjectId();
      const tgtReqId = new mongoose.Types.ObjectId();
      const tgtAssignId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);
      vi.spyOn(validation, 'workerHasAssignmentConflict').mockResolvedValue(false);

      vi.spyOn(Worker, 'findOne')
        .mockResolvedValueOnce({ _id: requesterId } as any)
        .mockResolvedValueOnce({ _id: targetId, userID: 'WRK-002' } as any);

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce({
          _id: reqShiftId,
          workstationAssignments: {
            id: vi.fn().mockReturnValue({
              _id: reqReqId,
              assignments: { id: vi.fn().mockReturnValue({ workerId: requesterId }) },
            }),
          },
        } as any)
        .mockResolvedValueOnce({
          _id: tgtShiftId,
          workstationAssignments: {
            id: vi.fn().mockReturnValue({
              _id: tgtReqId,
              assignments: { id: vi.fn().mockReturnValue({ workerId: targetId }) },
            }),
          },
        } as any);

      const createdSwap = {
        _id: new mongoose.Types.ObjectId(),
        requestType: 'swap',
        status: 'peer_pending',
      };
      vi.spyOn(ScheduleRequest, 'create').mockResolvedValue(createdSwap as any);

      const req = {
        user: { _id: new mongoose.Types.ObjectId(), profile: requesterId, accountType: 'Worker' },
        body: {
          targetWorkerId: 'WRK-002',
          requesterAssignment: {
            shiftId: reqShiftId.toString(),
            requirementId: reqReqId.toString(),
            assignmentId: reqAssignId.toString(),
          },
          targetAssignment: {
            shiftId: tgtShiftId.toString(),
            requirementId: tgtReqId.toString(),
            assignmentId: tgtAssignId.toString(),
          },
          reason: 'Class conflict',
        },
      } as unknown as Request;
      const res = createMockRes();

      await createSwapRequest(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(triggers.triggerSwapInitiated).toHaveBeenCalledWith(createdSwap);
    });
  });

  describe('handlePeerAction', () => {
    it('blocks non-target workers with 403', async () => {
      const imposterId = new mongoose.Types.ObjectId();
      const actualTargetId = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: imposterId } as any);
      vi.spyOn(ScheduleRequest, 'findById').mockResolvedValue({
        requestType: 'swap',
        status: 'peer_pending',
        targetWorkerId: actualTargetId,
      } as any);

      const req = {
        params: { id: new mongoose.Types.ObjectId().toString() },
        body: { action: 'accept' },
        user: { profile: imposterId },
      } as unknown as Request;
      const res = createMockRes();

      await handlePeerAction(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('transitions swap from peer_pending to pending when target peer accepts', async () => {
      const targetId = new mongoose.Types.ObjectId();
      const mockReqDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        requestType: 'swap',
        status: 'peer_pending',
        targetWorkerId: targetId,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ status: 'peer_pending' }),
      };

      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: targetId } as any);
      vi.spyOn(ScheduleRequest, 'findById').mockResolvedValue(mockReqDoc);

      const req = {
        params: { id: mockReqDoc._id.toString() },
        body: { action: 'accept' },
        user: { _id: new mongoose.Types.ObjectId(), profile: targetId, accountType: 'Worker' },
      } as unknown as Request;
      const res = createMockRes();

      await handlePeerAction(req, res);

      expect(mockReqDoc.status).toBe('pending');
      expect(mockReqDoc.save).toHaveBeenCalledOnce();
      expect(triggers.triggerPeerSwapResponse).toHaveBeenCalledWith(mockReqDoc, true);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('getScheduleRequests & reviewScheduleRequest', () => {
    it('scopes Worker queries to requests where they are requester or target', async () => {
      const workerId = new mongoose.Types.ObjectId();
      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: workerId } as any);

      const chain = {
        sort: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue([]),
      };
      const findSpy = vi.spyOn(ScheduleRequest, 'find').mockReturnValue(chain as any);

      const req = {
        user: { accountType: 'Worker', profile: workerId },
        query: { status: 'pending' },
      } as unknown as Request;
      const res = createMockRes();

      await getScheduleRequests(req, res);

      expect(findSpy).toHaveBeenCalledWith({
        status: 'pending',
        $or: [{ requesterWorkerId: workerId }, { targetWorkerId: workerId }],
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('delegates approval to ScheduleMutationService.approveRequest', async () => {
      const requestId = new mongoose.Types.ObjectId().toString();
      const reviewerId = new mongoose.Types.ObjectId();
      const approvedDoc = { _id: requestId, status: 'approved' };

      const approveSpy = vi
        .spyOn(ScheduleMutationService, 'approveRequest')
        .mockResolvedValue(approvedDoc as any);

      const req = {
        params: { id: requestId },
        body: { decision: 'approve' },
        user: { _id: reviewerId, accountType: 'Manager' },
      } as unknown as Request;
      const res = createMockRes();

      await reviewScheduleRequest(req, res);

      expect(approveSpy).toHaveBeenCalledWith(requestId, reviewerId.toString(), req);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});