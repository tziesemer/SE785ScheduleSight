// utils/profileLookup.ts
import { Manager, Worker, Admin } from '../models/Profiles';
import { ProfileRoleModel } from '../models/Notification';

export interface UserProfileInfo {
  userID: string;
  name: string;
  email: string;
  roleModel: ProfileRoleModel;
}

export const findProfileByUserID = async (userID: string): Promise<UserProfileInfo | null> => {
  const [worker, manager, admin] = await Promise.all([
    Worker.findOne({ userID }).lean(),
    Manager.findOne({ userID }).lean(),
    Admin.findOne({ userID }).lean(),
  ]);

  if (worker) return { userID: worker.userID, name: worker.name, email: worker.email, roleModel: 'Worker' };
  if (manager) return { userID: manager.userID, name: manager.name, email: manager.email, roleModel: 'Manager' };
  if (admin) return { userID: admin.userID, name: admin.name, email: admin.email, roleModel: 'Admin' };

  return null;
};