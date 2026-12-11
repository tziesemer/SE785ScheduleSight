/**
 * @fileoverview Unit tests for the workflow of various pages, ensuring correct rendering, navigation, and interaction.
 * @module tests/unit/pagesWorkflow.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'react-toastify';

import api from '../../src/services/api';
import useAuthStore from '../../src/store/authStore';
import * as requestService from '../../src/services/requestService';
import * as workstationService from '../../src/services/workstationService';
import * as requestDetails from '../../src/utils/requestDetails';

import ChangePassword from '../../src/pages/ChangePassword/ChangePassword';
import MyShifts from '../../src/pages/MyShifts/MyShifts';
import Requests from '../../src/pages/Requests/Requests';
import Workstations from '../../src/pages/Workstations/Workstations';

vi.mock('../../src/components/Layout/Layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

describe('ChangePassword page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('redirects to login when tempToken is absent', async () => {
    render(
      <MemoryRouter initialEntries={['/change-password']}>
        <Routes>
          <Route path="/" element={<div>Login Page</div>} />
          <Route path="/change-password" element={<ChangePassword />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it('validates matching passwords and submits new password', async () => {
    const user = userEvent.setup();
    localStorage.setItem('tempToken', 'temp-jwt-1');
    const toastErr = vi.spyOn(toast, 'error').mockImplementation(() => '');
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { token: 'new-jwt' } });

    render(
      <MemoryRouter initialEntries={['/change-password']}>
        <Routes>
          <Route path="/" element={<div>Login Page</div>} />
          <Route path="/change-password" element={<ChangePassword />} />
        </Routes>
      </MemoryRouter>
    );

    const inputs = document.querySelectorAll('input[type="password"]');
    await user.type(inputs[0], 'NewPass123!');
    await user.type(inputs[1], 'Mismatch!');
    await user.click(screen.getByRole('button', { name: /change password/i }));

    expect(toastErr).toHaveBeenCalledWith('Passwords do not match.');
    expect(postSpy).not.toHaveBeenCalled();

    await user.clear(inputs[1]);
    await user.type(inputs[1], 'NewPass123!');
    await user.click(screen.getByRole('button', { name: /change password/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/api/auth/change-password', {
        tempToken: 'temp-jwt-1',
        newPassword: 'NewPass123!',
      });
      expect(localStorage.getItem('tempToken')).toBeNull();
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
  });
});

describe('MyShifts & IncomingTradeOffers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().login(
      {
        username: 'jordan',
        accountType: 'Worker',
        profile: { _id: 'w1', name: 'Jordan Smith' },
      },
      'jwt-worker'
    );
  });

  it('renders scheduled hours, upcoming shifts, and incoming peer trade offers', async () => {
    const user = userEvent.setup();

    vi.spyOn(requestService, 'getMyUpcomingShifts').mockResolvedValue({
      totalScheduledHours: 8,
      assignments: [
        {
          assignmentId: 'a1',
          shiftId: 's1',
          requirementId: 'r1',
          workstationName: 'Assembly Line 1',
          shiftName: 'Morning Shift',
          startsAt: '2026-12-15T08:00:00.000Z',
          endsAt: '2026-12-15T16:00:00.000Z',
          scheduledMinutes: 480,
        },
      ],
    });

    vi.spyOn(requestService, 'getMyRequests').mockResolvedValue([
      {
        _id: 'swap-1',
        requestType: 'swap',
        status: 'peer_pending',
        requesterWorkerId: { _id: 'w2', name: 'Alex Rivera' },
        targetWorkerId: 'w1',
        shiftId: 's2',
        targetShiftId: 's1',
        reason: 'Doctor visit',
        affectedAssignmentIds: [
          {
            requirementId: 'r2',
            assignmentId: 'a2',
            targetRequirementId: 'r1',
            targetAssignmentId: 'a1',
          },
        ],
      },
    ]);

    vi.spyOn(requestDetails, 'loadShiftsForRequests').mockResolvedValue({
      s1: {
        _id: 's1',
        name: 'Morning Shift',
        startsAt: '2026-12-15T08:00:00.000Z',
        endsAt: '2026-12-15T16:00:00.000Z',
        workstationAssignments: [],
      },
      s2: {
        _id: 's2',
        name: 'Evening Shift',
        startsAt: '2026-12-16T14:00:00.000Z',
        endsAt: '2026-12-16T22:00:00.000Z',
        workstationAssignments: [],
      },
    });

    const respondSpy = vi.spyOn(requestService, 'respondToSwap').mockResolvedValue({ status: 'pending' });

    render(
      <MemoryRouter>
        <MyShifts />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Hi Jordan, here are your upcoming shifts/i)).toBeInTheDocument();
    expect(await screen.findByText('Assembly Line 1')).toBeInTheDocument();
    expect(screen.getByText(/Trade offers for you \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText('Trade offer received')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /accept trade/i }));

    await waitFor(() => {
      expect(respondSpy).toHaveBeenCalledWith('swap-1', 'accept');
    });
  });
});

describe('Requests manager review queue', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists pending requests and supports approving and declining with a note', async () => {
    const user = userEvent.setup();

    vi.spyOn(requestService, 'getRequests').mockResolvedValue([
      {
        _id: 'req-10',
        requestType: 'time_off',
        status: 'pending',
        requesterWorkerId: { _id: 'w1', name: 'Jordan Smith' },
        shiftId: 's1',
        reason: 'Family event',
        createdAt: '2026-12-10T10:00:00.000Z',
        affectedAssignmentIds: [{ requirementId: 'r1', assignmentId: 'a1' }],
      },
    ]);

    vi.spyOn(requestDetails, 'loadShiftsForRequests').mockResolvedValue({
      s1: {
        _id: 's1',
        name: 'Day Shift',
        startsAt: '2026-12-14T08:00:00.000Z',
        endsAt: '2026-12-14T16:00:00.000Z',
        workstationAssignments: [
          {
            _id: 'r1',
            workstationId: { name: 'Dock' },
            assignments: [{ _id: 'a1' }],
          },
        ],
      },
    });

    const reviewSpy = vi.spyOn(requestService, 'reviewRequest').mockResolvedValue({ status: 'approved' });

    render(
      <MemoryRouter>
        <Requests />
      </MemoryRouter>
    );

    expect(await screen.findByText('Jordan Smith')).toBeInTheDocument();
    expect(screen.getByText('Family event')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^approve$/i }));
    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith('req-10', 'approve', undefined);
    });

    await user.click(screen.getByRole('button', { name: /^decline$/i }));
    await user.type(screen.getByLabelText(/reason/i), 'Understaffed');
    await user.click(screen.getByRole('button', { name: /decline request/i }));

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith('req-10', 'reject', 'Understaffed');
    });
  });
});

describe('Workstations catalog page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads sorted workstations and creates/updates a workstation via modal', async () => {
    const user = userEvent.setup();

    vi.spyOn(workstationService, 'getWorkstations').mockResolvedValue([
      { _id: 'ws2', name: 'Packaging', priorityOrder: 2, categoryTags: ['Standing'] },
      { _id: 'ws1', name: 'Assembly', priorityOrder: 1, categoryTags: ['Heavy Lifting'] },
    ]);
    const createSpy = vi.spyOn(workstationService, 'createWorkstation').mockResolvedValue({ _id: 'ws3' });
    const updateSpy = vi.spyOn(workstationService, 'updateWorkstation').mockResolvedValue({ _id: 'ws1' });

    render(
      <MemoryRouter>
        <Workstations />
      </MemoryRouter>
    );

    expect(await screen.findByText('Assembly')).toBeInTheDocument();
    expect(screen.getByText('Heavy Lifting')).toBeInTheDocument();

    // Create new workstation
    await user.click(screen.getByRole('button', { name: /\+ add workstation/i }));
    const textInputs = document.querySelectorAll('.modal-content input');
    await user.type(textInputs[0], 'Quality Control');
    await user.type(textInputs[1], 'Seated, Inspection');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: 'Quality Control',
        priorityOrder: 3,
        categoryTags: ['Seated', 'Inspection'],
      });
    });

    // Edit first workstation
    const editButtons = document.querySelectorAll('.icon-btn');
    await user.click(editButtons[0]);
    const editInputs = document.querySelectorAll('.modal-content input');
    await user.clear(editInputs[0]);
    await user.type(editInputs[0], 'Assembly North');
    await user.click(screen.getByRole('button', { name: /^update$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('ws1', {
        name: 'Assembly North',
        priorityOrder: 1,
        categoryTags: ['Heavy Lifting'],
      });
    });
  });
});