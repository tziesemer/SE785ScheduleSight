/**
 * @fileoverview Integration tests for the full scheduling lifecycle, including authentication, worker creation, shift scheduling, and peer swap approval.
 * @module tests/integration/schedulingLifecycle.integration.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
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
import { Manager } from '../../src/models/Profiles';
import Account from '../../src/models/Account';
import { AuditLog } from '../../src/models/AuditLog';

vi.mock('../../src/utils/emailService', () => ({
  sendWorkerWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendScheduleNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('ScheduleSight End-to-End API Integration Suite', () => {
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

  const seedManagerAndLogin = async () => {
    const managerProfile = await Manager.create({
      userID: 'MGR-001',
      name: 'Ada Lovelace',
      email: 'ada@schedulesight.test',
    });

    const hashedPassword = await bcrypt.hash('TempPass123!', 10);
    await Account.create({
      username: 'ada',
      password: hashedPassword,
      accountStatus: 'active',
      accountType: 'Manager',
      profile: managerProfile._id,
      mustChangePassword: true,
    });

    const initialLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'ada', password: 'TempPass123!' })
      .expect(200);

    expect(initialLogin.body.mustChangePassword).toBe(true);

    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .send({
        tempToken: initialLogin.body.tempToken,
        newPassword: 'StrongManagerPassword123!',
      })
      .expect(200);

    return { token: changeRes.body.token as string, managerProfile };
  };

  it('completes auth password reset, transactional worker creation, shift scheduling, dynamic hours, and peer swap approval', async () => {
    const { token: managerToken } = await seedManagerAndLogin();

    // 1. Create a Proficiency
    const profRes = await request(app)
      .post('/api/proficiencies')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'CNC Milling' })
      .expect(201);
    const proficiencyId = profRes.body._id;

    // 2. Create two Workstations & reorder them
    const ws1 = await request(app)
      .post('/api/workstations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'CNC Station A', priorityOrder: 1, categoryTags: ['Machining'] })
      .expect(201);

    const ws2 = await request(app)
      .post('/api/workstations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'CNC Station B', priorityOrder: 2, categoryTags: ['Machining'] })
      .expect(201);

    const reorderRes = await request(app)
      .put('/api/workstations/reorder')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ orderedIds: [ws2.body._id, ws1.body._id] })
      .expect(200);

    expect(reorderRes.body[0]._id).toBe(ws2.body._id);
    expect(reorderRes.body[0].priorityOrder).toBe(1);

    // 3. Create two Workers via multi-document transaction + sequential Counter
    const worker1Res = await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Grace Hopper',
        email: 'grace@schedulesight.test',
        username: 'ghopper',
        designation: 'Machinist',
        weeklyMaxHours: 40,
        proficiencies: [proficiencyId],
      })
      .expect(201);

    const worker2Res = await request(app)
      .post('/api/workers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Alan Turing',
        email: 'alan@schedulesight.test',
        username: 'aturing',
        designation: 'Machinist',
        weeklyMaxHours: 40,
        proficiencies: [proficiencyId],
      })
      .expect(201);

    expect(worker1Res.body.worker.userID).toBe('WRK-001');
    expect(worker2Res.body.worker.userID).toBe('WRK-002');
    const worker1Id = worker1Res.body.worker._id;
    const worker2Id = worker2Res.body.worker._id;

    await Account.updateMany(
      { profile: { $in: [worker1Id, worker2Id] } },
      { $set: { mustChangePassword: false } }
    );

    // 4. Create Morning Shift (Worker 1) & Afternoon Shift (Worker 2)
    const morningStart = '2026-11-27T08:00:00.000Z';
    const morningEnd = '2026-11-27T16:00:00.000Z'; // 8 hours
    const afternoonStart = '2026-11-28T08:00:00.000Z';
    const afternoonEnd = '2026-11-28T16:00:00.000Z'; // 8 hours

    const shift1Res = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Friday Shift', startsAt: morningStart, endsAt: morningEnd })
      .expect(201);
    const shift1Id = shift1Res.body._id;

    const shift2Res = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Saturday Shift', startsAt: afternoonStart, endsAt: afternoonEnd })
      .expect(201);
    const shift2Id = shift2Res.body._id;

    const addWs1Res = await request(app)
      .post(`/api/shifts/${shift1Id}/workstations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workstationId: ws2.body._id,
        requiredWorkers: 1,
        startsAt: morningStart,
        endsAt: morningEnd,
      })
      .expect(201);
    const ws1AssignmentId = addWs1Res.body.workstationAssignments[0]._id;

    const addWs2Res = await request(app)
      .post(`/api/shifts/${shift2Id}/workstations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workstationId: ws2.body._id,
        requiredWorkers: 1,
        startsAt: afternoonStart,
        endsAt: afternoonEnd,
      })
      .expect(201);
    const ws2AssignmentId = addWs2Res.body.workstationAssignments[0]._id;

    // 5. Assign Worker 1 to Shift 1 and Worker 2 to Shift 2
    const assign1Res = await request(app)
      .post(`/api/shifts/${shift1Id}/workstations/${ws1AssignmentId}/assignments`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workerId: worker1Id,
        startsAt: morningStart,
        endsAt: morningEnd,
        breakMinutes: 0,
      })
      .expect(201);
    const assignment1Id = assign1Res.body.workstationAssignments[0].assignments[0]._id;

    const assign2Res = await request(app)
      .post(`/api/shifts/${shift2Id}/workstations/${ws2AssignmentId}/assignments`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        workerId: worker2Id,
        startsAt: afternoonStart,
        endsAt: afternoonEnd,
        breakMinutes: 0,
      })
      .expect(201);
    const assignment2Id = assign2Res.body.workstationAssignments[0].assignments[0]._id;

    // 6. Verify RBAC blocks Worker 1 from creating shifts (403)
    const worker1Account = await Account.findOne({ profile: worker1Id });
    const worker1Token = jwt.sign(
      { accountId: worker1Account!._id, accountType: 'Worker', profileId: worker1Id },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ name: 'Unauthorized Shift', startsAt: morningStart, endsAt: morningEnd })
      .expect(403);

    // 7. Verify dynamic future scheduled hours & remaining weekly capacity on GET /api/workers/:id
    const worker1ProfileRes = await request(app)
      .get(`/api/workers/${worker1Id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .query({
        start: '2026-11-27T00:00:00.000Z',
        end: '2026-11-29T23:59:59.999Z',
      })
      .expect(200);

    expect(worker1ProfileRes.body.worker.currentScheduledMinutes).toBe(480);
    expect(worker1ProfileRes.body.worker.currentScheduledHours).toBe(8);
    expect(worker1ProfileRes.body.worker.remainingWeeklyCapacity).toBe(32);

    // 8. Publish both shifts
    await request(app)
      .post(`/api/shifts/${shift1Id}/publish`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    await request(app)
      .post(`/api/shifts/${shift2Id}/publish`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    // 9. Worker 1 submits a 2-way Swap Request with Worker 2
    const swapRes = await request(app)
      .post('/api/schedule-requests/swap')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        targetWorkerId: worker2Id,
        requesterAssignment: {
          shiftId: shift1Id,
          workstationAssignmentId: ws1AssignmentId,
          assignmentId: assignment1Id,
        },
        targetAssignment: {
          shiftId: shift2Id,
          workstationAssignmentId: ws2AssignmentId,
          assignmentId: assignment2Id,
        },
        reason: 'Doctor appointment',
      })
      .expect(201);

    const requestId = swapRes.body.request._id;
    expect(swapRes.body.request.status).toBe('peer_pending');

    // 10. Worker 2 accepts the peer swap -> status transitions to 'pending'
    const worker2Account = await Account.findOne({ profile: worker2Id });
    const worker2Token = jwt.sign(
      { accountId: worker2Account!._id, accountType: 'Worker', profileId: worker2Id },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    const peerAcceptRes = await request(app)
      .patch(`/api/schedule-requests/${requestId}/peer-action`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ action: 'accept' })
      .expect(200);

    expect(peerAcceptRes.body.request.status).toBe('pending');

    // 11. Manager approves the swap -> verifies atomic shift reassignment in MongoDB
    const managerApproveRes = await request(app)
      .patch(`/api/schedule-requests/${requestId}/review`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ decision: 'approve' })
      .expect(200);

    expect(managerApproveRes.body.request.status).toBe('approved');

    // Confirm Shift 1 now belongs to Worker 2 and Shift 2 now belongs to Worker 1
    const updatedShift1 = await request(app)
      .get(`/api/shifts/${shift1Id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const updatedShift1WorkerId =
      updatedShift1.body.workstationAssignments[0].assignments[0].workerId._id ||
      updatedShift1.body.workstationAssignments[0].assignments[0].workerId;
    expect(String(updatedShift1WorkerId)).toBe(String(worker2Id));

    const updatedShift2 = await request(app)
      .get(`/api/shifts/${shift2Id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const updatedShift2WorkerId =
      updatedShift2.body.workstationAssignments[0].assignments[0].workerId._id ||
      updatedShift2.body.workstationAssignments[0].assignments[0].workerId;
    expect(String(updatedShift2WorkerId)).toBe(String(worker1Id));

    // Confirm AuditLogs were persisted in MongoDB
    const auditCount = await AuditLog.countDocuments();
    expect(auditCount).toBeGreaterThan(0);
  });
});