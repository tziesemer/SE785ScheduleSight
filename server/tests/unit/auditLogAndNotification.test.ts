/**
 * @fileoverview Unit tests for audit log and notification controllers, ensuring correct behavior of audit logging and notification retrieval/marking.
 * @module tests/auditLogAndNotification.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.4
 */




import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { listAuditLogs } from '../../src/controllers/auditLogController';
import { NotificationController } from '../../src/controllers/notificationController';
import { AuditLog } from '../../src/models/AuditLog';
import { Notification } from '../../src/models/Notification';
import * as auditTrail from '../../src/utils/auditTrail';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('auditLogController & NotificationController', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
  });

  describe('listAuditLogs', () => {
    it('returns 400 when startDate is after endDate', async () => {
      const req = {
        query: { startDate: '2026-11-25', endDate: '2026-11-20' },
      } as unknown as Request;
      const res = createMockRes();

      await listAuditLogs(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'startDate must be earlier than or equal to endDate.',
      });
    });

    it('returns 400 for an invalid resourceType', async () => {
      const req = {
        query: { resourceType: 'UnknownModel' },
      } as unknown as Request;
      const res = createMockRes();

      await listAuditLogs(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('returns paginated logs with flattened changedFields diffs', async () => {
      const actorId = new mongoose.Types.ObjectId();
      const rawLogs = [
        {
          occurredAt: new Date('2026-11-23T12:00:00.000Z'),
          requestId: 'req-123',
          actorAccountId: { _id: actorId, username: 'jdoe', accountType: 'Manager' },
          actorRole: 'Manager',
          action: 'update',
          resourceType: 'Shift',
          resourceId: '507f1f77bcf86cd799439011',
          changes: {
            status: { before: 'draft', after: 'published' },
          },
        },
      ];

      vi.spyOn(AuditLog, 'find').mockReturnValue({
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue(rawLogs),
      } as any);
      vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(1);

      const req = {
        query: { resourceType: 'Shift', action: 'update', page: '1', limit: '25' },
      } as unknown as Request;
      const res = createMockRes();

      await listAuditLogs(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          total: 1,
          logs: [
            expect.objectContaining({
              actorUsername: 'jdoe',
              changedFields: [{ field: 'status', before: 'draft', after: 'published' }],
            }),
          ],
        })
      );
    });
  });

  describe('NotificationController', () => {
    it('fetches paginated notifications and unread count for authenticated profile', async () => {
      const profileId = new mongoose.Types.ObjectId();

      vi.spyOn(Notification, 'find').mockReturnValue({
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue([{ _id: 'n1', title: 'Shift Published', isRead: false }]),
      } as any);
      vi.spyOn(Notification, 'countDocuments')
        .mockResolvedValueOnce(1) // unreadCount
        .mockResolvedValueOnce(4); // totalCount

      const req = {
        user: { profile: profileId },
        query: { page: '1', limit: '20' },
      } as unknown as Request;
      const res = createMockRes();

      await NotificationController.getNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: {
          notifications: [{ _id: 'n1', title: 'Shift Published', isRead: false }],
          unreadCount: 1,
          pagination: {
            page: 1,
            limit: 20,
            totalCount: 4,
            totalPages: 1,
          },
        },
      });
    });

    it('returns 404 when marking a notification that does not belong to user', async () => {
      const profileId = new mongoose.Types.ObjectId();
      vi.spyOn(Notification, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(Notification, 'findOneAndUpdate').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);

      const req = {
        user: { profile: profileId },
        params: { id: new mongoose.Types.ObjectId().toString() },
      } as unknown as Request;
      const res = createMockRes();

      await NotificationController.markAsRead(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('marks all unread notifications as read', async () => {
      const profileId = new mongoose.Types.ObjectId();
      vi.spyOn(Notification, 'updateMany').mockResolvedValue({ modifiedCount: 3 } as any);

      const req = { user: { profile: profileId } } as unknown as Request;
      const res = createMockRes();

      await NotificationController.markAllAsRead(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'All notifications marked as read.',
        modifiedCount: 3,
      });
    });
  });
});