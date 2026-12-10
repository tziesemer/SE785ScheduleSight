/**
 * @fileoverview Unit tests for the scheduling pages, ensuring correct rendering, navigation, and interaction.
 * @module tests/unit/schedulingPages.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'react-toastify';

import * as shiftService from '../../src/services/shiftService';
import * as workstationService from '../../src/services/workstationService';
import * as workerService from '../../src/services/workerService';

import Schedules from '../../src/pages/Schedules/Schedules';
import DailySchedule from '../../src/pages/DailySchedule/DailySchedule';
import WeeklyShiftBoard from '../../src/pages/WeeklyShiftBoard/WeeklyShiftBoard';
import ShiftDetails from '../../src/pages/ShiftDetails/ShiftDetails';

vi.mock('../../src/components/Layout/Layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

const MOCK_SHIFT = {
  _id: 's1',
  name: 'Morning Shift',
  status: 'draft',
  startsAt: '2026-12-10T13:00:00.000Z', // 08:00 AM EST
  endsAt: '2026-12-10T21:00:00.000Z',   // 04:00 PM EST
  workstationAssignments: [
    {
      _id: 'req1',
      workstationId: { _id: 'ws1', name: 'Assembly Line 1' },
      requiredWorkers: 2,
      startsAt: '2026-12-10T13:00:00.000Z',
      endsAt: '2026-12-10T21:00:00.000Z',
      assignments: [
        {
          _id: 'a1',
          workerId: { _id: 'w1', name: 'Jordan Smith' },
          startsAt: '2026-12-10T13:00:00.000Z',
          endsAt: '2026-12-10T21:00:00.000Z',
          notes: 'Lead',
        },
      ],
    },
  ],
};

describe('Schedules list & Create Shift modal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists shifts, navigates to ShiftDetails, and creates a new shift via ShiftTimeFields', async () => {
    const user = userEvent.setup();
    vi.spyOn(shiftService, 'getShifts').mockResolvedValue([MOCK_SHIFT]);
    const createSpy = vi.spyOn(shiftService, 'createShift').mockResolvedValue({ _id: 's2' });

    render(
      <MemoryRouter initialEntries={['/schedules']}>
        <Routes>
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/shift/:id" element={<div>Shift Detail Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Morning Shift')).toBeInTheDocument();
    expect(screen.getByText('Assembly Line 1')).toBeInTheDocument();

    // Open Create Shift modal
    await user.click(screen.getByRole('button', { name: /\+ create shift/i }));
    await user.type(screen.getByLabelText(/shift name/i), 'Evening Shift');

    const dateInput = document.getElementById('shift-start-date');
    fireEvent.change(dateInput, { target: { value: '2026-12-15' } });

    await user.selectOptions(screen.getByLabelText(/start hour/i), '2');
    await user.selectOptions(screen.getByLabelText(/start minute/i), '30');
    await user.click(screen.getByRole('button', { name: 'PM' }));
    await user.selectOptions(document.getElementById('shift-duration-hours'), '8');
    await user.selectOptions(screen.getByLabelText(/duration minutes/i), '0');

    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Evening Shift',
          timezone: 'America/New_York',
        })
      );
    });

    // Navigate to shift details
    await user.click(screen.getByRole('button', { name: 'Morning Shift' }));
    expect(await screen.findByText('Shift Detail Route')).toBeInTheDocument();
  });
});

describe('DailySchedule & WeeklyShiftBoard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders understaffed warnings in DailySchedule and supports Previous/Next week in WeeklyShiftBoard', async () => {
    const user = userEvent.setup();
    const todayIso = new Date().toISOString();

    vi.spyOn(shiftService, 'getShifts').mockResolvedValue([
      {
        ...MOCK_SHIFT,
        startsAt: todayIso,
        endsAt: todayIso,
      },
    ]);

    const { unmount } = render(
      <MemoryRouter>
        <DailySchedule />
      </MemoryRouter>
    );

    expect(await screen.findByText('Daily Workstation Schedule')).toBeInTheDocument();
    expect(await screen.findByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Missing 1 worker(s)')).toBeInTheDocument();

    unmount();

    render(
      <MemoryRouter initialEntries={['/weekly-board']}>
        <Routes>
          <Route path="/weekly-board" element={<WeeklyShiftBoard />} />
          <Route path="/shift/:id" element={<div>Board Shift Target</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Weekly Shift Board')).toBeInTheDocument();
    expect(screen.getByText('1/2 Filled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next/i }));
    await user.click(screen.getByRole('button', { name: /previous/i }));
  });
});

describe('ShiftDetails management workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('supports adding workstation requirements, assigning/removing workers, editing, publishing, and completing a shift', async () => {
    const user = userEvent.setup();
    const toastErr = vi.spyOn(toast, 'error').mockImplementation(() => '');

    const getShiftSpy = vi.spyOn(shiftService, 'getShiftById').mockResolvedValue(MOCK_SHIFT);
    vi.spyOn(workstationService, 'getWorkstations').mockResolvedValue([
      { _id: 'ws1', name: 'Assembly Line 1' },
      { _id: 'ws2', name: 'Packaging' },
    ]);
    vi.spyOn(workerService, 'getWorkers').mockResolvedValue([
      { _id: 'w1', name: 'Jordan Smith' },
      { _id: 'w2', name: 'Alex Rivera' },
    ]);

    const addWsSpy = vi.spyOn(shiftService, 'addWorkstationRequirement').mockResolvedValue({});
    const assignSpy = vi.spyOn(shiftService, 'assignWorker').mockResolvedValue({});
    const removeSpy = vi.spyOn(shiftService, 'removeAssignment').mockResolvedValue({});
    const updateSpy = vi.spyOn(shiftService, 'updateShift').mockResolvedValue({});
    const publishSpy = vi.spyOn(shiftService, 'publishShift').mockResolvedValue({});
    const completeSpy = vi.spyOn(shiftService, 'completeShift').mockResolvedValue({});

    render(
      <MemoryRouter initialEntries={['/shift/s1']}>
        <Routes>
          <Route path="/shift/:id" element={<ShiftDetails />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Morning Shift')).toBeInTheDocument();
    expect(screen.getByText('1/2 Filled')).toBeInTheDocument();

    // 1. Add Workstation modal (boundary check + valid save)
    await user.click(screen.getByRole('button', { name: /\+ add workstation/i }));
    const selects = document.querySelectorAll('.modal-content select');
    await user.selectOptions(selects[0], 'ws2');

    // Out-of-bounds duration (24h exceeds 8h shift) triggers boundary toast
    await user.selectOptions(document.getElementById('shift-duration-hours'), '24');
    await user.click(screen.getByRole('button', { name: /^save$/i }));
    expect(toastErr).toHaveBeenCalledWith(expect.stringContaining('Workstation hours must fall within the shift'));
    expect(addWsSpy).not.toHaveBeenCalled();

    // Valid duration saves requirement
    await user.selectOptions(document.getElementById('shift-duration-hours'), '4');
    await user.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(addWsSpy).toHaveBeenCalledWith(
        's1',
        expect.objectContaining({ workstationId: 'ws2', requiredWorkers: 1 })
      );
    });

    // 2. Assign Worker modal
    await user.click(screen.getByRole('button', { name: /\+ assign worker/i }));
    const assignSelect = document.querySelector('.modal-content select');
    await user.selectOptions(assignSelect, 'w2');
    await user.click(screen.getByRole('button', { name: /^assign worker$/i }));
    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith(
        's1',
        'req1',
        expect.objectContaining({ workerId: 'w2', breakMinutes: 30 })
      );
    });

    // 3. Remove assigned worker
    const trashIcon = document.querySelector('.remove-worker-icon');
    await user.click(trashIcon);
    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith('s1', 'req1', 'a1');
    });

    // 4. Edit Shift modal
    await user.click(screen.getByRole('button', { name: /edit shift/i }));
    const nameInput = document.getElementById('shift-name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Morning Shift Revised');
    await user.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        's1',
        expect.objectContaining({ name: 'Morning Shift Revised' })
      );
    });

    // 5. Publish Shift (draft -> published)
    await user.click(screen.getByRole('button', { name: /publish shift/i }));
    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith('s1');
    });

    // 6. Complete Shift when status becomes published
    getShiftSpy.mockResolvedValue({ ...MOCK_SHIFT, status: 'published' });
    await user.click(screen.getByRole('button', { name: /edit shift/i }));
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    const completeBtn = await screen.findByRole('button', { name: /complete shift/i });
    await user.click(completeBtn);
    await waitFor(() => {
      expect(completeSpy).toHaveBeenCalledWith('s1');
    });
  });
});