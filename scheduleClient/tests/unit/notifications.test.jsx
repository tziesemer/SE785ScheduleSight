/**
 * @fileoverview Unit tests for the NotificationContext and NotificationDrawer components, ensuring correct handling of notifications and socket interactions.
 * @module tests/unit/notifications.test.jsx
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { NotificationProvider } from '../../src/context/NotificationContext';
import NotificationDrawer from '../../src/components/Notifications/NotificationDrawer';
import * as notificationService from '../../src/services/notificationService';
import * as socketService from '../../src/services/socketService';
import { getNotificationRoute } from '../../src/utils/notificationNavigation';

function createMockSocket() {
  const listeners = {};
  return {
    on: vi.fn((event, cb) => {
      listeners[event] = cb;
    }),
    off: vi.fn((event) => {
      delete listeners[event];
    }),
    emitEvent(event, payload) {
      listeners[event]?.(payload);
    },
  };
}

describe('NotificationNavigation routing helper', () => {
  it('sends workers to their pages', () => {
    expect(getNotificationRoute({ type: 'SWAP_RECEIVED' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'SWAP_DECLINED_BY_PEER' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'REQUEST_APPROVED' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'REQUEST_REJECTED'}, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'SCHEDULE_PUBLISHED'}, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'SHIFT_UPDATED'}, 'Worker')).toBe('/my-shifts');
  });

  it('sends managers and admins to their pages', () => {
    expect(getNotificationRoute({ type: 'TIME_OFF_REQUESTED' }, 'Manager')).toBe('/requests');
    expect(getNotificationRoute({ type: 'SWAP_PENDING_MANAGER' }, 'Manager')).toBe('/requests');
    expect(getNotificationRoute({ type: 'TIME_OFF_REQUESTED'}, 'Admin')).toBe('/requests');
    expect(getNotificationRoute({ type: 'SWAP_PENDING_MANAGER' }, 'Admin')).toBe('/requests');
  });

  it('falls back to the user\'s home page for unknown types', () => {
    expect(getNotificationRoute({ type: 'UNRECOGNIZED' }, 'Worker')).toBe('/my-shifts');
    expect(getNotificationRoute({ type: 'UNRECOGNIZED' }, 'Manager')).toBe('/workers');
    expect(getNotificationRoute({ type: 'UNRECOGNIZED' }, 'Admin')).toBe('/workers');
  });
});

describe('NotificationContext & NotificationDrawer', () => {
  let mockSocket;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSocket = createMockSocket();
    vi.spyOn(socketService, 'getSocket').mockReturnValue(mockSocket);
    vi.spyOn(socketService, 'connectSocket').mockReturnValue(mockSocket);
  });

  it('renders empty state when there are no notifications', async () => {
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValueOnce({
      notifications: [],
      unreadCount: 0,
    });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationDrawer open={true} onClose={vi.fn()} />
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('No notifications found.')).toBeInTheDocument();
    expect(screen.getByText('0 unread')).toBeInTheDocument();
  });

  it('prepends live Socket.IO notifications and increments unread count', async () => {
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValueOnce({
      notifications: [
        {
          _id: 'n1',
          type: 'SHIFT_PUBLISHED',
          title: 'Schedule Published',
          message: 'Your Friday shift is live.',
          isRead: true,
          createdAt: '2026-12-10T10:00:00.000Z',
        },
      ],
      unreadCount: 0,
    });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationDrawer open={true} onClose={vi.fn()} />
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Schedule Published')).toBeInTheDocument();
    expect(screen.getByText('0 unread')).toBeInTheDocument();

    act(() => {
      mockSocket.emitEvent('notification:new', {
        _id: 'n2',
        type: 'SWAP_RECEIVED',
        title: 'New Trade Offer',
        message: 'Alex offered a shift trade.',
        isRead: false,
        createdAt: '2026-12-10T11:00:00.000Z',
      });
    });

    expect(await screen.findByText('New Trade Offer')).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();
  });

  it('marks a single notification as read, navigates to its route, and closes the drawer', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    vi.spyOn(notificationService, 'getNotifications').mockResolvedValueOnce({
      notifications: [
        {
          _id: 'n1',
          type: 'TIME_OFF_REQUESTED',
          title: 'Time-Off Request',
          message: 'Jordan requested Friday off.',
          isRead: false,
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      ],
      unreadCount: 1,
    });
    const markReadSpy = vi.spyOn(notificationService, 'markNotificationRead').mockResolvedValueOnce({ ok: true });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <NotificationProvider>
          <Routes>
            <Route
              path="/dashboard"
              element={<NotificationDrawer open={true} onClose={onClose} />}
            />
            <Route path="/requests" element={<div>Requests Queue Page</div>} />
          </Routes>
        </NotificationProvider>
      </MemoryRouter>
    );

    const item = await screen.findByText('Time-Off Request');
    await user.click(item);

    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith('n1');
      expect(onClose).toHaveBeenCalledOnce();
      expect(screen.getByText('Requests Queue Page')).toBeInTheDocument();
    });
  });

  it('marks all notifications as read when clicking Mark All Read', async () => {
    const user = userEvent.setup();

    vi.spyOn(notificationService, 'getNotifications').mockResolvedValueOnce({
      notifications: [
        {
          _id: 'n1',
          type: 'SHIFT_ASSIGNED',
          title: 'Assigned to Dock',
          message: 'Morning shift',
          isRead: false,
          createdAt: '2026-12-10T08:00:00.000Z',
        },
        {
          _id: 'n2',
          type: 'TIME_OFF_APPROVED',
          title: 'Time-Off Approved',
          message: 'Your request was approved.',
          isRead: false,
          createdAt: '2026-12-10T08:30:00.000Z',
        },
      ],
      unreadCount: 2,
    });
    const markAllSpy = vi.spyOn(notificationService, 'markAllNotificationsRead').mockResolvedValueOnce({ modifiedCount: 2 });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationDrawer open={true} onClose={vi.fn()} />
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('2 unread')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /mark all read/i }));

    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalledOnce();
      expect(screen.getByText('0 unread')).toBeInTheDocument();
    });
  });

  it('re-fetches notifications on socket reconnect', async () => {
    const getNotifSpy = vi.spyOn(notificationService, 'getNotifications')
      .mockResolvedValueOnce({ notifications: [], unreadCount: 0 })
      .mockResolvedValueOnce({
        notifications: [
          {
            _id: 'n3',
            type: 'SHIFT_PUBLISHED',
            title: 'Missed Alert Synced',
            message: 'Synced on reconnect.',
            isRead: false,
            createdAt: '2026-12-10T12:00:00.000Z',
          },
        ],
        unreadCount: 1,
      });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationDrawer open={true} onClose={vi.fn()} />
        </NotificationProvider>
      </MemoryRouter>
    );

    await screen.findByText('No notifications found.');

    await act(async () => {
      mockSocket.emitEvent('connect');
    });

    expect(await screen.findByText('Missed Alert Synced')).toBeInTheDocument();
    expect(getNotifSpy).toHaveBeenCalledTimes(2);
  });
});