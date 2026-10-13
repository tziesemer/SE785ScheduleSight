// models/profiles.ts
import mongoose, { Schema, Document } from 'mongoose';
import { IProficiency } from './Proficiency';

// Subdocument interface for Proficiency and Accomodation
export interface ISubItem {
  id: string;
  name: string;
}

const SubItemSchema = new Schema<ISubItem>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true }
  },
  { _id: false }
);

// 1. Create a Base Schema for shared fields
const BaseProfileSchema = new Schema(
  {
    userID: {
      type: String,
      required: [true, 'User ID is required'],
      unique: true,
      trim: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    }
  }
);

// ==========================================
// 1. Manager Profile
// ==========================================
export interface IManager extends Document {
  userID: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

const ManagerSchema = new Schema<IManager>({}, { timestamps: true });
ManagerSchema.add(BaseProfileSchema);

export const Manager = mongoose.model<IManager>('Manager', ManagerSchema);

// ==========================================
// 2. Worker Profile
// ==========================================
export interface IWorker extends Document {
  userID: string;
  name: string;
  email: string;
  designation: string;
  weeklyMinHours: number;
  weeklyMaxHours: number;
  currentScheduledHours: number;
  workedHours: number;
  Proficiency: mongoose.Types.ObjectId[] | IProficiency[];
  Accommodation: ISubItem;
  createdAt: Date;
  updatedAt: Date;
}

const WorkerSchema = new Schema<IWorker>(
  {
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true
    },
    weeklyMinHours: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Weekly min hours cannot be negative']
    },
    weeklyMaxHours: {
      type: Number,
      required: true,
      default: 40,
      min: [0, 'Weekly max hours cannot be negative']
    },
    currentScheduledHours: {
      type: Number,
      default: 0,
      min: [0, 'Current scheduled hours cannot be negative']
    },
    workedHours: {
      type: Number,
      default: 0,
      min: [0, 'Worked hours cannot be negative']
    },
    // Array of ObjectIds pointing to the Proficiency collection
    Proficiency: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Proficiency'
      }
    ],
    Accommodation: {
      type: SubItemSchema,
      required: [true, 'Accommodation object is required']
    }
  },
  { timestamps: true }
);
WorkerSchema.add(BaseProfileSchema);

export const Worker = mongoose.model<IWorker>('Worker', WorkerSchema);

// ==========================================
// 3. Admin Profile
// ==========================================
export interface IAdmin extends Document {
  userID: string;
  name: string;
  email: string;
  superAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
  {
    superAdmin: { type: Boolean, default: true }
  },
  { timestamps: true }
);
AdminSchema.add(BaseProfileSchema);

export const Admin = mongoose.model<IAdmin>('Admin', AdminSchema);