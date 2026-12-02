import { z } from 'zod';

/** Configuration for the quote API (the backend for the web app). */
export interface QuoteApiConfig {
  /** The port that the quote API listens on. */
  port: number;
  /**
   * The bind address. Local development uses the loopback. Compose sets every
   * interface inside the container and does not publish the port.
   */
  host: string;
  /** The base URL of the vendor API. */
  vendorBaseUrl: string;
  /** The API key that the quote API sends to the vendor API. The key never reaches the browser. */
  vendorApiKey: string;
  /**
   * The key the web proxy sends on POST /v1/quotes. A browser value is not trusted.
   * Origin is not a credential.
   */
  quoteApiKey: string;
  /** The timeout for one attempt to reach the vendor API, in milliseconds. */
  attemptTimeoutMs: number;
  /** The number of retries after the first failed attempt. */
  maxRetries: number;
  /** The backoff between attempts, in milliseconds. One value per retry. */
  backoffMs: number[];
  /** The total time budget for one quote request, in milliseconds. */
  requestDeadlineMs: number;
  /** The origins that the quote API allows for browser responses. This is not access control. */
  corsOrigins: string[];
  /** The most vendor calls that may run at once. */
  maxInFlight: number;
  /** The most authorized quote requests accepted in one window. */
  rateLimitMax: number;
  /** The rate-limit window, in milliseconds. */
  rateLimitWindowMs: number;
  /** The staff user name. The quote API checks it on every protected /v1 call. */
  staffUser: string;
  /** The staff password. The API never logs it and never sends a challenge header. */
  staffPassword: string;
}

/** The error that a configuration problem throws. */
export class ConfigError extends Error {}

const EnvSchema = z.object({
  QUOTE_API_PORT: z.coerce.number().int().positive().default(3001),
  QUOTE_API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  VENDOR_API_BASE_URL: z.string().url().default('http://localhost:3002'),
  VENDOR_ATTEMPT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  VENDOR_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  VENDOR_BACKOFF_MS: z
    .string()
    .trim()
    .min(1)
    .default('250,500,1000')
    .refine((value) => value.split(',').every((part) => Number.isInteger(Number(part.trim()))), {
      message: 'VENDOR_BACKOFF_MS must be a comma-separated list of whole milliseconds.',
    }),
  QUOTE_REQUEST_DEADLINE_MS: z.coerce.number().int().positive().default(25_000),
  WEB_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  QUOTE_MAX_IN_FLIGHT: z.coerce.number().int().positive().max(1000).default(8),
  QUOTE_RATE_LIMIT_MAX: z.coerce.number().int().positive().max(10_000).default(60),
  QUOTE_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().max(3_600_000).default(60_000),
});

const NO_KEY_MESSAGE =
  'VENDOR_API_KEY is not set. Copy .local-secrets.example to .local-secrets and set VENDOR_API_KEY.';

/**
 * Keep this rule aligned with apps/web/server/edge-secrets.ts and docker-entrypoint.sh.
 * A placeholder committed in the example file must not authenticate.
 */
const QUOTE_API_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const PLACEHOLDER_SECRETS = new Set(['replace-me', 'changeme', 'dev-quote-api-key']);
const STAFF_USER_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const NO_QUOTE_KEY_MESSAGE =
  'QUOTE_API_KEY is not set to a private value. Set a random value of 16-128 letters, digits, underscores, or hyphens in .local-secrets.';
const NO_STAFF_USER_MESSAGE =
  'STAFF_BASIC_AUTH_USER is not set. Set a user of letters, digits, dots, underscores, or hyphens in .local-secrets.';
const NO_STAFF_PASSWORD_MESSAGE =
  'STAFF_BASIC_AUTH_PASSWORD is not set to a private value. Set a password of at least 16 characters in .local-secrets.';

function assertStaffUser(value: string): string {
  if (!STAFF_USER_PATTERN.test(value)) {
    throw new ConfigError(NO_STAFF_USER_MESSAGE);
  }
  return value;
}

function assertStaffPassword(value: string): string {
  if (value.length < 16 || /\p{Cc}/u.test(value) || PLACEHOLDER_SECRETS.has(value)) {
    throw new ConfigError(NO_STAFF_PASSWORD_MESSAGE);
  }
  return value;
}

/**
 * Reads the quote API configuration from the environment.
 * The function fails fast with a clear message when the secret is missing.
 */
export function loadQuoteApiConfig(env: NodeJS.ProcessEnv = process.env): QuoteApiConfig {
  if (env.VENDOR_API_KEY === undefined || env.VENDOR_API_KEY.trim() === '') {
    throw new ConfigError(NO_KEY_MESSAGE);
  }
  const quoteApiKey = env.QUOTE_API_KEY?.trim() ?? '';
  if (!QUOTE_API_KEY_PATTERN.test(quoteApiKey) || PLACEHOLDER_SECRETS.has(quoteApiKey)) {
    throw new ConfigError(NO_QUOTE_KEY_MESSAGE);
  }
  const staffUser = assertStaffUser(env.STAFF_BASIC_AUTH_USER?.trim() ?? '');
  const staffPassword = assertStaffPassword(env.STAFF_BASIC_AUTH_PASSWORD?.trim() ?? '');

  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(`The quote API configuration is not valid: ${parsed.error.message}`);
  }

  const backoffMs = parsed.data.VENDOR_BACKOFF_MS.split(',')
    .map((part) => Number(part.trim()))
    .filter((ms) => !Number.isNaN(ms));
  if (backoffMs.length !== parsed.data.VENDOR_MAX_RETRIES) {
    throw new ConfigError(
      `VENDOR_BACKOFF_MS must contain exactly ${parsed.data.VENDOR_MAX_RETRIES} values, one per retry.`,
    );
  }

  return {
    port: parsed.data.QUOTE_API_PORT,
    host: parsed.data.QUOTE_API_HOST,
    vendorBaseUrl: parsed.data.VENDOR_API_BASE_URL,
    vendorApiKey: env.VENDOR_API_KEY,
    quoteApiKey,
    attemptTimeoutMs: parsed.data.VENDOR_ATTEMPT_TIMEOUT_MS,
    maxRetries: parsed.data.VENDOR_MAX_RETRIES,
    backoffMs,
    requestDeadlineMs: parsed.data.QUOTE_REQUEST_DEADLINE_MS,
    corsOrigins: parsed.data.WEB_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin !== ''),
    maxInFlight: parsed.data.QUOTE_MAX_IN_FLIGHT,
    rateLimitMax: parsed.data.QUOTE_RATE_LIMIT_MAX,
    rateLimitWindowMs: parsed.data.QUOTE_RATE_LIMIT_WINDOW_MS,
    staffUser,
    staffPassword,
  };
}
