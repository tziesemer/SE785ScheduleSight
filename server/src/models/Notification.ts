// models/Notification.ts
import { Schema, model, Document } from 'mongoose';

export type ProfileRoleModel = 'Manager' | 'Worker' | 'Admin';

export type NotificationType = 
  | 'SWAP_RECEIVED'
  | 'SWAP_DECLINED_BY_PEER'
  | 'SWAP_PENDING_MANAGER'
  | 'TIME_OFF_REQUESTED'
  | 'REQUEST_APPROVED'
  | 'REQUEST_REJECTED'
  | 'SCHEDULE_PUBLISHED'
  | 'SHIFT_UPDATED';

export interface INotification extends Document {
  recipientID: string;
  recipientModel: ProfileRoleModel;
  actorID?: string;
  actorModel?: ProfileRoleModel;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  actionHandled: boolean;
  targetRef?: {
    modelType: 'ScheduleRequest' | 'Shift';
    id: Schema.Types.ObjectId | string;
  };
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientID: { type: String, required: true, index: true },
    recipientModel: { 
      type: String, 
      required: true, 
      enum: ['Manager', 'Worker', 'Admin'] 
    },
    actorID: { type: String },
    actorModel: { 
      type: String, 
      enum: ['Manager', 'Worker', 'Admin'] 
    },
    type: { 
      type: String, 
      enum: [
        'SWAP_RECEIVED',
        'SWAP_DECLINED_BY_PEER',
        'SWAP_PENDING_MANAGER',
        'TIME_OFF_REQUESTED',
        'REQUEST_APPROVED',
        'REQUEST_REJECTED',
        'SCHEDULE_PUBLISHED',
        'SHIFT_UPDATED'
      ],
      required: true 
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false, index: true },
    actionHandled: { type: Boolean, default: false },
    targetRef: {
      modelType: { type: String, enum: ['ScheduleRequest', 'Shift'] },
      id: { type: Schema.Types.ObjectId }
    },
    metadata: { type: Schema.Types.Mixed }
  },
  { timestamps: true }
);

NotificationSchema.index({ recipientID: 1, isRead: 1, createdAt: -1 });

export const Notification = model<INotification>('Notification', NotificationSchema);