import { type Logger, QuoteRequestSchema, apiErrorBody } from '@cqa/shared';
import { type Request, type Response, Router } from 'express';
import type { VendorConfig } from '../config';
import { createQuote } from '../services/commission';

/** The header that carries the vendor API key. */
export const API_KEY_HEADER = 'x-api-key';

/** Creates the quote routes for the mock vendor API. */
export function createQuotesRouter(config: VendorConfig, logger: Logger): Router {
  const router = Router();

  router.post('/v1/quotes', (req: Request, res: Response) => {
    const requestId = res.locals.requestId as string;
    const apiKey = req.header(API_KEY_HEADER);

    // Security: reject a missing or unknown key. The response does not tell which check failed.
    if (apiKey === undefined || !config.apiKeys.includes(apiKey)) {
      logger.warn('Rejected a request without a valid API key', {
        task: 'generate-quote',
        requestId,
        statusCode: 401,
      });
      res.status(401).json(apiErrorBody('UNAUTHORIZED', 'The API key is missing or not valid.'));
      return;
    }

    // Contract: validate the request against the shared schema.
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

    // Simulation: a random fraction of valid requests fails, like a busy third-party service.
    if (Math.random() < config.failureRate) {
      logger.warn('Simulated a vendor failure', {
        task: 'generate-quote',
        requestId,
        statusCode: 503,
      });
      res
        .status(503)
        .json(apiErrorBody('VENDOR_UNAVAILABLE', 'The quote service is temporarily unavailable.'));
      return;
    }

    const quote = createQuote(parsed.data);
    logger.info('Vendor quote generated', { task: 'generate-quote', requestId, statusCode: 200 });
    res.status(200).json(quote);
  });

  return router;
}
