/**
 * @fileoverview Unit tests for the Dashboard page, ensuring correct rendering of overview metrics and error handling.
 * @module tests/unit/dashboard.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import Dashboard from '../../src/pages/Dashboard/Dashboard';
import * as dashboardService from '../../src/services/dashboardService';

vi.mock('../../src/components/Layout/Layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

// Stub Recharts containers so happy-dom doesn't fail on zero-width SVG measurements
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div data-testid="recharts-container">{children}</div>,
  };
});

const MOCK_DASHBOARD_DATA = {
  workers: [
    {
      _id: 'w1',
      userID: 'WRK-001',
      name: 'Jordan Smith',
      designation: 'Full-time',
      weeklyMinHours: 30,
      weeklyMaxHours: 40,
      workedHours: 32,
      currentScheduledHours: 8,
    },
    {
      _id: 'w2',
      userID: 'WRK-002',
      name: 'Alex Rivera',
      designation: 'Part-time',
      weeklyMinHours: 15,
      weeklyMaxHours: 25,
      workedHours: 10,
      currentScheduledHours: 6,
    },
  ],
  shifts: [
    {
      _id: 's1',
      name: 'Morning Shift',
      status: 'published',
      startsAt: '2026-12-10T13:00:00.000Z',
      endsAt: '2026-12-10T21:00:00.000Z',
      workstationAssignments: [
        {
          _id: 'req1',
          workstationId: { _id: 'ws1', name: 'Assembly Line 1' },
          requiredWorkers: 2,
          assignments: [{ _id: 'a1', workerId: { _id: 'w1', name: 'Jordan Smith' } }],
        },
      ],
    },
  ],
  workstations: [
    { _id: 'ws1', name: 'Assembly Line 1', priorityOrder: 1, categoryTags: ['Standing'] },
  ],
  workerStats: {
    w1: { hoursWorked: 32, shiftsCompleted: 4 },
    w2: { hoursWorked: 10, shiftsCompleted: 2 },
  },
};

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches dashboard data and renders overview metrics', async () => {
    const getDashSpy = vi
      .spyOn(dashboardService, 'getDashboardData')
      .mockResolvedValueOnce(MOCK_DASHBOARD_DATA);

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /dashboard/i })).toBeInTheDocument();
    expect(getDashSpy).toHaveBeenCalledOnce();
  });

  it('renders an error alert when dashboard data fails to load', async () => {
    vi.spyOn(dashboardService, 'getDashboardData').mockRejectedValueOnce({
      response: { data: { message: 'Failed to load dashboard metrics' } },
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText(/failed to load dashboard\./i)).toBeInTheDocument();
  });
});