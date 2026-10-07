import express from 'express'
import cors from 'cors'
import { ORIGIN } from '../constants/index'
import '../models/Account';
import '../models/Profiles'; // registers Admin, Manager, Worker
import '../models/shift';
import '../models/shiftAssignment'

// initialize app
const app = express()

// middlewares
app.use(cors({ origin: ORIGIN }))
app.use(express.json()) // body parser
app.use(express.urlencoded({ extended: false })) // url parser

export default app
