/**
 * @fileoverview Unit tests for authMiddleware, ensuring correct behavior of authentication and authorization middleware functions.
 * @module tests/authMiddleware.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { protect, managerOnly } from '../../src/middlewares/authMiddleware';
import { Account } from '../../src/models/Account';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('authMiddleware', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.JWT_SECRET = 'test_secret';
  });

  describe('protect', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const req = { headers: {} } as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('returns 403 when token is scoped to FORCE_PASSWORD_CHANGE', async () => {
      const token = jwt.sign(
        { accountId: '507f1f77bcf86cd799439011', scope: 'FORCE_PASSWORD_CHANGE' },
        'test_secret'
      );
      const req = { headers: { authorization: `Bearer ${token}` } } as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it('returns 403 when account is inactive', async () => {
      const token = jwt.sign({ accountId: '507f1f77bcf86cd799439011' }, 'test_secret');
      vi.spyOn(Account, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue({
          _id: '507f1f77bcf86cd799439011',
          accountStatus: 'inactive',
        }),
      } as any);

      const req = { headers: { authorization: `Bearer ${token}` } } as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it('attaches account to req.user and calls next() for a valid active token', async () => {
      const mockAccount = {
        _id: '507f1f77bcf86cd799439011',
        accountType: 'Manager',
        accountStatus: 'active',
      };
      const token = jwt.sign({ accountId: mockAccount._id }, 'test_secret');

      vi.spyOn(Account, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(mockAccount),
      } as any);

      const req = { headers: { authorization: `Bearer ${token}` } } as Request & {
        user?: unknown;
      };
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await protect(req, res, next);

      expect(req.user).toEqual(mockAccount);
      expect(next).toHaveBeenCalledOnce();
    });
  });

  describe('managerOnly', () => {
    it('blocks Worker accounts with 403', () => {
      const req = { user: { accountType: 'Worker' } } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      managerOnly(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it('allows Manager and Admin accounts', () => {
      for (const accountType of ['Manager', 'Admin']) {
        const req = { user: { accountType } } as unknown as Request;
        const res = createMockRes();
        const next = vi.fn() as NextFunction;

        managerOnly(req, res, next);

        expect(next).toHaveBeenCalledOnce();
      }
    });
  });
});