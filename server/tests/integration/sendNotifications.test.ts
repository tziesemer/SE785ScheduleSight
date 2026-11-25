/**
 * @fileoverview Integration tests for the notification system, verifying that notifications are correctly dispatched to user profiles via Socket.IO and that the real-time alert mechanism functions as intended.
 * @module tests/integration/sendNotifications.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

// Mock emailService BEFORE importing routes/controllers so Resend is never instantiated
vi.mock('../../src/utils/emailService', () => ({
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));

import request from 'supertest';
import { io as Client, Socket as ClientSocket } from 'socket.io-client';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

import app from '../../src/utils/app';
import { initSocketServer } from '../../src/utils/socket';
import authRoutes from '../../src/routes/auth';
import scheduleRequestRoutes from '../../src/routes/scheduleRequestRoutes';
import errorHandler from '../../src/middlewares/error-handler';
import { Account } from '../../src/models/Account';
import { Manager, Worker } from '../../src/models/Profiles';
import { Workstation } from '../../src/models/Workstation';
import { Shift } from '../../src/models/shift';
import * as emailService from '../../src/utils/emailService';

describe('Socket.IO Real-Time Notification Integration', () => {
  let replSet: MongoMemoryReplSet;
  let httpServer: http.Server;
  let baseUrl: string;
  const openClients: ClientSocket[] = [];

  const signToken = (accountId: string, scope?: string) =>
    jwt.sign(
      scope ? { accountId, scope } : { accountId },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '1h' }
    );

  const connectClient = (token?: string): Promise<ClientSocket> =>
    new Promise((resolve, reject) => {
      const client = Client(baseUrl, {
        transports: ['websocket'],
        reconnection: false,
        auth: token ? { token } : undefined,
      });
      openClients.push(client);
      client.once('connect', () => resolve(client));
      client.once('connect_error', (err) => reject(err));
    });

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());

    vi.spyOn(emailService, 'sendNotificationEmail').mockResolvedValue(undefined as any);

    app.use('/api/auth', authRoutes);
    app.use('/api/schedule-requests', scheduleRequestRoutes);
    app.use(errorHandler);

    httpServer = http.createServer(app);
    initSocketServer(httpServer);

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of openClients.splice(0)) {
      if (c.connected) c.disconnect();
    }
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await mongoose.disconnect();
    await replSet.stop();
  });

  it('rejects socket handshake when token is missing, invalid, or scoped to FORCE_PASSWORD_CHANGE', async () => {
    await expect(connectClient()).rejects.toThrow(/Authentication required/i);
    await expect(connectClient('not-a-valid-jwt')).rejects.toThrow(/Invalid authentication token/i);

    const mgr = await Manager.create({
      userID: 'MGR-001',
      name: 'Temp Manager',
      email: 'temp@example.com',
    });
    const acc = await Account.create({
      username: 'tempmgr',
      password: 'hashedpassword123',
      accountType: 'Manager',
      accountStatus: 'active',
      profile: mgr._id,
      mustChangePassword: true,
    });

    const tempToken = signToken(acc._id.toString(), 'FORCE_PASSWORD_CHANGE');
    await expect(connectClient(tempToken)).rejects.toThrow(/Password change required/i);
  });

  it('pushes notification:new to connected Manager socket when a Worker submits a time-off request', async () => {
    // 1. Seed active Manager + Account
    const manager = await Manager.create({
      userID: 'MGR-001',
      name: 'Alex Admin',
      email: 'alex.admin@example.com',
    });
    const managerAccount = await Account.create({
      username: 'alexadmin',
      password: 'hashedpassword123',
      accountType: 'Manager',
      accountStatus: 'active',
      profile: manager._id,
      mustChangePassword: false,
    });

    // 2. Seed active Worker + Account
    const worker = await Worker.create({
      userID: 'WRK-001',
      name: 'Jordan Worker',
      email: 'jordan@example.com',
      designation: 'Operator',
      weeklyMinHours: 0,
      weeklyMaxHours: 40,
      isActive: true,
    });
    const workerAccount = await Account.create({
      username: 'jordanw',
      password: 'hashedpassword123',
      accountType: 'Worker',
      accountStatus: 'active',
      profile: worker._id,
      mustChangePassword: false,
    });

    // 3. Seed Workstation + Shift with Worker assignment
    const workstation = await Workstation.create({
      name: 'Line 1',
      priorityOrder: 1,
      categoryTags: [],
    });

    const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const endsAt = new Date(startsAt.getTime() + 8 * 60 * 60 * 1000);

    const shift = await Shift.create({
      siteId: new mongoose.Types.ObjectId(),
      name: 'Morning Shift',
      startsAt,
      endsAt,
      timezone: 'UTC',
      status: 'published',
      createdBy: managerAccount._id,
      updatedBy: managerAccount._id,
      workstationAssignments: [
        {
          workstationId: workstation._id,
          requiredWorkers: 1,
          startsAt,
          endsAt,
          assignments: [
            {
              workerId: worker._id,
              startsAt,
              endsAt,
              breakMinutes: 30,
              status: 'scheduled',
            },
          ],
        },
      ],
    });

    const requirementId = shift.workstationAssignments[0]._id.toString();
    const assignmentId = shift.workstationAssignments[0].assignments[0]._id.toString();

    // 4. Connect both Manager and Worker sockets
    const managerToken = signToken(managerAccount._id.toString());
    const workerToken = signToken(workerAccount._id.toString());

    const managerSocket = await connectClient(managerToken);
    const workerSocket = await connectClient(workerToken);

    let workerReceivedLeak = false;
    workerSocket.on('notification:new', () => {
      workerReceivedLeak = true;
    });

    const receivedNotification = new Promise<any>((resolve) => {
      managerSocket.once('notification:new', (payload) => resolve(payload));
    });

    // 5. Worker submits Time-Off Request via REST API
    const res = await request(app)
      .post('/api/schedule-requests/time-off')
      .set('Authorization', `Bearer ${workerToken}`)
      .send({
        shiftId: shift._id.toString(),
        affectedAssignmentIds: [{ requirementId, assignmentId }],
        reason: 'Dentist appointment',
      });

    expect(res.status).toBe(201);

    // 6. Verify Manager socket received notification:new in real time
    const notif = await receivedNotification;
    expect(notif).toMatchObject({
      recipientID: manager._id.toString(),
      recipientModel: 'Manager',
      type: 'TIME_OFF_REQUESTED',
      title: 'New Time-Off Request',
    });

    // Brief tick to confirm no cross-room leak to Worker socket
    await new Promise((r) => setTimeout(r, 50));
    expect(workerReceivedLeak).toBe(false);
  });
});