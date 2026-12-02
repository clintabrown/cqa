import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Logger, createLogger } from '@cqa/shared';
import request from 'supertest';
// Test-only cross-package import: this integration suite exercises the full
// quote-api -> vendor-api path in one process.
import { createVendorApp } from '../../../vendor-api/src/server';
import { QUOTE_API_KEY_HEADER } from '../access';
import type { QuoteApiConfig } from '../config';
import { createQuoteApiApp } from '../server';
import type { AppDeps } from '../server';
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

const STAFF_USER = 'staff';
const STAFF_PASSWORD = 'staff-password-16';
const STAFF_AUTHORIZATION = `Basic ${Buffer.from(`${STAFF_USER}:${STAFF_PASSWORD}`).toString('base64')}`;

const baseConfig: QuoteApiConfig = {
  port: 3001,
  host: '127.0.0.1',
  vendorBaseUrl: 'http://vendor.test',
  vendorApiKey: 'secret-key',
  quoteApiKey: 'quote-api-test-key',
  attemptTimeoutMs: 5000,
  maxRetries: 3,
  backoffMs: [250, 500, 1000],
  requestDeadlineMs: 25_000,
  corsOrigins: ['http://localhost:5173'],
  maxInFlight: 8,
  rateLimitMax: 1000,
  rateLimitWindowMs: 60_000,
  staffUser: STAFF_USER,
  staffPassword: STAFF_PASSWORD,
};

function makeApp(overrides: Partial<QuoteApiConfig> = {}, deps: AppDeps = {}) {
  return createQuoteApiApp({ ...baseConfig, ...overrides }, { logger: silentLogger, ...deps });
}

function postQuotes(app: ReturnType<typeof makeApp>) {
  return request(app)
    .post('/api/quotes')
    .set(QUOTE_API_KEY_HEADER, baseConfig.quoteApiKey)
    .set('authorization', STAFF_AUTHORIZATION);
}

function stubClient(result: VendorQuoteResult) {
  return { createQuote: async () => result };
}

describe('POST /api/quotes validation', () => {
  it('rejects an invalid loan amount and reports the field', async () => {
    const response = await postQuotes(makeApp()).send({ ...validRequest, loanAmount: 0 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const details = response.body.error.details as Array<{ path: string; message: string }>;
    expect(details.some((detail) => detail.path === 'loanAmount')).toBe(true);
  });

  it('rejects a body over the limit with 413', async () => {
    const response = await postQuotes(makeApp()).send({
      ...validRequest,
      loanAmount: 'a'.repeat(150_000),
    });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects a malformed JSON body', async () => {
    const response = await postQuotes(makeApp())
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

      const response = await postQuotes(app).send(validRequest);

      expect(response.status).toBe(status);
      expect(response.body.error.code).toBe(code);
      expect(typeof response.body.error.message).toBe('string');
    });
  }
});

describe('POST /api/quotes success', () => {
  it.each(['/api/quotes/', '/API/QUOTES'])('serves %s with the proxy key', async (path) => {
    const app = createQuoteApiApp(baseConfig, {
      logger: silentLogger,
      client: stubClient({ ok: true, quote: validQuote, attempts: 1 }),
    });

    const response = await request(app)
      .post(path)
      .set(QUOTE_API_KEY_HEADER, baseConfig.quoteApiKey)
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);

    expect(response.status).toBe(200);
  });

  it('returns the vendor quote', async () => {
    const app = createQuoteApiApp(baseConfig, {
      logger: silentLogger,
      client: stubClient({ ok: true, quote: validQuote, attempts: 1 }),
    });

    const response = await postQuotes(app).send(validRequest);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(validQuote);
  });
});

