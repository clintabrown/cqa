import { type QuoteRequest, type QuoteResponse, QuoteResponseSchema } from '@cqa/shared';
import type { QuoteApiConfig } from '../config';

/** A minimal response type for the vendor call. The real fetch response satisfies this shape. */
export interface VendorFetchResponse {
  status: number;
  json(): Promise<unknown>;
}

/** The fetch function that the client uses. Tests inject a fake. */
export type VendorFetch = (url: string, init: RequestInit) => Promise<VendorFetchResponse>;

/** Dependencies for the vendor client. Tests inject each one. */
export interface VendorQuoteClientDeps {
  fetchImpl?: VendorFetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** The transient failures that the client retries. The permanent failures stop at once. */
export type VendorQuoteFailureKind =
  | 'unavailable'
  | 'timeout'
  | 'network'
  | 'unauthorized'
  | 'invalid-response';

export interface VendorQuoteFailure {
  kind: VendorQuoteFailureKind;
  /** The number of attempts that the client made. */
  attempts: number;
  /** The status of the last vendor response, when a response arrived. */
  lastStatus?: number;
}

export type VendorQuoteResult =
  | { ok: true; quote: QuoteResponse; attempts: number }
  | { ok: false; failure: VendorQuoteFailure };

export interface CreateQuoteOptions {
  /** The request ID from the browser request. The vendor logs it. */
  requestId?: string;
}

/** The client that talks to the vendor API. */
export interface VendorQuoteClient {
  createQuote(request: QuoteRequest, options?: CreateQuoteOptions): Promise<VendorQuoteResult>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Creates the vendor quote client.
 *
 * Rules:
 * - One attempt gets attemptTimeoutMs. The whole request gets requestDeadlineMs.
 * - The client retries transient failures: a 5xx response, a timeout, a network error.
 * - The client does not retry a 401, a 4xx or a malformed response.
 * - The wait before retry N is backoffMs[N-1].
 */
export function createVendorQuoteClient(
  config: QuoteApiConfig,
  deps: VendorQuoteClientDeps = {},
): VendorQuoteClient {
  const fetchImpl = deps.fetchImpl ?? (fetch as unknown as VendorFetch);
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? Date.now;
  const url = `${config.vendorBaseUrl.replace(/\/+$/, '')}/v1/quotes`;
  const maxAttempts = config.maxRetries + 1;

  async function createQuote(
    request: QuoteRequest,
    options: CreateQuoteOptions = {},
  ): Promise<VendorQuoteResult> {
    const start = now();
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-api-key': config.vendorApiKey,
    };
    if (options.requestId !== undefined) {
      headers['x-request-id'] = options.requestId;
    }

    let attempt = 1;
    for (;;) {
      const remaining = config.requestDeadlineMs - (now() - start);
      if (remaining <= 0) {
        return { ok: false, failure: { kind: 'timeout', attempts: attempt - 1 } };
      }

      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        Math.min(config.attemptTimeoutMs, remaining),
      );
      let response: VendorFetchResponse;
      try {
        response = await fetchImpl(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(request),
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timer);
        const kind = isAbortError(error) ? 'timeout' : 'network';
        if (attempt >= maxAttempts) {
          return { ok: false, failure: { kind, attempts: attempt } };
        }
        await sleep(config.backoffMs[attempt - 1] ?? 0);
        attempt += 1;
        continue;
      }
      clearTimeout(timer);

      if (response.status === 200) {
        let body: unknown;
        try {
          body = await response.json();
        } catch {
          return {
            ok: false,
            failure: { kind: 'invalid-response', attempts: attempt, lastStatus: response.status },
          };
        }
        const quote = parseQuote(body);
        if (quote === undefined) {
          return {
            ok: false,
            failure: { kind: 'invalid-response', attempts: attempt, lastStatus: response.status },
          };
        }
        return { ok: true, quote, attempts: attempt };
      }

      if (response.status === 401) {
        return {
          ok: false,
          failure: { kind: 'unauthorized', attempts: attempt, lastStatus: response.status },
        };
      }

      if (response.status >= 400 && response.status < 500) {
        return {
          ok: false,
          failure: { kind: 'invalid-response', attempts: attempt, lastStatus: response.status },
        };
      }

      // A 5xx response is transient. Retry it.
      if (attempt >= maxAttempts) {
        return {
          ok: false,
          failure: { kind: 'unavailable', attempts: attempt, lastStatus: response.status },
        };
      }
      await sleep(config.backoffMs[attempt - 1] ?? 0);
      attempt += 1;
    }
  }

  return { createQuote };
}

function parseQuote(body: unknown): QuoteResponse | undefined {
  const parsed = QuoteResponseSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}
