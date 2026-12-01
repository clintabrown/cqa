import { ConfigError, loadQuoteApiConfig } from '../config';

describe('loadQuoteApiConfig', () => {
  it('applies the defaults when only the key is set', () => {
    const config = loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one' });

    expect(config.port).toBe(3001);
    expect(config.vendorBaseUrl).toBe('http://localhost:3002');
    expect(config.vendorApiKey).toBe('key-one');
    expect(config.attemptTimeoutMs).toBe(5000);
    expect(config.maxRetries).toBe(3);
    expect(config.backoffMs).toEqual([250, 500, 1000]);
    expect(config.requestDeadlineMs).toBe(25_000);
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
  });

  it('reads custom values', () => {
    const config = loadQuoteApiConfig({
      VENDOR_API_KEY: 'key-one',
      QUOTE_API_PORT: '8100',
      VENDOR_API_BASE_URL: 'http://vendor.internal:9000',
      VENDOR_ATTEMPT_TIMEOUT_MS: '2000',
      VENDOR_MAX_RETRIES: '2',
      VENDOR_BACKOFF_MS: '100,200',
      QUOTE_REQUEST_DEADLINE_MS: '15000',
      WEB_ORIGIN: 'http://one.example, http://two.example',
    });

    expect(config.port).toBe(8100);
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
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', VENDOR_BACKOFF_MS: '100' }),
    ).toThrow(ConfigError);
  });

  it('fails when a backoff value is not a whole number', () => {
    expect(() =>
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', VENDOR_BACKOFF_MS: '100,200.5,300' }),
    ).toThrow(ConfigError);
  });

  it('fails when the vendor URL is not a URL', () => {
    expect(() =>
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', VENDOR_API_BASE_URL: 'not-a-url' }),
    ).toThrow(ConfigError);
  });

  it('fails when the retry count is negative', () => {
    expect(() =>
      loadQuoteApiConfig({ VENDOR_API_KEY: 'key-one', VENDOR_MAX_RETRIES: '-1' }),
    ).toThrow(ConfigError);
  });
});
