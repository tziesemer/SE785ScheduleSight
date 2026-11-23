import { type RequestHandler } from 'express'
import { randomUUID } from 'node:crypto'
import logger from '../utils/logger'

const requestLogger: RequestHandler = (req, res, next) => {
  const requestId = randomUUID()
  req.requestId = requestId
  res.setHeader('x-request-id', requestId)
  const startedAt = process.hrtime.bigint()

  res.on('finish', () => {
    const statusCode = res.statusCode
    const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info'

    logger[level]('http_request', {
      requestId,
      method: req.method,
      path: req.path,
      statusCode,
      durationMs: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
    })
  })

  next()
}

export default requestLogger
