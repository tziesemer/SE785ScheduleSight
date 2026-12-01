/**
 * @fileoverview Provides utility functions for recording and managing audit logs for database changes, including capturing before-and-after states, filtering sensitive fields, and supporting transactional logging with request context.
 * @module utils/auditTrail
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { Types } from 'mongoose'
import type { ClientSession } from 'mongoose'
import type { Request } from 'express'
import { AuditLog } from '../models/AuditLog'
import logger from './logger'

type AuditAction = 'create' | 'update' | 'delete'

interface AuditOptions {
  action: AuditAction
  resourceType: string
  resourceId: string
  before?: unknown
  after?: unknown
  session?: ClientSession
  actor?: {
    accountId: string
    role: string
  }
}

type AuditChanges = Record<string, { before?: unknown; after?: unknown }>
type AuditSummary = Record<string, unknown>

const pendingSummaries = new WeakMap<Request, AuditSummary[]>()

const excludedField = /password|token|secret|email|phone|authorization|credential|notes/i
const excludedMetadata = /^(?:_id|__v|createdAt|updatedAt)$/

const toPlainValue = (value: any): any => {
  if (value === null || value === undefined) return value
  if (value instanceof Date) return value.toISOString()
  if (typeof value?.toHexString === 'function') return value.toHexString()
  if (typeof value?.toObject === 'function') {
    return toPlainValue(value.toObject({ depopulate: true, virtuals: false }))
  }
  if (Array.isArray(value)) return value.map(toPlainValue)
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !excludedField.test(key))
        .map(([key, nestedValue]) => [key, toPlainValue(nestedValue)])
    )
  }
  return value
}

const collectChanges = (
  before: any,
  after: any,
  path: string,
  changes: AuditChanges
) => {
  if (path && excludedField.test(path.split('.').pop() || '')) return

  if (Array.isArray(before) || Array.isArray(after)) {
    const beforeArray = Array.isArray(before) ? before : []
    const afterArray = Array.isArray(after) ? after : []
    const length = Math.max(beforeArray.length, afterArray.length)

    for (let index = 0; index < length; index += 1) {
      collectChanges(
        beforeArray[index],
        afterArray[index],
        `${path}[${index}]`,
        changes
      )
    }
    return
  }

  const beforeIsObject = before !== null && typeof before === 'object'
  const afterIsObject = after !== null && typeof after === 'object'
  if (beforeIsObject || afterIsObject) {
    const beforeObject = beforeIsObject ? before : {}
    const afterObject = afterIsObject ? after : {}
    const keys = new Set([...Object.keys(beforeObject), ...Object.keys(afterObject)])

    for (const key of keys) {
      if (excludedMetadata.test(key) || excludedField.test(key)) continue
      collectChanges(
        beforeObject[key],
        afterObject[key],
        path ? `${path}.${key}` : key,
        changes
      )
    }
    return
  }

  if (before !== after && path) {
    changes[path] = {
      ...(before !== undefined ? { before } : {}),
      ...(after !== undefined ? { after } : {}),
    }
  }
}

export const recordAudit = async (req: Request, options: AuditOptions): Promise<void> => {
  const actor = options.actor || (req.user && {
    accountId: String(req.user._id),
    role: req.user.accountType,
  })

  if (!actor) {
    throw new Error('Cannot record an audit event without an authenticated user.')
  }

  const changes: AuditChanges = {}
  collectChanges(
    toPlainValue(options.before),
    toPlainValue(options.after),
    '',
    changes
  )
  if (Object.keys(changes).length === 0) return

  const record = {
    requestId: req.requestId || 'unknown',
    actorAccountId: new Types.ObjectId(actor.accountId),
    actorRole: actor.role,
    action: options.action,
    resourceType: options.resourceType,
    resourceId: options.resourceId,
    changes,
  }

  try {
    await AuditLog.create([record], options.session ? { session: options.session } : {})
  } catch (error) {
    logger.error('audit_persistence_failed', {
      requestId: record.requestId,
      actorAccountId: String(record.actorAccountId),
      action: record.action,
      resourceType: record.resourceType,
      resourceId: record.resourceId,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    })
    throw error
  }

  const summary = {
    requestId: record.requestId,
    actorAccountId: String(record.actorAccountId),
    actorRole: record.actorRole,
    action: record.action,
    resourceType: record.resourceType,
    resourceId: record.resourceId,
    changedFields: Object.keys(changes),
  }

  if (options.session) {
    const summaries = pendingSummaries.get(req) || []
    summaries.push(summary)
    pendingSummaries.set(req, summaries)
  } else {
    logger.audit(summary)
  }
}

export const flushAuditLogs = (req: Request): void => {
  for (const summary of pendingSummaries.get(req) || []) {
    logger.audit(summary)
  }
  pendingSummaries.delete(req)
}

export const discardAuditLogs = (req: Request): void => {
  pendingSummaries.delete(req)
}
