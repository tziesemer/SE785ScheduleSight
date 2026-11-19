import type { Request, Response } from 'express'
import mongoose from 'mongoose'
import { Account } from '../models/Account'
import { AuditLog } from '../models/AuditLog'

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const parseDate = (value: unknown, endOfDay = false): Date | null => {
  if (typeof value !== 'string' || !value.trim()) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    if (Number.isNaN(date.getTime())) return null
    if (date.toISOString().slice(0, 10) !== value) return null
    return date
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const flattenChanges = (
  changes: Record<string, { before?: unknown; after?: unknown }> | undefined
) => {
  if (!changes) return []

  return Object.entries(changes).map(([field, change]) => ({
    field,
    before: change?.before ?? null,
    after: change?.after ?? null,
  }))
}

export const listAuditLogs = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      startDate,
      endDate,
      resourceType,
      action,
      actorAccountId,
      actorRole,
      search,
      page = '1',
      limit = '50',
    } = req.query

    const pageNumber = Math.max(1, Number.parseInt(String(page), 10) || 1)
    const limitNumber = Math.max(1, Math.min(500, Number.parseInt(String(limit), 10) || 50))
    const skip = (pageNumber - 1) * limitNumber

    const filter: Record<string, unknown> = {}
    const start = parseDate(startDate)
    const end = parseDate(endDate, true)

    if (startDate && !start) {
      res.status(400).json({ message: 'startDate must be a valid ISO-8601 date or YYYY-MM-DD value.' })
      return
    }
    if (endDate && !end) {
      res.status(400).json({ message: 'endDate must be a valid ISO-8601 date or YYYY-MM-DD value.' })
      return
    }
    if (start && end && start > end) {
      res.status(400).json({ message: 'startDate must be earlier than or equal to endDate.' })
      return
    }
    if (start || end) {
      filter.occurredAt = {
        ...(start ? { $gte: start } : {}),
        ...(end ? { $lte: end } : {}),
      }
    }

    if (resourceType) {
      const allowedResourceTypes = [
        'Account',
        'Manager',
        'Worker',
        'Workstation',
        'Proficiency',
        'Shift',
        'ScheduleRequest',
        'Notification',
      ]
      if (!allowedResourceTypes.includes(String(resourceType))) {
        res.status(400).json({ message: 'Invalid resourceType.' })
        return
      }
      filter.resourceType = String(resourceType)
    }

    if (action) {
      if (!['create', 'update', 'delete'].includes(String(action))) {
        res.status(400).json({ message: 'action must be create, update, or delete.' })
        return
      }
      filter.action = String(action)
    }

    if (actorAccountId) {
      if (!mongoose.Types.ObjectId.isValid(String(actorAccountId))) {
        res.status(400).json({ message: 'actorAccountId must be a valid account ObjectId.' })
        return
      }
      filter.actorAccountId = new mongoose.Types.ObjectId(String(actorAccountId))
    }

    if (actorRole) {
      if (!['Manager', 'Admin', 'Worker'].includes(String(actorRole))) {
        res.status(400).json({ message: 'actorRole must be Manager, Admin, or Worker.' })
        return
      }
      filter.actorRole = String(actorRole)
    }

    if (search) {
      const term = String(search).trim()
      if (!term) {
        res.status(400).json({ message: 'search cannot be empty.' })
        return
      }

      const matchingAccounts = await Account.find(
        { username: new RegExp(escapeRegex(term), 'i') },
        { _id: 1 }
      ).lean()
      const escapedTerm = escapeRegex(term)

      const searchFilter: Record<string, unknown>[] = [
        { requestId: new RegExp(escapedTerm, 'i') },
        { resourceId: new RegExp(escapedTerm, 'i') },
        { resourceType: new RegExp(escapedTerm, 'i') },
        { action: new RegExp(escapedTerm, 'i') },
      ]

      if (matchingAccounts.length > 0) {
        searchFilter.push({
          actorAccountId: {
            $in: matchingAccounts.map((account) => account._id),
          },
        })
      }
      if (mongoose.Types.ObjectId.isValid(term)) {
        searchFilter.push({ actorAccountId: new mongoose.Types.ObjectId(term) })
      }

      filter.$or = searchFilter
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ occurredAt: -1 })
        .skip(skip)
        .limit(limitNumber)
        .populate('actorAccountId', 'username accountType')
        .lean(),
      AuditLog.countDocuments(filter),
    ])

    res.status(200).json({
      count: logs.length,
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
      logs: logs.map((log) => {
        const actor = log.actorAccountId as unknown as
          | { _id: mongoose.Types.ObjectId; username: string; accountType: string }
          | mongoose.Types.ObjectId
          | null

        const actorAccountId =
          actor && typeof actor === 'object' && '_id' in actor
            ? String(actor._id)
            : String(actor || '')

        return {
          occurredAt: log.occurredAt,
          requestId: log.requestId,
          actorAccountId,
          actorUsername:
            actor && typeof actor === 'object' && 'username' in actor
              ? actor.username
              : null,
          actorRole: log.actorRole,
          action: log.action,
          resourceType: log.resourceType,
          resourceId: log.resourceId,
          changedFields: flattenChanges(
            log.changes as Record<string, { before?: unknown; after?: unknown }>
          ),
        }
      }),
    })
  } catch (error) {
    res.status(500).json({ message: 'Failed to retrieve audit logs.' })
  }
}
