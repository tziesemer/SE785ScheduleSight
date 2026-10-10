import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Account from '../models/Account';
import { Admin, Manager, Worker } from '../models/Profiles'; // Adjust relative path if needed

const router = Router();

// Endpoint: POST /auth/login
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { identifier, password } = req.body; 
    // "identifier" can be either username or email from the frontend form

    const username = identifier;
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

export default router;
