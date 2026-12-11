/**
 * @fileoverview Unit tests for Workers and Managers components, ensuring correct rendering, interaction, and API calls.
 * @module tests/unit/workersAndManagers.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */


import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'react-toastify';

import * as workerService from '../../src/services/workerService';
import * as managerService from '../../src/services/managerService';

import Workers from '../../src/pages/Workers/Workers';
import WorkerProfile from '../../src/pages/Workers/WorkerProfile';
import Managers from '../../src/pages/Managers/Managers';

vi.mock('../../src/components/Layout/Layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

const MOCK_WORKERS = [
  {
    _id: 'w1',
    userID: 'WRK-001',
    name: 'Jordan Smith',
    email: 'jordan@example.com',
    username: 'jsmith',
    designation: 'Full-time',
    weeklyMinHours: 30,
    weeklyMaxHours: 40,
    workedHours: 36,
    currentScheduledHours: 8, // 44 total -> over max
    Proficiency: { id: 'forklift', name: 'Forklift Certified' },
    Accommodation: { id: 'none', name: 'None' },
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    _id: 'w2',
    userID: 'WRK-002',
    name: 'Alex Rivera',
    email: 'alex@example.com',
    username: 'arivera',
    designation: 'Part-time',
    weeklyMinHours: 20,
    weeklyMaxHours: 30,
    workedHours: 8,
    currentScheduledHours: 4, // 12 total -> under min
    createdAt: '2026-11-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  },
];

describe('Workers roster & WorkerFormDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders workers with over/under badges, filters by hours status, and navigates to profile', async () => {
    const user = userEvent.setup();

    vi.spyOn(workerService, 'getWorkersWithWindow').mockResolvedValue({
      workers: MOCK_WORKERS,
      scheduleWindow: {
        weekStart: '2026-12-07T00:00:00.000Z',
        end: '2026-12-13T23:59:59.999Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/workers']}>
        <Routes>
          <Route path="/workers" element={<Workers />} />
          <Route path="/workers/:id" element={<div>Worker Detail Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Jordan Smith')).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.getByText('Over max')).toBeInTheDocument();
    expect(screen.getByText('Under min')).toBeInTheDocument();

    // Filter to "Over max" only
    await user.click(screen.getByLabelText(/hours status/i));
    await user.click(await screen.findByRole('option', { name: 'Over max' }));

    expect(screen.getByText('Jordan Smith')).toBeInTheDocument();
    expect(screen.queryByText('Alex Rivera')).not.toBeInTheDocument();

    // Clicking a row navigates to /workers/:id
    await user.click(screen.getByText('Jordan Smith'));
    expect(await screen.findByText('Worker Detail Route')).toBeInTheDocument();
  });

  it('validates min > max hours and creates a new worker via WorkerFormDialog', async () => {
    const user = userEvent.setup();
    const toastErr = vi.spyOn(toast, 'error').mockImplementation(() => '');
    vi.spyOn(workerService, 'getWorkersWithWindow').mockResolvedValue({
      workers: [],
      scheduleWindow: null,
    });
    const createSpy = vi.spyOn(workerService, 'createWorker').mockResolvedValue({ _id: 'w3' });

    render(
      <MemoryRouter>
        <Workers />
      </MemoryRouter>
    );

    await user.click(await screen.findByRole('button', { name: /\+ add worker/i }));
    const dialog = within(await screen.findByRole('dialog'));

    await user.type(dialog.getByLabelText(/full name/i), 'Sam Taylor');
    await user.type(dialog.getByLabelText(/email/i), 'sam@example.com');
    await user.type(dialog.getByLabelText(/username/i), 'staylor');

    await user.click(dialog.getByLabelText(/designation/i));
    await user.click(await screen.findByRole('option', { name: 'Full-time' }));

    await user.type(dialog.getByLabelText(/weekly min hours/i), '45');
    await user.type(dialog.getByLabelText(/weekly max hours/i), '30');

    await user.click(dialog.getByRole('button', { name: /^create$/i }));
    expect(toastErr).toHaveBeenCalledWith(
    'Minimum weekly hours must not be higher than maximum weekly hours.'
    );
    expect(createSpy).not.toHaveBeenCalled();

    // Fix min/max and submit
    const minInput = dialog.getByLabelText(/weekly min hours/i);
    await user.clear(minInput);
    await user.type(minInput, '20');
    await user.click(dialog.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Sam Taylor',
          email: 'sam@example.com',
          username: 'staylor',
          designation: 'Full-time',
          weeklyMinHours: 20,
          weeklyMaxHours: 30,
        })
      );
    });
  }, 15000);

  it('deletes a worker when confirmed', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(workerService, 'getWorkersWithWindow').mockResolvedValue({
      workers: [MOCK_WORKERS[0]],
      scheduleWindow: null,
    });
    const deleteSpy = vi.spyOn(workerService, 'deleteWorker').mockResolvedValue({ ok: true });

    render(
      <MemoryRouter>
        <Workers />
      </MemoryRouter>
    );

    await screen.findByText('Jordan Smith');
    const actionButtons = document.querySelectorAll('tbody button');
    await user.click(actionButtons[1]); // Delete icon button

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('w1');
    });
  });
});