describe('staff access', () => {
  it('rejects a missing or wrong staff credential without a browser challenge', async () => {
    const app = makeApp();
    const missing = await request(app)
      .post('/api/quotes')
      .set(QUOTE_API_KEY_HEADER, baseConfig.quoteApiKey)
      .send(validRequest);
    const wrong = await request(app)
      .post('/api/quotes')
      .set(QUOTE_API_KEY_HEADER, baseConfig.quoteApiKey)
      .set('authorization', `Basic ${Buffer.from('staff:wrong-password-16').toString('base64')}`)
      .send(validRequest);

    expect(missing.status).toBe(401);
    expect(missing.body).toEqual(wrong.body);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
    expect(missing.headers['www-authenticate']).toBeUndefined();
    expect(wrong.headers['www-authenticate']).toBeUndefined();
  });

  it('answers 204 from the session check for the staff credential', async () => {
    const response = await request(makeApp())
      .post('/api/session')
      .set('authorization', STAFF_AUTHORIZATION);

    expect(response.status).toBe(204);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('rejects the session check without a staff credential', async () => {
    const response = await request(makeApp()).post('/api/session');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(response.headers['www-authenticate']).toBeUndefined();
  });
});

describe('quote API access', () => {
  it('returns the same response for a missing key and a wrong key', async () => {
    const app = makeApp();
    const missing = await request(app)
      .post('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);
    const wrong = await request(app)
      .post('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION)
      .set(QUOTE_API_KEY_HEADER, 'wrong-quote-api-key')
      .send(validRequest);

    expect(missing.status).toBe(401);
    expect(missing.body).toEqual(wrong.body);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
  });

  it('does not call the vendor when Origin is spoofed and the proxy key is missing', async () => {
    const createQuote = jest.fn(async () => ({
      ok: true as const,
      quote: validQuote,
      attempts: 1,
    }));
    const app = createQuoteApiApp(baseConfig, {
      logger: silentLogger,
      client: { createQuote },
    });

    const spoofed = await request(app)
      .post('/api/quotes')
      .set('Origin', 'http://localhost:5173')
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);

    expect(spoofed.status).toBe(401);
    expect(createQuote).not.toHaveBeenCalled();

    const allowed = await postQuotes(app).set('Origin', 'http://evil.example').send(validRequest);
    expect(allowed.status).toBe(200);
    expect(createQuote).toHaveBeenCalledTimes(1);
  });

  it.each(['/api/quotes/', '/API/QUOTES'])('requires the proxy key on %s', async (path) => {
    const createQuote = jest.fn(async () => ({
      ok: true as const,
      quote: validQuote,
      attempts: 1,
    }));
    const app = createQuoteApiApp(baseConfig, {
      logger: silentLogger,
      client: { createQuote },
    });

    const response = await request(app)
      .post(path)
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);

    expect(response.status).toBe(401);
    expect(createQuote).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON before parsing when the key is missing', async () => {
    const response = await request(makeApp())
      .post('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION)
      .set('Content-Type', 'application/json')
      .send('{"loanAmount":');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('does not count unauthorized requests toward the rate limit', async () => {
    const app = makeApp({ rateLimitMax: 1 });
    const first = await request(app)
      .post('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);
    const second = await request(app)
      .post('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION)
      .send(validRequest);

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
  });

  it('limits authorized quote requests and opens the window again', async () => {
    let now = 1_000;
    const app = makeApp({ rateLimitMax: 1, rateLimitWindowMs: 60_000 }, { now: () => now });

    const first = await postQuotes(app).send({ ...validRequest, loanAmount: 0 });
    const second = await postQuotes(app).send({ ...validRequest, loanAmount: 0 });

    expect(first.status).toBe(400);
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('RATE_LIMITED');

    now += 60_000;
    const third = await postQuotes(app).send({ ...validRequest, loanAmount: 0 });
    expect(third.status).toBe(400);
  });

  it('rejects a second in-flight quote without calling the vendor again', async () => {
    let release: () => void = () => {};
    const releasePromise = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered: () => void = () => {};
    const enteredPromise = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const createQuote = jest.fn(async () => {
      entered();
      await releasePromise;
      return { ok: true as const, quote: validQuote, attempts: 1 };
    });
    const app = makeApp({ maxInFlight: 1 }, { client: { createQuote } });

    // Start the first request before waiting, so the vendor call is in flight.
    const first = postQuotes(app)
      .send(validRequest)
      .then((response) => response);
    await enteredPromise;
    const second = await postQuotes(app).send(validRequest);

    expect(second.status).toBe(503);
    expect(second.body.error.code).toBe('QUOTE_SERVICE_BUSY');
    expect(createQuote).toHaveBeenCalledTimes(1);

    release();
    expect((await first).status).toBe(200);
  });

  it('does not require the proxy key for a non-POST request after the staff check', async () => {
    const response = await request(makeApp())
      .get('/api/quotes')
      .set('authorization', STAFF_AUTHORIZATION);
    expect(response.status).toBe(404);
  });

  it('does not require the proxy key for the health route', async () => {
    const response = await request(makeApp()).get('/health');
    expect(response.status).toBe(200);
  });
});

describe('CORS', () => {
  it('allows the configured origin', async () => {
    const response = await postQuotes(makeApp())
      .set('Origin', 'http://localhost:5173')
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('does not allow another origin', async () => {
    const response = await postQuotes(makeApp())
      .set('Origin', 'http://evil.example')
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('request IDs and routes', () => {
  it('echoes a caller request ID and creates one when the caller sends none', async () => {
    const app = makeApp();

    const echoed = await postQuotes(app)
      .set('x-request-id', 'r-fixed')
      .send({ ...validRequest, loanAmount: 0 });
    expect(echoed.headers['x-request-id']).toBe('r-fixed');

    const created = await postQuotes(app).send({ ...validRequest, loanAmount: 0 });
    expect(created.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('serves the health route', async () => {
    const response = await request(makeApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns the agreed error shape for unknown routes', async () => {
    const response = await request(makeApp())
      .get('/api/nothing')
      .set('authorization', STAFF_AUTHORIZATION);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});

describe('integration with a live vendor API', () => {
  let vendorServer: http.Server;
  let vendorPort: number;

  beforeAll(async () => {
    const vendorConfig = {
      port: 0,
      host: '127.0.0.1',
      failureRate: 0,
      apiKeys: ['integration-key'],
    };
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
    const response = await postQuotes(appForVendor('integration-key')).send(validRequest);

    expect(response.status).toBe(200);
    expect(response.body.quoteId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(response.body.commissionRate).toBe(0.0175);
    expect(response.body.totalCommission).toBe(1312.5);
  });

  it('maps a vendor 401 to a configuration error', async () => {
    const response = await postQuotes(appForVendor('wrong-key')).send(validRequest);

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('VENDOR_CONFIGURATION');
  });
});
