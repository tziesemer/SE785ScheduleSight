/**
 * @fileoverview Service for executing atomic schedule mutations (Time-Off & Swaps).
 * @module services/scheduleMutationService.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import mongoose from 'mongoose';
import { Shift } from '../models/shift';
import { ScheduleRequest, IScheduleRequest } from '../models/ScheduleRequest';

export class ScheduleMutationService {
  /**
   * Executes atomic Mongoose transaction to mutate the schedule based on request type
   */
  static async approveRequest(requestId: string, reviewerAccountId: string): Promise<IScheduleRequest> {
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

      if (request.requestType === 'time_off') {
        await this.handleTimeOffApproval(request, session);
      } else if (request.requestType === 'swap') {
        await this.handleSwapApproval(request, session);
      }

      request.status = 'approved';
      request.reviewedBy = new mongoose.Types.ObjectId(reviewerAccountId);
      request.reviewedAt = new Date();
      await request.save({ session });

      await session.commitTransaction();
      return request;
    } catch (error) {
      await session.abortTransaction();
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
    session: mongoose.ClientSession
  ): Promise<void> {
    for (const item of request.affectedAssignmentIds) {
      await Shift.updateOne(
        {
          _id: request.shiftId,
          'workstations._id': item.requirementId
        },
        {
          $pull: {
            'workstations.$[ws].assignments': {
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
    }
  }

  /**
   * Atomically reassigns workstation assignments between requester and target worker
   */
  private static async handleSwapApproval(
    request: IScheduleRequest,
    session: mongoose.ClientSession
  ): Promise<void> {
    if (!request.targetWorkerId) {
      throw new Error('Invalid swap request: Target worker ID is required.');
    }

    // Step 1: Reassign Requester's primary shift slot to Target Worker
    for (const item of request.affectedAssignmentIds) {
      const res1 = await Shift.updateOne(
        {
          _id: request.shiftId,
          'workstations._id': item.requirementId,
          'workstations.assignments._id': item.assignmentId
        },
        {
          $set: {
            'workstations.$[ws].assignments.$[assign].workerId': request.targetWorkerId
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
    }

    // Step 2: If 1-to-1 swap (targetShiftId exists), reassign Target Worker's slot to Requester
    if (request.targetShiftId) {
      const res2 = await Shift.updateOne(
        {
          _id: request.targetShiftId,
          'workstations.assignments.workerId': request.targetWorkerId
        },
        {
          $set: {
            'workstations.$[ws].assignments.$[assign].workerId': request.requesterWorkerId
          }
        },
        {
          arrayFilters: [
            { 'ws.assignments.workerId': request.targetWorkerId },
            { 'assign.workerId': request.targetWorkerId }
          ],
          session
        }
      );

      if (res2.modifiedCount === 0) {
        throw new Error('Failed to update target worker assignment during shift swap.');
      }
    }
  }
}