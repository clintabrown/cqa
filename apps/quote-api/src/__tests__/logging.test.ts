import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
// Test-only cross-package import: this suite checks the real quote-api ->
// vendor-api path, including the client that sends the API key.
import { createVendorApp } from '../../../vendor-api/src/server';
import type { QuoteApiConfig } from '../config';
import { createQuoteApiApp } from '../server';

const SECRET = 'super-secret-integration-key';
const QUOTE_KEY = 'quote-log-test-key1';
const STAFF_USER = 'staff';
const STAFF_PASSWORD = 'staff-password-16';
const STAFF_AUTHORIZATION = `Basic ${Buffer.from(`${STAFF_USER}:${STAFF_PASSWORD}`).toString('base64')}`;

const quoteConfig: QuoteApiConfig = {
  port: 3001,
  host: '127.0.0.1',
  vendorBaseUrl: 'http://127.0.0.1:1',
  vendorApiKey: SECRET,
  quoteApiKey: QUOTE_KEY,
  attemptTimeoutMs: 2000,
  maxRetries: 1,
  backoffMs: [50],
  requestDeadlineMs: 10_000,
  corsOrigins: ['http://localhost:5173'],
  maxInFlight: 8,
  rateLimitMax: 1000,
  rateLimitWindowMs: 60_000,
  staffUser: STAFF_USER,
  staffPassword: STAFF_PASSWORD,
};

const validRequest = {
  loanAmount: 25_000,
  loanTermInMonths: 36,
  riskBand: 'MEDIUM',
};

describe('structured logging', () => {
  let vendorServer: http.Server;
  let captured: string[];
  let spy: jest.SpyInstance;

  beforeAll(async () => {
    const vendorApp = createVendorApp(
      { port: 0, host: '127.0.0.1', failureRate: 0, apiKeys: [SECRET] },
      { logger: { info: () => {}, warn: () => {}, error: () => {} } },
    );
    vendorServer = http.createServer(vendorApp);
    await new Promise<void>((resolve) => {
      vendorServer.listen(0, '127.0.0.1', () => {
        resolve();
      });
    });
    const vendorPort = (vendorServer.address() as AddressInfo).port;

    const app = createQuoteApiApp(
      { ...quoteConfig, vendorBaseUrl: `http://127.0.0.1:${vendorPort}` },
      // No logger injected: the app uses the real logger that writes to stdout.
      {},
    );

    captured = [];
    spy = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
      captured.push(String(chunk));
      return true;
    });

    await request(app)
      .post('/api/quotes')
      .set('x-quote-api-key', QUOTE_KEY)
      .set('authorization', STAFF_AUTHORIZATION)
      .set('x-request-id', 'r-log-1')
      .send(validRequest);

    // A rejected request must also log the full path, not the stripped mount path.
    await request(app).get('/api/session').set('x-request-id', 'r-log-2');
  });

  afterAll(async () => {
    spy.mockRestore();
    vendorServer.closeAllConnections?.();
    await new Promise<void>((resolve) => {
      vendorServer.close(() => {
        resolve();
      });
    });
  });

  it('writes structured JSON log lines', () => {
    const lines = captured.map((chunk) => JSON.parse(chunk) as Record<string, unknown>);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.timestamp).toEqual(expect.any(String));
      expect(['info', 'warn', 'error']).toContain(line.level);
      expect(line.app).toBe('quote-api');
      expect(line.machine).toEqual(expect.any(String));
      expect(line.message).toEqual(expect.any(String));
    }
    const requestLine = lines.find((line) => line.task === 'http');
    expect(requestLine?.statusCode).toBe(200);
    expect(requestLine?.path).toBe('/api/quotes');

    const rejectedLine = lines.find((line) => line.task === 'http' && line.requestId === 'r-log-2');
    expect(rejectedLine?.statusCode).toBe(401);
    expect(rejectedLine?.path).toBe('/api/session');
  });

  it('never writes the API key to the logs', () => {
    for (const chunk of captured) {
      expect(chunk).not.toContain(SECRET);
      expect(chunk).not.toContain(QUOTE_KEY);
      expect(chunk).not.toContain(STAFF_PASSWORD);
      expect(chunk).not.toContain(STAFF_AUTHORIZATION);
      expect(chunk).not.toContain('x-api-key');
      expect(chunk).not.toContain('x-quote-api-key');
    }
  });
});
