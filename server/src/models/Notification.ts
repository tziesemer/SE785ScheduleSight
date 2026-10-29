/**
 * @fileoverview Model for managing notifications and user alerts.
 * @module models/Notification.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */




import mongoose, { Schema, Document, Types } from 'mongoose';

export type NotificationType = 'system' | 'shift_trade' | 'schedule_update' | 'alert';
export type NotificationTarget = 'individual' | 'group' | 'all';

export interface INotification extends Document {
  notificationID?: string;
  message: string;
  type: NotificationType | string;
  
  // Scoping target:
  targetType: NotificationTarget; // 'all' = everyone, 'individual' or 'group' = targeted
  recipients: Types.ObjectId[];   // List of Account ObjectIds (empty if targetType === 'all')

  // Per-user read tracking:
  readBy: Types.ObjectId[];       // Account ObjectIds that have marked this read

  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    notificationID: {
      type: String,
      trim: true,
      index: true
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true
    },
    type: {
      type: String,
      required: true,
      enum: ['system', 'shift_trade', 'schedule_update', 'alert'],
      default: 'system'
    },
    targetType: {
      type: String,
      required: true,
      enum: ['individual', 'group', 'all'],
      default: 'individual',
      index: true
    },
    recipients: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Account',
        index: true
      }
    ],
    readBy: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Account',
        index: true
      }
    ]
  },
  {
    timestamps: true // Automatically handles createdAt and updatedAt
  }
);

// Compound index to optimize the query for a user's notifications feed
NotificationSchema.index({ targetType: 1, recipients: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
export default Notification;