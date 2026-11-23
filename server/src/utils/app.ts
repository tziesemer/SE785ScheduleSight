import express from 'express'
import cors from 'cors'
import { ORIGIN } from '../constants/index'
import requestLogger from '../middlewares/request-logger'
import '../models/Account';
import '../models/Profiles'; // registers Admin, Manager, Worker
import '../models/shift';
import '../models/shiftAssignment'

// initialize app
const app = express()

// middlewares
app.use(requestLogger)
// Allow all origins during development so teammates aren't blocked:
app.use(cors({
  origin: '*', 
  credentials: true
}));
app.use(express.json()) // body parser
app.use(express.urlencoded({ extended: false })) // url parser

export default app
