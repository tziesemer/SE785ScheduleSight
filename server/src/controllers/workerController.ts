import { Request, Response } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Worker } from '../models/Profiles';
import { Account } from '../models/Account';

// ---------------------------------------------------------------------------
// 1. CREATE WORKER (Creates Worker Profile + Login Account)
// ---------------------------------------------------------------------------
export const createWorker = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      userID,
      name,
      email,
      username,
      initialPassword,
      designation,
      weeklyMinHours = 0,
      weeklyMaxHours = 40,
      Proficiency,
      Accommodation
    } = req.body;

    // Validate required fields
    if (!userID || !name || !email || !username || !initialPassword || !designation || !Proficiency || !Accommodation) {
      res.status(400).json({ message: 'Missing required worker or account fields.' });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // Check for duplicate username, email, or userID
    const existingAccount = await Account.findOne({ username: username.toLowerCase() });
    if (existingAccount) {
      res.status(409).json({ message: `Username "${username}" is already in use.` });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    const existingWorker = await Worker.findOne({
      $or: [{ email: email.toLowerCase() }, { userID }]
    });
    if (existingWorker) {
      res.status(409).json({ message: 'A worker with this email or userID already exists.' });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // 1. Create Worker Profile
    const [newWorker] = await Worker.create(
      [
        {
          userID,
          name,
          email: email.toLowerCase(),
          designation,
          weeklyMinHours,
          weeklyMaxHours,
          currentScheduledHours: 0,
          workedHours: 0,
          Proficiency,
          Accommodation
        }
      ],
      { session }
    );

    // 2. Hash Password & Create Linked Account
    const hashedPassword = await bcrypt.hash(initialPassword, 10);
    await Account.create(
      [
        {
          username: username.toLowerCase(),
          password: hashedPassword,
          accountStatus: 'active',
          accountType: 'Worker',
          profile: newWorker._id
        }
      ],
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      message: 'Worker and login account created successfully.',
      worker: newWorker
    });
  } catch (error: any) {
    await session.abortTransaction();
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

    // Use $facet to run pagination and total count in a single round-trip
    const [result] = await Worker.aggregate([
      ...pipeline,
      {
        $facet: {
          workers: [
            { $sort: { name: 1 } },
            { $skip: skip },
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
    const worker = await Worker.findOne(query).lean();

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
      'Proficiency',
      'Accommodation'
    ];

    // Filter out disallowed fields (like changing MongoDB _id)
    const updates: Record<string, any> = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };

    const updatedWorker = await Worker.findOneAndUpdate(query, { $set: updates }, { new: true, runValidators: true });

    if (!updatedWorker) {
      res.status(404).json({ message: 'Worker not found.' });
      return;
    }

    res.status(200).json({
      message: 'Worker updated successfully.',
      worker: updatedWorker
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to update worker.' });
  }
};

// ---------------------------------------------------------------------------
// 5. DEACTIVATE OR DELETE WORKER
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
    await Account.findOneAndUpdate({ profile: worker._id }, { accountStatus: 'inactive' });

    res.status(200).json({ message: `Worker ${worker.name} deactivated successfully.` });
  } catch (error) {
    res.status(500).json({ message: 'Failed to deactivate worker.' });
  }
};