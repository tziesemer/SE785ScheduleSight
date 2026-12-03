/**
 * @fileoverview Unit tests for shiftController covering shift CRUD, publish notifications, shift completion, workstation requirements, and worker assignment reconciliation.
 * @module tests/unit/shiftController.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.5
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendAccountSetupEmail: vi.fn().mockResolvedValue(undefined),
}));

import {
  createShift,
  getShiftById,
  updateShift,
  addWorkstationRequirement,
  addWorkerAssignment,
  publishShift,
  completeShift,
  getWorkerSchedule,
  updateWorkerAssignment,
  listShifts,
  deleteWorkerAssignment,
} from '../../src/controllers/shiftController';
import { Shift } from '../../src/models/shift';
import * as validation from '../../src/utils/shiftValidation';
import * as auditTrail from '../../src/utils/auditTrail';
import * as scheduleEventTriggers from '../../src/utils/scheduleEventTriggers';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('shiftController', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
    vi.spyOn(scheduleEventTriggers, 'triggerShiftPublished').mockResolvedValue();
  });

  describe('createShift', () => {
    it('returns 400 when startsAt is not earlier than endsAt', async () => {
      const req = {
        body: {
          name: 'Invalid Shift',
          startsAt: '2026-11-25T16:00:00.000Z',
          endsAt: '2026-11-25T08:00:00.000Z',
        },
      } as Request;
      const res = createMockRes();

      await createShift(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('creates a draft shift and returns 201 with populated shift', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const userId = new mongoose.Types.ObjectId();

      vi.spyOn(Shift, 'create').mockResolvedValue({
        _id: shiftId,
        name: 'Morning Shift',
        status: 'draft',
      } as any);

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) =>
          resolve({ _id: shiftId, name: 'Morning Shift', status: 'draft' }),
      };
      vi.spyOn(Shift, 'findById').mockReturnValue(populateChain as any);

      const req = {
        user: { _id: userId },
        body: {
          siteId: 'SITE-1',
          name: 'Morning Shift',
          startsAt: '2026-12-10T08:00:00.000Z',
          endsAt: '2026-12-10T16:00:00.000Z',
          timezone: 'America/New_York',
        },
      } as unknown as Request;
      const res = createMockRes();

      await createShift(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(auditTrail.recordAudit).toHaveBeenCalledWith(
        req,
        expect.objectContaining({ action: 'create', resourceType: 'Shift' })
      );
    });
  });

  describe('addWorkstationRequirement', () => {
    it('returns 400 when requirement window extends outside shift boundaries', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const shiftStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const shiftEnd = new Date(shiftStart.getTime() + 8 * 60 * 60 * 1000);

      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        startsAt: shiftStart,
        endsAt: shiftEnd,
        toObject: () => ({}),
      } as any);

      const req = {
        params: { shiftId: shiftId.toString() },
        body: {
          workstationId: new mongoose.Types.ObjectId().toString(),
          requiredWorkers: 1,
          startsAt: new Date(shiftStart.getTime() - 60 * 60 * 1000).toISOString(),
          endsAt: new Date(shiftEnd.getTime() - 60 * 60 * 1000).toISOString(),
        },
      } as unknown as Request;
      const res = createMockRes();

      await addWorkstationRequirement(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Workstation requirement must be within the shift time range.',
      });
    });

    it('adds a valid workstation requirement and returns 201', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsId = new mongoose.Types.ObjectId();
      const shiftStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const shiftEnd = new Date(shiftStart.getTime() + 8 * 60 * 60 * 1000);

      vi.spyOn(validation, 'validateWorkstation').mockResolvedValue({} as any);

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: shiftStart,
        endsAt: shiftEnd,
        workstationAssignments: [],
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({}),
      };

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(shiftDoc),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        params: { shiftId: shiftId.toString() },
        body: {
          workstationId: wsId.toString(),
          requiredWorkers: 2,
          startsAt: shiftStart.toISOString(),
          endsAt: shiftEnd.toISOString(),
        },
      } as unknown as Request;
      const res = createMockRes();

      await addWorkstationRequirement(req, res);

      expect(shiftDoc.workstationAssignments).toHaveLength(1);
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(201);
    });
  });

  describe('getShiftById, listShifts & updateShift', () => {
    it('returns 404 when shift does not exist', async () => {
      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(null),
      };
      vi.spyOn(Shift, 'findById').mockReturnValue(populateChain as any);

      const req = {
        params: { shiftId: new mongoose.Types.ObjectId().toString() },
      } as unknown as Request;
      const res = createMockRes();

      await getShiftById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('blocks editing a completed or cancelled shift with 400', async () => {
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: new mongoose.Types.ObjectId(),
        status: 'completed',
      } as any);

      const req = {
        params: { shiftId: new mongoose.Types.ObjectId().toString() },
        body: { name: 'Updated Shift' },
      } as unknown as Request;
      const res = createMockRes();

      await updateShift(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'A completed shift cannot be edited.' });
    });

    it('rejects changing a published shift back to draft', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 8 * 60 * 60 * 1000);

      const publishedShift: any = {
        _id: shiftId,
        status: 'published',
        startsAt: futureStart,
        endsAt: futureEnd,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ status: 'published' }),
      };
      vi.spyOn(Shift, 'findById').mockResolvedValueOnce(publishedShift);

      const req = {
        params: { shiftId: shiftId.toString() },
        body: { status: 'draft' },
        user: { _id: new mongoose.Types.ObjectId() },
      } as unknown as Request;
      const res = createMockRes();

      await updateShift(req, res);

      expect(publishedShift.status).toBe('published');
      expect(publishedShift.save).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: 'A published shift cannot be changed back to draft.',
      });
    });

    it('lists active shifts filtered by date window', async () => {
      const chain = {
        sort: vi.fn().mockReturnThis(),
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve([{ name: 'Day Shift' }]),
      };
      vi.spyOn(Shift, 'find').mockReturnValue(chain as any);

      const req = {
        query: {
          start: '2026-11-25T00:00:00.000Z',
          end: '2026-11-26T00:00:00.000Z',
        },
      } as unknown as Request;
      const res = createMockRes();

      await listShifts(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([{ name: 'Day Shift' }]);
    });
  });

  describe('updateWorkerAssignment & deleteWorkerAssignment', () => {
    it('updates assignment times and breakMinutes on a draft shift when valid', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const assignId = new mongoose.Types.ObjectId();
      const workerId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);
      vi.spyOn(validation, 'workerHasConflictInOtherShift').mockResolvedValue(false);

      const assignmentDoc: any = {
        _id: assignId,
        workerId,
        startsAt: new Date('2026-11-25T08:00:00.000Z'),
        endsAt: new Date('2026-11-25T12:00:00.000Z'),
        breakMinutes: 0,
        status: 'scheduled',
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        endsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({}),
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            _id: wsReqId,
            workstationId: new mongoose.Types.ObjectId(),
            requiredWorkers: 1,
            startsAt: new Date('2026-11-25T08:00:00.000Z'),
            endsAt: new Date('2026-11-25T16:00:00.000Z'),
            assignments: Object.assign([assignmentDoc], {
              id: vi.fn().mockReturnValue(assignmentDoc),
            }),
          }),
        },
      };

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(shiftDoc),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReqId.toString(),
          assignmentId: assignId.toString(),
        },
        body: {
          endsAt: '2026-11-25T14:00:00.000Z',
          breakMinutes: 30,
        },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerAssignment(req, res);

      expect(assignmentDoc.breakMinutes).toBe(30);
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('allows post-shift actual-time reconciliation (extended end time & no_show) on past published shifts', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const assignId = new mongoose.Types.ObjectId();
      const workerId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);
      vi.spyOn(validation, 'workerHasConflictInOtherShift').mockResolvedValue(false);

      const assignmentDoc: any = {
        _id: assignId,
        workerId,
        startsAt: new Date('2026-11-20T08:00:00.000Z'),
        endsAt: new Date('2026-11-20T16:00:00.000Z'),
        breakMinutes: 30,
        status: 'scheduled',
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'published',
        endsAt: new Date('2026-11-20T16:00:00.000Z'), // Past shift
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({}),
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            _id: wsReqId,
            workstationId: new mongoose.Types.ObjectId(),
            requiredWorkers: 1,
            startsAt: new Date('2026-11-20T08:00:00.000Z'),
            endsAt: new Date('2026-11-20T16:00:00.000Z'),
            assignments: Object.assign([assignmentDoc], {
              id: vi.fn().mockReturnValue(assignmentDoc),
            }),
          }),
        },
      };

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(shiftDoc),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReqId.toString(),
          assignmentId: assignId.toString(),
        },
        body: {
          // Worker stayed 30 mins late past workstation requirement endsAt
          endsAt: '2026-11-20T16:30:00.000Z',
          notes: 'Stayed late to finish batch',
        },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerAssignment(req, res);

      expect(assignmentDoc.endsAt.toISOString()).toBe('2026-11-20T16:30:00.000Z');
      expect(assignmentDoc.notes).toBe('Stayed late to finish batch');
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('blocks editing a past draft shift assignment with 400', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        endsAt: new Date('2026-11-20T16:00:00.000Z'),
      } as any);

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: new mongoose.Types.ObjectId().toString(),
          assignmentId: new mongoose.Types.ObjectId().toString(),
        },
        body: { breakMinutes: 15 },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerAssignment(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Past draft shifts cannot be edited.' });
    });

    it('deletes a worker assignment subdocument and returns 204', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const assignId = new mongoose.Types.ObjectId();

      const deleteOneSpy = vi.fn();
      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        endsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({}),
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            assignments: {
              id: vi.fn().mockReturnValue({ _id: assignId, deleteOne: deleteOneSpy }),
            },
          }),
        },
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReqId.toString(),
          assignmentId: assignId.toString(),
        },
      } as unknown as Request;
      const res = createMockRes();

      await deleteWorkerAssignment(req, res);

      expect(deleteOneSpy).toHaveBeenCalledOnce();
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(204);
    });
  });

  describe('addWorkerAssignment', () => {
    it('returns 409 when worker already has an overlapping assignment in the same shift', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const workerId = new mongoose.Types.ObjectId();
      const futureBase = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const s08 = new Date(futureBase.getTime());
      const s11 = new Date(futureBase.getTime() + 3 * 3600_000);
      const s12 = new Date(futureBase.getTime() + 4 * 3600_000);
      const s15 = new Date(futureBase.getTime() + 7 * 3600_000);
      const s16 = new Date(futureBase.getTime() + 8 * 3600_000);

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        endsAt: s16,
        toObject: () => ({}),
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            _id: wsReqId,
            workstationId: new mongoose.Types.ObjectId(),
            requiredWorkers: 2,
            startsAt: s08,
            endsAt: s16,
            assignments: [
              {
                workerId,
                status: 'scheduled',
                startsAt: s08,
                endsAt: s12,
              },
            ],
          }),
        },
      } as any);

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReqId.toString(),
        },
        body: {
          workerId: workerId.toString(),
          startsAt: s11.toISOString(),
          endsAt: s15.toISOString(),
        },
      } as unknown as Request;
      const res = createMockRes();

      await addWorkerAssignment(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Worker already has an overlapping assignment in this shift.',
      });
    });
  });

  describe('publishShift', () => {
    it('transitions a draft shift to published and triggers SCHEDULE_PUBLISHED notifications', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const profileId = new mongoose.Types.ObjectId();
      const draftShift: any = {
        _id: shiftId,
        status: 'draft',
        endsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ status: 'draft' }),
      };

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve({ _id: shiftId, status: 'published' }),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(draftShift)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        params: { shiftId: shiftId.toString() },
        user: { _id: new mongoose.Types.ObjectId(), profileId },
      } as unknown as Request;
      const res = createMockRes();

      await publishShift(req, res);

      expect(draftShift.status).toBe('published');
      expect(draftShift.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(scheduleEventTriggers.triggerShiftPublished).toHaveBeenCalledWith(
        draftShift,
        profileId.toString()
      );
    });
  });

  describe('completeShift', () => {
    it('marks published shift and active assignments as completed while skipping cancelled/no_show assignments', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const activeAssign: any = { status: 'scheduled' };
      const noShowAssign: any = { status: 'no_show' };
      const cancelledAssign: any = { status: 'cancelled' };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'published',
        workstationAssignments: [
          {
            assignments: [activeAssign, noShowAssign, cancelledAssign],
          },
        ],
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: shiftId, status: 'published' }),
      };

      const populatedResult = {
        _id: shiftId,
        status: 'completed',
        workstationAssignments: shiftDoc.workstationAssignments,
      };
      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(populatedResult),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        params: { shiftId: shiftId.toString() },
        user: { _id: new mongoose.Types.ObjectId() },
      } as unknown as Request;
      const res = createMockRes();

      await completeShift(req, res);

      expect(shiftDoc.status).toBe('completed');
      expect(activeAssign.status).toBe('completed');
      expect(noShowAssign.status).toBe('no_show');
      expect(cancelledAssign.status).toBe('cancelled');
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(auditTrail.recordAudit).toHaveBeenCalledWith(
        req,
        expect.objectContaining({
          action: 'update',
          resourceType: 'Shift',
          resourceId: shiftId.toString(),
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Shift marked complete.',
        shift: populatedResult,
      });
    });

    it('rejects draft, cancelled, already completed, or missing shifts', async () => {
      const shiftId = new mongoose.Types.ObjectId().toString();

      vi.spyOn(Shift, 'findById').mockResolvedValueOnce(null);
      const res404 = createMockRes();
      await completeShift({ params: { shiftId } } as unknown as Request, res404);
      expect(res404.status).toHaveBeenCalledWith(404);

      for (const status of ['draft', 'cancelled', 'completed']) {
        vi.spyOn(Shift, 'findById').mockResolvedValueOnce({ _id: shiftId, status } as any);
        const res = createMockRes();
        await completeShift({ params: { shiftId } } as unknown as Request, res);
        expect(res.status).toHaveBeenCalledWith(400);
      }
    });
  });

  describe('getWorkerSchedule', () => {
    it('groups shifts and sums net scheduled minutes and hours for a worker', async () => {
      const workerId = new mongoose.Types.ObjectId();
      const shiftId = new mongoose.Types.ObjectId();
      const reqId = new mongoose.Types.ObjectId();
      const assignId = new mongoose.Types.ObjectId();

      const mockShifts = [
        {
          _id: shiftId,
          name: 'Morning Shift',
          status: 'published',
          timezone: 'America/New_York',
          startsAt: new Date('2026-11-25T08:00:00.000Z'),
          endsAt: new Date('2026-11-25T16:00:00.000Z'),
          workstationAssignments: [
            {
              _id: reqId,
              workstationId: { _id: new mongoose.Types.ObjectId(), name: 'Packaging' },
              assignments: [
                {
                  _id: assignId,
                  workerId,
                  status: 'scheduled',
                  startsAt: new Date('2026-11-25T08:00:00.000Z'),
                  endsAt: new Date('2026-11-25T16:00:00.000Z'),
                  breakMinutes: 30,
                  notes: '',
                },
              ],
            },
          ],
        },
      ];

      vi.spyOn(Shift, 'find').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          sort: vi.fn().mockResolvedValue(mockShifts),
        }),
      } as any);

      const req = {
        params: { workerId: workerId.toString() },
        query: {
          start: '2026-11-23T00:00:00.000Z',
          end: '2026-11-30T00:00:00.000Z',
        },
      } as unknown as Request;
      const res = createMockRes();

      await getWorkerSchedule(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          workerId: workerId.toString(),
          totalScheduledMinutes: 450,
          totalScheduledHours: 7.5,
          assignments: expect.arrayContaining([
            expect.objectContaining({
              workstationName: 'Packaging',
              scheduledMinutes: 450,
            }),
          ]),
        })
      );
    });
  });
});