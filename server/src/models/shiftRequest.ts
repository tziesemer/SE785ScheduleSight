import mongoose, { Schema, Document, Types } from 'mongoose';

// Enums
export type ShiftRequestType = 'swap' | 'drop' | 'pickup' | 'time_off';
export type ShiftRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type ManagerDecision = 'approved' | 'rejected' | 'pending';

export interface IShiftRequest extends Document {
  requestID?: string; // Optional custom business ID (MongoDB still generates _id)
  requestType: ShiftRequestType;
  requestingWorkerID: Types.ObjectId; // References the Worker making the request
  affectedShifts: Types.ObjectId[];   // Array of Shift references involved
  receivingWorkerID?: Types.ObjectId; // Optional: Worker taking/swapping the shift (e.g. for swaps)
  submissionAt: Date;
  status: ShiftRequestStatus | string;
  managerDecision?: ManagerDecision | string;
  decisionAt?: Date;
  decisionNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ShiftRequestSchema = new Schema<IShiftRequest>(
  {
    requestID: {
      type: String,
      trim: true,
      index: true
    },
    requestType: {
      type: String,
      required: [true, 'requestType is required'],
      enum: {
        values: ['swap', 'drop', 'pickup', 'time_off'],
        message: '{VALUE} is not a valid requestType'
      },
      index: true
    },
    requestingWorkerID: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      required: [true, 'requestingWorkerID is required'],
      index: true
    },
    affectedShifts: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'Shift'
        }
      ],
      validate: {
        validator: function (val: Types.ObjectId[]): boolean {
          return Array.isArray(val) && val.length > 0;
        },
        message: 'affectedShifts must contain at least one shift.'
      }
    },
    receivingWorkerID: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      // Required only if the request type is a peer-to-peer swap
      validate: {
        validator: function (this: IShiftRequest, val: Types.ObjectId): boolean {
          if (this.requestType === 'swap') {
            return !!val;
          }
          return true;
        },
        message: 'receivingWorkerID is required for swap requests.'
      },
      index: true
    },
    submissionAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true
    },
    managerDecision: {
      type: String,
      enum: ['approved', 'rejected', 'pending'],
      default: 'pending'
    },
    decisionAt: {
      type: Date,
      default: null
    },
    decisionNote: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Compound index: Fast lookup for manager pending approval queues
ShiftRequestSchema.index({ status: 1, submissionAt: -1 });

// Fast lookup for a worker's incoming/outgoing requests
ShiftRequestSchema.index({ requestingWorkerID: 1, receivingWorkerID: 1 });

export const ShiftRequest = mongoose.model<IShiftRequest>('ShiftRequest', ShiftRequestSchema);
export default ShiftRequest;