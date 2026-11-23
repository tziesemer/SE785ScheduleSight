import { type NextFunction, type Request, type Response } from 'express'
import logger from '../utils/logger'

const errorHandler = (error: any, req: Request, res: Response, next: NextFunction) => {
  const { statusCode = 500, message = 'Internal server error', ...rest } = error

  logger.error('request_failed', {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    statusCode,
    errorName: error instanceof Error ? error.name : 'UnknownError',
  })

  res.status(statusCode).json({
    message,
    ...rest,
  })
}

export default errorHandler
