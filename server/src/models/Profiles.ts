// models/profiles.ts
//import mongoose, { Schema, Document } from 'express-serve-static-core'; // adjust or import { Schema, model } directly
import { Schema as MongooseSchema, model, Document as MongoDoc } from 'mongoose';

// --- Worker Model ---
export interface IWorker extends MongoDoc {
  name: string;
  department: string;
  hourlyRate: number;
}

const WorkerSchema = new MongooseSchema<IWorker>({
  name: { type: String, required: true },
  department: { type: String, required: true },
  hourlyRate: { type: Number, required: true }
});

export const Worker = model<IWorker>('Worker', WorkerSchema);

// --- Manager Model ---
export interface IManager extends MongoDoc {
  name: string;
  department: string;
  teamSize: number;
}

const ManagerSchema = new MongooseSchema<IManager>({
  name: { type: String, required: true },
  department: { type: String, required: true },
  teamSize: { type: Number, default: 0 }
});

export const Manager = model<IManager>('Manager', ManagerSchema);

// --- Admin Model ---
export interface IAdmin extends MongoDoc {
  name: string;
  superAdmin: boolean;
}

const AdminSchema = new MongooseSchema<IAdmin>({
  name: { type: String, default: 'System Admin' },
  superAdmin: { type: Boolean, default: true }
});

export const Admin = model<IAdmin>('Admin', AdminSchema);