/**
 * @fileoverview Unit tests for Socket.IO notification functionality, ensuring that notifications are correctly dispatched to user profiles and that the socket server behaves as expected.
 * @module unit/socketNotifications.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';

const { emitToProfileMock, findProfileByUserIDMock, sendNotificationEmailMock } = vi.hoisted(() => ({
  emitToProfileMock: vi.fn(),
  findProfileByUserIDMock: vi.fn(),
  sendNotificationEmailMock: vi.fn(),
}));

vi.mock('../../src/utils/socket', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/socket')>();
  return {
    ...actual,
    emitToProfile: emitToProfileMock,
  };
});

vi.mock('../../src/utils/profileLookup', () => ({
  findProfileByUserID: findProfileByUserIDMock,
}));

vi.mock('../../src/utils/emailService', () => ({
  sendNotificationEmail: sendNotificationEmailMock,
  sendWorkerWelcomeEmail: vi.fn(),
}));

import { NotificationService } from '../../src/utils/notificationService';
import { Notification } from '../../src/models/Notification';

describe('Socket.IO Notification Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('emitToProfile is a safe no-op before initSocketServer is called', async () => {
    const actualSocket = await vi.importActual<typeof import('../../src/utils/socket')>(
      '../../src/utils/socket'
    );
    expect(() =>
      actualSocket.emitToProfile('507f1f77bcf86cd799439011', 'notification:new', { title: 'Test' })
    ).not.toThrow();
  });

  it('NotificationService.dispatch emits notification:new to recipient profile room', async () => {
    const recipientID = new Types.ObjectId().toString();
    const requestId = new Types.ObjectId();
    const fakeCreated = {
      _id: new Types.ObjectId(),
      recipientID,
      recipientModel: 'Manager',
      type: 'TIME_OFF_REQUESTED',
      title: 'New Time-Off Request',
      message: 'A team member has submitted a time-off request for review.',
      toObject() {
        return {
          _id: this._id,
          recipientID,
          recipientModel: 'Manager',
          type: 'TIME_OFF_REQUESTED',
          title: 'New Time-Off Request',
          message: 'A team member has submitted a time-off request for review.',
        };
      },
    };

    vi.spyOn(Notification, 'create').mockResolvedValueOnce(fakeCreated as any);
    findProfileByUserIDMock.mockResolvedValueOnce({
      email: 'mgr@example.com',
      name: 'Pat Manager',
    });
    sendNotificationEmailMock.mockResolvedValueOnce(undefined);

    await NotificationService.dispatch({
      recipientID,
      recipientModel: 'Manager',
      type: 'TIME_OFF_REQUESTED',
      title: 'New Time-Off Request',
      message: 'A team member has submitted a time-off request for review.',
      targetRef: { modelType: 'ScheduleRequest', id: requestId },
    });

    expect(emitToProfileMock).toHaveBeenCalledTimes(1);
    expect(emitToProfileMock).toHaveBeenCalledWith(
      recipientID,
      'notification:new',
      expect.objectContaining({
        recipientID,
        type: 'TIME_OFF_REQUESTED',
        title: 'New Time-Off Request',
      })
    );
  });

  it('NotificationService.dispatchBulk emits notification:new for every inserted recipient', async () => {
    const workerA = new Types.ObjectId().toString();
    const workerB = new Types.ObjectId().toString();
    const shiftId = new Types.ObjectId();

    const fakeDocs = [
      {
        _id: new Types.ObjectId(),
        recipientID: workerA,
        recipientModel: 'Worker',
        type: 'SHIFT_UPDATED',
        title: 'Shift Schedule Modified',
        message: 'Updated shift',
        toObject() {
          return { _id: this._id, recipientID: workerA, type: 'SHIFT_UPDATED' };
        },
      },
      {
        _id: new Types.ObjectId(),
        recipientID: workerB,
        recipientModel: 'Worker',
        type: 'SHIFT_UPDATED',
        title: 'Shift Schedule Modified',
        message: 'Updated shift',
        toObject() {
          return { _id: this._id, recipientID: workerB, type: 'SHIFT_UPDATED' };
        },
      },
    ];

    vi.spyOn(Notification, 'insertMany').mockResolvedValueOnce(fakeDocs as any);
    findProfileByUserIDMock.mockResolvedValue(null);

    await NotificationService.dispatchBulk(
      [
        { recipientID: workerA, recipientModel: 'Worker' },
        { recipientID: workerB, recipientModel: 'Worker' },
      ],
      {
        type: 'SHIFT_UPDATED',
        title: 'Shift Schedule Modified',
        message: 'Updated shift',
        targetRef: { modelType: 'Shift', id: shiftId },
      }
    );

    expect(emitToProfileMock).toHaveBeenCalledTimes(2);
    expect(emitToProfileMock).toHaveBeenNthCalledWith(1, workerA, 'notification:new', {
      _id: fakeDocs[0]._id,
      recipientID: workerA,
      type: 'SHIFT_UPDATED',
    });
    expect(emitToProfileMock).toHaveBeenNthCalledWith(2, workerB, 'notification:new', {
      _id: fakeDocs[1]._id,
      recipientID: workerB,
      type: 'SHIFT_UPDATED',
    });
  });
});