import { type Logger, apiErrorBody } from '@cqa/shared';
import type { NextFunction, Request, Response } from 'express';
import type { RateLimiter } from './admission';
import { secretEqual } from './secret-equal';

/**
 * The header the web proxy sets. The browser never sends a trusted value.
 * Vite and nginx must use this same name.
 */
export const QUOTE_API_KEY_HEADER = 'x-quote-api-key';

const UNAUTHORIZED_BODY = apiErrorBody('UNAUTHORIZED', 'The caller is not authorized.');
const RATE_LIMIT_BODY = apiErrorBody('RATE_LIMITED', 'Too many quote requests. Try again shortly.');

/**
 * Gates POST /api/quotes. Mount it on that path so Express matches a trailing
 * slash and letter case the same way it matches the route. Origin is not a
 * credential: a non-browser caller can set it or omit it. The proxy key is the
 * credential for this hop. Unauthorized calls do not consume the rate limit.
 */
export function createQuoteAccess(expectedKey: string, limiter: RateLimiter, logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'POST') {
      next();
      return;
    }

    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
    if (!secretEqual(req.header(QUOTE_API_KEY_HEADER), expectedKey)) {
      logger.warn('Rejected an unauthorized quote request', {
        task: 'generate-quote',
        requestId,
        statusCode: 401,
      });
      res.status(401).json(UNAUTHORIZED_BODY);
      return;
    }

    if (!limiter.tryTake()) {
      logger.warn('Rejected a quote request because of the rate limit', {
        task: 'generate-quote',
        requestId,
        statusCode: 429,
      });
      res.status(429).json(RATE_LIMIT_BODY);
      return;
    }

    next();
  };
}
