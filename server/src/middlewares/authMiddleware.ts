/**
 * @fileoverview Middleware for authenticating and authorizing users based on JWT tokens.
 * @module middlewares/authMiddleware.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.4
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { Account } from '../models/Account';

interface JwtPayload {
  accountId: string;
  role?: string;
  scope?: string;
}

/**
 * Verifies the JWT Bearer token from the Authorization header,
 * populates the polymorphic profile document (Worker/Manager/Admin),
 * and attaches the account document to req.user.
 */
export const protect: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  let token: string | undefined;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    res.status(401).json({ message: 'Authentication required. No token provided.' });
    return;
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'fallback_secret'
    ) as JwtPayload;

    if (decoded.scope === 'FORCE_PASSWORD_CHANGE') {
      res.status(403).json({
        message: 'Password change required before accessing this resource.',
      });
      return;
    }

    // Populate the polymorphic profile reference to hydrate fields like profile.userID
    const account = await Account.findById(decoded.accountId)
      .select('-password')
      .populate('profile');

    if (!account) {
      res.status(401).json({ message: 'User account no longer exists.' });
      return;
    }

    if (account.accountStatus === 'inactive') {
      res.status(403).json({ message: 'This account has been deactivated.' });
      return;
    }

    // Attach populated account document directly to req.user
    
    req.user = account;
    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      res.status(401).json({ message: 'Session expired. Please log in again.' });
      return;
    }
    res.status(401).json({ message: 'Invalid authentication token.' });
  }
};

/**
 * Restricts access to Manager or Admin account types
 */
export const managerOnly: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const allowedRoles = ['Manager', 'Admin'];

  if (!allowedRoles.includes(req.user.accountType)) {
    res.status(403).json({ message: 'Manager access is required.' });
    return;
  }

  next();
};