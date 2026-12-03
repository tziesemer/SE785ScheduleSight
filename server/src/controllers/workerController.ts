/**
 * @fileoverview Controller for managing worker profiles and related operations.
 * @module controllers/workerController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.7
 */

import { Request, Response } from 'express';
import mongoose, { ClientSession } from 'mongoose';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Worker } from '../models/Profiles';
import { Account } from '../models/Account';
import { Proficiency } from '../models/Proficiency';
import { Shift } from '../models/shift';
import { getNextCustomId } from '../models/Counter';
import { sendWorkerWelcomeEmail } from '../utils/emailService';
import { discardAuditLogs, flushAuditLogs, recordAudit } from '../utils/auditTrail';
import { aggregateWorkerStats, ShiftLog } from '../utils/aggregateWorkerStats';
import { getAssignmentMinutes } from '../utils/shiftValidation';
import {
  resolveFutureWeekWindow,
  getClippedAssignmentMinutes,
  getFutureScheduledHoursForWorker,
  getCompletedHoursForWorker,
} from '../utils/workedHours';

// ---------------------------------------------------------------------------
// HELPER: Resolve Proficiency IDs (Find existing or create new on the fly)
// Accepts: Array of ObjectIds, strings (names or IDs), or objects ({ name: '...' })
// ---------------------------------------------------------------------------
const resolveProficiencyIds = async (
  items: any[],
  req: Request,
  session?: ClientSession
): Promise<mongoose.Types.ObjectId[]> => {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const resolvedIds: mongoose.Types.ObjectId[] = [];

  for (const item of items) {
    if (!item) continue;

    const normalizedItem =
      typeof item === 'object' && mongoose.Types.ObjectId.isValid(item._id)
        ? String(item._id)
        : item;

    // Case A: Valid MongoDB ObjectId passed directly
    if (mongoose.Types.ObjectId.isValid(normalizedItem) && String(normalizedItem).length === 24) {
      const proficiency = await Proficiency.findById(
        String(normalizedItem),
        null,
        session ? { session } : {}
      );
      if (!proficiency) {
        throw new Error(`Proficiency not found: ${String(normalizedItem)}`);
      }
      resolvedIds.push(proficiency._id as mongoose.Types.ObjectId);
      continue;
    }

    // Case B: Name provided as a string or an object { name: "..." }
    const name = typeof item === 'string' ? item.trim() : item.name?.trim();
    if (!name) continue;

    // Search case-insensitively for an existing proficiency
    let profDoc = await Proficiency.findOne(
      { name: new RegExp(`^${name}$`, 'i') },
      null,
      session ? { session } : {}
    );

    // If not found, create it on the fly
    if (!profDoc) {
      const [created] = await Proficiency.create(
        [{ name }],
        session ? { session } : {}
      );
      profDoc = created;
      await recordAudit(req, {
        action: 'create',
        resourceType: 'Proficiency',
        resourceId: String(profDoc._id),
        after: profDoc,
        session,
      });
    }

    resolvedIds.push(profDoc._id as mongoose.Types.ObjectId);
  }

  // Deduplicate ObjectIds
  const uniqueIdStrings = Array.from(new Set(resolvedIds.map(id => id.toString())));
  return uniqueIdStrings.map(id => new mongoose.Types.ObjectId(id));
};

