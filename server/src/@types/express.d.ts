import { ProfileRoleModel } from '../models/Notification';

export interface AuthUserPayload {
  userID: string;
  roleModel: ProfileRoleModel;
  email: string;
  name: string;
}

// src/types/express.d.ts
import { IAccount } from '../models/Account';

declare global {
  namespace Express {
    interface Request {
      user?: IAccount;
      requestId?: string;
    }
  }
}
