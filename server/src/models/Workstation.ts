/**
 * @fileoverview Model for managing workstations, their priority, and category tags.
 * @module models/Workstation.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.4
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IWorkstation extends Document {
  name: string;
  priorityOrder: number;
  categoryTags: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

const WorkstationSchema = new Schema<IWorkstation>(
  {
    name: {
      type: String,
      required: [true, 'Workstation name is required'],
      trim: true,
    },
    priorityOrder: {
      type: Number,
      required: [true, 'Priority order is required'],
      default: 0,
    },
    categoryTags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true, // Automatically adds and manages createdAt and updatedAt
  }
);

// Enforce unique workstation names within the organization regardless of case (POST-2)
WorkstationSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

// Index priorityOrder for sorted workstation catalog queries
WorkstationSchema.index({ priorityOrder: 1 });

export const Workstation = mongoose.model<IWorkstation>('Workstation', WorkstationSchema);
export default Workstation;