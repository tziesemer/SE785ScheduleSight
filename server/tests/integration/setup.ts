import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import app from '../../src/utils/app';
import authRoutes from '../../src/routes/auth';
import workerRoutes from '../../src/routes/workerRoutes';
import workstationRoutes from '../../src/routes/workStationRoutes';
import proficiencyRoutes from '../../src/routes/proficiencyRoutes';
import shiftRoutes from '../../src/routes/shiftRoutes';
import scheduleRequestRoutes from '../../src/routes/scheduleRequestRoutes';
import managerRoutes from '../../src/routes/managerRoutes';
import notificationRoutes from '../../src/routes/notificationRoutes';
import auditLogRoutes from '../../src/routes/auditLogRoutes';
import errorHandler from '../../src/middlewares/error-handler';
import { AuditLog } from '../../src/models/AuditLog';
import dashboardRoutes from '../../src/routes/dashboardRoutes';

let replSet: MongoMemoryReplSet;
let routesMounted = false;

export const getTestApp = () => {
  if (!routesMounted) {
    app.use('/api/auth', authRoutes);
    app.use('/api/workers', workerRoutes);
    app.use('/api/workstations', workstationRoutes);
    app.use('/api/proficiencies', proficiencyRoutes);
    app.use('/api/shifts', shiftRoutes);
    app.use('/api/schedule-requests', scheduleRequestRoutes);
    app.use('/api/managers', managerRoutes);
    app.use('/api/notifications', notificationRoutes);
    app.use('/api/audit-logs', auditLogRoutes);
    app.use('/api/dashboard', dashboardRoutes);
    app.use(errorHandler);
    routesMounted = true;
  }
  return app;
};

export const startInMemoryMongo = async () => {
  process.env.JWT_SECRET = 'integration_test_jwt_secret';
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  await AuditLog.init();
};

export const clearDatabase = async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
};

export const stopInMemoryMongo = async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
};