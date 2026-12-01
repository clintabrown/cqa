import { type Logger, QuoteRequestSchema, apiErrorBody } from '@cqa/shared';
import { type NextFunction, type Request, type Response, Router } from 'express';
import type { InFlightLimiter } from '../admission';
import type {
  VendorQuoteClient,
  VendorQuoteFailureKind,
  VendorQuoteResult,
} from '../services/vendor-quote-client';

/** The friendly response for each vendor failure kind. */
const FAILURE_RESPONSES: Record<
  VendorQuoteFailureKind,
  { status: number; code: string; message: string }
> = {
  unavailable: {
    status: 502,
    code: 'QUOTE_SERVICE_UNAVAILABLE',
    message: 'The quote service is temporarily unavailable. Try again.',
  },
  timeout: {
    status: 504,
    code: 'QUOTE_SERVICE_TIMEOUT',
    message: 'The quote service did not respond in time. Try again.',
  },
  network: {
    status: 502,
    code: 'QUOTE_SERVICE_UNREACHABLE',
    message: 'The quote service could not be reached. Try again.',
  },
  unauthorized: {
    status: 500,
    code: 'VENDOR_CONFIGURATION',
    message: 'The quote service is not configured correctly. Contact the support team.',
  },
  'invalid-response': {
    status: 502,
    code: 'VENDOR_ERROR',
    message: 'The quote service returned an unexpected response. Try again.',
  },
};

/** Creates the quote routes for the quote API. */
export function createQuotesRouter(
  client: VendorQuoteClient,
  logger: Logger,
  inFlight: InFlightLimiter,
): Router {
  const router = Router();

  router.post(
    '/api/quotes',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const requestId = res.locals.requestId as string;

        // Contract: validate against the shared schema before the vendor call.
        const parsed = QuoteRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          const details = parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          }));
          logger.warn('Rejected a request with invalid data', {
            task: 'generate-quote',
            requestId,
            statusCode: 400,
          });
          res
            .status(400)
            .json(apiErrorBody('VALIDATION_ERROR', 'The request data is not valid.', details));
          return;
        }

        if (!inFlight.tryEnter()) {
          logger.warn('Rejected a quote request because the service is busy', {
            task: 'generate-quote',
            requestId,
            statusCode: 503,
          });
          res
            .status(503)
            .json(apiErrorBody('QUOTE_SERVICE_BUSY', 'The quote service is busy. Try again.'));
          return;
        }

        try {
          const startedAt = Date.now();
          const result: VendorQuoteResult = await client.createQuote(parsed.data, { requestId });
          const durationMs = Date.now() - startedAt;

          if (result.ok) {
            logger.info('Quote generated', {
              task: 'generate-quote',
              requestId,
              statusCode: 200,
              attempts: result.attempts,
              durationMs,
            });
            res.status(200).json(result.quote);
            return;
          }

          const failure = result.failure;
          const mapped = FAILURE_RESPONSES[failure.kind];
          logger.warn('The vendor quote request failed', {
            task: 'generate-quote',
            requestId,
            statusCode: mapped.status,
            failure: failure.kind,
            attempts: failure.attempts,
            vendorStatus: failure.lastStatus,
            durationMs,
          });
          res.status(mapped.status).json(apiErrorBody(mapped.code, mapped.message));
        } finally {
          inFlight.leave();
        }
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
