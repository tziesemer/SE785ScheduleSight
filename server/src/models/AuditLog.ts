/**
 * @fileoverview Defines the AuditLog model for logging actions performed on resources in the system.
 * @module models/AuditLog
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose, { Schema, Types } from 'mongoose'

export interface IAuditLog {
  occurredAt: Date
  requestId: string
  actorAccountId: Types.ObjectId
  actorRole: string
  action: string
  resourceType: string
  resourceId: string
  changes: Record<string, { before?: unknown; after?: unknown }>
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    occurredAt: { type: Date, default: Date.now, index: true },
    requestId: { type: String, required: true, index: true },
    actorAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
      index: true,
    },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, required: true },
    changes: { type: Schema.Types.Mixed, required: true },
  },
  { versionKey: false }
)

auditLogSchema.index({ resourceType: 1, resourceId: 1, occurredAt: -1 })
auditLogSchema.index({ occurredAt: -1, actorAccountId: 1, action: 1, resourceType: 1 })

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema)
