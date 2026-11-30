/**
 * @fileoverview Entry point for the server application, initializing the Express app, connecting to MongoDB, and setting up routes.
 * @module index.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.7
 */





import dotenv from 'dotenv'
dotenv.config()

import http from 'http';
import app from './utils/app' // (server)
import mongo from './utils/mongo' // (database)
import { PORT } from './constants/index'
import authRoutes from './routes/auth'
import workerRoutes from './routes/workerRoutes';
import workstationRoutes from './routes/workStationRoutes';
import proficiencyRoutes from './routes/proficiencyRoutes';
import shiftRoutes from './routes/shiftRoutes';
import scheduleRequestRoutes from './routes/scheduleRequestRoutes';
import managerRoutes from './routes/managerRoutes';
import notificationRoutes from './routes/notificationRoutes';
import auditLogRoutes from './routes/auditLogRoutes';
import errorHandler from './middlewares/error-handler'
import logger from './utils/logger'
import { AuditLog } from './models/AuditLog'
import { initSocketServer } from './utils/socket';
import dashboardRoutes from './routes/dashboardRoutes';

const bootstrap = async () => {
  await mongo.connect()
  await AuditLog.init()

  app.get('/', (req, res) => {
    res.status(200).send('Hello, world!')
  })

  app.get('/healthz', (req, res) => {
    res.status(204).end()
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/workers', workerRoutes);
  app.use('/api/workstations', workstationRoutes);
  app.use('/api/proficiencies', proficiencyRoutes);
  app.use('/api/shifts', shiftRoutes);
  app.use('/api/schedule-requests', scheduleRequestRoutes);
  app.use('/api/managers', managerRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/audit-logs', auditLogRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  app.use(errorHandler)

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(PORT, () => {
    logger.info('server_listening', { port: PORT });
  });
}

bootstrap().catch((error: unknown) => {
  logger.error('server_startup_failed', {
    errorName: error instanceof Error ? error.name : 'UnknownError',
  })
  process.exitCode = 1
})
