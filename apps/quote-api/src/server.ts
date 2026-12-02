import { randomUUID } from 'node:crypto';
import { type Logger, apiErrorBody, createLogger } from '@cqa/shared';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createQuoteAccess } from './access';
import { createInFlightLimiter, createRateLimiter } from './admission';
import type { QuoteApiConfig } from './config';
import { createQuotesRouter } from './routes/quotes';
import { type VendorQuoteClient, createVendorQuoteClient } from './services/vendor-quote-client';
import { createStaffAccess } from './staff-access';

/** The header that carries the request ID across services. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** The request body limit. Larger bodies get a 413 response. */
export const BODY_LIMIT = '100kb';

/** Dependencies for the app. Tests inject each one. */
export interface AppDeps {
  logger?: Logger;
  client?: VendorQuoteClient;
  /** The clock for the rate limiter. Tests inject it. */
  now?: () => number;
}

/** Creates the quote API app. The function does not listen; main.ts listens. */
export function createQuoteApiApp(config: QuoteApiConfig, deps: AppDeps = {}): Express {
  const logger = deps.logger ?? createLogger('quote-api');
  const client = deps.client ?? createVendorQuoteClient(config);
  const app = express();

  app.disable('x-powered-by');

  // CORS is a browser policy. It does not authenticate the caller. A non-browser
  // client can omit Origin or set an allowed value. The proxy key is the control.
  app.use(cors({ origin: config.corsOrigins }));

  // Request ID: accept one from the caller or create a new one. Log every request on completion.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header(REQUEST_ID_HEADER) ?? randomUUID();
    // Capture the full path before a router mount strips its prefix. Express
    // restores req.url later, but a rejected request never reaches that point.
    const requestPath = req.originalUrl.split('?')[0] ?? req.path;
    res.locals.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      logger.info('Request handled', {
        task: 'http',
        requestId,
        method: req.method,
        path: requestPath,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs),
      });
    });
    next();
  });

  const rateLimiter = createRateLimiter(
    config.rateLimitMax,
    config.rateLimitWindowMs,
    deps.now ?? Date.now,
  );
  // Health stays public so Compose can check it without a staff credential.
  app.get('/v1/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // The staff gate runs before quote access. A rejected staff request does not
  // consume the quote rate limit or reach the body parser.
  app.use('/v1', createStaffAccess(config.staffUser, config.staffPassword, logger));
  app.use('/v1/quotes', createQuoteAccess(config.quoteApiKey, rateLimiter, logger));

  app.use(express.json({ limit: BODY_LIMIT }));

  // The sign-in form checks the staff credential here before it stores it.
  app.post('/v1/session', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  app.use(createQuotesRouter(client, logger, createInFlightLimiter(config.maxInFlight)));

  // Unknown routes get the agreed error shape.
  app.use((req: Request, res: Response) => {
    res.status(404).json(apiErrorBody('NOT_FOUND', 'The route does not exist.'));
  });

  // Every other failure, including body parser errors, gets the agreed error shape.
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    const status = getErrorStatus(err);
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;

    if (status >= 500) {
      logger.error('The request failed', {
        task: 'http',
        requestId,
        statusCode: status,
        detail: err instanceof Error ? err.message : String(err),
      });
    } else {
      logger.warn('The request was rejected', { task: 'http', requestId, statusCode: status });
    }

    if (res.headersSent) {
      next(err);
      return;
    }

    res
      .status(status)
      .json(
        apiErrorBody(
          codeForStatus(status),
          status === 413
            ? `The request body is too large. The limit is ${BODY_LIMIT}.`
            : status === 400
              ? 'The request body is not valid JSON.'
              : 'The service failed to process the request.',
        ),
      );
  });

  return app;
}

interface HttpErrorLike extends Error {
  status?: unknown;
  statusCode?: unknown;
}

function isErrorWithStatus(err: unknown): err is HttpErrorLike {
  return err instanceof Error && ('status' in err || 'statusCode' in err);
}

function getErrorStatus(err: unknown): number {
  if (isErrorWithStatus(err)) {
    const status = err.status ?? err.statusCode;
    if (typeof status === 'number' && status >= 400 && status < 600) {
      return status;
    }
  }
  return 500;
}

function codeForStatus(status: number): string {
  if (status === 413) {
    return 'PAYLOAD_TOO_LARGE';
  }
  if (status === 400) {
    return 'INVALID_JSON';
  }
  return 'INTERNAL';
}
