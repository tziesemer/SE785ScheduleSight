/**
 * @fileoverview Model for managing account information and authentication.
 * @module models/Account.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */




import mongoose, { Schema, Document, Types } from 'mongoose';

export type AccountStatus = 'active' | 'inactive' | 'suspended' | 'pending';
export type AccountType = 'Manager' | 'Worker' | 'Admin';

export interface IAccount extends Document {
  username: string;
  password: string;
  accountStatus: AccountStatus | string;
  accountType: AccountType;
  profile: Types.ObjectId; // References the Manager, Worker, or Admin document
  mustChangePassword: boolean; // Indicates if the user must change their password on next login
  lastLogin?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      index: true
    },
    password: {
      type: String,
      required: [true, 'Password is required']
    },
    accountStatus: {
      type: String,
      required: true,
      enum: ['active', 'inactive', 'suspended', 'pending'],
      default: 'active'
    },
    accountType: {
      type: String,
      required: [true, 'Account type is required'],
      enum: ['Manager', 'Worker', 'Admin']
    },
    profile: {
      type: Schema.Types.ObjectId,
      required: true,
      refPath: 'accountType' // Tells Mongoose to populate dynamically based on accountType
    },
    lastLogin: {
      type: Date,
      default: null
    },
    mustChangePassword: { 
      type: Boolean, 
      default: true 
    }
  },
  { timestamps: true }
);

export const Account = mongoose.model<IAccount>('Account', AccountSchema);
export default Account;

if (!mongoose.models.User) {
  mongoose.model('User', AccountSchema);
}