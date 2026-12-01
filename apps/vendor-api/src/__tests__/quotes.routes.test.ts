import { type Logger, createLogger } from '@cqa/shared';
import request from 'supertest';
import type { VendorConfig } from '../config';
import { createVendorApp } from '../server';
import { COMMISSION_RATES, roundTo2 } from '../services/commission';

const silentLogger: Logger = createLogger('vendor-api', { machineId: 'test', writer: () => {} });

const VALID_KEY = 'test-key';
const baseConfig: VendorConfig = {
  port: 3002,
  host: '127.0.0.1',
  failureRate: 0,
  apiKeys: [VALID_KEY],
};

const validRequest = {
  loanAmount: 25_000,
  loanTermInMonths: 36,
  riskBand: 'MEDIUM',
};

function makeApp(overrides: Partial<VendorConfig> = {}) {
  return createVendorApp({ ...baseConfig, ...overrides }, { logger: silentLogger });
}

describe('POST /v1/quotes security', () => {
  it('rejects a request without an API key', async () => {
    const response = await request(makeApp()).post('/v1/quotes').send(validRequest);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'The API key is missing or not valid.' },
    });
  });

  it('rejects a request with an unknown API key', async () => {
    const response = await request(makeApp())
      .post('/v1/quotes')
      .set('x-api-key', 'wrong-key')
      .send(validRequest);

    expect(response.status).toBe(401);
  });

  it('returns the same response for a missing key and an unknown key', async () => {
    const app = makeApp();

    const missing = await request(app).post('/v1/quotes').send(validRequest);
    const wrong = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', 'wrong-key')
      .send(validRequest);

    expect(missing.status).toBe(401);
    expect(missing.body).toEqual(wrong.body);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('POST /v1/quotes validation', () => {
  it('rejects a request with a missing field and reports the field', async () => {
    const response = await request(makeApp())
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send({ loanTermInMonths: 36, riskBand: 'MEDIUM' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const details = response.body.error.details as Array<{ path: string; message: string }>;
    expect(details.some((detail) => detail.path === 'loanAmount')).toBe(true);
  });

  it('rejects a risk band outside the agreed set', async () => {
    const response = await request(makeApp())
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send({ ...validRequest, riskBand: 'EXTREME' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a malformed JSON body', async () => {
    const response = await request(makeApp())
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .set('Content-Type', 'application/json')
      .send('{"loanAmount":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects a body over the limit with 413', async () => {
    const response = await request(makeApp())
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send({ ...validRequest, loanAmount: 'a'.repeat(150_000) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('POST /v1/quotes success', () => {
  it('returns a quote that matches the agreed contract for each band', async () => {
    for (const riskBand of ['LOW', 'MEDIUM', 'HIGH'] as const) {
      const response = await request(makeApp())
        .post('/v1/quotes')
        .set('x-api-key', VALID_KEY)
        .send({ ...validRequest, riskBand });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        quoteId: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
        ),
        commissionRate: COMMISSION_RATES[riskBand],
        totalCommission: roundTo2(
          validRequest.loanAmount *
            COMMISSION_RATES[riskBand] *
            (validRequest.loanTermInMonths / 12),
        ),
      });
    }
  });

  it('creates a new quote ID for each request', async () => {
    const app = makeApp();
    const first = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send(validRequest);
    const second = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send(validRequest);

    expect(first.body.quoteId).not.toBe(second.body.quoteId);
  });
});

describe('POST /v1/quotes failure simulation', () => {
  it('returns a random 503 when the failure rate is set', async () => {
    const app = makeApp({ failureRate: 1 });

    const response = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send(validRequest);

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('VENDOR_UNAVAILABLE');
  });

  it('checks the API key before the failure simulation', async () => {
    const app = makeApp({ failureRate: 1 });

    const response = await request(app).post('/v1/quotes').send(validRequest);

    expect(response.status).toBe(401);
  });

  it('validates the request before the failure simulation', async () => {
    const app = makeApp({ failureRate: 1 });

    const response = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send({ ...validRequest, loanAmount: 0 });

    expect(response.status).toBe(400);
  });
});

describe('request IDs and routes', () => {
  it('echoes a caller request ID and creates one when the caller sends none', async () => {
    const app = makeApp();

    const echoed = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .set('x-request-id', 'r-fixed')
      .send(validRequest);
    expect(echoed.headers['x-request-id']).toBe('r-fixed');

    const created = await request(app)
      .post('/v1/quotes')
      .set('x-api-key', VALID_KEY)
      .send(validRequest);
    expect(created.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('serves the health route without a key', async () => {
    const response = await request(makeApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns the agreed error shape for unknown routes', async () => {
    const response = await request(makeApp()).get('/v1/nothing');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
