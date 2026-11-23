/**
 * @fileoverview Model for managing sequential counters.
 * @module models/Counter.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */




import mongoose, { Schema, Document, ClientSession } from 'mongoose';

export interface ICounter extends Document<string> {
  _id: string; // The counter key, e.g. "worker", "manager", "admin"
  seq: number;
}

const CounterSchema = new Schema<ICounter>({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
},
{_id: false, timestamps: true } // Disable automatic _id generation and enable timestamps
);

export const Counter = mongoose.model<ICounter>('Counter', CounterSchema);

/**
 * Atomically increments and formats a unique business ID.
 * @param entityType 'worker' | 'manager' | 'admin'
 * @param prefix 'WRK' | 'MGR' | 'ADM'
 * @param digits Zero-padding length (default: 3 gives 001, 002, etc.)
 * @param session Optional Mongoose transaction session
 */
export const getNextCustomId = async (
  entityType: string,
  prefix: string,
  digits: number = 3,
  session?: ClientSession
): Promise<string> => {
  const counter = await Counter.findByIdAndUpdate(
    entityType,
    { $inc: { seq: 1 } },
    {
      new: true,
      upsert: true, // Creates document starting at 1 if it doesn't exist
      setDefaultsOnInsert: true,
      ...(session ? { session } : {})
    }
  );

  if (!counter) {
    throw new Error(`Failed to generate custom ID for ${entityType}`);
  }

  const paddedSeq = String(counter.seq).padStart(digits, '0');
  return `${prefix}-${paddedSeq}`;
};