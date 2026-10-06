import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Account } from './src/models/Account';
import { Admin } from './src/models/Profiles';

dotenv.config();

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI!);

  const adminUsername = 'admin';
  const adminEmail = 'admin@example.com';

  const existing = await Account.findOne({ username: adminUsername });
  if (existing) {
    console.log('Admin account already exists.');
    process.exit(0);
  }

  // 1. Create the Admin Profile (stores email, userID, name)
  const adminProfile = await Admin.create({
    userID: 'ADM-001',
    name: 'Initial System Admin',
    email: adminEmail,
    superAdmin: true
  });

  // 2. Create the Account (stores username, password, links to Admin)
  const hashedPassword = await bcrypt.hash('ChangeMe123!', 10);
  await Account.create({
    username: adminUsername,
    password: hashedPassword,
    accountStatus: 'active',
    accountType: 'Admin',
    profile: adminProfile._id
  });

  console.log('Seeded root admin account and profile successfully.');
  process.exit(0);
};

seed();