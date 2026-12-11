/**
 * @fileoverview Unit tests for the SwapDialog component, ensuring correct rendering, interaction, and API calls.
 * @module tests/unit/swapDialog.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'react-toastify';

import SwapDialog from '../../src/pages/MyShifts/SwapDialog';
import * as requestService from '../../src/services/requestService';
import * as tradeEligibility from '../../src/pages/MyShifts/tradeEligibility';

const MY_ASSIGNMENT = {
  shiftId: 's1',
  shiftName: 'Morning Shift',
  requirementId: 'r1',
  assignmentId: 'a1',
  workstationName: 'Assembly Line 1',
  startsAt: '2026-12-15T08:00:00.000Z',
  endsAt: '2026-12-15T16:00:00.000Z',
};

const PEER_ASSIGNMENT = {
  shiftId: 's2',
  shiftName: 'Evening Shift',
  requirementId: 'r2',
  assignmentId: 'a2',
  workstationName: 'Packaging',
  startsAt: '2026-12-16T14:00:00.000Z',
  endsAt: '2026-12-16T22:00:00.000Z',
};

describe('SwapDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads eligible peers, filters tradable shifts, and submits a trade offer', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaved = vi.fn();
    const toastSuccess = vi.spyOn(toast, 'success').mockImplementation(() => '');

    vi.spyOn(requestService, 'getEligiblePeers').mockResolvedValueOnce([
      { _id: 'w2', name: 'Alex Rivera', userID: 'WRK-002' },
      { _id: 'w3', name: 'Sam Taylor', userID: 'WRK-003' },
    ]);

    vi.spyOn(requestService, 'getMyUpcomingShifts')
      .mockResolvedValueOnce({ assignments: [PEER_ASSIGNMENT] })
      .mockResolvedValueOnce({ assignments: [] });

    vi.spyOn(tradeEligibility, 'getTradableShifts')
      .mockReturnValueOnce([PEER_ASSIGNMENT])
      .mockReturnValueOnce([]);

    const submitSpy = vi.spyOn(requestService, 'submitSwapRequest').mockResolvedValueOnce({
      _id: 'swap-101',
    });

    render(
      <SwapDialog
        assignment={MY_ASSIGNMENT}
        myAssignments={[MY_ASSIGNMENT]}
        onClose={onClose}
        onSaved={onSaved}
      />
    );

    // Send button starts disabled until both coworker and target shift are chosen
    const sendBtn = await screen.findByRole('button', { name: /send trade offer/i });
    expect(sendBtn).toBeDisabled();

    // Open "Trade with" select — only Alex Rivera appears (Sam has 0 tradable shifts)
    await user.click(screen.getByLabelText(/trade with/i));
    expect(screen.queryByRole('option', { name: /sam taylor/i })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /alex rivera \(wrk-002\)/i }));

    // Pick Alex's shift radio button
    await user.click(await screen.findByRole('radio', { name: /evening shift/i }));

    // Enter reason and submit
    await user.type(screen.getByLabelText(/reason/i), '  Class conflict on Tuesday  ');
    expect(sendBtn).toBeEnabled();
    await user.click(sendBtn);

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith({
        targetWorkerId: 'w2',
        requesterAssignment: {
          shiftId: 's1',
          requirementId: 'r1',
          assignmentId: 'a1',
        },
        targetAssignment: {
          shiftId: 's2',
          requirementId: 'r2',
          assignmentId: 'a2',
        },
        reason: 'Class conflict on Tuesday',
      });
      expect(toastSuccess).toHaveBeenCalledWith('Trade offer sent. Waiting for coworker.');
      expect(onSaved).toHaveBeenCalledOnce();
    });
  });

  it('shows empty message when no coworkers have tradable shifts', async () => {
    vi.spyOn(requestService, 'getEligiblePeers').mockResolvedValueOnce([
      { _id: 'w2', name: 'Alex Rivera', userID: 'WRK-002' },
    ]);
    vi.spyOn(requestService, 'getMyUpcomingShifts').mockResolvedValueOnce({ assignments: [] });
    vi.spyOn(tradeEligibility, 'getTradableShifts').mockReturnValueOnce([]);

    render(
      <SwapDialog
        assignment={MY_ASSIGNMENT}
        myAssignments={[MY_ASSIGNMENT]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/none of your coworkers have shifts you can trade for right now/i)
    ).toBeInTheDocument();
  });

  it('shows error toast when submitting trade offer fails', async () => {
    const user = userEvent.setup();
    const toastErr = vi.spyOn(toast, 'error').mockImplementation(() => '');

    vi.spyOn(requestService, 'getEligiblePeers').mockResolvedValueOnce([
      { _id: 'w2', name: 'Alex Rivera', userID: 'WRK-002' },
    ]);
    vi.spyOn(requestService, 'getMyUpcomingShifts').mockResolvedValueOnce({
      assignments: [PEER_ASSIGNMENT],
    });
    vi.spyOn(tradeEligibility, 'getTradableShifts').mockReturnValueOnce([PEER_ASSIGNMENT]);
    vi.spyOn(requestService, 'submitSwapRequest').mockRejectedValueOnce({
      response: { data: { message: 'Shift overlap detected' } },
    });

    render(
      <SwapDialog
        assignment={MY_ASSIGNMENT}
        myAssignments={[MY_ASSIGNMENT]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    await user.click(await screen.findByLabelText(/trade with/i));
    await user.click(await screen.findByRole('option', { name: /alex rivera/i }));
    await user.click(await screen.findByRole('radio', { name: /evening shift/i }));
    await user.click(screen.getByRole('button', { name: /send trade offer/i }));

    await waitFor(() => {
      expect(toastErr).toHaveBeenCalledWith('Shift overlap detected');
    });
  });
});