import { type Document, model, Schema, Types } from 'mongoose'
import { type Account } from '../@types'

export type ProfileType = 'Worker' | 'Manager' | 'Admin';

interface I extends Document, Account {}

const instance = new Schema<I>(
  {
    /*
      document ID is set by default via MongoDB - the next line is deprecated!
      _id: mongoose.Schema.Types.ObjectId,
    */

    username: {
      type: String,
      required: true,
      lowercase: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    profileModel: {
    type: String,
    enum: ['Worker', 'Manager', 'Admin'],
    required: false // Optional if an account can exist before a profile is attached
  },
    profile: {
    type: Schema.Types.ObjectId,
    refPath: 'profileModel',
    required: false
  },
  },
  {
    timestamps: true,
  }
)

// NOTE! use a singular model name, mongoose automatically creates a collection like so:
// model: 'Account' === collection: 'accounts'
const modelName = 'Account'

export const Accounts = model<I>(modelName, instance);
