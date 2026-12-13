/**
 * @fileoverview Unit tests for trade and request helper functions, ensuring correct behavior of shift eligibility and request descriptions.
 * @module tests/unit/tradeAndRequestHelpers.test.js
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi } from 'vitest';
import { shiftsOverlap, getTradableShifts } from '../../src/pages/MyShifts/tradeEligibility';
import { describeSlot, describeRequest, loadShiftsForRequests } from '../../src/utils/requestDetails';
import * as shiftService from '../../src/services/shiftService';

describe('tradeEligibility', () => {
  const givingUp = {
    assignmentId: 'a1',
    shiftId: 's1',
    workstationId: 'ws1',
    startsAt: '2026-12-10T08:00:00.000Z',
    endsAt: '2026-12-10T16:00:00.000Z',
  };

  const myAssignments = [
    givingUp,
    {
      assignmentId: 'a2',
      shiftId: 's2',
      workstationId: 'ws2',
      startsAt: '2026-12-11T08:00:00.000Z',
      endsAt: '2026-12-11T16:00:00.000Z',
    },
  ];

  it('filters out draft shifts, conflicting shifts, and identical shift+workstation slots', () => {
    const peerAssignments = [
      // Valid trade on Dec 12
      { assignmentId: 'p1', shiftId: 's3', workstationId: 'ws1', shiftStatus: 'published', startsAt: '2026-12-12T08:00:00.000Z', endsAt: '2026-12-12T16:00:00.000Z' },
      // Draft shift -> excluded
      { assignmentId: 'p2', shiftId: 's4', workstationId: 'ws1', shiftStatus: 'draft', startsAt: '2026-12-13T08:00:00.000Z', endsAt: '2026-12-13T16:00:00.000Z' },
      // Overlaps worker's Dec 11 shift -> excluded
      { assignmentId: 'p3', shiftId: 's2', workstationId: 'ws3', shiftStatus: 'published', startsAt: '2026-12-11T12:00:00.000Z', endsAt: '2026-12-11T18:00:00.000Z' },
      // Same shift + same workstation as givingUp -> excluded
      { assignmentId: 'p4', shiftId: 's1', workstationId: 'ws1', shiftStatus: 'published', startsAt: '2026-12-10T08:00:00.000Z', endsAt: '2026-12-10T16:00:00.000Z' },
      // Same shift but DIFFERENT workstation (after givingUp ends) -> allowed
      { assignmentId: 'p5', shiftId: 's1', workstationId: 'ws9', shiftStatus: 'published', startsAt: '2026-12-10T16:00:00.000Z', endsAt: '2026-12-10T20:00:00.000Z' },
    ];

    const tradable = getTradableShifts(peerAssignments, myAssignments, givingUp);
    expect(tradable.map((t) => t.assignmentId)).toEqual(['p1', 'p5']);
  });

  it('detects overlapping vs adjacent intervals accurately', () => {
    expect(
      shiftsOverlap(
        { startsAt: '2026-12-10T08:00:00Z', endsAt: '2026-12-10T12:00:00Z' },
        { startsAt: '2026-12-10T12:00:00Z', endsAt: '2026-12-10T16:00:00Z' }
      )
    ).toBe(false);

    expect(
      shiftsOverlap(
        { startsAt: '2026-12-10T08:00:00Z', endsAt: '2026-12-10T13:00:00Z' },
        { startsAt: '2026-12-10T12:00:00Z', endsAt: '2026-12-10T16:00:00Z' }
      )
    ).toBe(true);
  });
});

describe('requestDetails helpers', () => {
  const mockShift = {
    _id: 'shift1',
    name: 'Morning Shift',
    startsAt: '2026-12-10T08:00:00.000Z',
    endsAt: '2026-12-10T16:00:00.000Z',
    workstationAssignments: [
      {
        _id: 'req1',
        workstationId: { name: 'Assembly Line 1' },
        startsAt: '2026-12-10T08:00:00.000Z',
        endsAt: '2026-12-10T16:00:00.000Z',
        assignments: [
          {
            _id: 'assign1',
            startsAt: '2026-12-10T09:00:00.000Z',
            endsAt: '2026-12-10T15:00:00.000Z',
          },
        ],
      },
    ],
  };

  it('resolves slot details from shift subdocuments', () => {
    expect(describeSlot(mockShift, 'req1', 'assign1')).toEqual({
      shiftName: 'Morning Shift',
      workstationName: 'Assembly Line 1',
      startsAt: '2026-12-10T09:00:00.000Z',
      endsAt: '2026-12-10T15:00:00.000Z',
    });
  });

  it('deduplicates shift fetches and handles missing shifts gracefully', async () => {
    const spy = vi.spyOn(shiftService, 'getShiftById')
      .mockResolvedValueOnce(mockShift)
      .mockRejectedValueOnce(new Error('404'));

    const map = await loadShiftsForRequests([
      { shiftId: 'shift1', targetShiftId: 'missingShift' },
      { shiftId: 'shift1' },
    ]);

    expect(spy).toHaveBeenCalledTimes(2);
    expect(map.shift1).toEqual(mockShift);
    expect(map.missingShift).toBeNull();
  });

  it('describes both sides of a swap request', () => {
    const result = describeRequest(
      {
        requestType: 'swap',
        shiftId: 'shift1',
        targetShiftId: 'shift1',
        affectedAssignmentIds: [{ requirementId: 'req1', assignmentId: 'assign1', targetRequirementId: 'req1', targetAssignmentId: 'assign1' }],
      },
      { shift1: mockShift }
    );
    expect(result.requesterSlot.workstationName).toBe('Assembly Line 1');
    expect(result.targetSlot.workstationName).toBe('Assembly Line 1');
  });
});