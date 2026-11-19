/**
 * @fileoverview Controller for managing manager profiles and related operations.
 * @module controllers/managerController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Manager } from '../models/Profiles';
import { Account } from '../models/Account';
import { getNextCustomId } from '../models/Counter';
import { sendWorkerWelcomeEmail } from '../utils/emailService'; // Reusable for Manager credentials email
import { discardAuditLogs, flushAuditLogs, recordAudit } from '../utils/auditTrail';

// ---------------------------------------------------------------------------
// 1. CREATE MANAGER (Creates Manager Profile + Login Account)
// ---------------------------------------------------------------------------
export const createManager = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  session.startTransaction();
  const tempPassword = crypto.randomBytes(8).toString('base64').replace(/[^a-zA-Z0-9]/g, 'x');

  try {
    const { name, email } = req.body;
    const username = req.body.username || (email ? email.split('@')[0] : undefined);

    // Validate required fields
    if (!name || !email || !username) {
      res.status(400).json({
        message: 'Missing required manager or account fields (name, email, username).'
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

    // Check email duplication across managers
    const existingManager = await Manager.findOne({ email: email.toLowerCase() }).session(session);
    if (existingManager) {
      res.status(409).json({ message: 'A manager with this email already exists.' });
      await session.abortTransaction();
      session.endSession();
      return;
    }

    // 1. Generate guaranteed unique sequential ID (MGR prefix)
    const generatedUserId = await getNextCustomId('manager', 'MGR', 3, session);

    // 2. Create Manager Profile
    const [newManager] = await Manager.create(
      [
        {
          userID: generatedUserId,
          name,
          email: email.toLowerCase()
        }
      ],
      { session }
    );

    // 3. Hash Password & Create Linked Account (Type: 'Manager')
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const [newAccount] = await Account.create(
      [
        {
          username: username.toLowerCase(),
          password: hashedPassword,
          accountStatus: 'active',
          accountType: 'Manager',
          profile: newManager._id,
          mustChangePassword: true
        }
      ],
      { session }
    );

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Manager',
      resourceId: String(newManager._id),
      after: newManager,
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

    // 4. Dispatch welcome email asynchronously
    try {
      await sendWorkerWelcomeEmail({
        toEmail: email.toLowerCase(),
        name,
        username: username.toLowerCase(),
        tempPassword
      });
    } catch (emailErr) {
      console.error('Failed to send welcome email to manager:', emailErr);
    }

    res.status(201).json({
      message: 'Manager and login account created successfully.',
      manager: newManager
    });
  } catch (error: any) {
    await session.abortTransaction();
    discardAuditLogs(req);
    session.endSession();
    console.error('Error creating manager:', error);
    res.status(500).json({ message: error.message || 'Failed to create manager.' });
  }
};

// ---------------------------------------------------------------------------
// 2. GET ALL MANAGERS (With dynamic search & active/inactive filtering)
// ---------------------------------------------------------------------------
export const getManagers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, all, page = 1, limit = 50 } = req.query;

    const showAll = all !== undefined && all !== 'false';
    const matchQuery: Record<string, any> = {};

    // Fuzzy search on name, email, or custom userID
    if (search) {
      const searchRegex = new RegExp(String(search), 'i');
      matchQuery.$or = [{ name: searchRegex }, { email: searchRegex }, { userID: searchRegex }];
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Math.min(100, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const pipeline: any[] = [{ $match: matchQuery }];

    // Filter out inactive accounts if '?all' is not passed
    if (!showAll) {
      pipeline.push(
        {
          $lookup: {
            from: 'accounts',
            localField: '_id',
            foreignField: 'profile',
            as: 'accountData'
          }
        },
        {
          $unwind: {
            path: '$accountData',
            preserveNullAndEmptyArrays: false
          }
        },
        {
          $match: {
            'accountData.accountStatus': { $ne: 'inactive' }
          }
        },
        {
          $project: {
            accountData: 0
          }
        }
      );
    }

    const [result] = await Manager.aggregate([
      ...pipeline,
      {
        $facet: {
          managers: [
            { $sort: { name: 1 } },
            { $skip: skip },
            { $limit: limitNum }
          ],
          totalCount: [{ $count: 'count' }]
        }
      }
    ]);

    const managers = result.managers || [];
    const total = result.totalCount[0]?.count || 0;

    res.status(200).json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: managers.length,
      managers
    });
  } catch (error: any) {
    console.error('Error fetching managers:', error);
    res.status(500).json({ message: 'Failed to retrieve managers.' });
  }
};

// ---------------------------------------------------------------------------
// 3. GET SINGLE MANAGER BY ID
// ---------------------------------------------------------------------------
export const getManagerById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const manager = await Manager.findOne(query).lean();

    if (!manager) {
      res.status(404).json({ message: 'Manager not found.' });
      return;
    }

    res.status(200).json({ manager });
  } catch (error) {
    res.status(500).json({ message: 'Failed to retrieve manager.' });
  }
};

// ---------------------------------------------------------------------------
// 4. UPDATE MANAGER PROFILE
// ---------------------------------------------------------------------------
export const updateManager = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const allowedUpdates = ['name', 'email'];

    const updates: Record<string, any> = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };
    const previousManager = await Manager.findOne(query).lean();

    const updatedManager = await Manager.findOneAndUpdate(
      query,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!updatedManager) {
      res.status(404).json({ message: 'Manager not found.' });
      return;
    }

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Manager',
      resourceId: String(updatedManager._id),
      before: previousManager,
      after: updatedManager,
    });

    res.status(200).json({
      message: 'Manager updated successfully.',
      manager: updatedManager
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to update manager.' });
  }
};

// ---------------------------------------------------------------------------
// 5. DEACTIVATE MANAGER (Soft delete)
// ---------------------------------------------------------------------------
export const deleteManager = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { userID: id };

    const manager = await Manager.findOne(query);
    if (!manager) {
      res.status(404).json({ message: 'Manager not found.' });
      return;
    }

    // Soft delete: sets account status to inactive
    const previousAccount = await Account.findOne({ profile: manager._id }).lean();
    const updatedAccount = await Account.findOneAndUpdate(
      { profile: manager._id },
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

    res.status(200).json({ message: `Manager ${manager.name} deactivated successfully.` });
  } catch (error) {
    res.status(500).json({ message: 'Failed to deactivate manager.' });
  }
};