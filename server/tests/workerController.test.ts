/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';

vi.mock('../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));

import {
  getWorkers,
  getWorkerById,
  updateWorkerWorkedHours,
} from '../src/controllers/workerController';
import { Worker } from '../src/models/Profiles';
import { Shift } from '../src/models/shift';
import * as auditTrail from '../src/utils/auditTrail';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('workerController', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
  });

  describe('getWorkers', () => {
    it('returns workers enriched with future scheduled hours and remaining capacity', async () => {
      const workerId = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'aggregate').mockResolvedValue([
        {
          workers: [
            {
              _id: workerId,
              userID: 'WRK-001',
              name: 'Jordan Smith',
              weeklyMinHours: 10,
              weeklyMaxHours: 40,
              workedHours: 16,
              proficiencies: [],
            },
          ],
          totalCount: [{ count: 1 }],
        },
      ]);

      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            workstationAssignments: [
              {
                assignments: [
                  {
                    workerId,
                    status: 'scheduled',
                    startsAt: new Date('2026-11-26T09:00:00.000Z'),
                    endsAt: new Date('2026-11-26T17:00:00.000Z'),
                    breakMinutes: 0,
                  },
                ],
              },
            ],
          },
        ]),
      } as any);

      const req = {
        query: {
          start: '2026-11-25T08:00:00.000Z',
          end: '2026-11-29T23:59:59.999Z',
        },
      } as unknown as Request;
      const res = createMockRes();

      await getWorkers(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          total: 1,
          count: 1,
          workers: [
            expect.objectContaining({
              userID: 'WRK-001',
              workedHours: 16,
              currentScheduledMinutes: 480,
              currentScheduledHours: 8,
              remainingWeeklyCapacity: 16,
            }),
          ],
        })
      );
    });
  });

  describe('getWorkerById', () => {
    it('returns 404 when worker is not found', async () => {
      vi.spyOn(Worker, 'findOne').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      const req = { params: { id: 'WRK-999' }, query: {} } as unknown as Request;
      const res = createMockRes();

      await getWorkerById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({ message: 'Worker not found.' });
    });
  });

  describe('updateWorkerWorkedHours', () => {
    it('sets workedHours directly when mode is "set"', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const mockDoc: any = {
        _id: workerId,
        userID: 'WRK-001',
        weeklyMaxHours: 40,
        workedHours: 10,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: workerId, userID: 'WRK-001', workedHours: 10 }),
      };

      vi.spyOn(Worker, 'findOne').mockResolvedValue(mockDoc);
      vi.spyOn(Worker, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: workerId,
            userID: 'WRK-001',
            weeklyMaxHours: 40,
            workedHours: 24.5,
            proficiencies: [],
          }),
        }),
      } as any);
      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);

      const req = {
        params: { id: 'WRK-001' },
        body: { workedHours: 24.5, mode: 'set' },
        query: {},
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerWorkedHours(req, res);

      expect(mockDoc.workedHours).toBe(24.5);
      expect(mockDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          worker: expect.objectContaining({
            workedHours: 24.5,
            remainingWeeklyCapacity: 15.5,
          }),
        })
      );
    });

    it('adds delta when mode is "increment"', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const mockDoc: any = {
        _id: workerId,
        userID: 'WRK-001',
        weeklyMaxHours: 40,
        workedHours: 12,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: workerId, workedHours: 12 }),
      };

      vi.spyOn(Worker, 'findOne').mockResolvedValue(mockDoc);
      vi.spyOn(Worker, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: workerId,
            weeklyMaxHours: 40,
            workedHours: 16.5,
            proficiencies: [],
          }),
        }),
      } as any);
      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);

      const req = {
        params: { id: 'WRK-001' },
        body: { workedHours: 4.5, mode: 'increment' },
        query: {},
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerWorkedHours(req, res);

      expect(mockDoc.workedHours).toBe(16.5);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('rejects negative resulting workedHours with 400', async () => {
      const mockDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        workedHours: 5,
        save: vi.fn(),
      };
      vi.spyOn(Worker, 'findOne').mockResolvedValue(mockDoc);

      const req = {
        params: { id: 'WRK-001' },
        body: { workedHours: -10, mode: 'increment' },
        query: {},
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerWorkedHours(req, res);

      expect(mockDoc.save).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'workedHours cannot be negative.' });
    });
  });
});