// ---------------------------------------------------------------------------
// HELPER: Batch-compute future scheduled minutes for a list of worker IDs
// ---------------------------------------------------------------------------
const getFutureScheduledMinutesMap = async (
  workerIds: mongoose.Types.ObjectId[],
  windowStart: Date,
  windowEnd: Date
): Promise<Map<string, number>> => {
  const minutesMap = new Map<string, number>();
  if (workerIds.length === 0 || windowEnd <= windowStart) return minutesMap;

  const idSet = new Set(workerIds.map((id) => id.toString()));

  const shifts = await Shift.find(
    {
      status: { $nin: ['cancelled', 'completed'] },
      startsAt: { $lt: windowEnd },
      endsAt: { $gt: windowStart },
      'workstationAssignments.assignments': {
        $elemMatch: {
          workerId: { $in: workerIds },
          status: { $nin: ['cancelled', 'completed', 'no_show'] },
          endsAt: { $gt: windowStart },
          startsAt: { $lt: windowEnd },
        },
      },
    },
    { workstationAssignments: 1 }
  ).lean();

  for (const shift of shifts) {
    for (const req of shift.workstationAssignments || []) {
      for (const assignment of req.assignments || []) {
        const wId = assignment.workerId?.toString();
        if (
          wId &&
          idSet.has(wId) &&
          !['cancelled', 'completed', 'no_show'].includes(assignment.status)
        ) {
          const mins = getClippedAssignmentMinutes(assignment, windowStart, windowEnd);
          minutesMap.set(wId, (minutesMap.get(wId) || 0) + mins);
        }
      }
    }
  }

  return minutesMap;
};


// ---------------------------------------------------------------------------
// HELPER: Enrich a worker object with computed future scheduled hours and remaining weekly capacity
// ---------------------------------------------------------------------------
const getCompletedMinutesMap = async (
  workerIds: mongoose.Types.ObjectId[],
  weekStart: Date,
  windowEnd: Date
): Promise<Map<string, number>> => {
  const minutesMap = new Map<string, number>();
  if (workerIds.length === 0 || windowEnd <= weekStart) return minutesMap;

  const idSet = new Set(workerIds.map((id) => id.toString()));

  const shifts = await Shift.find(
    {
      status: 'completed',
      startsAt: { $lt: windowEnd },
      endsAt: { $gt: weekStart },
      'workstationAssignments.assignments': {
        $elemMatch: {
          workerId: { $in: workerIds },
          status: 'completed',
          endsAt: { $gt: weekStart },
          startsAt: { $lt: windowEnd },
        },
      },
    },
    { workstationAssignments: 1 }
  ).lean();

  for (const shift of shifts) {
    for (const req of shift.workstationAssignments || []) {
      for (const assignment of req.assignments || []) {
        const wId = assignment.workerId?.toString();
        if (wId && idSet.has(wId) && assignment.status === 'completed') {
          const mins = getClippedAssignmentMinutes(assignment, weekStart, windowEnd);
          minutesMap.set(wId, (minutesMap.get(wId) || 0) + mins);
        }
      }
    }
  }

  return minutesMap;
};

// ---------------------------------------------------------------------------
// HELPER: Attach computed future scheduled hours & remaining capacity to worker,
// and strip accommodations unless caller is Manager or Admin (PROFILE-6 / BR-5)
// ---------------------------------------------------------------------------
const enrichWorkerWithHours = (
  workerObj: any,
  futureScheduledMinutes: number,
  callerRole?: string,
  completedMinutes?: number
) => {
  const futureScheduledHours = Number((futureScheduledMinutes / 60).toFixed(2));
  const resolvedCompletedMinutes =
    completedMinutes !== undefined
      ? completedMinutes
      : Math.round(Number(workerObj.workedHours ?? 0) * 60);
  const workedHours = Number((resolvedCompletedMinutes / 60).toFixed(2));
  const weeklyMaxHours = Number(workerObj.weeklyMaxHours ?? 40);

  const enriched: Record<string, any> = {
    ...workerObj,
    workedMinutes: resolvedCompletedMinutes,
    workedHours,
    currentScheduledMinutes: futureScheduledMinutes,
    currentScheduledHours: futureScheduledHours,
    remainingWeeklyCapacity: Number(
      Math.max(0, weeklyMaxHours - workedHours - futureScheduledHours).toFixed(2)
    ),
  };

  if (callerRole !== 'Manager' && callerRole !== 'Admin') {
    delete enriched.accommodations;
  }

  return enriched;
};

