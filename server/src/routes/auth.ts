/**
 * @fileoverview Routes for handling authentication logic.
 * @module routes/auth.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */


import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Account from '../models/Account';
import { Admin, Manager, Worker } from '../models/Profiles'; // Adjust relative path if needed
import { recordAudit } from '../utils/auditTrail';

const router = Router();

// Endpoint: POST /auth/login
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, password } = req.body; 
    // "identifier" can be either username or email from the frontend form


    if (!identifier || !password) {
      res.status(400).json({ message: 'Username/Email and password are required.' });
      return;
    }

    const cleanIdentifier = identifier.trim().toLowerCase();

    // 1. Look up the Account by username first
    let account = await Account.findOne({ username: cleanIdentifier }).populate('profile');

    // 2. If not found by username, check if the identifier matches the email on the profile
    if (!account) {
      // Find all accounts, or populate profile and find matching email
      // To keep query fast, search through populated profile or query directly:
      const allAccounts = await Account.find().populate('profile');
      account = allAccounts.find(
        (acc: any) => acc.profile && acc.profile.email?.toLowerCase() === cleanIdentifier
      ) || null;
    }

    if (!account) {
      res.status(401).json({ message: 'Invalid credentials.' });
      return;
    }

    // 3. Check account status
    if (account.accountStatus !== 'active') {
      res.status(403).json({ message: `Account is ${account.accountStatus}. Please contact an administrator.` });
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
    // Issue a short-lived token scoped ONLY for changing password
    const tempToken = jwt.sign(
      { accountId: account._id, scope: 'FORCE_PASSWORD_CHANGE' },
      process.env.JWT_SECRET!,
      { expiresIn: '15m' }
    );

    res.status(200).json({
      mustChangePassword: true,
      message: 'Password change required before proceeding.',
      tempToken
    });
    return;
  }

    // 5. Update lastLogin timestamp
    account.lastLogin = new Date();
    await account.save();

    // 6. Generate JWT (store secret in your .env)
    const jwtSecret = process.env.JWT_SECRET || 'fallback_secret_key';
    const token = jwt.sign(
      {
        accountId: account._id,
        accountType: account.accountType,
        profileId: (account.profile as any)?._id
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
        profile: account.profile
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Internal server error during authentication.' });
  }
});

// controllers/authController.ts
router.post('/change-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const { tempToken, newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters long.' });
      return;
    }

    // Verify temp token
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

    // Hash new password and clear the flag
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

    // Now issue full standard token so user is automatically logged in
    const fullToken = jwt.sign(
      { accountId: account._id, role: account.accountType },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    res.status(200).json({
      message: 'Password updated successfully.',
      token: fullToken
    });
  } catch (error) {
    res.status(401).json({ message: 'Session expired or invalid. Please log in again.' });
  }
});

export default router;
