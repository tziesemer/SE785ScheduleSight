/**
 * @fileoverview Entry point for the server application, initializing the Express app, connecting to MongoDB, and setting up routes.
 * @module index.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.5
 */





import dotenv from 'dotenv'
dotenv.config()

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

const bootstrap = async () => {
  await mongo.connect()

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
  // add rest of routes here...

  app.listen(PORT, () => {
    console.log(`✅ Server is listening on port: ${PORT}`)
  })
}

bootstrap()
