import type { Logger } from '@cqa/shared';
import { registerShutdown } from '../shutdown';

function makeLogger(): { logger: Logger; lines: Array<Record<string, unknown>> } {
  const lines: Array<Record<string, unknown>> = [];
  const logger = {
    info: (message: string) => lines.push({ level: 'info', message }),
    warn: (message: string) => lines.push({ level: 'warn', message }),
    error: (message: string) => lines.push({ level: 'error', message }),
  } as unknown as Logger;
  return { logger, lines };
}

function makeServer(options: { callsCloseCallback: boolean } = { callsCloseCallback: true }) {
  return {
    close(callback?: (err?: Error) => void) {
      if (options.callsCloseCallback && callback) {
        callback();
      }
      return this;
    },
  };
}

function emit(signal: 'SIGINT' | 'SIGTERM') {
  process.emit(signal, signal);
}

function makeTimers() {
  const scheduled: Array<{ callback: () => void; ms: number }> = [];
  const timers = (callback: () => void, ms: number) => {
    scheduled.push({ callback, ms });
    return undefined;
  };
  return { timers, scheduled };
}

describe('registerShutdown', () => {
  beforeEach(() => {
    process.removeAllListeners('SIGINT');
    process.removeAllListeners('SIGTERM');
  });

  afterAll(() => {
    process.removeAllListeners('SIGINT');
    process.removeAllListeners('SIGTERM');
  });

  it('closes the server and exits with code 0 on SIGTERM', () => {
    const { logger, lines } = makeLogger();
    const exit = jest.fn();
    const server = makeServer();

    registerShutdown(server, { logger, exit, timers: makeTimers().timers });
    emit('SIGTERM');

    expect(exit).toHaveBeenCalledWith(0);
    expect(lines).toEqual([
      { level: 'info', message: 'Shutting down' },
      { level: 'info', message: 'Shutdown complete' },
    ]);
  });

  it('closes the server and exits with code 0 on SIGINT', () => {
    const { logger } = makeLogger();
    const exit = jest.fn();

    registerShutdown(makeServer(), { logger, exit, timers: makeTimers().timers });
    emit('SIGINT');

    expect(exit).toHaveBeenCalledWith(0);
  });

  it('ignores a second signal while it shuts down', () => {
    const { logger } = makeLogger();
    const exit = jest.fn();
    let closeCalls = 0;
    const server = {
      close(callback?: (err?: Error) => void) {
        closeCalls += 1;
        if (callback) callback();
        return this;
      },
    };

    registerShutdown(server, { logger, exit, timers: makeTimers().timers });
    emit('SIGTERM');
    emit('SIGTERM');

    expect(closeCalls).toBe(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('exits with code 1 when connections stay open past the timeout', () => {
    const { logger } = makeLogger();
    const exit = jest.fn();
    const { timers, scheduled } = makeTimers();
    // The server never calls the close callback. Connections stay open.
    const server = makeServer({ callsCloseCallback: false });

    registerShutdown(server, { logger, exit, forceExitAfterMs: 10_000, timers });
    emit('SIGTERM');

    expect(exit).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.ms).toBe(10_000);
    scheduled[0]?.callback();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
