/**
 * @fileoverview Provides utility functions for looking up user profiles by userID, supporting multiple profile types (Worker, Manager, Admin) and returning standardized profile information including name, email, and role.
 * @module utils/profileLookup
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose from 'mongoose';
import { Manager, Worker, Admin } from '../models/Profiles';
import { ProfileRoleModel } from '../models/Notification';

export interface UserProfileInfo {
  userID: string;
  name: string;
  email: string;
  roleModel: ProfileRoleModel;
}

export const findProfileByUserID = async (userID: string): Promise<UserProfileInfo | null> => {
  let idQuery: { _id: mongoose.Types.ObjectId } | null = null;
  if (mongoose.Types.ObjectId.isValid(userID)) {
    idQuery = { _id: new mongoose.Types.ObjectId(userID) };
  }

  const [worker, manager, admin] = await Promise.all([
    Worker.findOne(idQuery ? { $or: [{ userID }, idQuery] } : { userID }).lean(),
    Manager.findOne(idQuery ? { $or: [{ userID }, idQuery] } : { userID }).lean(),
    Admin.findOne(idQuery ? { $or: [{ userID }, idQuery] } : { userID }).lean(),
  ]);

  if (worker) return { userID: worker.userID, name: worker.name, email: worker.email, roleModel: 'Worker' };
  if (manager) return { userID: manager.userID, name: manager.name, email: manager.email, roleModel: 'Manager' };
  if (admin) return { userID: admin.userID, name: admin.name, email: admin.email, roleModel: 'Admin' };

  return null;
};