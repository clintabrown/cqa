import { type Logger, apiErrorBody } from '@cqa/shared';
import type { NextFunction, Request, Response } from 'express';
import { secretEqual } from './secret-equal';

const UNAUTHORIZED_BODY = apiErrorBody('UNAUTHORIZED', 'Staff sign-in is required.');

function readBasicCredentials(
  header: string | undefined,
): { user: string; password: string } | undefined {
  if (header === undefined || !header.startsWith('Basic ')) {
    return undefined;
  }
  const decoded = Buffer.from(header.slice('Basic '.length), 'base64').toString('utf8');
  const sep = decoded.indexOf(':');
  if (sep === -1) {
    return undefined;
  }
  return { user: decoded.slice(0, sep), password: decoded.slice(sep + 1) };
}

/**
 * Checks the staff credential on every protected /v1 call. The browser sends the Basic
 * header after the sign-in form succeeds. A rejected request has no
 * WWW-Authenticate header, so the browser never opens its own auth dialog.
 */
export function createStaffAccess(expectedUser: string, expectedPassword: string, logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const credentials = readBasicCredentials(req.header('authorization'));
    const userOk = secretEqual(credentials?.user, expectedUser);
    const passwordOk = secretEqual(credentials?.password, expectedPassword);
    if (!userOk || !passwordOk) {
      const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
      logger.warn('Rejected an unauthorized staff request', {
        task: 'staff-auth',
        requestId,
        statusCode: 401,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(401).json(UNAUTHORIZED_BODY);
      return;
    }
    next();
  };
}
