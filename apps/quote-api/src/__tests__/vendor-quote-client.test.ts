import type { QuoteApiConfig } from '../config';
import { type VendorFetch, createVendorQuoteClient } from '../services/vendor-quote-client';

const config: QuoteApiConfig = {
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
  staffUser: 'staff',
  staffPassword: 'staff-password-16',
};

const validQuote = {
  quoteId: '4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60',
  commissionRate: 0.0175,
  totalCommission: 131.25,
};

const validRequest = { loanAmount: 25_000, loanTermInMonths: 36, riskBand: 'MEDIUM' } as const;

interface FetchScript {
  status?: number;
  body?: unknown;
  jsonThrows?: boolean;
  throwError?: boolean;
}

function makeHarness(script: FetchScript[]) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const sleeps: number[] = [];
  const fetchImpl: VendorFetch = (url, init) => {
    calls.push({ url, init });
    const step = script.shift();
    if (step === undefined) {
      return Promise.reject(new Error('the test script has no steps left'));
    }
    if (step.throwError) {
      return Promise.reject(new Error('connection reset'));
    }
    return Promise.resolve({
      status: step.status ?? 200,
      json: () => {
        if (step.jsonThrows) {
          return Promise.reject(new Error('invalid JSON'));
        }
        return Promise.resolve(step.body ?? validQuote);
      },
    });
  };
  const client = createVendorQuoteClient(config, {
    fetchImpl,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    now: () => 0,
  });
  return { client, calls, sleeps };
}

function headersOf(init: RequestInit): Record<string, string> {
  return init.headers as Record<string, string>;
}

describe('createVendorQuoteClient happy path', () => {
  it('returns the quote on the first attempt', async () => {
    const { client, calls, sleeps } = makeHarness([{ status: 200 }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({ ok: true, quote: validQuote, attempts: 1 });
    expect(calls).toHaveLength(1);
    expect(sleeps).toEqual([]);
    expect(calls[0]?.url).toBe('http://vendor.test/v1/quotes');
    expect(headersOf(calls[0]?.init ?? {})['x-api-key']).toBe('secret-key');
    expect(headersOf(calls[0]?.init ?? {})['content-type']).toBe('application/json');
  });

  it('sends the request payload as JSON and forwards the request ID', async () => {
    const { client, calls } = makeHarness([{ status: 200 }]);

    await client.createQuote({ ...validRequest }, { requestId: 'r-42' });

    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(validRequest);
    expect(headersOf(calls[0]?.init ?? {})['x-request-id']).toBe('r-42');
  });
});

describe('retries on transient failures', () => {
  it('retries a 503 and succeeds on the second attempt', async () => {
    const { client, sleeps } = makeHarness([{ status: 503 }, { status: 200 }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.attempts).toBe(2);
    }
    expect(sleeps).toEqual([250]);
  });

  it('retries up to three times with the agreed backoff', async () => {
    const { client, sleeps } = makeHarness([
      { status: 503 },
      { status: 503 },
      { status: 503 },
      { status: 200 },
    ]);

    const result = await client.createQuote({ ...validRequest });

    expect(result.ok).toBe(true);
    expect(sleeps).toEqual([250, 500, 1000]);
  });

  it('retries a network error', async () => {
    const { client, sleeps } = makeHarness([{ throwError: true }, { status: 200 }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result.ok).toBe(true);
    expect(sleeps).toEqual([250]);
  });

  it('reports an unavailable vendor after all attempts fail with 503', async () => {
    const { client, sleeps } = makeHarness([
      { status: 503 },
      { status: 503 },
      { status: 503 },
      { status: 503 },
    ]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'unavailable', attempts: 4, lastStatus: 503 },
    });
    expect(sleeps).toEqual([250, 500, 1000]);
  });

  it('reports a network failure after all attempts fail', async () => {
    const { client } = makeHarness([
      { throwError: true },
      { throwError: true },
      { throwError: true },
      { throwError: true },
    ]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({ ok: false, failure: { kind: 'network', attempts: 4 } });
  });
});

describe('does not retry permanent failures', () => {
  it('stops at once on a 401', async () => {
    const { client, sleeps } = makeHarness([{ status: 401 }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'unauthorized', attempts: 1, lastStatus: 401 },
    });
    expect(sleeps).toEqual([]);
  });

  it('stops at once on a 400', async () => {
    const { client, sleeps } = makeHarness([{ status: 400 }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'invalid-response', attempts: 1, lastStatus: 400 },
    });
    expect(sleeps).toEqual([]);
  });

  it('stops at once when the response body is not a valid quote', async () => {
    const { client, sleeps } = makeHarness([{ status: 200, body: { quoteId: 'nope' } }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'invalid-response', attempts: 1, lastStatus: 200 },
    });
    expect(sleeps).toEqual([]);
  });

  it('stops at once when the response body is not JSON', async () => {
    const { client, sleeps } = makeHarness([{ status: 200, jsonThrows: true }]);

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({
      ok: false,
      failure: { kind: 'invalid-response', attempts: 1, lastStatus: 200 },
    });
    expect(sleeps).toEqual([]);
  });
});

describe('timeouts', () => {
  it('times out each attempt and gives up with a timeout failure', async () => {
    // The vendor never answers. Each attempt gets 30 ms. The deadline is generous.
    const hanging: VendorFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          const error = new Error('The operation was aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    const sleeps: number[] = [];
    const client = createVendorQuoteClient(
      { ...config, attemptTimeoutMs: 30, backoffMs: [5, 5, 5], requestDeadlineMs: 500 },
      {
        fetchImpl: hanging,
        sleep: async (ms) => {
          sleeps.push(ms);
        },
        now: () => 0,
      },
    );

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({ ok: false, failure: { kind: 'timeout', attempts: 4 } });
    expect(sleeps).toEqual([5, 5, 5]);
  }, 10_000);

  it('fails at once when the deadline is already spent', async () => {
    // The clock jumps past the deadline on the first read.
    let clockCalls = 0;
    const now = () => {
      clockCalls += 1;
      return clockCalls * 50_000;
    };
    const fetchImpl = jest.fn() as unknown as VendorFetch;
    const client = createVendorQuoteClient(config, { fetchImpl, now });

    const result = await client.createQuote({ ...validRequest });

    expect(result).toEqual({ ok: false, failure: { kind: 'timeout', attempts: 0 } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
