import { ConfigError, loadQuoteApiConfig } from '../config';

const QUOTE_KEY = 'quote-api-test-key';
const STAFF = {
  STAFF_BASIC_AUTH_USER: 'staff',
  STAFF_BASIC_AUTH_PASSWORD: 'staff-password-16',
};

describe('loadQuoteApiConfig', () => {
  it('applies the defaults when only the keys are set', () => {
    const config = loadQuoteApiConfig({
      VENDOR_API_KEY: 'key-one',
      QUOTE_API_KEY: QUOTE_KEY,
      ...STAFF,
    });

    expect(config.port).toBe(3001);
    expect(config.host).toBe('127.0.0.1');
    expect(config.vendorBaseUrl).toBe('http://localhost:3002');
    expect(config.vendorApiKey).toBe('key-one');
    expect(config.quoteApiKey).toBe(QUOTE_KEY);
    expect(config.attemptTimeoutMs).toBe(5000);
    expect(config.maxRetries).toBe(3);
    expect(config.backoffMs).toEqual([250, 500, 1000]);
    expect(config.requestDeadlineMs).toBe(25_000);
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
    expect(config.maxInFlight).toBe(8);
    expect(config.rateLimitMax).toBe(60);
    expect(config.rateLimitWindowMs).toBe(60_000);
    expect(config.staffUser).toBe(STAFF.STAFF_BASIC_AUTH_USER);
    expect(config.staffPassword).toBe(STAFF.STAFF_BASIC_AUTH_PASSWORD);
  });

  it('reads custom values', () => {
    const config = loadQuoteApiConfig({
      VENDOR_API_KEY: 'key-one',
      QUOTE_API_KEY: QUOTE_KEY,
      ...STAFF,
      QUOTE_API_PORT: '8100',
      QUOTE_API_HOST: '0.0.0.0',
      VENDOR_API_BASE_URL: 'http://vendor.internal:9000',
      VENDOR_ATTEMPT_TIMEOUT_MS: '2000',
      VENDOR_MAX_RETRIES: '2',
      VENDOR_BACKOFF_MS: '100,200',
      QUOTE_REQUEST_DEADLINE_MS: '15000',
      WEB_ORIGIN: 'http://one.example, http://two.example',
    });

    expect(config.port).toBe(8100);
    expect(config.host).toBe('0.0.0.0');
    expect(config.vendorBaseUrl).toBe('http://vendor.internal:9000');
    expect(config.attemptTimeoutMs).toBe(2000);
    expect(config.maxRetries).toBe(2);
    expect(config.backoffMs).toEqual([100, 200]);
    expect(config.requestDeadlineMs).toBe(15_000);
    expect(config.corsOrigins).toEqual(['http://one.example', 'http://two.example']);
  });

  it('fails fast with a clear message when the key is missing', () => {
    expect(() => loadQuoteApiConfig({})).toThrow(ConfigError);
    expect(() => loadQuoteApiConfig({})).toThrow('.local-secrets');
  });

  it('fails when the backoff list does not match the retry count', () => {
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        ...STAFF,
        VENDOR_BACKOFF_MS: '100',
      }),
    ).toThrow(ConfigError);
  });

  it('fails when a backoff value is not a whole number', () => {
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        ...STAFF,
        VENDOR_BACKOFF_MS: '100,200.5,300',
      }),
    ).toThrow(ConfigError);
  });

  it('fails when the vendor URL is not a URL', () => {
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        ...STAFF,
        VENDOR_API_BASE_URL: 'not-a-url',
      }),
    ).toThrow(ConfigError);
  });

  it('fails when the quote API key is missing, short, or a placeholder', () => {
    expect(() => loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one' })).toThrow('QUOTE_API_KEY');
    expect(() => loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', QUOTE_API_KEY: 'short' })).toThrow(
      'QUOTE_API_KEY',
    );
    expect(() =>
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', QUOTE_API_KEY: 'dev-quote-api-key' }),
    ).toThrow('QUOTE_API_KEY');
  });

  it('fails when the staff user is missing or invalid', () => {
    expect(() =>
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', QUOTE_API_KEY: QUOTE_KEY }),
    ).toThrow('STAFF_BASIC_AUTH_USER');
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        STAFF_BASIC_AUTH_USER: 'bad user',
        STAFF_BASIC_AUTH_PASSWORD: STAFF.STAFF_BASIC_AUTH_PASSWORD,
      }),
    ).toThrow('STAFF_BASIC_AUTH_USER');
  });

  it('fails when the staff password is short or a placeholder', () => {
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        STAFF_BASIC_AUTH_USER: 'staff',
        STAFF_BASIC_AUTH_PASSWORD: 'short',
      }),
    ).toThrow('STAFF_BASIC_AUTH_PASSWORD');
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        STAFF_BASIC_AUTH_USER: 'staff',
        STAFF_BASIC_AUTH_PASSWORD: 'replace-me',
      }),
    ).toThrow('STAFF_BASIC_AUTH_PASSWORD');
  });

  it('fails when the retry count is negative', () => {
    expect(() =>
      loadQuoteApiConfig({
        VENDOR_API_KEY: 'key-one',
        QUOTE_API_KEY: QUOTE_KEY,
        ...STAFF,
        VENDOR_MAX_RETRIES: '-1',
      }),
    ).toThrow(ConfigError);
  });
});
