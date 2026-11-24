/**
 * @fileoverview Unit tests for shift validation logic, ensuring correct behavior for shift scheduling and worker assignment.
 * @module tests/shiftValidation.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import {
  isValidDateRange,
  rangesOverlap,
  getAssignmentMinutes,
  workerMeetsWorkstationRequirements,
  exceedsWorkstationCapacity,
  workerHasConflictInOtherShift,
  validateWorkerForWorkstation,
  validateWorkstation,
} from '../../src/utils/shiftValidation';
import { Shift } from '../../src/models/shift';
import Workstation from '../../src/models/Workstation';
import { Worker } from '../../src/models/Profiles';

describe('isValidDateRange', () => {
  it('accepts a range where the start is before the end', () => {
    expect(
      isValidDateRange('2026-01-01T09:00:00Z', '2026-01-01T10:00:00Z')
    ).toBe(true);
  });

  it('rejects a range where the start is not before the end', () => {
    expect(
      isValidDateRange('2026-01-01T10:00:00Z', '2026-01-01T09:00:00Z')
    ).toBe(false);
  });
});

describe('rangesOverlap', () => {
  it('detects partial overlap', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T11:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T12:00:00Z'
      )
    ).toBe(true);
  });

  it('treats adjacent ranges as non-overlapping', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T11:00:00Z'
      )
    ).toBe(false);
  });

  it('detects a range contained inside another', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T12:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T11:00:00Z'
      )
    ).toBe(true);
  });
});

describe('getAssignmentMinutes', () => {
  it('calculates total minutes minus break minutes', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T09:00:00Z'),
      endsAt: new Date('2026-01-01T12:00:00Z'),
      breakMinutes: 30,
    };
    expect(getAssignmentMinutes(assignment)).toBe(150);
  });

  it('returns 0 if break minutes exceed total minutes', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T09:00:00Z'),
      endsAt: new Date('2026-01-01T10:00:00Z'),
      breakMinutes: 90,
    };
    expect(getAssignmentMinutes(assignment)).toBe(0);
  });

  it('returns 0 if startsAt is after endsAt', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T11:00:00Z'),
      endsAt: new Date('2026-01-01T10:00:00Z'),
      breakMinutes: 15,
    };
    expect(getAssignmentMinutes(assignment)).toBe(0);
  });
});

describe('workerMeetsWorkstationRequirements', () => {
  const forkliftId = new mongoose.Types.ObjectId();
  const hazmatId = new mongoose.Types.ObjectId();

  it('passes when worker holds all required proficiencies', () => {
    const worker = { proficiencies: [forkliftId, { _id: hazmatId, name: 'Hazmat' }] };
    const workstation = {
      requiredProficiencies: [{ proficiencyId: forkliftId, required: true }],
    };

    expect(workerMeetsWorkstationRequirements(worker, workstation)).toBe(true);
  });

  it('fails when worker lacks a required proficiency', () => {
    const worker = { proficiencies: [forkliftId] };
    const workstation = {
      requiredProficiencies: [{ proficiencyId: hazmatId, required: true }],
    };

    expect(workerMeetsWorkstationRequirements(worker, workstation)).toBe(false);
  });

  it('ignores optional proficiencies (required: false)', () => {
    const worker = { proficiencies: [] };
    const workstation = {
      requiredProficiencies: [{ proficiencyId: hazmatId, required: false }],
    };

    expect(workerMeetsWorkstationRequirements(worker, workstation)).toBe(true);
  });
});

describe('exceedsWorkstationCapacity', () => {
  const a1Id = new mongoose.Types.ObjectId();
  const a2Id = new mongoose.Types.ObjectId();

  it('allows staggered shifts that do not overlap above requiredWorkers', () => {
    const existing = [
      {
        _id: a1Id,
        status: 'scheduled',
        startsAt: new Date('2026-01-01T08:00:00Z'),
        endsAt: new Date('2026-01-01T12:00:00Z'),
      },
    ];
    const candidate = {
      startsAt: new Date('2026-01-01T12:00:00Z'),
      endsAt: new Date('2026-01-01T16:00:00Z'),
    };

    expect(
      exceedsWorkstationCapacity({
        assignments: existing,
        candidateAssignment: candidate,
        requiredWorkers: 1,
      })
    ).toBe(false);
  });

  it('returns true when concurrent assignments exceed requiredWorkers', () => {
    const existing = [
      {
        _id: a1Id,
        status: 'scheduled',
        startsAt: new Date('2026-01-01T08:00:00Z'),
        endsAt: new Date('2026-01-01T14:00:00Z'),
      },
      {
        _id: a2Id,
        status: 'confirmed',
        startsAt: new Date('2026-01-01T10:00:00Z'),
        endsAt: new Date('2026-01-01T16:00:00Z'),
      },
    ];
    const candidate = {
      startsAt: new Date('2026-01-01T11:00:00Z'),
      endsAt: new Date('2026-01-01T13:00:00Z'),
    };

    expect(
      exceedsWorkstationCapacity({
        assignments: existing,
        candidateAssignment: candidate,
        requiredWorkers: 2,
      })
    ).toBe(true);
  });

  it('excludes cancelled assignments and excludeAssignmentId when editing an existing slot', () => {
    const existing = [
      {
        _id: a1Id,
        status: 'cancelled',
        startsAt: new Date('2026-01-01T08:00:00Z'),
        endsAt: new Date('2026-01-01T16:00:00Z'),
      },
      {
        _id: a2Id,
        status: 'scheduled',
        startsAt: new Date('2026-01-01T08:00:00Z'),
        endsAt: new Date('2026-01-01T16:00:00Z'),
      },
    ];

    expect(
      exceedsWorkstationCapacity({
        assignments: existing,
        candidateAssignment: {
          startsAt: new Date('2026-01-01T09:00:00Z'),
          endsAt: new Date('2026-01-01T15:00:00Z'),
        },
        requiredWorkers: 1,
        excludeAssignmentId: a2Id,
      })
    ).toBe(false);
  });
});

describe('validateWorkstation, validateWorkerForWorkstation & workerHasConflictInOtherShift', () => {
  it('throws when workstation is inactive', async () => {
    const wsId = new mongoose.Types.ObjectId();
    vi.spyOn(Workstation, 'findById').mockResolvedValue({ _id: wsId, isActive: false } as any);

    await expect(validateWorkstation(wsId)).rejects.toThrow(
      'Workstation is inactive and cannot be scheduled.'
    );
  });

  it('throws when worker lacks required workstation proficiencies', async () => {
    const workerId = new mongoose.Types.ObjectId();
    const wsId = new mongoose.Types.ObjectId();
    const requiredProfId = new mongoose.Types.ObjectId();

    vi.spyOn(Worker as any, 'findById').mockResolvedValue({
      _id: workerId,
      isActive: true,
      proficiencies: [],
    } as any);
    vi.spyOn(Workstation, 'findById').mockResolvedValue({
      _id: wsId,
      isActive: true,
      requiredProficiencies: [{ proficiencyId: requiredProfId, required: true }],
    } as any);

    await expect(validateWorkerForWorkstation({ workerId, workstationId: wsId })).rejects.toThrow(
      'Worker does not meet the proficiency requirements for this workstation.'
    );
  });

  it('returns true when workerHasConflictInOtherShift finds an overlapping shift', async () => {
    vi.spyOn(Shift, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId() }),
    } as any);

    const hasConflict = await workerHasConflictInOtherShift({
      workerId: new mongoose.Types.ObjectId(),
      startsAt: '2026-11-25T08:00:00.000Z',
      endsAt: '2026-11-25T16:00:00.000Z',
    });

    expect(hasConflict).toBe(true);
  });
});