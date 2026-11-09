/**
 * @fileoverview Controller managing notification retrieval, read states, and alert management.
 * @module controllers/notificationController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */

import { Request, Response } from 'express';
import { Notification } from '../models/Notification';

export class NotificationController {
  /**
 * GET /api/notifications
 * Fetches persistent notification history and unread badge count using the profile business userID (e.g., ADM-001)
 */
static async getNotifications(req: Request, res: Response): Promise<void> {
  try {
    const account = req.user;
    let profile: any;
    

    if (!account || !account.profile) {
      res.status(401).json({ message: 'Authentication required. Missing user profile.' });
      return;
    }
    else{
      const profile = account.profile as any;
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 20));

    // Priority: Use custom business userID (e.g., ADM-001), fallback to Mongo _id string
    const recipientID: string = profile?.userID 
        ? profile.userID 
        : profile?._id?.toString() || profile?.toString();

    // Query match condition supporting exact match on business ID (ADM-001)
    const query = { recipientID };

    // Run running log query and unread count in parallel
    const [notifications, unreadCount, totalCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments({ ...query, isRead: false }),
      Notification.countDocuments(query)
    ]);

    res.status(200).json({
      data: {
        notifications,
        unreadCount,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit)
        }
      }
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to retrieve notifications.' });
  }
}

  /**
   * PATCH /api/notifications/:id/read
   * Marks a single notification alert as acknowledged/read
   */
  static async markAsRead(req: Request, res: Response): Promise<void> {
    try {
      const account = req.user;
      if (!account || !account.profile) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }

      const { id } = req.params;
      const recipientID = account.profile.toString();

      const notification = await Notification.findOneAndUpdate(
        { _id: id, recipientID },
        { $set: { isRead: true } },
        { new: true }
      ).lean();

      if (!notification) {
        res.status(404).json({ message: 'Notification not found or access denied.' });
        return;
      }

      res.status(200).json({
        message: 'Notification marked as read.',
        data: notification
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to update notification.' });
    }
  }

  /**
   * PATCH /api/notifications/read-all
   * Clears all unread notification badges for the user's inbox
   */
  static async markAllAsRead(req: Request, res: Response): Promise<void> {
    try {
      const account = req.user;
      if (!account || !account.profile) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }

      const recipientID = account.profile.toString();

      const result = await Notification.updateMany(
        { recipientID, isRead: false },
        { $set: { isRead: true } }
      );

      res.status(200).json({
        message: 'All notifications marked as read.',
        modifiedCount: result.modifiedCount
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Failed to clear notification alerts.' });
    }
  }
}