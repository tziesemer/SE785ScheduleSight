import mongoose, { Schema, Document, Types } from 'mongoose';

export type ShiftStatus = 'scheduled' | 'in-progress' | 'completed' | 'cancelled';
export type AssignmentType = 'standard' | 'overtime' | 'on-call' | 'training';

export interface IShift extends Document {
  shiftID?: string;
  date: Date;
  startTime: string;
  endTime: string;
  numberOfSpots: number;
  assignmentType: AssignmentType | string;
  isTradable: boolean;
  status: ShiftStatus | string;
  workstation?: Types.ObjectId; // References the Workstation
  createdAt: Date;
  updatedAt: Date;
}

const ShiftSchema = new Schema<IShift>(
  {
    shiftID: { type: String, trim: true, index: true },
    date: { type: Date, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    numberOfSpots: { type: Number, required: true, min: 1, default: 1 },
    assignmentType: {
      type: String,
      enum: ['standard', 'overtime', 'on-call', 'training'],
      default: 'standard'
    },
    isTradable: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['scheduled', 'in-progress', 'completed', 'cancelled'],
      default: 'scheduled'
    },
    workstation: {
      type: Schema.Types.ObjectId,
      ref: 'Workstation'
    }
  },
  { timestamps: true }
);

export const Shift = mongoose.model<IShift>('Shift', ShiftSchema);
export default Shift;