import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { getDashboardSummary } from '../../src/controllers/dashboardController';
import { aggregateWorkerStats } from '../../src/utils/aggregateWorkerStats';
import { Account } from '../../src/models/Account';
import { Worker } from '../../src/models/Profiles';
import { Workstation } from '../../src/models/Workstation';
import { Shift } from '../../src/models/shift';

const createMockRes = () => {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response;
};

describe('aggregateWorkerStats', () => {
  it('returns an empty object when given no shift logs', () => {
    expect(aggregateWorkerStats([])).toEqual({});
  });

  it('aggregates total hours and per-workstation counts and hours per worker', () => {
    const result = aggregateWorkerStats([
      { workerId: 'w1', workerName: 'Grace Hopper', workstation: 'Assembly', hours: 8 },
      { workerId: 'w1', workerName: 'Grace Hopper', workstation: 'Assembly', hours: 4 },
      { workerId: 'w1', workerName: 'Grace Hopper', workstation: 'Dock', hours: 6 },
      { workerId: 'w2', workerName: 'Alan Turing', workstation: 'Dock', hours: 5 },
    ]);

    expect(result).toEqual({
      w1: {
        workerName: 'Grace Hopper',
        hoursWorked: 18,
        workstationsWorked: {
          Assembly: { timesWorked: 2, hoursAtStation: 12 },
          Dock: { timesWorked: 1, hoursAtStation: 6 },
        },
      },
      w2: {
        workerName: 'Alan Turing',
        hoursWorked: 5,
        workstationsWorked: {
          Dock: { timesWorked: 1, hoursAtStation: 5 },
        },
      },
    });
  });
});

describe('dashboardController.getDashboardSummary', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 when start or end query dates are invalid', async () => {
    const res1 = createMockRes();
    await getDashboardSummary({ query: { start: 'invalid-date' } } as unknown as Request, res1);
    expect(res1.status).toHaveBeenCalledWith(400);
    expect(res1.json).toHaveBeenCalledWith({ message: 'Invalid start date.' });

    const res2 = createMockRes();
    await getDashboardSummary({ query: { end: 'not-a-date' } } as unknown as Request, res2);
    expect(res2.status).toHaveBeenCalledWith(400);
    expect(res2.json).toHaveBeenCalledWith({ message: 'Invalid end date.' });
  });

  it('computes KPIs and flags understaffed workstations while ignoring cancelled/no_show assignments', async () => {
    const activeWorkerId = new mongoose.Types.ObjectId();
    const shiftId = new mongoose.Types.ObjectId();
    const wsDockId = new mongoose.Types.ObjectId();
    const wsFullId = new mongoose.Types.ObjectId();

    vi.spyOn(Account, 'distinct').mockResolvedValue([activeWorkerId]);
    vi.spyOn(Worker, 'countDocuments').mockResolvedValue(12);
    vi.spyOn(Workstation, 'countDocuments').mockResolvedValue(4);

    const leanMock = vi.fn().mockResolvedValue([
      {
        _id: shiftId,
        name: 'Morning Shift',
        startsAt: new Date('2026-12-01T08:00:00.000Z'),
        endsAt: new Date('2026-12-01T16:00:00.000Z'),
        workstationAssignments: [
          {
            workstationId: { _id: wsDockId, name: 'Loading Dock' },
            requiredWorkers: 3,
            assignments: [
              { status: 'scheduled' },
              { status: 'confirmed' },
              { status: 'cancelled' },
              { status: 'no_show' },
            ],
          },
          {
            workstationId: { _id: wsFullId, name: 'Packing' },
            requiredWorkers: 1,
            assignments: [{ status: 'scheduled' }],
          },
        ],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        startsAt: new Date('2026-12-02T08:00:00.000Z'),
        endsAt: new Date('2026-12-02T16:00:00.000Z'),
        workstationAssignments: [
          {
            workstationId: null,
            assignments: [],
          },
        ],
      },
    ]);

    const sortMock = vi.fn().mockReturnValue({ lean: leanMock });
    const populateMock = vi.fn().mockReturnValue({ sort: sortMock });
    const findSpy = vi.spyOn(Shift, 'find').mockReturnValue({ populate: populateMock } as any);

    const req = { query: {} } as unknown as Request;
    const res = createMockRes();

    await getDashboardSummary(req, res);

    expect(findSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        status: { $nin: ['cancelled', 'completed'] },
        endsAt: { $gt: expect.any(Date) },
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      workerCount: 12,
      shiftCount: 2,
      workstationCount: 4,
      understaffedCount: 2,
      staffingAlerts: [
        {
          shiftId: shiftId.toString(),
          shiftName: 'Morning Shift',
          startsAt: new Date('2026-12-01T08:00:00.000Z'),
          endsAt: new Date('2026-12-01T16:00:00.000Z'),
          workstationId: wsDockId.toString(),
          workstationName: 'Loading Dock',
          requiredWorkers: 3,
          assignedWorkers: 2,
          missingWorkers: 1,
        },
        expect.objectContaining({
          shiftName: 'Unnamed Shift',
          workstationId: '',
          workstationName: 'Unassigned Station',
          requiredWorkers: 1,
          assignedWorkers: 0,
          missingWorkers: 1,
        }),
      ],
    });
  });

  it('applies explicit ?start and ?end range filter and handles DB errors with 500', async () => {
    const findSpy = vi.spyOn(Shift, 'find').mockImplementation(() => {
      throw new Error('DB failure');
    });
    vi.spyOn(Account, 'distinct').mockResolvedValue([]);
    vi.spyOn(Workstation, 'countDocuments').mockResolvedValue(0);

    const req = {
      query: {
        start: '2026-12-01T00:00:00.000Z',
        end: '2026-12-07T23:59:59.999Z',
      },
    } as unknown as Request;
    const res = createMockRes();

    await getDashboardSummary(req, res);

    expect(findSpy).toHaveBeenCalledWith({
      status: { $nin: ['cancelled', 'completed'] },
      startsAt: { $lt: new Date('2026-12-07T23:59:59.999Z') },
      endsAt: { $gt: new Date('2026-12-01T00:00:00.000Z') },
    });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ message: 'Failed to retrieve dashboard summary.' });
  });
});