// ---------------------------------------------------------------------------
// 1. CREATE WORKER (Creates Worker Profile + Login Account)
// ---------------------------------------------------------------------------
export const createWorker = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  session.startTransaction();
  const tempPassword = crypto.randomBytes(8).toString('base64').replace(/[^a-zA-Z0-9]/g, 'x');

  try {
    const {
      name,
      email,
      designation,
      weeklyMinHours = 0,
      weeklyMaxHours = 40,
    } = req.body;

    // Support both lowercase and uppercase payloads
    const username = req.body.username || (email ? email.split('@')[0] : undefined);
    const proficienciesInput = req.body.proficiencies ?? req.body.Proficiencies ?? [];
    const accommodationsInput = req.body.accommodations ?? req.body.Accommodations ?? [];

    // Validate only truly required scalar fields
    if (!name || !email || !username || !designation) {
      res.status(400).json({
        message: 'Missing required worker or account fields (name, email, username, designation).',
      });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // Check for duplicate username
    const existingAccount = await Account.findOne({ username: username.toLowerCase() });
    if (existingAccount) {
      res.status(409).json({ message: `Username "${username}" is already in use.` });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // Check email duplication
    const existingWorker = await Worker.findOne({ email: email.toLowerCase() }).session(session);
    if (existingWorker) {
      res.status(409).json({ message: 'A worker with this email already exists.' });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // 1. Generate guaranteed unique sequential ID
    const generatedUserId = await getNextCustomId('worker', 'WRK', 3, session);

    // 2. Resolve / Create proficiencies
    const resolvedProficiencyIds = await resolveProficiencyIds(proficienciesInput, req, session);

    // 3. Normalize accommodations
    const cleanAccommodations = Array.isArray(accommodationsInput)
      ? accommodationsInput.map(String).map(s => s.trim()).filter(Boolean)
      : [];

    // 4. Create Worker Profile
    const [newWorker] = await Worker.create(
      [
        {
          userID: generatedUserId,
          name,
          email: email.toLowerCase(),
          designation,
          weeklyMinHours,
          weeklyMaxHours,
          currentScheduledHours: 0,
          workedHours: 0,
          proficiencies: resolvedProficiencyIds,
          accommodations: cleanAccommodations,
          isActive: true,
        },
      ],
      { session }
    );

    // 5. Hash Password & Create Linked Account
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const [newAccount] = await Account.create(
      [
        {
          username: username.toLowerCase(),
          password: hashedPassword,
          accountStatus: 'active',
          accountType: 'Worker',
          profile: newWorker._id,
          mustChangePassword: true,
        },
      ],
      { session }
    );

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Worker',
      resourceId: String(newWorker._id),
      after: newWorker,
      session,
    });
    await recordAudit(req, {
      action: 'create',
      resourceType: 'Account',
      resourceId: String(newAccount._id),
      after: newAccount,
      session,
    });

    await session.commitTransaction();
    flushAuditLogs(req);
    session.endSession();

    // 6. Dispatch welcome email
    try {
      await sendWorkerWelcomeEmail({
        toEmail: email.toLowerCase(),
        name,
        username: username.toLowerCase(),
        tempPassword,
      });
    } catch (emailErr) {
      console.error('Failed to send welcome email to worker:', emailErr);
    }

    res.status(201).json({
      message: 'Worker and login account created successfully.',
      worker: enrichWorkerWithHours(newWorker.toObject(), 0, (req as any).user?.accountType),
    });
  } catch (error: any) {
    await session.abortTransaction();
    discardAuditLogs(req);
    session.endSession();
    console.error('Error creating worker:', error);
    res.status(500).json({ message: error.message || 'Failed to create worker.' });
  }
};

