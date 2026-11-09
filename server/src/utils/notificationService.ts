// utils/notificationService.ts
import { Types } from 'mongoose';
import { Notification, NotificationType, ProfileRoleModel } from '../models/Notification';
import { findProfileByUserID } from './profileLookup';
import { sendNotificationEmail } from './emailService';

interface CreateNotificationDTO {
  recipientID: string;
  recipientModel: ProfileRoleModel;
  actorID?: string;
  actorModel?: ProfileRoleModel;
  type: NotificationType;
  title: string;
  message: string;
  targetRef?: {
    modelType: 'ScheduleRequest' | 'Shift';
    id: Types.ObjectId | string;
  };
  metadata?: Record<string, any>;
}

export class NotificationService {
  static async dispatch(payload: CreateNotificationDTO): Promise<void> {
    try {
      // 1. Create in-app notification document
      const notification = await Notification.create({
        ...payload,
        targetRef: payload.targetRef
          ? {
              modelType: payload.targetRef.modelType,
              id: new Types.ObjectId(payload.targetRef.id),
            }
          : undefined,
      });

      // 2. Lookup recipient profile across models for email dispatch
      const recipient = await findProfileByUserID(payload.recipientID);

      if (recipient?.email) {
        const actionUrl = payload.targetRef
          ? `${process.env.APP_URL || 'https://app.schedulesight.party'}/${payload.targetRef.modelType.toLowerCase()}s/${payload.targetRef.id}`
          : undefined;

        sendNotificationEmail({
          toEmail: recipient.email,
          recipientName: recipient.name,
          title: payload.title,
          message: payload.message,
          actionUrl,
        }).catch((err) =>
          console.error(`Email dispatch failed for ${recipient.email}:`, err)
        );
      }
    } catch (error) {
      console.error('Failed to dispatch notification:', error);
    }
  }

  static async dispatchBulk(
    recipients: { recipientID: string; recipientModel: ProfileRoleModel }[],
    notificationData: Omit<CreateNotificationDTO, 'recipientID' | 'recipientModel'>
  ): Promise<void> {
    const docs = recipients.map((r) => ({
      ...notificationData,
      recipientID: r.recipientID,
      recipientModel: r.recipientModel,
      targetRef: notificationData.targetRef
        ? {
            modelType: notificationData.targetRef.modelType,
            id: new Types.ObjectId(notificationData.targetRef.id),
          }
        : undefined,
    }));

    await Notification.insertMany(docs);

    // Asynchronous background email dispatch
    for (const r of recipients) {
      findProfileByUserID(r.recipientID).then((profile) => {
        if (profile?.email) {
          sendNotificationEmail({
            toEmail: profile.email,
            recipientName: profile.name,
            title: notificationData.title,
            message: notificationData.message,
          }).catch((err) =>
            console.error(`Bulk email failed for ${profile.email}:`, err)
          );
        }
      });
    }
  }
}