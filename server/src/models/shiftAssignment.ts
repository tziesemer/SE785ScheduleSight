/**
 * @fileoverview Model for managing shift schedules, workstation assignments, and worker assignments.
 * @module models/shiftAssignment.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import mongoose, { Schema, Document, Types } from 'mongoose';

export type ShiftAssignmentStatus = 'assigned' | 'completed' | 'absent' | 'excused' | 'swapped';

export interface IShiftAssignment extends Document {
  assignmentID?: string; // Optional custom business ID (MongoDB still generates _id)
  workerID: Types.ObjectId; // References the Worker document
  shiftID: Types.ObjectId; // References the Shift document
  assignedAt: Date;
  overrideUsed: boolean;
  overrideNote?: string;
  status: ShiftAssignmentStatus | string;
  createdAt: Date;
  updatedAt: Date;
}

const ShiftAssignmentSchema = new Schema<IShiftAssignment>(
  {
    assignmentID: {
      type: String,
      trim: true,
      index: true
    },
    workerID: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      required: [true, 'workerID is required'],
      index: true
    },
    shiftID: {
      type: Schema.Types.ObjectId,
      ref: 'Shift',
      required: [true, 'shiftID is required'],
      index: true
    },
    assignedAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    overrideUsed: {
      type: Boolean,
      default: false
    },
    overrideNote: {
      type: String,
      trim: true,
      // Conditional requirement: required only when overrideUsed is true
      validate: {
        validator: function (this: IShiftAssignment, value: string): boolean {
          if (this.overrideUsed) {
            return typeof value === 'string' && value.trim().length > 0;
          }
          return true;
        },
        message: 'overrideNote is required when overrideUsed is true.'
      }
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: ['assigned', 'completed', 'absent', 'excused', 'swapped'],
      default: 'assigned'
    }
  },
  {
    timestamps: true
  }
);

// Prevent assigning the same worker to the same shift twice
ShiftAssignmentSchema.index({ workerID: 1, shiftID: 1 }, { unique: true });

export const ShiftAssignment = mongoose.model<IShiftAssignment>('ShiftAssignment', ShiftAssignmentSchema);
export default ShiftAssignment;