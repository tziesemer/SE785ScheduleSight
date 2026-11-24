/**
 * @fileoverview Unit tests for the auditTrail utility, verifying correct behavior of audit logging, buffering, and redaction of sensitive fields.
 * @module tests/auditTrail.test.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import type { Request } from 'express';
import { recordAudit, flushAuditLogs, discardAuditLogs } from '../../src/utils/auditTrail';
import { AuditLog } from '../../src/models/AuditLog';
import logger from '../../src/utils/logger';

describe('auditTrail utility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('throws if no authenticated user or explicit actor is provided', async () => {
    const req = {} as Request;

    await expect(
      recordAudit(req, {
        action: 'update',
        resourceType: 'Worker',
        resourceId: '123',
        before: { name: 'A' },
        after: { name: 'B' },
      })
    ).rejects.toThrow('Cannot record an audit event without an authenticated user.');
  });

  it('redacts sensitive fields (password, token, email, notes) and ignores metadata fields', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const createSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([] as any);
    const auditLogSpy = vi.spyOn(logger, 'audit').mockImplementation(() => {});

    const req = {
      requestId: 'req-001',
      user: { _id: actorId, accountType: 'Manager' },
    } as unknown as Request;

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Worker',
      resourceId: '507f1f77bcf86cd799439011',
      before: {
        _id: 'same',
        createdAt: '2026-01-01',
        name: 'Jordan',
        email: 'old@example.com',
        password: 'secret1',
        notes: 'private note 1',
        weeklyMaxHours: 32,
      },
      after: {
        _id: 'same',
        createdAt: '2026-01-02',
        name: 'Jordan',
        email: 'new@example.com',
        password: 'secret2',
        notes: 'private note 2',
        weeklyMaxHours: 40,
      },
    });

    expect(createSpy).toHaveBeenCalledOnce();
    const savedRecord = (createSpy.mock.calls[0][0] as any)[0];
    expect(savedRecord.changes).toEqual({
      weeklyMaxHours: { before: 32, after: 40 },
    });
    expect(auditLogSpy).toHaveBeenCalledOnce();
  });

  it('skips AuditLog.create when there are no effective field diffs', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const createSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([] as any);

    const req = {
      user: { _id: actorId, accountType: 'Admin' },
    } as unknown as Request;

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Shift',
      resourceId: '507f1f77bcf86cd799439011',
      before: { status: 'draft', updatedAt: '2026-01-01' },
      after: { status: 'draft', updatedAt: '2026-01-02' },
    });

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('buffers audit summaries during a Mongoose session until flushAuditLogs is called', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const mockSession = {} as mongoose.ClientSession;
    vi.spyOn(AuditLog, 'create').mockResolvedValue([] as any);
    const auditLogSpy = vi.spyOn(logger, 'audit').mockImplementation(() => {});

    const req = {
      requestId: 'req-tx-1',
      user: { _id: actorId, accountType: 'Manager' },
    } as unknown as Request;

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Manager',
      resourceId: '507f1f77bcf86cd799439011',
      after: { name: 'Sarah Connor', userID: 'MGR-001' },
      session: mockSession,
    });

    // Not emitted yet while transaction is open
    expect(auditLogSpy).not.toHaveBeenCalled();

    // Emitted once flushed on commit
    flushAuditLogs(req);
    expect(auditLogSpy).toHaveBeenCalledOnce();

    // Second flush is a no-op
    flushAuditLogs(req);
    expect(auditLogSpy).toHaveBeenCalledOnce();
  });

  it('drops staged summaries when discardAuditLogs is called on rollback', async () => {
    const actorId = new mongoose.Types.ObjectId();
    const mockSession = {} as mongoose.ClientSession;
    vi.spyOn(AuditLog, 'create').mockResolvedValue([] as any);
    const auditLogSpy = vi.spyOn(logger, 'audit').mockImplementation(() => {});

    const req = {
      requestId: 'req-tx-2',
      user: { _id: actorId, accountType: 'Manager' },
    } as unknown as Request;

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Worker',
      resourceId: '507f1f77bcf86cd799439011',
      after: { name: 'Alex Rivera', userID: 'WRK-002' },
      session: mockSession,
    });

    discardAuditLogs(req);
    flushAuditLogs(req);

    expect(auditLogSpy).not.toHaveBeenCalled();
  });
});