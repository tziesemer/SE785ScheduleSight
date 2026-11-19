/**
 * @fileoverview Controller managing shift swap workflows and schedule mutations.
 * @module models/ScheduleRequest.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import mongoose, { Schema, Document } from 'mongoose';

export type RequestType = 'time_off' | 'swap';
export type RequestStatus = 
  | 'peer_pending'   // Awaiting target peer confirmation (swap only)
  | 'pending'        // Awaiting manager approval
  | 'approved'       // Approved and applied to schedule
  | 'rejected'       // Rejected by peer or manager
  | 'cancelled';     // Withdrawn by requester

export interface IScheduleRequest extends Document {
  requestType: RequestType;
  status: RequestStatus;
  
  // Requester context
  requesterWorkerId: mongoose.Types.ObjectId;
  shiftId: mongoose.Types.ObjectId;
  
  // Target context (for swaps)
  targetWorkerId?: mongoose.Types.ObjectId;
  targetShiftId?: mongoose.Types.ObjectId; // Optional: null if a pure giveaway/takeover
  
  // Snapshot of subdocument assignment IDs being relinquished
  affectedAssignmentIds: {
    requirementId: mongoose.Types.ObjectId;
    assignmentId: mongoose.Types.ObjectId;
    targetRequirementId?: mongoose.Types.ObjectId;
    targetAssignmentId?: mongoose.Types.ObjectId;
  }[];

  reason?: string;
  managerNotes?: string;
  reviewedBy?: mongoose.Types.ObjectId; // Account ID
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const scheduleRequestSchema = new Schema<IScheduleRequest>(
  {
    requestType: {
      type: String,
      enum: ['time_off', 'swap'],
      required: true,
    },
    status: {
      type: String,
      enum: ['peer_pending', 'pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
    },
    requesterWorkerId: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      required: true,
    },
    shiftId: {
      type: Schema.Types.ObjectId,
      ref: 'Shift',
      required: true,
    },
    targetWorkerId: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    targetShiftId: {
      type: Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    affectedAssignmentIds: [
      {
        requirementId: { type: Schema.Types.ObjectId, required: true },
        assignmentId: { type: Schema.Types.ObjectId, required: true },
        targetRequirementId: { type: Schema.Types.ObjectId, default: null },
        targetAssignmentId: { type: Schema.Types.ObjectId, default: null },
      },
    ],
    reason: { type: String, trim: true, default: '' },
    managerNotes: { type: String, trim: true, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'Account', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ScheduleRequest =
  mongoose.models.ScheduleRequest ||
  mongoose.model<IScheduleRequest>('ScheduleRequest', scheduleRequestSchema);