// ---------------------------------------------------------------------------
// 2. GET ALL WORKERS (With dynamic filtering, search, & future scheduled hours)
// ---------------------------------------------------------------------------
export const getWorkers = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      designation,
      search,
      minHours,
      maxHours,
      all,
      start,
      end,
      page = 1,
      limit = 50,
    } = req.query;

    const showAll = all !== undefined && all !== 'false';
    const matchQuery: Record<string, any> = {};

    // Exact filter by designation
    if (designation) {
      matchQuery.designation = designation;
    }

    // Range filter on hours
    if (minHours || maxHours) {
      if (minHours !== undefined && minHours !== '') {
        matchQuery.weeklyMinHours = { $lte: Number(minHours) };
      }
      if (maxHours !== undefined && maxHours !== '') {
        matchQuery.weeklyMaxHours = { $gte: Number(maxHours) };
      }
    }

    // Fuzzy text search
    if (search) {
      const searchRegex = new RegExp(String(search), 'i');
      matchQuery.$or = [{ name: searchRegex }, { email: searchRegex }, { userID: searchRegex }];
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Math.min(100, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    // Build the aggregation pipeline
    const pipeline: any[] = [{ $match: matchQuery }];

    // If '?all' is omitted, join Account and filter out inactive accounts
    if (!showAll) {
      pipeline.push(
        {
          $lookup: {
            from: 'accounts',
            localField: '_id',
            foreignField: 'profile',
            as: 'accountData',
          },
        },
        {
          $unwind: {
            path: '$accountData',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'accountData.accountStatus': { $ne: 'inactive' },
          },
        },
        {
          $project: {
            accountData: 0,
          },
        }
      );
    }

    // Join proficiencies collection so results return { _id, name } objects
    pipeline.push({
      $lookup: {
        from: 'proficiencies',
        localField: 'proficiencies',
        foreignField: '_id',
        as: 'proficiencies',
      },
    });

    // Use $facet to run pagination and total count in a single round-trip
    const [result] = await Worker.aggregate([
      ...pipeline,
      {
        $facet: {
          workers: [{ $sort: { name: 1 } }, { $skip: skip }, { $limit: limitNum }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]);

    const rawWorkers = result.workers || [];
    const total = result.totalCount[0]?.count || 0;

    // Batch-compute future scheduled minutes for the current page of workers
   const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow(start, end);
   const workerIds = rawWorkers.map((w: any) => new mongoose.Types.ObjectId(w._id));
   const [scheduledMinutesMap, completedMinutesMap] = await Promise.all([
     getFutureScheduledMinutesMap(workerIds, windowStart, windowEnd),
     getCompletedMinutesMap(workerIds, weekStart, windowEnd),
   ]);

const callerRole = (req as any).user?.accountType;

const workers = rawWorkers.map((w: any) =>
      enrichWorkerWithHours(
        w,
        scheduledMinutesMap.get(w._id.toString()) || 0,
        callerRole,
        completedMinutesMap.get(w._id.toString()) || 0
      )
    );

    res.status(200).json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: workers.length,
      scheduleWindow: {
        weekStart: weekStart.toISOString(),
        start: windowStart.toISOString(),
        end: windowEnd.toISOString(),
      },
      workers,
    });
  } catch (error: any) {
    console.error('Error fetching workers:', error);
    res.status(500).json({ message: 'Failed to retrieve workers.' });
  }
};

// ---------------------------------------------------------------------------
// 3. GET SINGLE WORKER BY ID (Includes future scheduled hours for timeframe)
// ---------------------------------------------------------------------------
export const getWorkerById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { start, end } = req.query;

    // Supports querying by either Mongo _id or custom business userID
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const worker = await Worker.findOne(query)
      .populate('proficiencies', 'name')
      .lean();

    if (!worker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    const { weekStart, windowStart, windowEnd } = resolveFutureWeekWindow(start, end);
    const [{ futureScheduledMinutes }, { workedMinutes }] = await Promise.all([
      getFutureScheduledHoursForWorker(
        worker._id as mongoose.Types.ObjectId,
        windowStart,
        windowEnd
      ),
      getCompletedHoursForWorker(
        worker._id as mongoose.Types.ObjectId,
        weekStart,
        windowEnd
      ),
    ]);

    res.status(200).json({
      scheduleWindow: {
        weekStart: weekStart.toISOString(),
        start: windowStart.toISOString(),
        end: windowEnd.toISOString(),
      },
      worker: enrichWorkerWithHours(
        worker,
        futureScheduledMinutes,
        (req as any).user?.accountType,
        workedMinutes
      ),
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to retrieve worker.' });
  }
};

// ---------------------------------------------------------------------------
// 4. UPDATE WORKER PROFILE
// ---------------------------------------------------------------------------
export const updateWorker = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const allowedUpdates = [
      'name',
      'email',
      'designation',
      'weeklyMinHours',
      'weeklyMaxHours',
      'currentScheduledHours',
      'workedHours',
      'accommodations',
    ];

    // Filter out disallowed fields (like changing MongoDB _id)
    const updates: Record<string, any> = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (req.body.accommodations !== undefined) {
      updates.accommodations = Array.isArray(req.body.accommodations)
        ? req.body.accommodations.map(String).map((value: string) => value.trim()).filter(Boolean)
        : [];
    } else if (req.body.Accommodations !== undefined) {
      updates.accommodations = Array.isArray(req.body.Accommodations)
        ? req.body.Accommodations.map(String).map((value: string) => value.trim()).filter(Boolean)
        : [];
    }

    // Handle proficiency updates (creates missing ones if requested)
    if (req.body.proficiencies !== undefined) {
      updates.proficiencies = await resolveProficiencyIds(req.body.proficiencies, req);
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const previousWorker = await Worker.findOne(query).lean();

    const updatedWorker = await Worker.findOneAndUpdate(
      query,
      { $set: updates },
      { new: true, runValidators: true }
    )
      .populate('proficiencies', 'name')
      .lean();

    if (!updatedWorker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Worker',
      resourceId: String(updatedWorker._id),
      before: previousWorker,
      after: updatedWorker,
    });

    const { windowStart, windowEnd } = resolveFutureWeekWindow(req.query.start, req.query.end);
    const { futureScheduledMinutes } = await getFutureScheduledHoursForWorker(
      updatedWorker._id as mongoose.Types.ObjectId,
      windowStart,
      windowEnd
    );

    res.status(200).json({
      message: 'Worker updated successfully.',
      worker: enrichWorkerWithHours(
        updatedWorker,
        futureScheduledMinutes,
        (req as any).user?.accountType
      ),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to update worker.' });
  }
};

// ---------------------------------------------------------------------------
// 5. UPDATE WORKER WORKED HOURS (Dedicated weekly worked-hours endpoint)
// ---------------------------------------------------------------------------
export const updateWorkerWorkedHours = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { workedHours, hours, mode = 'set' } = req.body;
    const rawValue = workedHours !== undefined ? workedHours : hours;

    if (typeof rawValue !== 'number' || Number.isNaN(rawValue)) {
      res.status(400).json({ message: 'workedHours must be a valid number.' });
      return;
    }

    if (!['set', 'increment'].includes(mode)) {
      res.status(400).json({ message: 'mode must be "set" or "increment".' });
      return;
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const existingWorker = await Worker.findOne(query);
    if (!existingWorker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    const nextWorkedHours =
      mode === 'increment'
        ? Number(((existingWorker.workedHours || 0) + rawValue).toFixed(2))
        : Number(rawValue.toFixed(2));

    if (nextWorkedHours < 0) {
      res.status(400).json({ message: 'workedHours cannot be negative.' });
      return;
    }

    const before = existingWorker.toObject();
    existingWorker.workedHours = nextWorkedHours;
    await existingWorker.save();

    const populatedWorker = await Worker.findById(existingWorker._id)
      .populate('proficiencies', 'name')
      .lean();

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Worker',
      resourceId: String(existingWorker._id),
      before,
      after: populatedWorker,
    });

    const { windowStart, windowEnd } = resolveFutureWeekWindow(req.query.start, req.query.end);
    const { futureScheduledMinutes } = await getFutureScheduledHoursForWorker(
      existingWorker._id as mongoose.Types.ObjectId,
      windowStart,
      windowEnd
    );

    res.status(200).json({
      message: 'Worker worked hours updated successfully.',
      worker: enrichWorkerWithHours(
        populatedWorker,
        futureScheduledMinutes,
        (req as any).user?.accountType,
        Math.round((existingWorker.workedHours ?? 0) * 60)
      ),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to update worked hours.' });
  }
};

// ---------------------------------------------------------------------------
// 6. UPDATE WORKER PROFICIENCIES
// ---------------------------------------------------------------------------
export const updateWorkerProficiencies = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { proficiencies, operation = 'replace' } = req.body;

    if (!Array.isArray(proficiencies)) {
      res.status(400).json({ message: 'proficiencies must be an array.' });
      return;
    }
    if (!['replace', 'add', 'remove'].includes(operation)) {
      res.status(400).json({ message: 'operation must be replace, add, or remove.' });
      return;
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const previousWorker = await Worker.findOne(query);
    if (!previousWorker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }
    const previousSnapshot = previousWorker.toObject();

    const resolvedIds = await resolveProficiencyIds(proficiencies, req);
    const existingIds = (previousWorker.proficiencies || []).map((value: any) =>
      value._id ? value._id.toString() : value.toString()
    );

    let nextIds: mongoose.Types.ObjectId[];
    if (operation === 'replace') {
      nextIds = resolvedIds;
    } else if (operation === 'add') {
      const existingSet = new Set(existingIds);
      nextIds = [
        ...(previousWorker.proficiencies || []).map((value: any) =>
          value._id ? new mongoose.Types.ObjectId(value._id) : new mongoose.Types.ObjectId(value)
        ),
        ...resolvedIds.filter((id) => !existingSet.has(id.toString())),
      ];
    } else {
      const removeSet = new Set(resolvedIds.map((id) => id.toString()));
      nextIds = (previousWorker.proficiencies || [])
        .map((value: any) =>
          value._id ? new mongoose.Types.ObjectId(value._id) : new mongoose.Types.ObjectId(value)
        )
        .filter((id) => !removeSet.has(id.toString()));
    }

    const uniqueIds = Array.from(
      new Map(nextIds.map((id) => [id.toString(), id])).values()
    );

    previousWorker.proficiencies = uniqueIds;
    await previousWorker.save();

    const updatedWorker = await Worker.findById(previousWorker._id)
      .populate('proficiencies', 'name')
      .lean();

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Worker',
      resourceId: String(previousWorker._id),
      before: previousSnapshot,
      after: updatedWorker,
    });

    res.status(200).json({
      message: 'Worker proficiencies updated successfully.',
      worker: updatedWorker,
    });
  } catch (error: any) {
    res.status(400).json({ message: error.message || 'Failed to update worker proficiencies.' });
  }
};

