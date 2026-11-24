/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import type { Request, Response } from 'express';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));

import {
  createManager,
  getManagers,
  getManagerById,
  updateManager,
  deleteManager,
} from '../../src/controllers/managerController';
import { Manager } from '../../src/models/Profiles';
import { Account } from '../../src/models/Account';
import * as counterModel from '../../src/models/Counter';
import * as auditTrail from '../../src/utils/auditTrail';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('managerController', () => {
  let mockSession: any;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSession = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
    };
    vi.spyOn(mongoose, 'startSession').mockResolvedValue(mockSession);
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
    vi.spyOn(auditTrail, 'flushAuditLogs').mockImplementation(() => {});
    vi.spyOn(auditTrail, 'discardAuditLogs').mockImplementation(() => {});
  });

  describe('createManager', () => {
    it('returns 400 and aborts transaction when required fields are missing', async () => {
      const req = { body: { name: 'Sarah Connor' } } as Request;
      const res = createMockRes();

      await createManager(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(mockSession.abortTransaction).toHaveBeenCalledOnce();
      expect(mockSession.endSession).toHaveBeenCalledOnce();
    });

    it('returns 409 when username is already taken', async () => {
      vi.spyOn(Account, 'findOne').mockResolvedValue({ username: 'sconnor' } as any);

      const req = {
        body: { name: 'Sarah Connor', email: 'sarah@example.com', username: 'sconnor' },
      } as Request;
      const res = createMockRes();

      await createManager(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(mockSession.abortTransaction).toHaveBeenCalledOnce();
    });

    it('creates Manager profile + linked Account in a transaction and flushes audit logs', async () => {
      const managerId = new mongoose.Types.ObjectId();
      const accountId = new mongoose.Types.ObjectId();

      vi.spyOn(Account, 'findOne').mockResolvedValue(null);
      vi.spyOn(Manager, 'findOne').mockReturnValue({
        session: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(counterModel, 'getNextCustomId').mockResolvedValue('MGR-001');
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_temp' as never);

      vi.spyOn(Manager, 'create').mockResolvedValue([
        { _id: managerId, userID: 'MGR-001', name: 'Sarah Connor', email: 'sarah@example.com' },
      ] as any);
      vi.spyOn(Account, 'create').mockResolvedValue([
        { _id: accountId, username: 'sconnor', accountType: 'Manager' },
      ] as any);

      const req = {
        body: { name: 'Sarah Connor', email: 'sarah@example.com', username: 'sconnor' },
      } as Request;
      const res = createMockRes();

      await createManager(req, res);

      expect(mockSession.commitTransaction).toHaveBeenCalledOnce();
      expect(auditTrail.flushAuditLogs).toHaveBeenCalledWith(req);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          manager: expect.objectContaining({ userID: 'MGR-001' }),
        })
      );
    });
  });

  describe('getManagers & getManagerById', () => {
    it('returns paginated managers from aggregation pipeline', async () => {
      vi.spyOn(Manager, 'aggregate').mockResolvedValue([
        {
          managers: [{ userID: 'MGR-001', name: 'Sarah Connor' }],
          totalCount: [{ count: 1 }],
        },
      ]);

      const req = { query: { page: '1', limit: '25' } } as unknown as Request;
      const res = createMockRes();

      await getManagers(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        total: 1,
        page: 1,
        totalPages: 1,
        count: 1,
        managers: [{ userID: 'MGR-001', name: 'Sarah Connor' }],
      });
    });

    it('returns 404 when manager ID is not found', async () => {
      vi.spyOn(Manager, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);

      const req = { params: { id: 'MGR-999' } } as unknown as Request;
      const res = createMockRes();

      await getManagerById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe('updateManager & deleteManager', () => {
    it('updates allowed fields and records audit log', async () => {
      const managerId = new mongoose.Types.ObjectId();
      vi.spyOn(Manager, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: managerId, name: 'Sarah Connor' }),
      } as any);
      vi.spyOn(Manager, 'findOneAndUpdate').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: managerId, name: 'Sarah Reese' }),
      } as any);

      const req = {
        params: { id: 'MGR-001' },
        body: { name: 'Sarah Reese', userID: 'HACKED' },
      } as unknown as Request;
      const res = createMockRes();

      await updateManager(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(auditTrail.recordAudit).toHaveBeenCalledOnce();
    });

    it('soft-deletes manager by setting linked account status to inactive', async () => {
      const managerId = new mongoose.Types.ObjectId();
      vi.spyOn(Manager, 'findOne').mockResolvedValue({
        _id: managerId,
        name: 'Sarah Connor',
      } as any);
      vi.spyOn(Account, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId(), accountStatus: 'active' }),
      } as any);
      vi.spyOn(Account, 'findOneAndUpdate').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId(), accountStatus: 'inactive' }),
      } as any);

      const req = { params: { id: 'MGR-001' } } as unknown as Request;
      const res = createMockRes();

      await deleteManager(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Manager Sarah Connor deactivated successfully.',
      });
    });
  });
});