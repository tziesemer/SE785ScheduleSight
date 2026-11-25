/**
 * @fileoverview Provides a singleton class for managing MongoDB connections using Mongoose, including connection state tracking and event handling for connection lifecycle events.
 * @module utils/mongo
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import mongoose from 'mongoose'
import { MONGO_URI, MONGO_OPTIONS } from '../constants/index'
import logger from './logger'

class Mongo {
  instance: typeof mongoose = mongoose
  mongoUri: string
  mongoOptions: mongoose.ConnectOptions
  isConnected: boolean

  constructor() {
    this.mongoUri = MONGO_URI
    this.mongoOptions = MONGO_OPTIONS
    this.isConnected = false
  }

  async connect() {
    if (this.isConnected) return

    try {
      logger.info('mongodb_connecting')

      const db = await this.instance.connect(this.mongoUri, this.mongoOptions)
      const connection = db.connection

      this.isConnected = connection.readyState === 1
      if (this.isConnected) logger.info('mongodb_connected')

      connection.on('connected', () => {
        this.isConnected = true
        logger.info('mongodb_connected')
      })
      connection.on('disconnected', () => {
        this.isConnected = false
        logger.warn('mongodb_disconnected')
      })
      connection.on('error', (error) => {
        logger.error('mongodb_connection_error', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
        })
      })
    } catch (error: any) {
      logger.error('mongodb_connection_failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
      throw error
    }
  }
}

export default new Mongo()
