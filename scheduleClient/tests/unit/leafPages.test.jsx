/**
 * @fileoverview Unit tests for lightweight leaf pages like MySchedule, Today, and Unauthorized, ensuring correct rendering and interaction.
 * @module tests/unit/leafPages.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import Layout from '../../src/components/Layout/Layout';
import MySchedule from '../../src/pages/MySchedule/MySchedule';
import Today from '../../src/pages/Today/Today';
import Unauthorized from '../../src/pages/Unauthorized/Unauthorized';
import * as requestService from '../../src/services/requestService';

vi.mock('../../src/components/Sidebar/Sidebar', () => ({
  default: () => <nav data-testid="sidebar">Sidebar</nav>,
}));

describe('Layout & lightweight leaf pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Layout with Sidebar and children', () => {
    render(
      <MemoryRouter>
        <Layout>
          <div>Main Content</div>
        </Layout>
      </MemoryRouter>
    );

    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    expect(screen.getByText('Main Content')).toBeInTheDocument();
  });

  it('renders Unauthorized and Today pages', () => {
    const { unmount } = render(
      <MemoryRouter>
        <Unauthorized />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading')).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    );
    expect(document.body.textContent.length).toBeGreaterThan(0);
  });

  it('renders MySchedule shifts view', async () => {
    vi.spyOn(requestService, 'getMyUpcomingShifts').mockResolvedValue({
      totalScheduledHours: 8,
      assignments: [
        {
          assignmentId: 'a1',
          workstationName: 'Dock',
          shiftName: 'Morning Shift',
          startsAt: '2026-12-15T08:00:00.000Z',
          endsAt: '2026-12-15T16:00:00.000Z',
          scheduledMinutes: 480,
        },
      ],
    });

    render(
      <MemoryRouter>
        <MySchedule />
      </MemoryRouter>
    );

    expect(await screen.findByText(/morning shift|my schedule/i)).toBeInTheDocument();
  });
});