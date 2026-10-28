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
  // add rest of routes here...

  app.listen(PORT, () => {
    console.log(`✅ Server is listening on port: ${PORT}`)
  })
}

bootstrap()
