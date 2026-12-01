import { z } from 'zod';

/** Configuration for the quote API (the backend for the web app). */
export interface QuoteApiConfig {
  /** The port that the quote API listens on. */
  port: number;
  /** The base URL of the vendor API. */
  vendorBaseUrl: string;
  /** The API key that the quote API sends to the vendor API. The key never reaches the browser. */
  vendorApiKey: string;
  /** The timeout for one attempt to reach the vendor API, in milliseconds. */
  attemptTimeoutMs: number;
  /** The number of retries after the first failed attempt. */
  maxRetries: number;
  /** The backoff between attempts, in milliseconds. One value per retry. */
  backoffMs: number[];
  /** The total time budget for one quote request, in milliseconds. */
  requestDeadlineMs: number;
  /** The origins that the quote API allows for browser requests. */
  corsOrigins: string[];
}

/** The error that a configuration problem throws. */
export class ConfigError extends Error {}

const EnvSchema = z.object({
  QUOTE_API_PORT: z.coerce.number().int().positive().default(3001),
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
});

const NO_KEY_MESSAGE =
  'VENDOR_API_KEY is not set. Copy .local-secrets.example to .local-secrets and set VENDOR_API_KEY.';

/**
 * Reads the quote API configuration from the environment.
 * The function fails fast with a clear message when the secret is missing.
 */
export function loadQuoteApiConfig(env: NodeJS.ProcessEnv = process.env): QuoteApiConfig {
  if (env.VENDOR_API_KEY === undefined || env.VENDOR_API_KEY.trim() === '') {
    throw new ConfigError(NO_KEY_MESSAGE);
  }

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
    vendorBaseUrl: parsed.data.VENDOR_API_BASE_URL,
    vendorApiKey: env.VENDOR_API_KEY,
    attemptTimeoutMs: parsed.data.VENDOR_ATTEMPT_TIMEOUT_MS,
    maxRetries: parsed.data.VENDOR_MAX_RETRIES,
    backoffMs,
    requestDeadlineMs: parsed.data.QUOTE_REQUEST_DEADLINE_MS,
    corsOrigins: parsed.data.WEB_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin !== ''),
  };
}
