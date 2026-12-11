/**
 * @fileoverview Unit tests for UI workflows, ensuring correct rendering, navigation, and interaction behavior.
 * @module tests/unit/uiWorkflows.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import api from '../../src/services/api';
import useAuthStore from '../../src/store/authStore';
import Login from '../../src/pages/Login/Login';
import Sidebar from '../../src/components/Sidebar/Sidebar';
import { NotificationProvider } from '../../src/context/NotificationContext';
import TimeOffDialog from '../../src/pages/MyShifts/TimeOffDialog';
import * as notificationService from '../../src/services/notificationService';
import * as socketService from '../../src/services/socketService';
import * as requestService from '../../src/services/requestService';
import { toast } from 'react-toastify';

describe('Login page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().logout();
  });

  it('logs in a standard manager user and navigates to /workers', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        token: 'jwt-mgr',
        account: { username: 'sarah', accountType: 'Manager' },
      },
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/workers" element={<div>Workers Directory</div>} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByPlaceholderText('you@organization.com'), 'sarah@example.com');
    await user.type(screen.getByPlaceholderText('********'), 'Password123!');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByText('Workers Directory')).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBe('jwt-mgr');
  });

  it('redirects first-time users with mustChangePassword to /change-password', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        mustChangePassword: true,
        tempToken: 'temp-123',
      },
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/change-password" element={<div>Change Password View</div>} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByPlaceholderText('you@organization.com'), 'new@example.com');
    await user.type(screen.getByPlaceholderText('********'), 'Temp123!');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByText('Change Password View')).toBeInTheDocument();
    expect(localStorage.getItem('tempToken')).toBe('temp-123');
  });

  it('shows error toast when credentials are rejected', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('401'));
    const toastSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    await user.type(screen.getByPlaceholderText('you@organization.com'), 'bad@example.com');
    await user.type(screen.getByPlaceholderText('********'), 'wrong');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Invalid username or password');
    });
  });
});

describe('Sidebar & NotificationContext', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().logout();
  });

  it('renders Admin menu items, unread notification badge, and clears state on logout', async () => {
    const user = userEvent.setup();
    useAuthStore.getState().login({ username: 'admin1', accountType: 'Admin' }, 'jwt-admin');

    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue({
      notifications: [{ _id: 'n1', title: 'Swap Request', message: 'Pending review', isRead: false }],
      unreadCount: 2,
    });
    vi.spyOn(socketService, 'getSocket').mockReturnValue(null);
    vi.spyOn(socketService, 'connectSocket').mockReturnValue(null);

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <NotificationProvider>
          <Routes>
            <Route path="/" element={<div>Logged Out Screen</div>} />
            <Route path="/dashboard" element={<Sidebar />} />
          </Routes>
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Managers')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(await screen.findByText('2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /logout/i }));
    expect(await screen.findByText('Logged Out Screen')).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBeNull();
  });
});

describe('TimeOffDialog', () => {
  it('submits a time-off request with trimmed reason and invokes onSaved', async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(requestService, 'submitTimeOffRequest').mockResolvedValueOnce({ _id: 'req-1' });
    const onClose = vi.fn();
    const onSaved = vi.fn();

    render(
      <TimeOffDialog
        assignment={{
          shiftId: 's1',
          shiftName: 'Morning Shift',
          requirementId: 'r1',
          assignmentId: 'a1',
          workstationName: 'Assembly',
          startsAt: '2026-12-15T08:00:00.000Z',
          endsAt: '2026-12-15T16:00:00.000Z',
        }}
        onClose={onClose}
        onSaved={onSaved}
      />
    );

    await user.type(screen.getByLabelText(/reason/i), '  Dental checkup  ');
    await user.click(screen.getByRole('button', { name: /submit request/i }));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith({
        shiftId: 's1',
        requirementId: 'r1',
        assignmentId: 'a1',
        reason: 'Dental checkup',
      });
      expect(onSaved).toHaveBeenCalledOnce();
    });
  });
});