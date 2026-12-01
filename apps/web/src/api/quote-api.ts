import { type QuoteRequest, type QuoteResponse, QuoteResponseSchema } from '@cqa/shared/contract';

/** The error that the web app shows when a quote request fails. */
export class QuoteApiError extends Error {}

/** Dependencies for the quote call. Tests inject each one. */
export interface GenerateQuoteDeps {
  fetchImpl?: typeof fetch;
  /** The last-resort guard for the browser, in milliseconds. */
  timeoutMs?: number;
}

const GENERIC_FAILURE_MESSAGE = 'The quote service is temporarily unavailable. Try again.';

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Sends the loan details to the quote API and returns the quote.
 * The call gives up after timeoutMs and shows a friendly message.
 */
export async function generateQuote(
  request: QuoteRequest,
  deps: GenerateQuoteDeps = {},
): Promise<QuoteResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl('/api/quotes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new QuoteApiError(await friendlyMessage(response));
    }

    const body: unknown = await response.json();
    const parsed = QuoteResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new QuoteApiError('The quote data is not valid. Try again.');
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof QuoteApiError) {
      throw error;
    }
    if (isAbortError(error)) {
      throw new QuoteApiError('The quote request timed out. Try again.');
    }
    throw new QuoteApiError('The quote service could not be reached. Try again.');
  } finally {
    clearTimeout(timer);
  }
}

async function friendlyMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    if (typeof body?.error?.message === 'string' && body.error.message !== '') {
      return body.error.message;
    }
  } catch {
    // The body is not JSON. Fall through to the generic message.
  }
  return GENERIC_FAILURE_MESSAGE;
}
