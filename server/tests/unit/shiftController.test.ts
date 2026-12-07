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
  updateWorkstationRequirement,
  deleteWorkstationRequirement,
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

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Returns a Date N days from now (negative for past, positive for future) at a fixed UTC hour */
const relativeUtcDate = (daysOffset: number, utcHour: number, utcMinute = 0): Date => {
  const base = new Date(Date.now() + daysOffset * DAY_MS);
  base.setUTCHours(utcHour, utcMinute, 0, 0);
  return base;
};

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
          startsAt: relativeUtcDate(7, 8).toISOString(),
          endsAt: relativeUtcDate(7, 16).toISOString(),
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
        startsAt: relativeUtcDate(7, 8),
        endsAt: relativeUtcDate(7, 12),
        breakMinutes: 0,
        status: 'scheduled',
      };

      const wsReq: any = {
        _id: wsReqId,
        workstationId: new mongoose.Types.ObjectId(),
        requiredWorkers: 1,
        startsAt: relativeUtcDate(7, 8),
        endsAt: relativeUtcDate(7, 16),
        assignments: Object.assign([assignmentDoc], {
          id: vi.fn().mockReturnValue(assignmentDoc),
        }),
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: relativeUtcDate(7, 8),
        endsAt: relativeUtcDate(7, 16),
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({}),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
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
          endsAt: relativeUtcDate(7, 14).toISOString(),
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
        startsAt: relativeUtcDate(-7, 8),
        endsAt: relativeUtcDate(-7, 16),
        breakMinutes: 30,
        status: 'scheduled',
      };

      const wsReq: any = {
        _id: wsReqId,
        workstationId: new mongoose.Types.ObjectId(),
        requiredWorkers: 1,
        startsAt: relativeUtcDate(-7, 8),
        endsAt: relativeUtcDate(-7, 16),
        assignments: Object.assign([assignmentDoc], {
          id: vi.fn().mockReturnValue(assignmentDoc),
        }),
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'published',
        startsAt: relativeUtcDate(-7, 8),
        endsAt: relativeUtcDate(-7, 16),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn().mockResolvedValue(undefined),
      };

      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(shiftDoc),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const extendedEnd = relativeUtcDate(-7, 16, 30).toISOString();

      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReqId.toString(),
          assignmentId: assignId.toString(),
        },
        body: {
          // Worker stayed 30 mins late past workstation requirement endsAt
          endsAt: extendedEnd,
          notes: 'Stayed late to finish batch',
        },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerAssignment(req, res);

      expect(assignmentDoc.endsAt.toISOString()).toBe(extendedEnd);
      expect(assignmentDoc.notes).toBe('Stayed late to finish batch');
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('blocks editing a past draft shift assignment with 400', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        endsAt: relativeUtcDate(-7, 16),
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
      const wsReq = {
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
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        endsAt: s16,
        toObject: () => ({}),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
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

  describe('updateShift workstation boundary guard', () => {
    it('returns 400 when updated shift startsAt is after an existing workstation startsAt', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: [
          {
            _id: new mongoose.Types.ObjectId(),
            startsAt: new Date('2027-06-10T08:00:00.000Z'),
            endsAt: new Date('2027-06-10T12:00:00.000Z'),
          },
        ],
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn(),
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      const req = {
        params: { shiftId: shiftId.toString() },
        body: { startsAt: '2027-06-10T09:00:00.000Z' },
      } as unknown as Request;
      const res = createMockRes();

      await updateShift(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message:
          'Shift time range cannot start after any workstation begins or end before any workstation finishes.',
      });
      expect(shiftDoc.save).not.toHaveBeenCalled();
    });

    it('returns 400 when updated shift endsAt is before an existing workstation endsAt', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: [
          {
            _id: new mongoose.Types.ObjectId(),
            startsAt: new Date('2027-06-10T10:00:00.000Z'),
            endsAt: new Date('2027-06-10T16:00:00.000Z'),
          },
        ],
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn(),
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      const req = {
        params: { shiftId: shiftId.toString() },
        body: { endsAt: '2027-06-10T15:00:00.000Z' },
      } as unknown as Request;
      const res = createMockRes();

      await updateShift(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(shiftDoc.save).not.toHaveBeenCalled();
    });
  });

  describe('updateWorkstationRequirement', () => {
    it('updates workstation requirement time range and requiredWorkers when valid', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const workstationId = new mongoose.Types.ObjectId();
      const userId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkstation').mockResolvedValue({ _id: workstationId } as any);

      const wsReq: any = {
        _id: wsReqId,
        workstationId,
        requiredWorkers: 1,
        startsAt: new Date('2027-06-10T09:00:00.000Z'),
        endsAt: new Date('2027-06-10T13:00:00.000Z'),
        assignments: [],
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn().mockResolvedValue(undefined),
      };

      const populatedResult = { _id: shiftId, workstationAssignments: [wsReq] };
      const populateChain = {
        populate: vi.fn().mockReturnThis(),
        then: (resolve: any) => resolve(populatedResult),
      };

      vi.spyOn(Shift, 'findById')
        .mockResolvedValueOnce(shiftDoc)
        .mockReturnValueOnce(populateChain as any);

      const req = {
        user: { _id: userId },
        params: { shiftId: shiftId.toString(), workstationAssignmentId: wsReqId.toString() },
        body: {
          requiredWorkers: 2,
          startsAt: '2027-06-10T08:00:00.000Z',
          endsAt: '2027-06-10T15:00:00.000Z',
        },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkstationRequirement(req, res);

      expect(wsReq.requiredWorkers).toBe(2);
      expect(wsReq.startsAt).toEqual(new Date('2027-06-10T08:00:00.000Z'));
      expect(wsReq.endsAt).toEqual(new Date('2027-06-10T15:00:00.000Z'));
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('rejects updates that fall outside shift bounds or clip existing worker assignments', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const workstationId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkstation').mockResolvedValue({ _id: workstationId } as any);

      const wsReq: any = {
        _id: wsReqId,
        workstationId,
        requiredWorkers: 1,
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        assignments: [
          {
            _id: new mongoose.Types.ObjectId(),
            workerId: new mongoose.Types.ObjectId(),
            status: 'scheduled',
            startsAt: new Date('2027-06-10T08:00:00.000Z'),
            endsAt: new Date('2027-06-10T14:00:00.000Z'),
          },
        ],
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
        save: vi.fn(),
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      // Case 1: Outside shift range
      const resOutside = createMockRes();
      await updateWorkstationRequirement(
        {
          params: { shiftId: shiftId.toString(), workstationAssignmentId: wsReqId.toString() },
          body: { endsAt: '2027-06-10T17:00:00.000Z' },
        } as unknown as Request,
        resOutside
      );
      expect(resOutside.status).toHaveBeenCalledWith(400);

      // Case 2: Clips an active worker assignment
      const resClipped = createMockRes();
      await updateWorkstationRequirement(
        {
          params: { shiftId: shiftId.toString(), workstationAssignmentId: wsReqId.toString() },
          body: { endsAt: '2027-06-10T13:00:00.000Z' },
        } as unknown as Request,
        resClipped
      );
      expect(resClipped.status).toHaveBeenCalledWith(400);
      expect(shiftDoc.save).not.toHaveBeenCalled();
    });
  });

  describe('deleteWorkstationRequirement', () => {
    it('returns 409 when active worker assignments exist unless force=true is passed', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const deleteOneMock = vi.fn();

      const wsReq: any = {
        _id: wsReqId,
        assignments: [{ _id: new mongoose.Types.ObjectId(), status: 'scheduled' }],
        deleteOne: deleteOneMock,
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: Object.assign([wsReq], {
          id: vi.fn().mockReturnValue(wsReq),
        }),
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn().mockResolvedValue(undefined),
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      // Blocked without force=true
      const resBlocked = createMockRes();
      await deleteWorkstationRequirement(
        {
          params: { shiftId: shiftId.toString(), workstationAssignmentId: wsReqId.toString() },
          query: {},
        } as unknown as Request,
        resBlocked
      );
      expect(resBlocked.status).toHaveBeenCalledWith(409);
      expect(deleteOneMock).not.toHaveBeenCalled();

      // Allowed with force=true
      const resForced = createMockRes();
      await deleteWorkstationRequirement(
        {
          params: { shiftId: shiftId.toString(), workstationAssignmentId: wsReqId.toString() },
          query: { force: 'true' },
        } as unknown as Request,
        resForced
      );
      expect(deleteOneMock).toHaveBeenCalledOnce();
      expect(shiftDoc.save).toHaveBeenCalledOnce();
      expect(resForced.status).toHaveBeenCalledWith(204);
    });
  });

  describe('cross-workstation same-shift overlap protection', () => {
    it('blocks updateWorkerAssignment when editing creates an overlap on a different workstation in the same shift', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const workerId = new mongoose.Types.ObjectId();
      const wsReq1Id = new mongoose.Types.ObjectId();
      const wsReq2Id = new mongoose.Types.ObjectId();
      const assign1Id = new mongoose.Types.ObjectId();
      const assign2Id = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);

      const assign1: any = {
        _id: assign1Id,
        workerId,
        status: 'scheduled',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T12:00:00.000Z'),
        breakMinutes: 0,
      };
      const assign2: any = {
        _id: assign2Id,
        workerId,
        status: 'scheduled',
        startsAt: new Date('2027-06-10T12:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        breakMinutes: 0,
      };

      const wsReq1: any = {
        _id: wsReq1Id,
        workstationId: new mongoose.Types.ObjectId(),
        requiredWorkers: 1,
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        assignments: Object.assign([assign1], { id: vi.fn().mockReturnValue(assign1) }),
      };
      const wsReq2: any = {
        _id: wsReq2Id,
        workstationId: new mongoose.Types.ObjectId(),
        requiredWorkers: 1,
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        assignments: Object.assign([assign2], { id: vi.fn().mockReturnValue(assign2) }),
      };

      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
        startsAt: new Date('2027-06-10T08:00:00.000Z'),
        endsAt: new Date('2027-06-10T16:00:00.000Z'),
        workstationAssignments: Object.assign([wsReq1, wsReq2], {
          id: vi.fn((id: string) => (id === wsReq2Id.toString() ? wsReq2 : wsReq1)),
        }),
        toObject: vi.fn().mockReturnValue({ _id: shiftId }),
        save: vi.fn(),
      };

      vi.spyOn(Shift, 'findById').mockResolvedValue(shiftDoc);

      // Attempt to extend assign2 back to 11:00 AM, overlapping assign1 on wsReq1
      const req = {
        params: {
          shiftId: shiftId.toString(),
          workstationAssignmentId: wsReq2Id.toString(),
          assignmentId: assign2Id.toString(),
        },
        body: { startsAt: '2027-06-10T11:00:00.000Z' },
      } as unknown as Request;
      const res = createMockRes();

      await updateWorkerAssignment(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Worker already has an overlapping assignment in this shift.',
      });
      expect(shiftDoc.save).not.toHaveBeenCalled();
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