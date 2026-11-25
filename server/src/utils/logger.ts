/**
 * @fileoverview Provides a simple logging utility that formats log entries as JSON objects with timestamps, log levels, event names, and optional contextual data, supporting info, warn, error, and audit log types.
 * @module utils/logger
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



type LogContext = Record<string, unknown>

const writeLog = (
  level: 'info' | 'warn' | 'error',
  event: string,
  context: LogContext = {},
) => {
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...context,
  })

  if (level === 'error') {
    console.error(entry)
  } else if (level === 'warn') {
    console.warn(entry)
  } else {
    console.log(entry)
  }
}

const logger = {
  info: (event: string, context?: LogContext) => writeLog('info', event, context),
  warn: (event: string, context?: LogContext) => writeLog('warn', event, context),
  error: (event: string, context?: LogContext) => writeLog('error', event, context),
  audit: (context: LogContext) => writeLog('info', 'database_change', context),
}

export default logger