// ---------------------------------------------------------------------------
// 7. REACTIVATE WORKER ACCOUNT (AUTH-8)
// ---------------------------------------------------------------------------
export const reactivateWorker = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };

    const worker = await Worker.findOne(query);
    if (!worker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    const previousWorker = worker.toObject();
    if (!worker.isActive) {
      worker.isActive = true;
      await worker.save();
    }

    const previousAccount = await Account.findOne({ profile: worker._id }).lean();
    const updatedAccount = await Account.findOneAndUpdate(
      { profile: worker._id },
      { accountStatus: 'active' },
      { new: true }
    ).lean();

    if (previousWorker.isActive !== worker.isActive) {
      await recordAudit(req, {
        action: 'update',
        resourceType: 'Worker',
        resourceId: String(worker._id),
        before: previousWorker,
        after: worker.toObject(),
      });
    }

    if (updatedAccount) {
      await recordAudit(req, {
        action: 'update',
        resourceType: 'Account',
        resourceId: String(updatedAccount._id),
        before: previousAccount,
        after: updatedAccount,
      });
    }

    res.status(200).json({
      message: `Worker ${worker.name} reactivated successfully.`,
      worker: enrichWorkerWithHours(worker.toObject(), 0, (req as any).user?.accountType),
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to reactivate worker.' });
  }
};

// ---------------------------------------------------------------------------
// 8. DEACTIVATE OR DELETE WORKER
// ---------------------------------------------------------------------------
export const deleteWorker = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };

    const worker = await Worker.findOne(query);
    if (!worker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    // Soft delete: set account status to inactive so historical shift data stays intact
    const previousAccount = await Account.findOne({ profile: worker._id }).lean();
    const updatedAccount = await Account.findOneAndUpdate(
      { profile: worker._id },
      { accountStatus: 'inactive' },
      { new: true }
    ).lean();

    if (updatedAccount) {
      await recordAudit(req, {
        action: 'update',
        resourceType: 'Account',
        resourceId: String(updatedAccount._id),
        before: previousAccount,
        after: updatedAccount,
      });
    }

    res.status(200).json({ message: `Worker ${worker.name} deactivated successfully.` });
  } catch (error) {
    res.status(500).json({ message: 'Failed to deactivate worker.' });
  }
};

