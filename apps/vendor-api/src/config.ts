import { z } from 'zod';

/** Configuration for the mock vendor API. */
export interface VendorConfig {
  /** The port that the vendor API listens on. */
  port: number;
  /**
   * The bind address. Local development uses the loopback. Compose sets every
   * interface inside the container and does not publish the port.
   */
  host: string;
  /** The fraction of valid quote requests that fail at random. 0.03 means 3 requests in 100. */
  failureRate: number;
  /** The API keys that the vendor API accepts. */
  apiKeys: string[];
}

/** The error that a configuration problem throws. */
export class ConfigError extends Error {}

const EnvSchema = z.object({
  VENDOR_API_PORT: z.coerce.number().int().positive().default(3002),
  VENDOR_API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  VENDOR_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0.03),
  VENDOR_API_KEYS: z.string().trim().min(1),
});

const NO_KEYS_MESSAGE =
  'VENDOR_API_KEYS is not set. Copy .local-secrets.example to .local-secrets and set VENDOR_API_KEYS.';

/**
 * Reads the vendor configuration from the environment.
 * The function fails fast with a clear message when the secrets are missing.
 */
export function loadVendorConfig(env: NodeJS.ProcessEnv = process.env): VendorConfig {
  const keysInput = env.VENDOR_API_KEYS;
  if (keysInput === undefined || keysInput.trim() === '') {
    throw new ConfigError(NO_KEYS_MESSAGE);
  }

  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(`The vendor API configuration is not valid: ${parsed.error.message}`);
  }

  const apiKeys = parsed.data.VENDOR_API_KEYS.split(',')
    .map((key) => key.trim())
    .filter((key) => key !== '');
  if (apiKeys.length === 0) {
    throw new ConfigError(NO_KEYS_MESSAGE);
  }

  return {
    port: parsed.data.VENDOR_API_PORT,
    host: parsed.data.VENDOR_API_HOST,
    failureRate: parsed.data.VENDOR_FAILURE_RATE,
    apiKeys,
  };
}
