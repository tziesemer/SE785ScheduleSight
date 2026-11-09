import { Types } from 'mongoose';
import { IAccount } from '../models/Account';

declare global {
  namespace Express {
    interface UserProfile {
      _id: Types.ObjectId | string;
      userID: string;
      name: string;
      email: string;
      [key: string]: any; // Allows additional model-specific profile fields (Worker/Manager/Admin)
    }

    interface Request {
      user?: Omit<IAccount, 'profile'> & {
        profile?: UserProfile | Types.ObjectId | string;
      };
    }
  }
}