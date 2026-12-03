/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import express from 'express';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendAccountSetupEmail: vi.fn().mockResolvedValue(undefined),
}));

import authRouter from '../../src/routes/auth';
import Account from '../../src/models/Account';
import * as auditTrail from '../../src/utils/auditTrail';

const invokeRoute = async (
  method: 'post',
  path: string,
  body: Record<string, any>
) => {
  const app = express();
  app.use(express.json());
  app.use('/auth', authRouter);

  const layer = (authRouter as any).stack.find(
    (l: any) => l.route?.path === path && l.route?.methods?.[method]
  );
  if (!layer) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);

  const req: any = { body, headers: {}, requestId: 'req-auth-test' };
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);

  await layer.route.stack[0].handle(req, res, vi.fn());
  return { req, res };
};

describe('auth routes (/auth/login & /auth/change-password)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.JWT_SECRET = 'unit_test_secret';
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
  });

  describe('POST /login', () => {
    it('returns 400 when identifier or password is missing', async () => {
      const { res } = await invokeRoute('post', '/login', { identifier: 'jdoe' });

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Username/Email and password are required.',
      });
    });

    it('returns 403 when account is inactive', async () => {
      vi.spyOn(Account, 'findOne').mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          username: 'jdoe',
          accountStatus: 'inactive',
          password: 'hashed_password',
        }),
      } as any);

      const { res } = await invokeRoute('post', '/login', {
        identifier: 'jdoe',
        password: 'Password123!',
      });

      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('returns 401 when password does not match', async () => {
      vi.spyOn(Account, 'findOne').mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          username: 'jdoe',
          accountStatus: 'active',
          password: 'hashed_password',
        }),
      } as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);

      const { res } = await invokeRoute('post', '/login', {
        identifier: 'jdoe',
        password: 'WrongPassword!',
      });

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid credentials.' });
    });

    it('issues a scoped FORCE_PASSWORD_CHANGE tempToken when mustChangePassword is true', async () => {
      const accountId = new mongoose.Types.ObjectId();
      vi.spyOn(Account, 'findOne').mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          _id: accountId,
          username: 'jsmith',
          accountStatus: 'active',
          mustChangePassword: true,
          password: 'hashed_password',
        }),
      } as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);

      const { res } = await invokeRoute('post', '/login', {
        identifier: 'jsmith',
        password: 'TempPassword123',
      });

      expect(res.status).toHaveBeenCalledWith(200);
      const payload = res.json.mock.calls[0][0];
      expect(payload.mustChangePassword).toBe(true);
      const decoded = jwt.verify(payload.tempToken, 'unit_test_secret') as any;
      expect(decoded.scope).toBe('FORCE_PASSWORD_CHANGE');
      expect(decoded.accountId).toBe(accountId.toString());
    });

    it('authenticates via profile email fallback and issues an 8h token', async () => {
      const accountId = new mongoose.Types.ObjectId();
      const profileId = new mongoose.Types.ObjectId();
      const mockAccount = {
        _id: accountId,
        username: 'sarah',
        accountType: 'Manager',
        accountStatus: 'active',
        mustChangePassword: false,
        password: 'hashed_password',
        profile: { _id: profileId, email: 'sarah@example.com', name: 'Sarah Connor' },
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Account, 'findOne').mockReturnValue({
        populate: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(Account, 'find').mockReturnValue({
        populate: vi.fn().mockResolvedValue([mockAccount]),
      } as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);

      const { res } = await invokeRoute('post', '/login', {
        identifier: 'SARAH@EXAMPLE.COM',
        password: 'Password123!',
      });

      expect(mockAccount.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
      const payload = res.json.mock.calls[0][0];
      expect(payload.token).toBeTypeOf('string');
      expect(payload.account.username).toBe('sarah');
    });
  });

  describe('POST /change-password', () => {
    it('rejects passwords shorter than 8 characters with 400', async () => {
      const { res } = await invokeRoute('post', '/change-password', {
        tempToken: 'any',
        newPassword: 'short',
      });

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('rejects tokens without FORCE_PASSWORD_CHANGE scope with 403', async () => {
      const wrongScopeToken = jwt.sign(
        { accountId: new mongoose.Types.ObjectId().toString(), scope: 'OTHER' },
        'unit_test_secret'
      );

      const { res } = await invokeRoute('post', '/change-password', {
        tempToken: wrongScopeToken,
        newPassword: 'NewStrongPassword123!',
      });

      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('updates password, clears mustChangePassword, logs audit, and returns fullToken', async () => {
      const accountId = new mongoose.Types.ObjectId();
      const tempToken = jwt.sign(
        { accountId: accountId.toString(), scope: 'FORCE_PASSWORD_CHANGE' },
        'unit_test_secret'
      );

      const accountDoc: any = {
        _id: accountId,
        accountType: 'Worker',
        accountStatus: 'active',
        mustChangePassword: true,
        password: 'old_hashed_password',
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Account, 'findById').mockResolvedValue(accountDoc);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('new_hashed_password' as never);

      const { res } = await invokeRoute('post', '/change-password', {
        tempToken,
        newPassword: 'NewStrongPassword123!',
      });

      expect(accountDoc.password).toBe('new_hashed_password');
      expect(accountDoc.mustChangePassword).toBe(false);
      expect(accountDoc.save).toHaveBeenCalledOnce();
      expect(auditTrail.recordAudit).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json.mock.calls[0][0].token).toBeTypeOf('string');
    });
  });
});