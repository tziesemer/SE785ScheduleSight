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
