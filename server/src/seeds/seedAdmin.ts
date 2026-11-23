// src/seeds/seedAdmin.ts
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Account } from '../models/Account';
import { Manager } from '../models/Profiles';
import { Counter } from '../models/Counter';

const ADMIN_DETAILS = {
  name: 'System Administrator',
  email: 'admin@schedulesight.party',
  username: 'admin',
  password: 'AdminPassword123!', // Change before running in production
  role: 'Admin',
};

async function seedAdmin() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

  if (!mongoUri) {
    console.error('❌ MONGODB_URI is not defined in your environment variables.');
    process.exit(1);
  }

  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log(' Connected to MongoDB.');

    // 1. Check if an admin account already exists
    const existingAccount = await Account.findOne({
      username: ADMIN_DETAILS.username.toLowerCase(),
    });

    if (existingAccount) {
      console.log(`⚠️ Admin account with username "${ADMIN_DETAILS.username}" already exists.`);
      console.log('Aborting seed to avoid overwriting or duplicates.');
      await mongoose.disconnect();
      process.exit(0);
    }

    // 2. Fetch or update the Counter collection for 'admin' sequence
    const counter = await Counter.findByIdAndUpdate(
      'admin',
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const paddedSeq = String(counter.seq).padStart(3, '0');
    const adminCustomId = `ADM-${paddedSeq}`;

    // 3. Hash the initial password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(ADMIN_DETAILS.password, saltRounds);

    // 4. Create the Manager/Admin profile document
    const adminProfile = await Manager.create({
      userID: adminCustomId,
      name: ADMIN_DETAILS.name,
      email: ADMIN_DETAILS.email.toLowerCase(),
      role: ADMIN_DETAILS.role,
    });

    // 5. Create the login Account document
    const newAccount = await Account.create({
      username: ADMIN_DETAILS.username.toLowerCase(),
      password: hashedPassword,
      accountStatus: 'active',
      accountType: 'Admin',
      profile: adminProfile._id,
      mustChangePassword: false, // Set to true if you want the first login prompt
    });

    console.log('\n First Admin successfully provisioned!');
    console.log('--------------------------------------------------');
    console.log(`• Custom ID:  ${adminCustomId}`);
    console.log(`• Username:   ${newAccount.username}`);
    console.log(`• Email:      ${adminProfile.email}`);
    console.log(`• Password:   ${ADMIN_DETAILS.password}`);
    console.log(`• Account ID: ${newAccount._id}`);
    console.log('--------------------------------------------------\n');

  } catch (error) {
    console.error('❌ Failed to seed admin account:', error);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB.');
    process.exit(0);
  }
}

seedAdmin();