// ---------------------------------------------------------------------------
// 9. GET AGGREGATED WORKER STATS (Hours & workstation breakdown per worker)
// ---------------------------------------------------------------------------
export const getWorkerStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const { start, end, workerId, status } = req.query;

    if (start && Number.isNaN(new Date(String(start)).getTime())) {
      res.status(400).json({ message: 'Invalid start date.' });
      return;
    }
    if (end && Number.isNaN(new Date(String(end)).getTime())) {
      res.status(400).json({ message: 'Invalid end date.' });
      return;
    }

    // Default to non-cancelled shifts (or restrict to completed shifts if desired)
    const shiftFilter: Record<string, any> = {
      status: status ? String(status) : { $ne: 'cancelled' },
    };

    if (start && end) {
      shiftFilter.startsAt = { $lt: new Date(String(end)) };
      shiftFilter.endsAt = { $gt: new Date(String(start)) };
    }

    // Resolve worker filter if a specific Mongo _id or custom userID (e.g., WRK001) was passed
    let targetWorkerObjectId: string | undefined;
    if (workerId) {
      const workerQuery = mongoose.Types.ObjectId.isValid(String(workerId))
        ? { _id: String(workerId) }
        : { userID: String(workerId) };
      const workerDoc = await Worker.findOne(workerQuery).select('_id').lean();
      if (!workerDoc) {
        res.status(404).json({ message: 'Worker not found.' });
        return;
      }
      targetWorkerObjectId = workerDoc._id.toString();
      shiftFilter['workstationAssignments.assignments.workerId'] = workerDoc._id;
    }

    // Fetch shifts and populate worker & workstation names
    const shifts = await Shift.find(shiftFilter)
      .populate('workstationAssignments.workstationId', 'name')
      .populate('workstationAssignments.assignments.workerId', 'name userID')
      .lean();

    // Flatten nested shift assignments into ShiftLog[] for aggregateWorkerStats
    const shiftLogs: ShiftLog[] = [];

    for (const shift of shifts) {
      for (const reqItem of shift.workstationAssignments || []) {
        const workstationDoc = reqItem.workstationId as any;
        const workstationName = workstationDoc?.name || 'Unassigned Station';

        for (const assignment of reqItem.assignments || []) {
          if (['cancelled', 'no_show'].includes(assignment.status)) continue;

          const workerDoc = assignment.workerId as any;
          const resolvedWorkerId = workerDoc?._id?.toString() || assignment.workerId?.toString();
          if (!resolvedWorkerId) continue;

          if (targetWorkerObjectId && resolvedWorkerId !== targetWorkerObjectId) {
            continue;
          }

          const netMinutes = getAssignmentMinutes(assignment);
          const hours = Number((netMinutes / 60).toFixed(2));

          shiftLogs.push({
            workerId: resolvedWorkerId,
            workerName: workerDoc?.name || 'Unknown Worker',
            workstation: workstationName,
            hours,
          });
        }
      }
    }

    const stats = aggregateWorkerStats(shiftLogs);

    res.status(200).json({
      data: stats,
      meta: {
        totalAssignmentsProcessed: shiftLogs.length,
        start: start ? String(start) : null,
        end: end ? String(end) : null,
      },
    });
  } catch (error: any) {
    console.error('Error aggregating worker stats:', error);
    res.status(500).json({ message: 'Failed to retrieve worker statistics.' });
  }
};