/**
 * @fileoverview Service for executing atomic schedule mutations (Time-Off & Swaps).
 * @module services/scheduleMutationService.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import mongoose from 'mongoose';
import { Shift } from '../models/shift';
import { ScheduleRequest, IScheduleRequest } from '../models/ScheduleRequest';
import type { Request } from 'express';
import { discardAuditLogs, flushAuditLogs, recordAudit } from './auditTrail';

export class ScheduleMutationService {
  /**
   * Executes atomic Mongoose transaction to mutate the schedule based on request type
   */
  static async approveRequest(
    requestId: string,
    reviewerAccountId: string,
    req: Request
  ): Promise<IScheduleRequest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const request = await ScheduleRequest.findById(requestId).session(session);

      if (!request) {
        throw new Error('Schedule request not found.');
      }

      if (request.status !== 'pending') {
        throw new Error(`Cannot approve request in status: ${request.status}`);
      }

      const before = request.toObject();
      if (request.requestType === 'time_off') {
        await this.handleTimeOffApproval(request, session, req);
      } else if (request.requestType === 'swap') {
        await this.handleSwapApproval(request, session, req);
      }

      request.status = 'approved';
      request.reviewedBy = new mongoose.Types.ObjectId(reviewerAccountId);
      request.reviewedAt = new Date();
      await request.save({ session });
      await recordAudit(req, {
        action: 'update',
        resourceType: 'ScheduleRequest',
        resourceId: String(request._id),
        before,
        after: request,
        session,
      });

      await session.commitTransaction();
      flushAuditLogs(req);
      return request;
    } catch (error) {
      await session.abortTransaction();
      discardAuditLogs(req);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Pulls worker assignment out of affected shift workstation subdocuments
   */
  private static async handleTimeOffApproval(
    request: IScheduleRequest,
    session: mongoose.ClientSession,
    req: Request
  ): Promise<void> {
    for (const item of request.affectedAssignmentIds) {
      const before = await Shift.findById(request.shiftId).session(session);
      const result = await Shift.updateOne(
        {
          _id: request.shiftId,
          'workstationAssignments._id': item.requirementId
        },
        {
          $pull: {
            'workstationAssignments.$[ws].assignments': {
              _id: item.assignmentId,
              workerId: request.requesterWorkerId
            }
          }
        },
        {
          arrayFilters: [{ 'ws._id': item.requirementId }],
          session
        }
      );

      if (result.modifiedCount > 0 && before) {
        const after = await Shift.findById(request.shiftId).session(session);
        if (after) {
          await recordAudit(req, {
            action: 'update',
            resourceType: 'Shift',
            resourceId: String(after._id),
            before,
            after,
            session,
          });
        }
      }
    }
  }

  /**
   * Atomically reassigns workstation assignments between requester and target worker
   */
  private static async handleSwapApproval(
    request: IScheduleRequest,
    session: mongoose.ClientSession,
    req: Request
  ): Promise<void> {
    if (!request.targetWorkerId) {
      throw new Error('Invalid swap request: Target worker ID is required.');
    }

    // Step 1: Reassign Requester's primary shift slot to Target Worker
    for (const item of request.affectedAssignmentIds) {
      const before = await Shift.findById(request.shiftId).session(session);
      const res1 = await Shift.updateOne(
        {
          _id: request.shiftId,
          'workstationAssignments._id': item.requirementId,
          'workstationAssignments.assignments._id': item.assignmentId
        },
        {
          $set: {
            'workstationAssignments.$[ws].assignments.$[assign].workerId': request.targetWorkerId
          }
        },
        {
          arrayFilters: [
            { 'ws._id': item.requirementId },
            { 'assign._id': item.assignmentId }
          ],
          session
        }
      );

      if (res1.modifiedCount === 0) {
        throw new Error('Failed to update requester assignment during shift swap.');
      }
      if (before) {
        const after = await Shift.findById(request.shiftId).session(session);
        if (after) {
          await recordAudit(req, {
            action: 'update',
            resourceType: 'Shift',
            resourceId: String(after._id),
            before,
            after,
            session,
          });
        }
      }
    }

    // Step 2: If 1-to-1 swap (targetShiftId exists), reassign Target Worker's slot to Requester
    if (request.targetShiftId) {
      const before = await Shift.findById(request.targetShiftId).session(session);
      const targetAssignment = request.affectedAssignmentIds.find(
        (item) => item.targetRequirementId && item.targetAssignmentId
      );
      if (!targetAssignment?.targetRequirementId || !targetAssignment.targetAssignmentId) {
        throw new Error('Target shift assignment identifiers are missing from the swap request.');
      }
      const res2 = await Shift.updateOne(
        {
          _id: request.targetShiftId,
          'workstationAssignments._id': targetAssignment.targetRequirementId,
          'workstationAssignments.assignments._id': targetAssignment.targetAssignmentId
        },
        {
          $set: {
            'workstationAssignments.$[ws].assignments.$[assign].workerId': request.requesterWorkerId
          }
        },
        {
          arrayFilters: [
            { 'ws._id': targetAssignment.targetRequirementId },
            { 'assign._id': targetAssignment.targetAssignmentId }
          ],
          session
        }
      );

      if (res2.modifiedCount === 0) {
        throw new Error('Failed to update target worker assignment during shift swap.');
      }
      if (before) {
        const after = await Shift.findById(request.targetShiftId).session(session);
        if (after) {
          await recordAudit(req, {
            action: 'update',
            resourceType: 'Shift',
            resourceId: String(after._id),
            before,
            after,
            session,
          });
        }
      }
    }
  }
}