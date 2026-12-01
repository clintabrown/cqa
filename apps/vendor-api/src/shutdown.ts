import type { Logger } from '@cqa/shared';

/** The part of a server that the shutdown needs. */
export interface ClosableServer {
  close(callback?: (err?: Error) => void): unknown;
}

/** Dependencies for the shutdown. Tests can inject each one. */
export interface ShutdownDeps {
  logger: Logger;
  /** The time before the process exits even if connections stay open, in milliseconds. */
  forceExitAfterMs?: number;
  exit?: (code: number) => void;
  timers?: (callback: () => void, ms: number) => unknown;
}

/**
 * Handles SIGINT and SIGTERM.
 * The process stops accepting connections, finishes in-flight requests, then exits.
 * The process exits after the timeout even if connections stay open.
 */
export function registerShutdown(server: ClosableServer, deps: ShutdownDeps): void {
  const { logger, forceExitAfterMs = 10_000 } = deps;
  const exit = deps.exit ?? ((code: number) => process.exit(code));
  const timers = deps.timers ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));

  let shuttingDown = false;

  function shutdown(signal: string): void {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('Shutting down', { task: 'shutdown', signal });

    server.close(() => {
      logger.info('Shutdown complete', { task: 'shutdown' });
      exit(0);
    });

    timers(
      () => {
        logger.error('Forced exit after the shutdown timeout', { task: 'shutdown' });
        exit(1);
      },
      forceExitAfterMs
    );
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
