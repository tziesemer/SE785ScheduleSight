/**
 * @fileoverview Controller for managing worker profiles and related operations.
 * @module controllers/workerController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */



import { Request, Response } from 'express';
import mongoose, { ClientSession } from 'mongoose';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Worker } from '../models/Profiles';
import { Account } from '../models/Account';
import { Proficiency } from '../models/Proficiency';
import { getNextCustomId } from '../models/Counter';
import { sendWorkerWelcomeEmail } from '../utils/emailService';
import { discardAuditLogs, flushAuditLogs, recordAudit } from '../utils/auditTrail';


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
      initialPassword,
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
        message: 'Missing required worker or account fields (name, email, username, designation).' 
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

    // 4. Create Worker Profile (Make sure field names match your schema)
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
          proficiencies: resolvedProficiencyIds, // lowercase matches schema
          accommodations: cleanAccommodations,    // lowercase matches schema
          isActive: true
        }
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
          mustChangePassword: true
        }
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
    let emailSent = false;
    try {
      await sendWorkerWelcomeEmail({
        toEmail: email.toLowerCase(),
        name,
        username: username.toLowerCase(),
        tempPassword
      });
      emailSent = true;
    } catch (emailErr) {
      console.error('Failed to send welcome email to worker:', emailErr);
    }

    res.status(201).json({
      message: 'Worker and login account created successfully.',
      worker: newWorker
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
// 2. GET ALL WORKERS (With dynamic filtering & search)
// ---------------------------------------------------------------------------
export const getWorkers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { designation, search, minHours, maxHours, all, page = 1, limit = 50 } = req.query;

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
    const pipeline: any[] = [
      { $match: matchQuery }
    ];

    // If '?all' is omitted, join Account and filter out inactive accounts
    if (!showAll) {
      pipeline.push(
        {
          $lookup: {
            from: 'accounts',         // Verify this matches your MongoDB accounts collection name
            localField: '_id',        // Worker._id
            foreignField: 'profile',  // Account.profile
            as: 'accountData'
          }
        },
        // Unwind (preserveNullAndEmptyArrays depends on whether workers without accounts are allowed)
        {
          $unwind: {
            path: '$accountData',
            preserveNullAndEmptyArrays: false
          }
        },
        // Filter out inactive accounts
        {
          $match: {
            'accountData.accountStatus': { $ne: 'inactive' }
          }
        },
        // Drop the temporary join field from output
        {
          $project: {
            accountData: 0
          }
        }
      );
    }


    // Join proficiencies collection so results return { _id, name } objects
    pipeline.push({
      $lookup: {
        from: 'proficiencies',
        localField: 'proficiencies',
        foreignField: '_id',
        as: 'proficiencies'
      }
    });


    // Use $facet to run pagination and total count in a single round-trip
    const [result] = await Worker.aggregate([
      ...pipeline,
      {
        $facet: {
          workers: [
            { $sort: { name: 1 } }, {$skip: skip },
            { $limit: limitNum }
          ],
          totalCount: [
            { $count: 'count' }
          ]
        }
      }
    ]);

    const workers = result.workers || [];
    const total = result.totalCount[0]?.count || 0;

    res.status(200).json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: workers.length,
      workers
    });
  } catch (error: any) {
    console.error('Error fetching workers:', error);
    res.status(500).json({ message: 'Failed to retrieve workers.' });
  }
};

// ---------------------------------------------------------------------------
// 3. GET SINGLE WORKER BY ID
// ---------------------------------------------------------------------------
export const getWorkerById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Supports querying by either Mongo _id or custom business userID
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const worker = await Worker.findOne(query)
      .populate('proficiencies', 'name')
      .lean();

    if (!worker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    res.status(200).json({ worker });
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
      'accommodations'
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

    res.status(200).json({
      message: 'Worker updated successfully.',
      worker: updatedWorker
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to update worker.' });
  }
};

// ---------------------------------------------------------------------------
// 5. UPDATE WORKER PROFICIENCIES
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
// 6. DEACTIVATE OR DELETE WORKER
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