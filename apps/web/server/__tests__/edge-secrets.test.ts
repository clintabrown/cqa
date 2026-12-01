/**
 * @jest-environment node
 */
import {
  assertQuoteApiKey,
  edgeSecretsFromText,
  parseSecretFile,
  setQuoteApiKeyHeader,
} from '../edge-secrets';

const PRIVATE_KEY = 'quote-api-test-key';

describe('edge secrets', () => {
  it('parses a secrets file and ignores comments', () => {
    const parsed = parseSecretFile(`
# comment
QUOTE_API_KEY="quote-api-test-key"
STAFF_BASIC_AUTH_USER=staff
STAFF_BASIC_AUTH_PASSWORD='staff-password-16'
`);
    expect(parsed.QUOTE_API_KEY).toBe(PRIVATE_KEY);
    expect(parsed.STAFF_BASIC_AUTH_USER).toBe('staff');
    expect(parsed.STAFF_BASIC_AUTH_PASSWORD).toBe('staff-password-16');
  });

  it('lets an existing environment value win over the file', () => {
    const secrets = edgeSecretsFromText('QUOTE_API_KEY=quote-api-test-key\n', {
      QUOTE_API_KEY: 'env-quote-api-key',
    });
    expect(secrets.quoteApiKey).toBe('env-quote-api-key');
  });

  it('reads only the proxy key from the secrets file', () => {
    const secrets = edgeSecretsFromText(
      'QUOTE_API_KEY=quote-api-test-key\nSTAFF_BASIC_AUTH_USER=staff\n',
      {},
    );
    expect(secrets).toEqual({ quoteApiKey: PRIVATE_KEY });
  });

  it('rejects a placeholder or a short quote API key', () => {
    expect(() => assertQuoteApiKey('replace-me')).toThrow('QUOTE_API_KEY');
    expect(() => assertQuoteApiKey('dev-quote-api-key')).toThrow('QUOTE_API_KEY');
    expect(() => assertQuoteApiKey('short')).toThrow('QUOTE_API_KEY');
  });
});

describe('proxy header', () => {
  it('replaces a client-supplied quote API key', () => {
    const headers = new Map<string, string | string[] | undefined>([
      ['x-quote-api-key', 'from-the-browser'],
    ]);
    const writer = {
      removeHeader(name: string) {
        headers.delete(name);
      },
      setHeader(name: string, value: string) {
        headers.set(name, value);
      },
    };
    setQuoteApiKeyHeader(writer, PRIVATE_KEY);
    expect(headers.get('x-quote-api-key')).toBe(PRIVATE_KEY);
  });
});
