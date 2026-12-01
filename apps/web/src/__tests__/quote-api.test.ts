import { QuoteApiError, generateQuote } from '../api/quote-api';

const validQuote = {
  quoteId: '4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60',
  commissionRate: 0.0175,
  totalCommission: 1312.5,
};

const validRequest = {
  loanAmount: 25_000,
  loanTermInMonths: 36,
  riskBand: 'MEDIUM' as const,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('generateQuote success', () => {
  it('returns the quote from the API', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse(validQuote)) as unknown as typeof fetch;

    const quote = await generateQuote(validRequest, { fetchImpl });

    expect(quote).toEqual(validQuote);
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/quotes',
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(validRequest),
      }),
    );
  });

  it('sends the staff Authorization header when the app is signed in', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse(validQuote)) as unknown as typeof fetch;

    await generateQuote(validRequest, { fetchImpl, authorization: 'Basic abc' });

    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/quotes',
      expect.objectContaining({
        headers: { 'content-type': 'application/json', authorization: 'Basic abc' },
      }),
    );
  });

  it('rejects a quote that does not match the contract', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse({ quoteId: 'nope' })) as unknown as typeof fetch;

    await expect(generateQuote(validRequest, { fetchImpl })).rejects.toThrow(
      new QuoteApiError('The quote data is not valid. Try again.'),
    );
  });
});

describe('generateQuote failure mapping', () => {
  it('uses the friendly message from the error body', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: { code: 'QUOTE_SERVICE_TIMEOUT', message: 'Take a break.' } }, 504),
      ) as unknown as typeof fetch;

    await expect(generateQuote(validRequest, { fetchImpl })).rejects.toThrow('Take a break.');
  });

  it('falls back to the generic message when the body is not JSON', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        new Response('Gateway Timeout', { status: 504 }),
      ) as unknown as typeof fetch;

    await expect(generateQuote(validRequest, { fetchImpl })).rejects.toThrow(
      'The quote service is temporarily unavailable. Try again.',
    );
  });

  it('falls back to the generic message when the body has no error text', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse({ error: { code: 'X' } }, 502)) as unknown as typeof fetch;

    await expect(generateQuote(validRequest, { fetchImpl })).rejects.toThrow(
      'The quote service is temporarily unavailable. Try again.',
    );
  });

  it('keeps the 401 status so the app can ask for a new sign-in', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'Staff sign-in is required.' } },
          401,
        ),
      ) as unknown as typeof fetch;

    try {
      await generateQuote(validRequest, { fetchImpl });
      throw new Error('The quote call should have failed.');
    } catch (error) {
      expect(error).toBeInstanceOf(QuoteApiError);
      expect((error as QuoteApiError).status).toBe(401);
      expect((error as Error).message).toBe('Staff sign-in is required.');
    }
  });

  it('shows a friendly message on a network failure', async () => {
    const fetchImpl = jest
      .fn()
      .mockRejectedValue(new TypeError('network down')) as unknown as typeof fetch;

    await expect(generateQuote(validRequest, { fetchImpl })).rejects.toThrow(
      'The quote service could not be reached. Try again.',
    );
  });

  it('gives up after the browser-side timeout', async () => {
    const hanging = ((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('The operation was aborted');
          error.name = 'AbortError';
          reject(error);
        });
      })) as unknown as typeof fetch;

    await expect(
      generateQuote(validRequest, { fetchImpl: hanging, timeoutMs: 20 }),
    ).rejects.toThrow('The quote request timed out. Try again.');
  }, 10_000);
});
