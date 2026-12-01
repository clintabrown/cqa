import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Logger, createLogger } from '@cqa/shared';
import request from 'supertest';
// Test-only cross-package import: this integration suite exercises the full
// quote-api -> vendor-api path in one process.
import { createVendorApp } from '../../../vendor-api/src/server';
import type { QuoteApiConfig } from '../config';
import { createQuoteApiApp } from '../server';
import type { VendorQuoteFailure, VendorQuoteResult } from '../services/vendor-quote-client';

const silentLogger: Logger = createLogger('quote-api', { machineId: 'test', writer: () => {} });
const silentVendorLogger: Logger = createLogger('vendor-api', {
  machineId: 'test',
  writer: () => {},
});

const validRequest = {
  loanAmount: 25_000,
  loanTermInMonths: 36,
  riskBand: 'MEDIUM',
};

const validQuote = {
  quoteId: '4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60',
  commissionRate: 0.0175,
  totalCommission: 1312.5,
};

const baseConfig: QuoteApiConfig = {
  port: 3001,
  vendorBaseUrl: 'http://vendor.test',
  vendorApiKey: 'secret-key',
  attemptTimeoutMs: 5000,
  maxRetries: 3,
  backoffMs: [250, 500, 1000],
  requestDeadlineMs: 25_000,
  corsOrigins: ['http://localhost:5173'],
};

function makeApp(overrides: Partial<QuoteApiConfig> = {}) {
  return createQuoteApiApp({ ...baseConfig, ...overrides }, { logger: silentLogger });
}

function stubClient(result: VendorQuoteResult) {
  return { createQuote: async () => result };
}

describe('POST /api/quotes validation', () => {
  it('rejects an invalid loan amount and reports the field', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const details = response.body.error.details as Array<{ path: string; message: string }>;
    expect(details.some((detail) => detail.path === 'loanAmount')).toBe(true);
  });

  it('rejects a body over the limit with 413', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .send({ ...validRequest, loanAmount: 'a'.repeat(150_000) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects a malformed JSON body', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .set('Content-Type', 'application/json')
      .send('{"loanAmount":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});

describe('POST /api/quotes vendor failure mapping', () => {
  const cases: Array<{
    failure: VendorQuoteFailure;
    status: number;
    code: string;
  }> = [
    {
      failure: { kind: 'unavailable', attempts: 4, lastStatus: 503 },
      status: 502,
      code: 'QUOTE_SERVICE_UNAVAILABLE',
    },
    {
      failure: { kind: 'timeout', attempts: 4 },
      status: 504,
      code: 'QUOTE_SERVICE_TIMEOUT',
    },
    {
      failure: { kind: 'network', attempts: 4 },
      status: 502,
      code: 'QUOTE_SERVICE_UNREACHABLE',
    },
    {
      failure: { kind: 'unauthorized', attempts: 1, lastStatus: 401 },
      status: 500,
      code: 'VENDOR_CONFIGURATION',
    },
    {
      failure: { kind: 'invalid-response', attempts: 1, lastStatus: 200 },
      status: 502,
      code: 'VENDOR_ERROR',
    },
  ];

  for (const { failure, status, code } of cases) {
    it(`maps ${failure.kind} to ${status} ${code}`, async () => {
      const app = createQuoteApiApp(baseConfig, {
        logger: silentLogger,
        client: stubClient({ ok: false, failure }),
      });

      const response = await request(app).post('/api/quotes').send(validRequest);

      expect(response.status).toBe(status);
      expect(response.body.error.code).toBe(code);
      expect(typeof response.body.error.message).toBe('string');
    });
  }
});

describe('POST /api/quotes success', () => {
  it('returns the vendor quote', async () => {
    const app = createQuoteApiApp(baseConfig, {
      logger: silentLogger,
      client: stubClient({ ok: true, quote: validQuote, attempts: 1 }),
    });

    const response = await request(app).post('/api/quotes').send(validRequest);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(validQuote);
  });
});

describe('CORS', () => {
  it('allows the configured origin', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .set('Origin', 'http://localhost:5173')
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('does not allow another origin', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .set('Origin', 'http://evil.example')
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('request IDs and routes', () => {
  it('echoes a caller request ID and creates one when the caller sends none', async () => {
    const app = makeApp();

    const echoed = await request(app)
      .post('/api/quotes')
      .set('x-request-id', 'r-fixed')
      .send({ ...validRequest, loanAmount: 0 });
    expect(echoed.headers['x-request-id']).toBe('r-fixed');

    const created = await request(app)
      .post('/api/quotes')
      .send({ ...validRequest, loanAmount: 0 });
    expect(created.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('serves the health route', async () => {
    const response = await request(makeApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns the agreed error shape for unknown routes', async () => {
    const response = await request(makeApp()).get('/api/nothing');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});

describe('integration with a live vendor API', () => {
  let vendorServer: http.Server;
  let vendorPort: number;

  beforeAll(async () => {
    const vendorConfig = { port: 0, failureRate: 0, apiKeys: ['integration-key'] };
    const vendorApp = createVendorApp(vendorConfig, { logger: silentVendorLogger });
    vendorServer = http.createServer(vendorApp);
    await new Promise<void>((resolve) => {
      vendorServer.listen(0, '127.0.0.1', () => {
        resolve();
      });
    });
    vendorPort = (vendorServer.address() as AddressInfo).port;
  });

  afterAll(async () => {
    vendorServer.closeAllConnections?.();
    await new Promise<void>((resolve) => {
      vendorServer.close(() => {
        resolve();
      });
    });
  });

  function appForVendor(apiKey: string) {
    return createQuoteApiApp(
      {
        ...baseConfig,
        vendorBaseUrl: `http://127.0.0.1:${vendorPort}`,
        vendorApiKey: apiKey,
      },
      { logger: silentLogger },
    );
  }

  it('returns a valid quote end to end', async () => {
    const response = await request(appForVendor('integration-key'))
      .post('/api/quotes')
      .send(validRequest);

    expect(response.status).toBe(200);
    expect(response.body.quoteId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(response.body.commissionRate).toBe(0.0175);
    expect(response.body.totalCommission).toBe(1312.5);
  });

  it('maps a vendor 401 to a configuration error', async () => {
    const response = await request(appForVendor('wrong-key'))
      .post('/api/quotes')
      .send(validRequest);

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('VENDOR_CONFIGURATION');
  });
});
