/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request } from 'express';
import { ScheduleMutationService } from '../../src/utils/scheduleMutationService';
import { ScheduleRequest } from '../../src/models/ScheduleRequest';
import { Shift } from '../../src/models/shift';
import * as auditTrail from '../../src/utils/auditTrail';

describe('ScheduleMutationService', () => {
  let mockSession: any;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSession = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
    };
    vi.spyOn(mongoose, 'startSession').mockResolvedValue(mockSession);
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
    vi.spyOn(auditTrail, 'flushAuditLogs').mockImplementation(() => {});
    vi.spyOn(auditTrail, 'discardAuditLogs').mockImplementation(() => {});
  });

  it('pulls worker assignment on time_off approval and commits transaction', async () => {
    const requestId = new mongoose.Types.ObjectId();
    const reviewerId = new mongoose.Types.ObjectId();
    const requesterWorkerId = new mongoose.Types.ObjectId();
    const shiftId = new mongoose.Types.ObjectId();
    const requirementId = new mongoose.Types.ObjectId();
    const assignmentId = new mongoose.Types.ObjectId();

    const requestDoc: any = {
      _id: requestId,
      requestType: 'time_off',
      status: 'pending',
      requesterWorkerId,
      shiftId,
      affectedAssignmentIds: [{ requirementId, assignmentId }],
      save: vi.fn().mockResolvedValue(true),
      toObject: () => ({ status: 'pending' }),
    };

    vi.spyOn(ScheduleRequest, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue(requestDoc),
    } as any);

    vi.spyOn(Shift, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({ _id: shiftId, workstationAssignments: [] }),
    } as any);

    const updateSpy = vi.spyOn(Shift, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);

    const req = {} as Request;
    const result = await ScheduleMutationService.approveRequest(
      requestId.toString(),
      reviewerId.toString(),
      req
    );

    expect(updateSpy).toHaveBeenCalledOnce();
    expect(result.status).toBe('approved');
    expect(mockSession.commitTransaction).toHaveBeenCalledOnce();
    expect(auditTrail.flushAuditLogs).toHaveBeenCalledWith(req);
    expect(mockSession.endSession).toHaveBeenCalledOnce();
  });

  it('swaps both worker assignments on 1-to-1 swap approval and commits transaction', async () => {
    const requestId = new mongoose.Types.ObjectId();
    const reviewerId = new mongoose.Types.ObjectId();
    const requesterWorkerId = new mongoose.Types.ObjectId();
    const targetWorkerId = new mongoose.Types.ObjectId();
    const shiftId = new mongoose.Types.ObjectId();
    const targetShiftId = new mongoose.Types.ObjectId();
    const reqId = new mongoose.Types.ObjectId();
    const assignId = new mongoose.Types.ObjectId();
    const tgtReqId = new mongoose.Types.ObjectId();
    const tgtAssignId = new mongoose.Types.ObjectId();

    const requestDoc: any = {
      _id: requestId,
      requestType: 'swap',
      status: 'pending',
      requesterWorkerId,
      targetWorkerId,
      shiftId,
      targetShiftId,
      affectedAssignmentIds: [
        {
          requirementId: reqId,
          assignmentId: assignId,
          targetRequirementId: tgtReqId,
          targetAssignmentId: tgtAssignId,
        },
      ],
      save: vi.fn().mockResolvedValue(true),
      toObject: () => ({ status: 'pending' }),
    };

    vi.spyOn(ScheduleRequest, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue(requestDoc),
    } as any);

    vi.spyOn(Shift, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({ _id: shiftId }),
    } as any);

    const updateSpy = vi.spyOn(Shift, 'updateOne').mockResolvedValue({ modifiedCount: 1 } as any);

    const req = {} as Request;
    const result = await ScheduleMutationService.approveRequest(
      requestId.toString(),
      reviewerId.toString(),
      req
    );

    expect(updateSpy).toHaveBeenCalledTimes(2);
    expect(result.status).toBe('approved');
    expect(mockSession.commitTransaction).toHaveBeenCalledOnce();
  });

  it('aborts transaction and discards audit logs if request is not pending', async () => {
    const requestId = new mongoose.Types.ObjectId();
    const reviewerId = new mongoose.Types.ObjectId();

    vi.spyOn(ScheduleRequest, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: requestId,
        status: 'peer_pending',
      }),
    } as any);

    const req = {} as Request;
    await expect(
      ScheduleMutationService.approveRequest(requestId.toString(), reviewerId.toString(), req)
    ).rejects.toThrow('Cannot approve request in status: peer_pending');

    expect(mockSession.abortTransaction).toHaveBeenCalledOnce();
    expect(auditTrail.discardAuditLogs).toHaveBeenCalledWith(req);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledOnce();
  });
});