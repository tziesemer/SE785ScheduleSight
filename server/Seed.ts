import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

// If default export:
import { Accounts } from './src/models/Account';
import { Admin } from './src/models/Profiles'; 

// OR if named export, use:
// import { Account } from './models/account';

dotenv.config();

const seedAdmin = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in your environment variables.');
    }

    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB Atlas...');

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMe123!';

    // Check if account already exists
    const existingAccount = await Accounts.findOne({ username: adminEmail });
    if (existingAccount) {
      console.log(`Account with email "${adminEmail}" already exists. Skipping.`);
      process.exit(0);
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(adminPassword, saltRounds);

    const adminProfile = await Admin.create({
    name: 'Initial Root Admin',
    superAdmin: true
  });

    // Create default admin account
    await Accounts.create({
      username: adminEmail,
      password: hashedPassword,
      profileModel: 'Admin',
      profile: adminProfile._id
    });

    console.log(`Admin account created successfully: ${adminEmail}`);
    process.exit(0);
  } catch (error) {
    console.error('Error seeding admin account:', error);
    process.exit(1);
  }
};

seedAdmin();