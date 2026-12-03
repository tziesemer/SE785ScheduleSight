/**
 * @fileoverview Unit tests for workerController, covering worker CRUD, dynamic completed/scheduled hours tracking, proficiency updates, stats, and soft deletion.
 * @module tests/unit/workerController.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import type { Request, Response } from 'express';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendAccountSetupEmail: vi.fn().mockResolvedValue(undefined),
}));

import {
  createWorker,
  getWorkers,
  getWorkerById,
  updateWorker,
  updateWorkerWorkedHours,
  updateWorkerProficiencies,
  deleteWorker,
  getWorkerStats,
} from '../../src/controllers/workerController';
import { Worker } from '../../src/models/Profiles';
import { Account } from '../../src/models/Account';
import { Proficiency } from '../../src/models/Proficiency';
import { Shift } from '../../src/models/shift';
import * as counterModel from '../../src/models/Counter';
import * as auditTrail from '../../src/utils/auditTrail';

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
    vi.spyOn(auditTrail, 'flushAuditLogs').mockImplementation(() => {});
    vi.spyOn(auditTrail, 'discardAuditLogs').mockImplementation(() => {});
  });

  describe('createWorker', () => {
    it('creates worker profile + linked account in a transaction and resolves proficiencies by name', async () => {
      const mockSession: any = {
        startTransaction: vi.fn(),
        commitTransaction: vi.fn().mockResolvedValue(undefined),
        abortTransaction: vi.fn().mockResolvedValue(undefined),
        endSession: vi.fn(),
      };
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(mockSession);
      vi.spyOn(Account, 'findOne').mockResolvedValue(null);
      vi.spyOn(Worker, 'findOne').mockReturnValue({
        session: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(counterModel, 'getNextCustomId').mockResolvedValue('WRK-010');
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('hashed_temp' as never);

      const profId = new mongoose.Types.ObjectId();
      vi.spyOn(Proficiency, 'findOne').mockResolvedValue({ _id: profId, name: 'CAD' } as any);

      const workerId = new mongoose.Types.ObjectId();
      const createdWorkerDoc: any = {
        _id: workerId,
        userID: 'WRK-010',
        name: 'Taylor Swift',
        weeklyMaxHours: 40,
        workedHours: 0,
        toObject: () => ({
          _id: workerId,
          userID: 'WRK-010',
          name: 'Taylor Swift',
          weeklyMaxHours: 40,
          workedHours: 0,
        }),
      };

      vi.spyOn(Worker, 'create').mockResolvedValue([createdWorkerDoc] as any);
      vi.spyOn(Account, 'create').mockResolvedValue([
        { _id: new mongoose.Types.ObjectId(), username: 'tswift' },
      ] as any);

      const req = {
        body: {
          name: 'Taylor Swift',
          email: 'tswift@example.com',
          designation: 'Technician',
          proficiencies: ['CAD'],
          accommodations: ['  Ergonomic chair  ', ''],
        },
      } as unknown as Request;
      const res = createMockRes();

      await createWorker(req, res);

      expect(mockSession.commitTransaction).toHaveBeenCalledOnce();
      expect(auditTrail.flushAuditLogs).toHaveBeenCalledWith(req);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          worker: expect.objectContaining({
            userID: 'WRK-010',
            workedMinutes: 0,
            workedHours: 0,
            remainingWeeklyCapacity: 40,
          }),
        })
      );
    });

    it('returns 400 and aborts transaction when required fields are missing', async () => {
      const mockSession: any = {
        startTransaction: vi.fn(),
        commitTransaction: vi.fn(),
        abortTransaction: vi.fn().mockResolvedValue(undefined),
        endSession: vi.fn(),
      };
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(mockSession);

      const req = { body: { name: 'Incomplete' } } as Request;
      const res = createMockRes();

      await createWorker(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(mockSession.abortTransaction).toHaveBeenCalledOnce();
      expect(mockSession.endSession).toHaveBeenCalledOnce();
    });
  });

  describe('getWorkers', () => {
    it('returns workers enriched with completed worked hours, future scheduled hours, and remaining capacity', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const now = Date.now();
      const completedStart = new Date(now - 24 * 60 * 60 * 1000);
      const completedEnd = new Date(completedStart.getTime() + 16 * 60 * 60 * 1000); // 16 hours completed
      const futureStart = new Date(now + 24 * 60 * 60 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 8 * 60 * 60 * 1000); // 8 hours scheduled
      const windowStart = new Date(completedStart.getTime() - 60 * 60 * 1000);
      const windowEnd = new Date(futureEnd.getTime() + 24 * 60 * 60 * 1000);

      vi.spyOn(Worker, 'aggregate').mockResolvedValue([
        {
          workers: [
            {
              _id: workerId,
              userID: 'WRK-001',
              name: 'Jordan Smith',
              weeklyMinHours: 10,
              weeklyMaxHours: 40,
              workedHours: 0, // persisted field is 0; workedHours is computed from completed shifts
              proficiencies: [],
            },
          ],
          totalCount: [{ count: 1 }],
        },
      ]);

      vi.spyOn(Shift, 'find').mockImplementation((filter?: any) => {
        const isCompletedQuery = filter?.status === 'completed';
        return {
          lean: vi.fn().mockResolvedValue(
            isCompletedQuery
              ? [
                  {
                    status: 'completed',
                    workstationAssignments: [
                      {
                        assignments: [
                          {
                            workerId,
                            status: 'completed',
                            startsAt: completedStart,
                            endsAt: completedEnd,
                            breakMinutes: 0,
                          },
                        ],
                      },
                    ],
                  },
                ]
              : [
                  {
                    status: 'published',
                    workstationAssignments: [
                      {
                        assignments: [
                          {
                            workerId,
                            status: 'scheduled',
                            startsAt: futureStart,
                            endsAt: futureEnd,
                            breakMinutes: 0,
                          },
                        ],
                      },
                    ],
                  },
                ]
          ),
        } as any;
      });

      const req = {
        query: {
          start: windowStart.toISOString(),
          end: windowEnd.toISOString(),
        },
      } as unknown as Request;
      const res = createMockRes();

      await getWorkers(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          total: 1,
          count: 1,
          scheduleWindow: expect.objectContaining({
            weekStart: windowStart.toISOString(),
            end: windowEnd.toISOString(),
          }),
          workers: [
            expect.objectContaining({
              userID: 'WRK-001',
              workedMinutes: 960,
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

    it('returns single worker with dynamically computed completed workedMinutes/workedHours and scheduleWindow.weekStart', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const now = Date.now();
      const completedStart = new Date(now - 10 * 60 * 60 * 1000);
      const completedEnd = new Date(now - 2 * 60 * 60 * 1000); // 8 hours completed
      const windowStart = new Date(completedStart.getTime() - 60 * 60 * 1000);
      const windowEnd = new Date(now + 24 * 60 * 60 * 1000);

      vi.spyOn(Worker, 'findOne').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: workerId,
            userID: 'WRK-001',
            name: 'Jordan Smith',
            weeklyMaxHours: 40,
            workedHours: 0,
            proficiencies: [],
          }),
        }),
      } as any);

      vi.spyOn(Shift, 'find').mockImplementation((filter?: any) => {
        const isCompletedQuery = filter?.status === 'completed';
        return {
          lean: vi.fn().mockResolvedValue(
            isCompletedQuery
              ? [
                  {
                    status: 'completed',
                    workstationAssignments: [
                      {
                        assignments: [
                          {
                            workerId,
                            status: 'completed',
                            startsAt: completedStart,
                            endsAt: completedEnd,
                            breakMinutes: 30, // 450 mins = 7.5 hrs
                          },
                        ],
                      },
                    ],
                  },
                ]
              : []
          ),
        } as any;
      });

      const req = {
        params: { id: 'WRK-001' },
        query: { start: windowStart.toISOString(), end: windowEnd.toISOString() },
        user: { accountType: 'Manager' },
      } as unknown as Request;
      const res = createMockRes();

      await getWorkerById(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduleWindow: expect.objectContaining({
            weekStart: windowStart.toISOString(),
            end: windowEnd.toISOString(),
          }),
          worker: expect.objectContaining({
            userID: 'WRK-001',
            workedMinutes: 450,
            workedHours: 7.5,
            currentScheduledMinutes: 0,
            currentScheduledHours: 0,
            remainingWeeklyCapacity: 32.5,
          }),
        })
      );
    });
  });

  describe('updateWorker', () => {
    it('updates allowed worker fields and ignores disallowed fields', async () => {
      const workerId = new mongoose.Types.ObjectId();
      vi.spyOn(Worker, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: workerId, weeklyMaxHours: 32 }),
      } as any);
      vi.spyOn(Worker, 'findOneAndUpdate').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: workerId,
            weeklyMaxHours: 40,
            workedHours: 10,
            proficiencies: [],
          }),
        }),
      } as any);
      vi.spyOn(Shift, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);

      const req = {
        params: { id: 'WRK-001' },
        body: { weeklyMaxHours: 40, userID: 'SHOULD_IGNORE' },
        query: {},
      } as unknown as Request;
      const res = createMockRes();

      await updateWorker(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          worker: expect.objectContaining({ weeklyMaxHours: 40, remainingWeeklyCapacity: 30 }),
        })
      );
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
            workedMinutes: 1470,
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

  describe('updateWorkerProficiencies', () => {
    it('adds proficiencies via updateWorkerProficiencies', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const existingProfId = new mongoose.Types.ObjectId();
      const addedProfId = new mongoose.Types.ObjectId();

      const workerDoc: any = {
        _id: workerId,
        proficiencies: [existingProfId],
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: workerId, proficiencies: [existingProfId] }),
      };

      vi.spyOn(Worker, 'findOne').mockResolvedValue(workerDoc);
      vi.spyOn(Proficiency, 'findById').mockResolvedValue({ _id: addedProfId } as any);
      vi.spyOn(Worker, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: workerId,
            proficiencies: [{ _id: existingProfId }, { _id: addedProfId }],
          }),
        }),
      } as any);

      const req = {
        params: { id: 'WRK-001' },
        body: { proficiencies: [addedProfId.toString()], operation: 'add' },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerProficiencies(req, res);

      expect(workerDoc.proficiencies).toHaveLength(2);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('deleteWorker', () => {
    it('soft-deletes worker by setting linked account accountStatus to inactive', async () => {
      const workerId = new mongoose.Types.ObjectId();
      vi.spyOn(Worker, 'findOne').mockResolvedValue({ _id: workerId, name: 'Jordan' } as any);
      vi.spyOn(Account, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId(), accountStatus: 'active' }),
      } as any);
      vi.spyOn(Account, 'findOneAndUpdate').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId(), accountStatus: 'inactive' }),
      } as any);

      const req = { params: { id: 'WRK-001' } } as unknown as Request;
      const res = createMockRes();

      await deleteWorker(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ message: 'Worker Jordan deactivated successfully.' });
    });
  });

  describe('getWorkerStats', () => {
    it('returns 400 on invalid start/end dates and 404 when workerId is not found', async () => {
      const resBadStart = createMockRes();
      await getWorkerStats({ query: { start: 'bad' } } as unknown as Request, resBadStart);
      expect(resBadStart.status).toHaveBeenCalledWith(400);

      const resBadEnd = createMockRes();
      await getWorkerStats({ query: { end: 'bad' } } as unknown as Request, resBadEnd);
      expect(resBadEnd.status).toHaveBeenCalledWith(400);

      vi.spyOn(Worker, 'findOne').mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(null) }),
      } as any);

      const resMissingWorker = createMockRes();
      await getWorkerStats({ query: { workerId: 'WRK-999' } } as unknown as Request, resMissingWorker);
      expect(resMissingWorker.status).toHaveBeenCalledWith(404);
      expect(resMissingWorker.json).toHaveBeenCalledWith({ message: 'Worker not found.' });
    });

    it('aggregates net hours (deducting breaks) and excludes cancelled/no_show assignments', async () => {
      const worker1Id = new mongoose.Types.ObjectId();
      const worker2Id = new mongoose.Types.ObjectId();

      vi.spyOn(Worker, 'findOne').mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ _id: worker1Id }) }),
      } as any);

      const leanMock = vi.fn().mockResolvedValue([
        {
          workstationAssignments: [
            {
              workstationId: { name: 'Assembly' },
              assignments: [
                {
                  workerId: { _id: worker1Id, name: 'Jordan Smith' },
                  status: 'completed',
                  startsAt: new Date('2026-11-26T08:00:00.000Z'),
                  endsAt: new Date('2026-11-26T16:30:00.000Z'),
                  breakMinutes: 30, // 8.0 net hours
                },
                {
                  workerId: { _id: worker1Id, name: 'Jordan Smith' },
                  status: 'cancelled',
                  startsAt: new Date('2026-11-27T08:00:00.000Z'),
                  endsAt: new Date('2026-11-27T12:00:00.000Z'),
                  breakMinutes: 0,
                },
                {
                  workerId: { _id: worker2Id, name: 'Other Worker' },
                  status: 'completed',
                  startsAt: new Date('2026-11-26T08:00:00.000Z'),
                  endsAt: new Date('2026-11-26T12:00:00.000Z'),
                  breakMinutes: 0,
                },
              ],
            },
          ],
        },
      ]);

      const populateWorkerMock = vi.fn().mockReturnValue({ lean: leanMock });
      const populateWsMock = vi.fn().mockReturnValue({ populate: populateWorkerMock });
      vi.spyOn(Shift, 'find').mockReturnValue({ populate: populateWsMock } as any);

      const req = {
        query: {
          workerId: worker1Id.toString(),
          start: '2026-11-25T00:00:00.000Z',
          end: '2026-11-29T23:59:59.999Z',
          status: 'completed',
        },
      } as unknown as Request;
      const res = createMockRes();

      await getWorkerStats(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: {
          [worker1Id.toString()]: {
            workerName: 'Jordan Smith',
            hoursWorked: 8,
            workstationsWorked: {
              Assembly: { timesWorked: 1, hoursAtStation: 8 },
            },
          },
        },
        meta: {
          totalAssignmentsProcessed: 1,
          start: '2026-11-25T00:00:00.000Z',
          end: '2026-11-29T23:59:59.999Z',
        },
      });
    });
  });
});