describe('WorkerProfile page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays worker details, edits via dialog, and deletes back to /workers', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(workerService, 'getWorkerById').mockResolvedValue(MOCK_WORKERS[0]);
    const updateSpy = vi.spyOn(workerService, 'updateWorker').mockResolvedValue(MOCK_WORKERS[0]);
    const deleteSpy = vi.spyOn(workerService, 'deleteWorker').mockResolvedValue({ ok: true });

    render(
      <MemoryRouter initialEntries={['/workers/w1']}>
        <Routes>
          <Route path="/workers" element={<div>Workers List</div>} />
          <Route path="/workers/:id" element={<WorkerProfile />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Jordan Smith')).toBeInTheDocument();
    expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
    expect(screen.getByText(/44 hours/)).toBeInTheDocument();

    // Edit worker
    await user.click(screen.getByRole('button', { name: /edit/i }));
    const nameInput = screen.getByLabelText(/full name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Jordan S. Smith');
    await user.click(screen.getByRole('button', { name: /^update$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'w1',
        expect.objectContaining({ name: 'Jordan S. Smith' })
      );
    });

    // Delete worker
    await user.click(screen.getByRole('button', { name: /delete/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('w1');
      expect(screen.getByText('Workers List')).toBeInTheDocument();
    });
  });

  it('renders 404 alert when worker is not found', async () => {
    vi.spyOn(workerService, 'getWorkerById').mockRejectedValueOnce({
      response: { status: 404 },
    });

    render(
      <MemoryRouter initialEntries={['/workers/missing']}>
        <Routes>
          <Route path="/workers/:id" element={<WorkerProfile />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Worker not found.')).toBeInTheDocument();
  });
});

describe('Managers directory & ManagerFormDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads managers, creates a new manager, edits, and deactivates', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    vi.spyOn(managerService, 'getManagers').mockResolvedValue([
      { _id: 'm1', userID: 'MGR-001', name: 'Sarah Connor', email: 'sarah@example.com' },
    ]);
    const createSpy = vi.spyOn(managerService, 'createManager').mockResolvedValue({ ok: true });
    const updateSpy = vi.spyOn(managerService, 'updateManager').mockResolvedValue({ ok: true });
    const deleteSpy = vi.spyOn(managerService, 'deleteManager').mockResolvedValue({ ok: true });

    render(
      <MemoryRouter>
        <Managers />
      </MemoryRouter>
    );

    expect(await screen.findByText('Sarah Connor')).toBeInTheDocument();

    // Add manager
    await user.click(screen.getByRole('button', { name: /\+ add manager/i }));
    await user.type(screen.getByLabelText(/^name$/i), 'Kyle Reese');
    await user.type(screen.getByLabelText(/^email$/i), 'kyle@example.com');
    await user.type(screen.getByLabelText(/^username$/i), 'kreese');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: 'Kyle Reese',
        email: 'kyle@example.com',
        username: 'kreese',
      });
    });

    // Edit existing manager
    const rowButtons = document.querySelectorAll('tbody button');
    await user.click(rowButtons[0]);
    const editName = screen.getByLabelText(/^name$/i);
    await user.clear(editName);
    await user.type(editName, 'Sarah C. Connor');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('m1', {
        name: 'Sarah C. Connor',
        email: 'sarah@example.com',
      });
    });

    // Deactivate manager
    await user.click(document.querySelectorAll('tbody button')[1]);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('m1');
    });
  });
});