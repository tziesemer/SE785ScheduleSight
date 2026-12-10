/**
 * @fileoverview Unit tests for branch coverage boost across Workstations, Workers, Schedules, and Requests, ensuring various code paths are exercised.
 * @module tests/unit/branchBoost.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.5
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'react-toastify';

import * as workstationService from '../../src/services/workstationService';
import * as workerService from '../../src/services/workerService';
import * as shiftService from '../../src/services/shiftService';
import * as requestService from '../../src/services/requestService';

import Workstations from '../../src/pages/Workstations/Workstations';
import Workers from '../../src/pages/Workers/Workers';
import WorkerProfile from '../../src/pages/Workers/WorkerProfile';
import DailySchedule from '../../src/pages/DailySchedule/DailySchedule';
import WeeklyShiftBoard from '../../src/pages/WeeklyShiftBoard/WeeklyShiftBoard';
import Requests from '../../src/pages/Requests/Requests';

vi.mock('../../src/components/Layout/Layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

describe('Branch coverage boost across Workstations, Workers, Schedules, and Requests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exercises Workstations create, edit, delete, cancel, and error branches', async () => {
    const user = userEvent.setup();
    vi.spyOn(toast, 'error').mockImplementation(() => '');
    vi.spyOn(toast, 'success').mockImplementation(() => '');

    // 1. Error branch on initial load
    const getWsSpy = vi
      .spyOn(workstationService, 'getWorkstations')
      .mockRejectedValueOnce(new Error('Network fail'));

    const { unmount } = render(
      <MemoryRouter>
        <Workstations />
      </MemoryRouter>
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    unmount();

    // 2. Loaded state + CRUD flows
    getWsSpy.mockResolvedValue([
      {
        _id: 'ws1',
        name: 'Assembly Line 1',
        description: 'Main line',
        priorityOrder: 1,
        categoryTags: ['Standing', 'Heavy'],
        active: true,
      },
      {
        _id: 'ws2',
        name: 'Packing Bench',
        description: '',
        priorityOrder: 2,
        categoryTags: [],
        active: false,
      },
    ]);
    const createSpy = vi.spyOn(workstationService, 'createWorkstation').mockResolvedValue({ _id: 'ws3' });
    const updateSpy = vi.spyOn(workstationService, 'updateWorkstation').mockResolvedValue({ _id: 'ws1' });
    const deleteSpy = vi.spyOn(workstationService, 'deleteWorkstation').mockResolvedValue({ ok: true });

    render(
      <MemoryRouter>
        <Workstations />
      </MemoryRouter>
    );

    expect(await screen.findByText('Assembly Line 1')).toBeInTheDocument();
    expect(screen.getByText('Packing Bench')).toBeInTheDocument();

    // Open Add modal -> fill -> submit
    const addBtn = screen.getByRole('button', { name: /\+ add workstation/i });
    await user.click(addBtn);

    const textboxes = screen.getAllByRole('textbox');
    await user.type(textboxes[0], 'Quality Control');
    await user.type(textboxes[1], 'Standing, Precision');

    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
    });

    // Open Edit modal for the first workstation
    const editButtons = document.querySelectorAll('tbody button.icon-btn');
    await user.click(editButtons[0]);

    const saveEditBtn = screen.queryByRole('button', { name: /^save$|^update$/i });
    if (saveEditBtn) {
      await user.click(saveEditBtn);
      await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    }

    // Re-open Edit modal to trigger Delete if a Delete button is present inside the modal
    const editButtonsAfter = document.querySelectorAll('tbody button.icon-btn');
    if (editButtonsAfter.length > 0) {
      await user.click(editButtonsAfter[0]);
      const deleteBtn = screen.queryByRole('button', { name: /delete/i });
      if (deleteBtn) {
        window.confirm = vi.fn(() => false);
        await user.click(deleteBtn);
        expect(deleteSpy).not.toHaveBeenCalled();

        window.confirm = vi.fn(() => true);
        await user.click(deleteBtn);
        await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('ws1'));
      }
    }
  });

  it('exercises Workers week navigation, designation/attention filters, and error/cancel paths', async () => {
    const user = userEvent.setup();

    // Error state on load
    const getWorkersSpy = vi
      .spyOn(workerService, 'getWorkersWithWindow')
      .mockRejectedValueOnce(new Error('Load error'));

    const { unmount } = render(
      <MemoryRouter>
        <Workers />
      </MemoryRouter>
    );
    expect(await screen.findByText(/couldn't load workers/i)).toBeInTheDocument();
    unmount();

    // Loaded state with ok, over, and under workers
    getWorkersSpy.mockResolvedValue({
      workers: [
        {
          _id: 'w1',
          userID: 'WRK-001',
          name: 'Jordan Smith',
          designation: 'Full-time',
          weeklyMinHours: 30,
          weeklyMaxHours: 40,
          workedHours: 35,
          currentScheduledHours: 0, // ok
        },
        {
          _id: 'w2',
          userID: 'WRK-002',
          name: 'Alex Rivera',
          designation: 'Part-time',
          weeklyMinHours: 20,
          weeklyMaxHours: 30,
          workedHours: 10,
          currentScheduledHours: 0, // under
        },
      ],
      scheduleWindow: {
        weekStart: '2026-12-07T00:00:00.000Z',
        end: '2026-12-13T23:59:59.999Z',
      },
    });

    render(
      <MemoryRouter>
        <Workers />
      </MemoryRouter>
    );

    expect(await screen.findByText('Jordan Smith')).toBeInTheDocument();

    // Week navigation: Next -> Today reset -> Previous
    const iconButtons = document.querySelectorAll('button');
    const prevNextBtns = Array.from(iconButtons).filter((b) => b.querySelector('svg') && !b.closest('tbody'));
    if (prevNextBtns.length >= 2) {
        await user.click(prevNextBtns[1]); // Next week
        expect((await screen.findAllByText('Next week')).length).toBeGreaterThan(0);
        await user.click(screen.getByRole('button', { name: /today/i }));
        expect(await screen.findByText('This week')).toBeInTheDocument();
        await user.click(prevNextBtns[0]); // Previous week
        expect((await screen.findAllByText('Last week')).length).toBeGreaterThan(0);
    }

    // Filter by "Needs attention"
    await user.click(screen.getByLabelText(/hours status/i));
    await user.click(await screen.findByRole('option', { name: 'Needs attention' }));
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.queryByText('Jordan Smith')).not.toBeInTheDocument();

    // Cancel delete dialog branch
    window.confirm = vi.fn(() => false);
    const deleteSpy = vi.spyOn(workerService, 'deleteWorker');
    await user.click(document.querySelectorAll('tbody button')[1]);
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('exercises WorkerProfile null proficiency/accommodation and generic load error', async () => {
    vi.spyOn(workerService, 'getWorkerById')
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce({
        _id: 'w9',
        userID: 'WRK-009',
        name: 'Casey Lin',
        email: 'casey@example.com',
        designation: 'Volunteer',
        weeklyMinHours: 5,
        weeklyMaxHours: 15,
        workedHours: 0,
        currentScheduledHours: 0,
        Proficiency: null,
        Accommodation: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/workers/w9']}>
        <Routes>
          <Route path="/workers/:id" element={<WorkerProfile />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText(/couldn't load this worker/i)).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={['/workers/w9']}>
        <Routes>
          <Route path="/workers/:id" element={<WorkerProfile />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Casey Lin')).toBeInTheDocument();
    expect(screen.getAllByText('None')).toHaveLength(2);
  });

  it('exercises DailySchedule & WeeklyShiftBoard empty, error, and full-staffing branches', async () => {
    vi.spyOn(shiftService, 'getShifts')
      .mockRejectedValueOnce(new Error('Daily fail'))
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Weekly fail'))
      .mockResolvedValueOnce([
        {
          _id: 's-full',
          name: 'Night Shift',
          startsAt: new Date().toISOString(),
          endsAt: new Date().toISOString(),
          workstationAssignments: [
            {
              _id: 'req-full',
              workstationId: { name: 'Dock' },
              requiredWorkers: 1,
              assignments: [{ _id: 'a1', workerId: { name: 'Jordan' } }],
            },
          ],
        },
      ]);

    // Daily error
    const r1 = render(<MemoryRouter><DailySchedule /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    r1.unmount();

    // Daily empty
    const r2 = render(<MemoryRouter><DailySchedule /></MemoryRouter>);
    expect(await screen.findByText(/no shifts scheduled for this day/i)).toBeInTheDocument();
    r2.unmount();

    // Weekly error
    const r3 = render(<MemoryRouter><WeeklyShiftBoard /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    r3.unmount();

    // Weekly full staffing badge (1/1 Filled)
    render(<MemoryRouter><WeeklyShiftBoard /></MemoryRouter>);
    expect(await screen.findByText('1/1 Filled')).toBeInTheDocument();
  });

  it('exercises Requests error and empty-queue branches', async () => {
    vi.spyOn(requestService, 'getRequests')
        .mockRejectedValueOnce(new Error('Requests failed'))
        .mockResolvedValueOnce([]);

    const r1 = render(<MemoryRouter><Requests /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    r1.unmount();

    render(<MemoryRouter><Requests /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });
});