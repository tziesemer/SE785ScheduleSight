import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response } from 'express';
import mongoose from 'mongoose';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendAccountSetupEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../src/utils/auditTrail', () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

import { Worker } from '../../src/models/Profiles';
import { Account } from '../../src/models/Account';
import { Workstation } from '../../src/models/Workstation';
import { Shift } from '../../src/models/shift';
import { getWorkerById, reactivateWorker } from '../../src/controllers/workerController';
import { createWorkstation, updateWorkstation } from '../../src/controllers/workStationController';
import { getShiftById, listShifts, updateShift, publishShift } from '../../src/controllers/shiftController';
import { validateWorkerForWorkstation, ShiftValidationError } from '../../src/utils/shiftValidation';

const createMockRes = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('SRS Group 1 Hardening Verification', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('PROFILE-6: strips accommodations for Worker callers and preserves them for Managers', async () => {
    const workerId = new mongoose.Types.ObjectId();
    vi.spyOn(Worker, 'findOne').mockReturnValue({
      populate: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: workerId,
          name: 'Alex Rivera',
          accommodations: ['No heavy lifting'],
          weeklyMaxHours: 40,
          workedHours: 10,
        }),
      }),
    } as any);
    vi.spyOn(Shift, 'find').mockReturnValue({
      lean: vi.fn().mockResolvedValue([]),
    } as any);

    const workerReq = {
      params: { id: workerId.toString() },
      query: {},
      user: { accountType: 'Worker' },
    } as unknown as Request;
    const workerRes = createMockRes();
    await getWorkerById(workerReq, workerRes);
    expect(workerRes.status).toHaveBeenCalledWith(200);
    expect((workerRes.json as any).mock.calls[0][0].worker.accommodations).toBeUndefined();

    const managerReq = {
      params: { id: workerId.toString() },
      query: {},
      user: { accountType: 'Manager' },
    } as unknown as Request;
    const managerRes = createMockRes();
    await getWorkerById(managerReq, managerRes);
    expect((managerRes.json as any).mock.calls[0][0].worker.accommodations).toEqual([
      'No heavy lifting',
    ]);
  });

  it('AUTH-8: reactivates a deactivated worker and account', async () => {
    const workerId = new mongoose.Types.ObjectId();
    const accountId = new mongoose.Types.ObjectId();
    const workerDoc: any = {
      _id: workerId,
      name: 'Taylor Kim',
      isActive: false,
      weeklyMaxHours: 40,
      workedHours: 0,
      save: vi.fn().mockResolvedValue(undefined),
      toObject() {
        return {
          _id: this._id,
          name: this.name,
          isActive: this.isActive,
          weeklyMaxHours: this.weeklyMaxHours,
          workedHours: this.workedHours,
        };
      },
    };

    vi.spyOn(Worker, 'findOne').mockResolvedValue(workerDoc);
    vi.spyOn(Account, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: accountId, accountStatus: 'inactive' }),
    } as any);
    vi.spyOn(Account, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: accountId, accountStatus: 'active' }),
    } as any);

    const req = {
      params: { id: workerId.toString() },
      user: { accountType: 'Manager' },
    } as unknown as Request;
    const res = createMockRes();

    await reactivateWorker(req, res);
    expect(workerDoc.isActive).toBe(true);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('POST-2: rejects duplicate workstation names on create and update with 409', async () => {
    const existingId = new mongoose.Types.ObjectId();
    vi.spyOn(Workstation, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: existingId, name: 'Packing Line A' }),
    } as any);

    const createReq = { body: { name: 'packing line a' } } as unknown as Request;
    const createRes = createMockRes();
    await createWorkstation(createReq, createRes);
    expect(createRes.status).toHaveBeenCalledWith(409);

    const updateReq = {
      params: { id: new mongoose.Types.ObjectId().toString() },
      body: { name: 'Packing Line A' },
    } as unknown as Request;
    const updateRes = createMockRes();
    await updateWorkstation(updateReq, updateRes);
    expect(updateRes.status).toHaveBeenCalledWith(409);
  });

  it('SHIFT-9: blocks worker assignment on accommodation conflict with non-overridable 409', async () => {
    const workerId = new mongoose.Types.ObjectId();
    const workstationId = new mongoose.Types.ObjectId();

    vi.spyOn(Worker, 'findById').mockResolvedValue({
      _id: workerId,
      isActive: true,
      accommodations: ['No heavy lifting'],
      proficiencies: [],
    } as any);
    vi.spyOn(Workstation, 'findById').mockResolvedValue({
      _id: workstationId,
      name: 'Freight Dock',
      categoryTags: ['Heavy Lifting'],
      requiredProficiencies: [],
    } as any);

    await expect(
      validateWorkerForWorkstation({ workerId, workstationId })
    ).rejects.toMatchObject({
      name: 'ShiftValidationError',
      statusCode: 409,
    });
  });

  it('PUBLISH-1 & PUBLISH-5: hides draft shifts from workers and locks past shifts from edits', async () => {
    const shiftId = new mongoose.Types.ObjectId();
    const populateChain = {
      populate: vi.fn().mockReturnThis(),
    };
    (populateChain as any).then = (resolve: any) =>
      resolve({ _id: shiftId, status: 'draft' });

    vi.spyOn(Shift, 'findById').mockReturnValue(populateChain as any);

    const getDraftReq = {
      params: { shiftId: shiftId.toString() },
      user: { accountType: 'Worker' },
    } as unknown as Request;
    const getDraftRes = createMockRes();
    await getShiftById(getDraftReq, getDraftRes);
    expect(getDraftRes.status).toHaveBeenCalledWith(404);

    const listDraftReq = {
      query: { status: 'draft' },
      user: { accountType: 'Worker' },
    } as unknown as Request;
    const listDraftRes = createMockRes();
    await listShifts(listDraftReq, listDraftRes);
    expect(listDraftRes.status).toHaveBeenCalledWith(200);
    expect(listDraftRes.json).toHaveBeenCalledWith([]);

    // Past shift edit and publish lock (PUBLISH-5)
    vi.spyOn(Shift, 'findById').mockResolvedValue({
      _id: shiftId,
      status: 'draft',
      endsAt: new Date(Date.now() - 3600_000),
    } as any);

    const updatePastReq = {
      params: { shiftId: shiftId.toString() },
      body: { name: 'Edited Past Shift' },
    } as unknown as Request;
    const updatePastRes = createMockRes();
    await updateShift(updatePastReq, updatePastRes);
    expect(updatePastRes.status).toHaveBeenCalledWith(400);

    const publishPastRes = createMockRes();
    await publishShift(updatePastReq, publishPastRes);
    expect(publishPastRes.status).toHaveBeenCalledWith(400);
  });
});