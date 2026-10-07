import mongoose, { Schema, model, Document, Types } from 'mongoose';

export type ProfileType = 'Worker' | 'Manager' | 'Admin';

export interface Account {
  username: string
  password: string
  profileModel?: ProfileType;
  profile?: Types.ObjectId;
}
