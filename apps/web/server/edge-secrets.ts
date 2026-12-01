/** Must match QUOTE_API_KEY_HEADER in the quote API. */
export const QUOTE_API_KEY_HEADER = 'x-quote-api-key';

/**
 * Keep this rule aligned with the quote API config.
 * A placeholder in git must not be a working credential.
 */
const QUOTE_API_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const PLACEHOLDER_SECRETS = new Set(['replace-me', 'changeme', 'dev-quote-api-key']);

export interface EdgeSecrets {
  quoteApiKey: string;
}

export interface HeaderWriter {
  removeHeader(name: string): void;
  setHeader(name: string, value: string): void;
}

/** Reads KEY=VALUE lines. Quotes around a value are removed. Blank lines and comments are ignored. */
export function parseSecretFile(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function prefer(envValue: string | undefined, fileValue: string | undefined): string | undefined {
  if (envValue !== undefined && envValue.trim() !== '') {
    return envValue.trim();
  }
  return fileValue;
}

export function assertQuoteApiKey(value: string | undefined): string {
  if (value === undefined || !QUOTE_API_KEY_PATTERN.test(value) || PLACEHOLDER_SECRETS.has(value)) {
    throw new Error(
      'QUOTE_API_KEY is not set to a private value. Set a random value of 16-128 letters, digits, underscores, or hyphens in .local-secrets.',
    );
  }
  return value;
}

/** Env values win over the file, matching dotenv's default of not overriding existing variables. */
export function edgeSecretsFromText(
  text: string,
  env: NodeJS.ProcessEnv = process.env,
): EdgeSecrets {
  const file = parseSecretFile(text);
  return {
    quoteApiKey: assertQuoteApiKey(prefer(env.QUOTE_API_KEY, file.QUOTE_API_KEY)),
  };
}

/** Replaces any client-supplied quote API key. The browser value is never trusted. */
export function setQuoteApiKeyHeader(headers: HeaderWriter, key: string): void {
  headers.removeHeader(QUOTE_API_KEY_HEADER);
  headers.setHeader(QUOTE_API_KEY_HEADER, key);
}
