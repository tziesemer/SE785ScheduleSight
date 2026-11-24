/**
 * @fileoverview Controller handlers for authentication and password management.
 * @module controllers/authController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.3
 */

import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Account from '../models/Account.js';
import { recordAudit } from '../utils/auditTrail.js';

/**
 * POST /api/auth/login
 * Authenticates by username or profile email (identifier) and password.
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      res.status(400).json({ message: 'Username/Email and password are required.' });
      return;
    }

    const cleanIdentifier = identifier.trim().toLowerCase();

    // 1. Look up the Account by username first
    let account = await Account.findOne({ username: cleanIdentifier }).populate('profile');

    // 2. If not found by username, check if the identifier matches the email on the profile
    if (!account) {
      const allAccounts = await Account.find().populate('profile');
      account =
        allAccounts.find(
          (acc: any) => acc.profile && acc.profile.email?.toLowerCase() === cleanIdentifier
        ) || null;
    }

    if (!account) {
      res.status(401).json({ message: 'Invalid credentials.' });
      return;
    }

    // 3. Check account status
    if (account.accountStatus !== 'active') {
      res
        .status(403)
        .json({ message: `Account is ${account.accountStatus}. Please contact an administrator.` });
      return;
    }

    // 4. Verify password with bcrypt
    const isPasswordValid = await bcrypt.compare(password, account.password);
    if (!isPasswordValid) {
      res.status(401).json({ message: 'Invalid credentials.' });
      return;
    }

    // Intercept if they must change password
    if (account.mustChangePassword) {
      const tempToken = jwt.sign(
        { accountId: account._id, scope: 'FORCE_PASSWORD_CHANGE' },
        process.env.JWT_SECRET!,
        { expiresIn: '15m' }
      );

      res.status(200).json({
        mustChangePassword: true,
        message: 'Password change required before proceeding.',
        tempToken,
      });
      return;
    }

    // 5. Update lastLogin timestamp
    account.lastLogin = new Date();
    await account.save();

    // 6. Generate JWT
    const jwtSecret = process.env.JWT_SECRET || 'fallback_secret_key';
    const token = jwt.sign(
      {
        accountId: account._id,
        accountType: account.accountType,
        profileId: (account.profile as any)?._id,
      },
      jwtSecret,
      { expiresIn: '8h' }
    );

    // 7. Return user info and token to frontend
    res.status(200).json({
      token,
      account: {
        id: account._id,
        username: account.username,
        accountType: account.accountType,
        accountStatus: account.accountStatus,
        profile: account.profile,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Internal server error during authentication.' });
  }
};

/**
 * POST /api/auth/change-password
 * Completes forced first-login password rotation and issues a standard 8h JWT.
 */
export const changePassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { tempToken, newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters long.' });
      return;
    }

    const decoded = jwt.verify(tempToken, process.env.JWT_SECRET!) as any;
    if (decoded.scope !== 'FORCE_PASSWORD_CHANGE') {
      res.status(403).json({ message: 'Invalid token scope.' });
      return;
    }

    const account = await Account.findById(decoded.accountId);
    if (!account) {
      res.status(404).json({ message: 'Account not found.' });
      return;
    }

    const before = {
      mustChangePassword: account.mustChangePassword,
      accountStatus: account.accountStatus,
    };

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    account.password = hashedPassword;
    account.mustChangePassword = false;
    await account.save();

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Account',
      resourceId: String(account._id),
      before,
      after: {
        mustChangePassword: account.mustChangePassword,
        accountStatus: account.accountStatus,
      },
      actor: {
        accountId: String(account._id),
        role: account.accountType,
      },
    });

    const fullToken = jwt.sign(
      {
        accountId: account._id,
        accountType: account.accountType,
        profileId: account.profile,
      },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    res.status(200).json({
      message: 'Password updated successfully.',
      token: fullToken,
    });
  } catch (error) {
    res.status(401).json({ message: 'Session expired or invalid. Please log in again.' });
  }
};

/**
 * POST /api/auth/logout
 * Records an audit trail entry for user logout and confirms session termination.
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = (req as any).user;

    if (user) {
      await recordAudit(req, {
        action: 'update',
        resourceType: 'Account',
        resourceId: String(user._id || user.accountId),
        after: { event: 'logout' },
        actor: {
          accountId: String(user._id || user.accountId),
          role: user.accountType,
        },
      });
    }

    res.status(200).json({ message: 'Logged out successfully.' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Internal server error during logout.' });
  }
};