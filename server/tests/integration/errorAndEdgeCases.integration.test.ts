/**
 * @fileoverview Integration tests for edge cases, error handling, and time-off request mutations in the scheduling system, ensuring correct behavior under various scenarios.
 * @module tests/integration/errorAndEdgeCases.integration.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {
  getTestApp,
  startInMemoryMongo,
  clearDatabase,
  stopInMemoryMongo,
} from './setup';
import { Manager, Worker } from '../../src/models/Profiles';
import Account from '../../src/models/Account';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendAccountSetupEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('ScheduleSight Integration: Edge Cases, Conflicts & Time-Off Mutations', () => {
  const app = getTestApp();

  beforeAll(async () => {
    await startInMemoryMongo();
  }, 60000);

  afterAll(async () => {
    await stopInMemoryMongo();
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  const seedManagerToken = async () => {
    const manager = await Manager.create({
      userID: 'MGR-001',
      name: 'Grace Manager',
      email: 'mgr@schedulesight.test',
    });

    const password = await bcrypt.hash('ValidPassword123!', 10);
    const account = await Account.create({
      username: 'mgr',
      password,
      accountStatus: 'active',
      accountType: 'Manager',
      profile: manager._id,
      mustChangePassword: false,
    });

    return jwt.sign(
      { accountId: account._id, accountType: 'Manager', profileId: manager._id },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );
  };

  it('rejects duplicate worker username and email with 409 without creating partial records', async () => {
    const managerToken = await seedManagerToken();

    await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Linus Torvalds',
        email: 'linus@schedulesight.test',
        username: 'ltorvalds',
        designation: 'Operator',
      })
      .expect(201);

    // Duplicate username
    await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Another Person',
        email: 'other@schedulesight.test',
        username: 'ltorvalds',
        designation: 'Operator',
      })
      .expect(409);

    // Duplicate email
    await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Another Person',
        email: 'linus@schedulesight.test',
        username: 'uniqueuser',
        designation: 'Operator',
      })
      .expect(409);

    const workerCount = await Worker.countDocuments();
    expect(workerCount).toBe(1);
  });

  it('blocks double-booking a worker across overlapping shifts with 409', async () => {
    const managerToken = await seedManagerToken();

    const ws = await request(app)
      .post('/api/workstations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Assembly Line 1', priorityOrder: 1 })
      .expect(201);

    const workerRes = await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Margaret Hamilton',
        email: 'margaret@schedulesight.test',
        username: 'mhamilton',
        designation: 'Lead',
      })
      .expect(201);
    const workerId = workerRes.body.worker._id;
    const baseDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const shiftAStart = baseDay.toISOString();
    const shiftAEnd = new Date(baseDay.getTime() + 8 * 60 * 60 * 1000).toISOString(); // 8 hrs
    const shiftBStart = new Date(baseDay.getTime() + 4 * 60 * 60 * 1000).toISOString(); // overlaps by 4 hrs
    const shiftBEnd = new Date(baseDay.getTime() + 12 * 60 * 60 * 1000).toISOString();

    // Shift A: 08:00 - 16:00
    const shiftA = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Shift A',
        startsAt: shiftAStart,
        endsAt: shiftAEnd,
      })
      .expect(201);

    const wsReqA = await request(app)
      .post(`/api/shifts/${shiftA.body._id}/workstations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workstationId: ws.body._id,
        requiredWorkers: 2,
        startsAt: shiftAStart,
        endsAt: shiftAEnd,
      })
      .expect(201);

    await request(app)
      .post(
        `/api/shifts/${shiftA.body._id}/workstations/${wsReqA.body.workstationAssignments[0]._id}/assignments`
      )
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workerId,
        startsAt: shiftAStart,
        endsAt: shiftAEnd,
      })
      .expect(201);

    // Shift B: 12:00 - 20:00 (overlaps Shift A by 4 hours)
    const shiftB = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Shift B',
        startsAt: shiftBStart,
        endsAt: shiftBEnd,
      })
      .expect(201);

    const wsReqB = await request(app)
      .post(`/api/shifts/${shiftB.body._id}/workstations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workstationId: ws.body._id,
        requiredWorkers: 2,
        startsAt: shiftBStart,
        endsAt: shiftBEnd,
      })
      .expect(201);

    const conflictRes = await request(app)
      .post(
        `/api/shifts/${shiftB.body._id}/workstations/${wsReqB.body.workstationAssignments[0]._id}/assignments`
      )
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workerId,
        startsAt: shiftBStart,
        endsAt: shiftBEnd,
      })
      .expect(409);

    expect(conflictRes.body.message).toBe('Worker has an overlapping assignment in another shift.');
  });

  it('updates workedHours, approves time-off request, and atomically removes worker from shift', async () => {
    const managerToken = await seedManagerToken();

    
    const ws = await request(app)
      .post('/api/workstations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Packaging', priorityOrder: 1 })
      .expect(201);

    const workerRes = await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Katherine Johnson',
        email: 'kjohnson@schedulesight.test',
        username: 'kjohnson',
        designation: 'Specialist',
        weeklyMaxHours: 40,
      })
      .expect(201);
    const workerId = workerRes.body.worker._id;
    const shiftStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const shiftEnd = new Date(shiftStart.getTime() + 8 * 60 * 60 * 1000); // 8 hours
    const windowStart = new Date(shiftStart.getTime() - 60 * 60 * 1000).toISOString();
    const windowEnd = new Date(shiftEnd.getTime() + 24 * 60 * 60 * 1000).toISOString();

    const shiftRes = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Weekend Shift',
        startsAt: shiftStart.toISOString(),
        endsAt: shiftEnd.toISOString(), // 8 hours
      })
      .expect(201);
    const shiftId = shiftRes.body._id;

    const wsReqRes = await request(app)
      .post(`/api/shifts/${shiftId}/workstations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workstationId: ws.body._id,
        requiredWorkers: 1,
        startsAt: shiftStart.toISOString(),
        endsAt: shiftEnd.toISOString(),
      })
      .expect(201);
    const wsAssignmentId = wsReqRes.body.workstationAssignments[0]._id;

    const assignRes = await request(app)
      .post(`/api/shifts/${shiftId}/workstations/${wsAssignmentId}/assignments`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workerId,
        startsAt: shiftStart.toISOString(),
        endsAt: shiftEnd.toISOString(),
      })
      .expect(201);
    const assignmentId = assignRes.body.workstationAssignments[0].assignments[0]._id;

    // 1. Patch workedHours (set 10, then increment 2.5 -> 12.5 worked + 8 scheduled = 19.5 remaining)
    await request(app)
      .patch(`/api/workers/${workerId}/worked-hours`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ workedHours: 10, mode: 'set' })
      .expect(200);

    const incRes = await request(app)
      .patch(`/api/workers/${workerId}/worked-hours`)
      .set('Authorization', `Bearer ${managerToken}`)
      .query({
        start: windowStart,
        end: windowEnd,
      })
      .send({ workedHours: 2.5, mode: 'increment' })
      .expect(200);

    expect(incRes.body.worker.workedHours).toBe(12.5);
    expect(incRes.body.worker.currentScheduledHours).toBe(8);
    expect(incRes.body.worker.remainingWeeklyCapacity).toBe(19.5);

    // 2. Worker submits a Time-Off Request
    const workerAccount = await Account.findOne({ profile: workerId });
    const workerToken = jwt.sign(
      { accountId: workerAccount!._id, accountType: 'Worker', profileId: workerId },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    const timeOffRes = await request(app)
      .post('/api/schedule-requests/time-off')
      .set('Authorization', `Bearer ${workerToken}`)
      .send({
        shiftId,
        affectedAssignmentIds: [
          { requirementId: wsAssignmentId, assignmentId },
        ],
        reason: 'Family event',
      })
      .expect(201);

    const timeOffId = timeOffRes.body.request._id;
    expect(timeOffRes.body.request.status).toBe('pending');

    // 3. Manager approves Time-Off Request -> pulls worker from shift subdocument
    await request(app)
      .patch(`/api/schedule-requests/${timeOffId}/review`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ decision: 'approve' })
      .expect(200);

    // Verify shift assignments array is now empty and worker's scheduled hours dropped to 0
    const updatedShift = await request(app)
      .get(`/api/shifts/${shiftId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    expect(updatedShift.body.workstationAssignments[0].assignments).toHaveLength(0);

    const workerAfter = await request(app)
      .get(`/api/workers/${workerId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .query({
        start: windowStart,
        end: windowEnd,
      })
      .expect(200);

    expect(workerAfter.body.worker.workedHours).toBe(0);
    expect(workerAfter.body.worker.currentScheduledHours).toBe(0);
    expect(workerAfter.body.worker.remainingWeeklyCapacity).toBe(40);
  });
});