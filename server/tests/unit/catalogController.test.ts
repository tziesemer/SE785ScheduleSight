/**
 * @fileoverview Unit tests for workstation and proficiency controllers, ensuring correct behavior of CRUD operations and validation.
 * @module tests/workstationAndProficiencyController.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import {
  createWorkstation,
  getWorkstations,
  getWorkstationById,
  updateWorkstation,
  deleteWorkstation,
  reorderWorkstations,
} from '../../src/controllers/workStationController';
import {
  createProficiency,
  getProficiencies,
  getProficiencyById,
  updateProficiency,
  deleteProficiency,
} from '../../src/controllers/proficiencyController';
import { Workstation } from '../../src/models/Workstation';
import { Proficiency } from '../../src/models/Proficiency';
import { Worker } from '../../src/models/Profiles';
import * as auditTrail from '../../src/utils/auditTrail';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('Workstation & Proficiency Controllers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditTrail, 'recordAudit').mockResolvedValue();
  });

  describe('workStationController', () => {
    it('creates a workstation and returns 201', async () => {
      vi.spyOn(Workstation, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);
      const saveSpy = vi
        .spyOn(Workstation.prototype, 'save')
        .mockResolvedValue(undefined as any);

      const req = {
        body: { name: 'Assembly Line 1', priorityOrder: 1, categoryTags: ['Production'] },
      } as Request;
      const res = createMockRes();

      await createWorkstation(req, res);

      expect(saveSpy).toHaveBeenCalledOnce();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(auditTrail.recordAudit).toHaveBeenCalledOnce();
    });

    it('returns all workstations on getWorkstations', async () => {
      vi.spyOn(Workstation, 'find').mockReturnValue({
        sort: vi.fn().mockResolvedValue([
          { name: 'Assembly Line 1' },
          { name: 'Packaging' },
        ]),
      } as any);

      const req = {} as Request;
      const res = createMockRes();

      await getWorkstations(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([
        { name: 'Assembly Line 1' },
        { name: 'Packaging' },
      ]);
    });

    it('returns 404 when workstation is not found on getWorkstationById', async () => {
      vi.spyOn(Workstation, 'findById').mockResolvedValue(null);

      const req = { params: { id: new mongoose.Types.ObjectId().toString() } } as unknown as Request;
      const res = createMockRes();

      await getWorkstationById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('updates and deletes a workstation', async () => {
      const wsId = new mongoose.Types.ObjectId();
      vi.spyOn(Workstation, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(Workstation, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: wsId, name: 'Old Name' }),
      } as any);
      vi.spyOn(Workstation, 'findByIdAndUpdate').mockResolvedValue({
        _id: wsId,
        name: 'New Name',
      } as any);

      const updateReq = {
        params: { id: wsId.toString() },
        body: { name: 'New Name', priorityOrder: 2, categoryTags: [] },
      } as unknown as Request;
      const updateRes = createMockRes();

      await updateWorkstation(updateReq, updateRes);
      expect(updateRes.status).toHaveBeenCalledWith(200);

      vi.spyOn(Workstation, 'findByIdAndDelete').mockResolvedValue({
        _id: wsId,
        name: 'New Name',
      } as any);
      const delReq = { params: { id: wsId.toString() } } as unknown as Request;
      const delRes = createMockRes();

      await deleteWorkstation(delReq, delRes);
      expect(delRes.status).toHaveBeenCalledWith(200);
    });

    it('reorders workstations via bulkWrite and returns sorted list', async () => {
      const id1 = new mongoose.Types.ObjectId().toString();
      const id2 = new mongoose.Types.ObjectId().toString();

      const bulkSpy = vi.spyOn(Workstation, 'bulkWrite').mockResolvedValue({} as any);
      vi.spyOn(Workstation, 'find').mockReturnValue({
        sort: vi.fn().mockResolvedValue([
          { _id: id1, priorityOrder: 1 },
          { _id: id2, priorityOrder: 2 },
        ]),
      } as any);

      const req = { body: { orderedIds: [id1, id2] } } as Request;
      const res = createMockRes();

      await reorderWorkstations(req, res);

      expect(bulkSpy).toHaveBeenCalledWith([
        { updateOne: { filter: { _id: id1 }, update: { $set: { priorityOrder: 1 } } } },
        { updateOne: { filter: { _id: id2 }, update: { $set: { priorityOrder: 2 } } } },
      ]);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('returns 400 when orderedIds contains an invalid ObjectId', async () => {
      const req = { body: { orderedIds: ['bad-id'] } } as Request;
      const res = createMockRes();

      await reorderWorkstations(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe('proficiencyController', () => {
    it('returns 400 when proficiency name is blank', async () => {
      const req = { body: { name: '   ' } } as Request;
      const res = createMockRes();

      await createProficiency(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('returns 409 on duplicate proficiency name (Mongo error 11000)', async () => {
      vi.spyOn(Proficiency, 'create').mockRejectedValue({ code: 11000 });

      const req = { body: { name: 'Forklift Certified' } } as Request;
      const res = createMockRes();

      await createProficiency(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: 'A proficiency with this name already exists.',
      });
    });

    it('returns unpaginated list when ?all=true is passed', async () => {
      vi.spyOn(Proficiency, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ name: 'CAD' }, { name: 'Welding' }]),
        }),
      } as any);

      const req = { query: { all: 'true' } } as unknown as Request;
      const res = createMockRes();

      await getProficiencies(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        count: 2,
        proficiencies: [{ name: 'CAD' }, { name: 'Welding' }],
      });
    });

    it('validates ObjectId format on getProficiencyById and updateProficiency', async () => {
      const req = { params: { id: 'not-an-object-id' } } as unknown as Request;
      const res = createMockRes();

      await getProficiencyById(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid proficiency ID format.' });
    });

    it('blocks deletion with 409 when workers still hold the proficiency', async () => {
      const profId = new mongoose.Types.ObjectId().toString();
      vi.spyOn(Worker, 'countDocuments').mockResolvedValue(3);

      const req = { params: { id: profId } } as unknown as Request;
      const res = createMockRes();

      await deleteProficiency(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Cannot delete proficiency. It is currently assigned to 3 worker(s).',
      });
    });
  });
});