import os from 'node:os';

/** The levels that the logger writes. */
export type LogLevel = 'info' | 'warn' | 'error';

/** Context for one log line. */
export interface LogContext {
  /** The task that produced the line, for example "generate-quote". */
  task?: string;
  /** The ID that correlates one request across the services. */
  requestId?: string;
  /** Extra context fields. The fields appear in the JSON line. */
  [key: string]: unknown;
}

/** The logger that both APIs use. */
export interface Logger {
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
}

/** Options for the logger. */
export interface LoggerOptions {
  /** The machine name or container ID. Defaults to the host name. */
  machineId?: string;
  /** The sink for each JSON line. Defaults to standard output. */
  writer?: (line: string) => void;
}

/**
 * Creates a structured logger. Each call writes one JSON line to the writer.
 * Security rule: never pass the API key or auth headers into the context.
 */
export function createLogger(app: string, options: LoggerOptions = {}): Logger {
  const machineId = options.machineId ?? os.hostname();
  const write =
    options.writer ??
    ((line: string) => {
      process.stdout.write(`${line}\n`);
    });

  function emit(level: LogLevel, message: string, context: LogContext = {}): void {
    const { task, requestId, ...rest } = context;
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      app,
      machine: machineId,
      ...(task !== undefined ? { task } : {}),
      ...(requestId !== undefined ? { requestId } : {}),
      message,
      ...rest,
    });
    write(line);
  }

  return {
    info: (message, context) => emit('info', message, context),
    warn: (message, context) => emit('warn', message, context),
    error: (message, context) => emit('error', message, context),
  };
}
