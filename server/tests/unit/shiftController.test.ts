/**
 * @fileoverview Unit tests for auth routes, including login and password change functionality, ensuring correct authentication and authorization behavior.
 * @module tests/authRoutes.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import {
  createShift,
  updateShift,
  addWorkstationRequirement,
  addWorkerAssignment,
  publishShift,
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
          startsAt: new Date(shiftStart.getTime() - 60 * 60 * 1000).toISOString(), // 1 hr before shift starts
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

    describe('getShiftById, listShifts & updateShift', () => {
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
    it('updates assignment times and breakMinutes when valid and non-conflicting', async () => {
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

    it('deletes a worker assignment subdocument and returns 204', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const assignId = new mongoose.Types.ObjectId();

      const deleteOneSpy = vi.fn();
      const shiftDoc: any = {
        _id: shiftId,
        status: 'draft',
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
  
  });

  describe('addWorkerAssignment', () => {
    it('returns 409 when worker already has an overlapping assignment in the same shift', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const wsReqId = new mongoose.Types.ObjectId();
      const workerId = new mongoose.Types.ObjectId();

      vi.spyOn(validation, 'validateWorkerForWorkstation').mockResolvedValue({} as any);
      vi.spyOn(Shift, 'findById').mockResolvedValue({
        _id: shiftId,
        status: 'draft',
        toObject: () => ({}),
        workstationAssignments: {
          id: vi.fn().mockReturnValue({
            _id: wsReqId,
            workstationId: new mongoose.Types.ObjectId(),
            requiredWorkers: 2,
            startsAt: new Date('2026-11-25T08:00:00.000Z'),
            endsAt: new Date('2026-11-25T16:00:00.000Z'),
            assignments: [
              {
                workerId,
                status: 'scheduled',
                startsAt: new Date('2026-11-25T08:00:00.000Z'),
                endsAt: new Date('2026-11-25T12:00:00.000Z'),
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
          startsAt: '2026-11-25T11:00:00.000Z',
          endsAt: '2026-11-25T15:00:00.000Z',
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

  describe('updateShift', () => {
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
  });

  describe('publishShift', () => {
    it('transitions a draft shift to published', async () => {
      const shiftId = new mongoose.Types.ObjectId();
      const draftShift: any = {
        _id: shiftId,
        status: 'draft',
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
        user: { _id: new mongoose.Types.ObjectId() },
      } as unknown as Request;
      const res = createMockRes();

      await publishShift(req, res);

      expect(draftShift.status).toBe('published');
      expect(draftShift.save).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(scheduleEventTriggers.triggerShiftPublished).toHaveBeenCalledWith(
          draftShift,
          undefined
      );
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
                  endsAt: new Date('2026-11-25T16:00:00.000Z'), // 480 - 30 = 450 mins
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