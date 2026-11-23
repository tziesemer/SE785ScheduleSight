/**
 * @fileoverview Model for managing shift schedules, workstation assignments, and worker assignments.
 * @module models/shift.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose, { Schema, Document, Types } from 'mongoose';

export type WorkerAssignmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'no_show'
  | 'cancelled';

export interface IWorkerAssignment {
  _id: Types.ObjectId;
  workerId: Types.ObjectId;
  startsAt: Date;
  endsAt: Date;
  breakMinutes: number;
  status: WorkerAssignmentStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWorkstationAssignment {
  _id: Types.ObjectId;
  workstationId: Types.ObjectId;
  requiredWorkers: number;
  startsAt: Date;
  endsAt: Date;
  assignments: Types.DocumentArray<IWorkerAssignment & Document>;
  createdAt: Date;
  updatedAt: Date;
}

export type ShiftStatus = 'draft' | 'published' | 'in_progress' | 'completed' | 'cancelled';

export interface IShift extends Document {
  siteId?: Types.ObjectId;
  name?: string;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  status: ShiftStatus;
  workstationAssignments: Types.DocumentArray<IWorkstationAssignment & Document>;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const workerAssignmentSchema = new Schema<IWorkerAssignment>(
  {
    workerId: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      required: true,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    breakMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['scheduled', 'confirmed', 'checked_in', 'completed', 'no_show', 'cancelled'],
      default: 'scheduled',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

const workstationAssignmentSchema = new Schema<IWorkstationAssignment>(
  {
    workstationId: {
      type: Schema.Types.ObjectId,
      ref: 'Workstation',
      required: true,
    },
    requiredWorkers: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    assignments: {
      type: [workerAssignmentSchema],
      default: [],
    },
  },
  { timestamps: true }
);

const shiftSchema = new Schema<IShift>(
  {
    siteId: {
      type: Schema.Types.ObjectId,
      ref: 'Site',
      required: false,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    startsAt: {
      type: Date,
      required: true,
      index: true,
    },
    endsAt: {
      type: Date,
      required: true,
      index: true,
    },
    timezone: {
      type: String,
      required: true,
      default: 'America/New_York',
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'in_progress', 'completed', 'cancelled'],
      default: 'draft',
      index: true,
    },
    workstationAssignments: {
      type: [workstationAssignmentSchema],
      default: [],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'Account', // Changed from 'User'
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Account', // Changed from 'User'
    },
  },
  { timestamps: true }
);

shiftSchema.index({
  'workstationAssignments.assignments.workerId': 1,
  status: 1,
  startsAt: 1,
  endsAt: 1,
});

export const Shift = mongoose.model<IShift>('Shift', shiftSchema);