/**
 * @fileoverview Unit tests for API service wrappers, ensuring correct behavior of HTTP requests and socket interactions.
 * @module tests/unit/apiServices.test.js
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '../../src/services/api';
import * as shiftService from '../../src/services/shiftService';
import * as workerService from '../../src/services/workerService';
import * as workstationService from '../../src/services/workstationService';
import * as managerService from '../../src/services/managerService';
import * as notificationService from '../../src/services/notificationService';
import * as requestService from '../../src/services/requestService';
import * as dashboardService from '../../src/services/dashboardService';
import { connectSocket, getSocket, disconnectSocket } from '../../src/services/socketService';

const mockSocket = {
  id: 'sock-1',
  on: vi.fn(),
  off: vi.fn(),
  onAny: vi.fn(),
  disconnect: vi.fn(),
};

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}));

describe('API interceptor & service wrappers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('attaches Bearer Authorization header when authToken exists in localStorage', async () => {
    const handler = api.interceptors.request.handlers[0].fulfilled;

    localStorage.setItem('authToken', 'token-abc');
    const withAuth = await handler({ headers: {} });
    expect(withAuth.headers.Authorization).toBe('Bearer token-abc');

    localStorage.removeItem('authToken');
    const withoutAuth = await handler({ headers: {} });
    expect(withoutAuth.headers.Authorization).toBeUndefined();
  });

  it('calls shiftService endpoints with expected routes and payloads', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: [{ _id: 's1' }] });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { _id: 's1' } });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { _id: 's1', name: 'Updated' } });
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: {} });

    await expect(shiftService.getShifts()).resolves.toEqual([{ _id: 's1' }]);
    expect(getSpy).toHaveBeenCalledWith('/api/shifts', {});

    getSpy.mockResolvedValueOnce({ data: { _id: 's1', name: 'Day' } });
    await expect(shiftService.getShiftById('s1')).resolves.toEqual({ _id: 's1', name: 'Day' });

    await shiftService.createShift({ name: 'Day' });
    expect(postSpy).toHaveBeenCalledWith('/api/shifts', { name: 'Day' });

    await shiftService.addWorkstationRequirement('s1', { workstationId: 'ws1', requiredWorkers: 2 });
    expect(postSpy).toHaveBeenCalledWith('/api/shifts/s1/workstations', { workstationId: 'ws1', requiredWorkers: 2 });

    await shiftService.assignWorker('s1', 'req1', { workerId: 'w1' });
    expect(postSpy).toHaveBeenCalledWith('/api/shifts/s1/workstations/req1/assignments', { workerId: 'w1' });

    await shiftService.updateShift('s1', { name: 'Updated' });
    expect(patchSpy).toHaveBeenCalledWith('/api/shifts/s1', { name: 'Updated' });

    await shiftService.removeAssignment('s1', 'req1', 'a1');
    expect(delSpy).toHaveBeenCalledWith('/api/shifts/s1/workstations/req1/assignments/a1');

    await shiftService.publishShift('s1');
    expect(postSpy).toHaveBeenCalledWith('/api/shifts/s1/publish');

    await shiftService.completeShift('s1');
    expect(postSpy).toHaveBeenCalledWith('/api/shifts/s1/complete');
  });

  it('calls workerService, workstationService, and managerService endpoints', async () => {
    const getSpy = vi.spyOn(api, 'get');
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { worker: { _id: 'w1' } } });
    const putSpy = vi.spyOn(api, 'put').mockResolvedValue({ data: { worker: { _id: 'w1' } } });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { manager: { _id: 'm1' } } });
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: { ok: true } });

    getSpy.mockResolvedValueOnce({ data: { workers: [{ _id: 'w1' }], scheduleWindow: { start: 'a', end: 'b' } } });
    await expect(workerService.getWorkersWithWindow({ search: 'jo' })).resolves.toEqual({
      workers: [{ _id: 'w1' }],
      scheduleWindow: { start: 'a', end: 'b' },
    });

    getSpy.mockResolvedValueOnce({ data: { worker: { _id: 'w1', name: 'Jordan' } } });
    await expect(workerService.getWorkerById('w1')).resolves.toEqual({ _id: 'w1', name: 'Jordan' });

    await workerService.createWorker({ name: 'Jordan' });
    await workerService.updateWorker('w1', { weeklyMaxHours: 40 });
    await workerService.deleteWorker('w1');
    expect(postSpy).toHaveBeenCalledWith('/api/workers', { name: 'Jordan' });
    expect(putSpy).toHaveBeenCalledWith('/api/workers/w1', { weeklyMaxHours: 40 });
    expect(delSpy).toHaveBeenCalledWith('/api/workers/w1');

    await workstationService.createWorkstation({ name: 'Dock' });
    await workstationService.updateWorkstation('ws1', { name: 'Dock 2' });
    await workstationService.reorderWorkstations(['ws2', 'ws1']);
    await workstationService.deleteWorkstation('ws1');
    expect(putSpy).toHaveBeenCalledWith('/api/workstations/reorder', { orderedIds: ['ws2', 'ws1'] });

    getSpy.mockResolvedValueOnce({ data: { managers: [{ _id: 'm1' }] } });
    await expect(managerService.getManagers()).resolves.toEqual([{ _id: 'm1' }]);
    getSpy.mockResolvedValueOnce({ data: { manager: { _id: 'm1' } } });
    await expect(managerService.getManager('m1')).resolves.toEqual({ _id: 'm1' });
    await managerService.createManager({ name: 'Sarah' });
    await managerService.updateManager('m1', { name: 'Sarah C' });
    await managerService.deleteManager('m1');
    expect(patchSpy).toHaveBeenCalledWith('/api/managers/m1', { name: 'Sarah C' });
  });

  it('calls notificationService, requestService, and dashboardService endpoints', async () => {
    const getSpy = vi.spyOn(api, 'get');
    const postSpy = vi.spyOn(api, 'post');
    const patchSpy = vi.spyOn(api, 'patch');

    getSpy.mockResolvedValueOnce({ data: { data: { notifications: [{ _id: 'n1' }], unreadCount: 1 } } });
    await expect(notificationService.getNotifications()).resolves.toEqual({ notifications: [{ _id: 'n1' }], unreadCount: 1 });

    patchSpy.mockResolvedValueOnce({ data: { ok: true } });
    await notificationService.markNotificationRead('n1');
    expect(patchSpy).toHaveBeenCalledWith('/api/notifications/n1/read');

    patchSpy.mockResolvedValueOnce({ data: { modifiedCount: 2 } });
    await notificationService.markAllNotificationsRead();
    expect(patchSpy).toHaveBeenCalledWith('/api/notifications/read-all');

    getSpy.mockResolvedValueOnce({ data: { shifts: [] } });
    await requestService.getMyUpcomingShifts('w1', '2026-12-01', '2026-12-07');

    getSpy.mockResolvedValueOnce({ data: { requests: [{ _id: 'r1' }] } });
    await expect(requestService.getMyRequests()).resolves.toEqual([{ _id: 'r1' }]);

    postSpy.mockResolvedValueOnce({ data: { request: { _id: 'r1', status: 'pending' } } });
    await requestService.submitTimeOffRequest({ shiftId: 's1', requirementId: 'req1', assignmentId: 'a1', reason: 'Sick' });

    getSpy.mockResolvedValueOnce({ data: { peers: [{ _id: 'w2' }] } });
    await expect(requestService.getEligiblePeers()).resolves.toEqual([{ _id: 'w2' }]);

    postSpy.mockResolvedValueOnce({ data: { request: { _id: 'r2', status: 'peer_pending' } } });
    await requestService.submitSwapRequest({ targetWorkerId: 'w2', requesterAssignment: {}, targetAssignment: {}, reason: '' });

    patchSpy.mockResolvedValueOnce({ data: { request: { _id: 'r2', status: 'pending' } } });
    await requestService.respondToSwap('r2', 'accept');

    getSpy.mockResolvedValueOnce({ data: { requests: [] } });
    await requestService.getRequests({ status: 'pending', type: 'swap' });

    patchSpy.mockResolvedValueOnce({ data: { request: { _id: 'r2', status: 'approved' } } });
    await requestService.reviewRequest('r2', 'approve');

    // dashboardService.getDashboardData aggregates 4 parallel endpoints
    getSpy
      .mockResolvedValueOnce({ data: { workers: [{ _id: 'w1' }] } })
      .mockResolvedValueOnce({ data: [{ _id: 's1' }] })
      .mockResolvedValueOnce({ data: [{ _id: 'ws1' }] })
      .mockResolvedValueOnce({ data: { data: { w1: { hoursWorked: 8 } } } });

    const dash = await dashboardService.getDashboardData('2026-12-01', '2026-12-07');
    expect(dash).toEqual({
      workers: [{ _id: 'w1' }],
      shifts: [{ _id: 's1' }],
      workstations: [{ _id: 'ws1' }],
      workerStats: { w1: { hoursWorked: 8 } },
    });
  });

  it('manages Socket.IO singleton lifecycle in socketService', () => {
    expect(connectSocket()).toBeNull();

    localStorage.setItem('authToken', 'jwt-1');
    const s1 = connectSocket();
    expect(s1).toBe(mockSocket);
    expect(getSocket()).toBe(mockSocket);

    // Calling connectSocket again returns cached socket
    expect(connectSocket()).toBe(mockSocket);

    disconnectSocket();
    expect(mockSocket.disconnect).toHaveBeenCalledOnce();
    expect(getSocket()).toBeNull();
  });
});