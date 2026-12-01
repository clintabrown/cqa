import os from 'node:os';
import { createLogger, type Logger } from '../logger';

describe('createLogger', () => {
  function capture(): { lines: Array<Record<string, unknown>>; writer: (line: string) => void } {
    const lines: Array<Record<string, unknown>> = [];
    return {
      lines,
      writer: (line: string) => {
        lines.push(JSON.parse(line) as Record<string, unknown>);
      },
    };
  }

  it('writes one JSON line with the agreed schema fields', () => {
    const { lines, writer } = capture();
    const logger: Logger = createLogger('quote-api', { machineId: 'host-1', writer });

    logger.info('Vendor quote generated', {
      task: 'generate-quote',
      requestId: 'r-1',
      statusCode: 200,
      durationMs: 42,
    });

    expect(lines).toHaveLength(1);
    const [line] = lines;
    if (line === undefined) {
      throw new Error('the logger wrote no line');
    }
    expect(line.timestamp).toEqual(expect.any(String));
    expect(line.level).toBe('info');
    expect(line.app).toBe('quote-api');
    expect(line.machine).toBe('host-1');
    expect(line.task).toBe('generate-quote');
    expect(line.requestId).toBe('r-1');
    expect(line.message).toBe('Vendor quote generated');
    expect(line.statusCode).toBe(200);
    expect(line.durationMs).toBe(42);
  });

  it('writes each level without extra context', () => {
    const { lines, writer } = capture();
    const logger = createLogger('vendor-api', { machineId: 'host-2', writer });

    logger.info('one');
    logger.warn('two');
    logger.error('three');

    expect(lines.map((line) => line.level)).toEqual(['info', 'warn', 'error']);
    for (const line of lines) {
      expect(line.app).toBe('vendor-api');
      expect(line.machine).toBe('host-2');
    }
  });

  it('defaults the machine ID to the host name', () => {
    const { lines, writer } = capture();
    const logger = createLogger('quote-api', { writer });

    logger.info('hello');

    expect(lines[0]?.machine).toBe(os.hostname());
  });

  it('defaults the writer to standard output', () => {
    const spy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      const logger = createLogger('vendor-api', { machineId: 'host-3' });
      logger.info('to stdout');
      expect(spy).toHaveBeenCalledTimes(1);
      const written = spy.mock.calls[0]?.[0] as string;
      expect(typeof written).toBe('string');
      const parsed = JSON.parse(written) as Record<string, unknown>;
      expect(parsed.message).toBe('to stdout');
      expect(String(written).endsWith('\n')).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});
