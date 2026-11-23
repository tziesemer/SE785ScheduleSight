/**
 * @fileoverview Model for managing proficiency levels and skills.
 * @module models/Proficiency.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose, { Schema, Document } from 'mongoose';

export interface IProficiency extends Document {
  name: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const ProficiencySchema = new Schema<IProficiency>(
  {
    name: {
      type: String,
      required: [true, 'Proficiency name is required'],
      trim: true,
      unique: [true, 'Proficiency name must be unique'],
      index: true
    },
  },
  {
    timestamps: true // Automatically adds and manages createdAt and updatedAt
  }
);


export const Proficiency = mongoose.model<IProficiency>('Proficiency', ProficiencySchema);
export default Proficiency;