import { ConfigError, loadVendorConfig } from '../config';

describe('loadVendorConfig', () => {
  it('reads the port, the failure rate and the key list', () => {
    const config = loadVendorConfig({
      VENDOR_API_PORT: '4242',
      VENDOR_FAILURE_RATE: '0.5',
      VENDOR_API_KEYS: ' key-one , key-two ',
    });

    expect(config).toEqual({
      port: 4242,
      host: '127.0.0.1',
      failureRate: 0.5,
      apiKeys: ['key-one', 'key-two'],
    });
  });

  it('applies the defaults when only the keys are set', () => {
    const config = loadVendorConfig({ VENDOR_API_KEYS: 'key-one' });

    expect(config.port).toBe(3002);
    expect(config.host).toBe('127.0.0.1');
    expect(config.failureRate).toBe(0.03);
  });

  it('allows a failure rate of zero for tests and demos', () => {
    const config = loadVendorConfig({ VENDOR_API_KEYS: 'key-one', VENDOR_FAILURE_RATE: '0' });

    expect(config.failureRate).toBe(0);
  });

  it('fails fast with a clear message when the keys are missing', () => {
    expect(() => loadVendorConfig({})).toThrow(ConfigError);
    expect(() => loadVendorConfig({})).toThrow('.local-secrets');
  });

  it('fails when the key list contains no keys', () => {
    expect(() => loadVendorConfig({ VENDOR_API_KEYS: ' , ' })).toThrow(ConfigError);
  });

  it('fails when the failure rate is out of range', () => {
    expect(() =>
      loadVendorConfig({ VENDOR_API_KEYS: 'key-one', VENDOR_FAILURE_RATE: '1.5' }),
    ).toThrow(ConfigError);
  });

  it('fails when the port is not a positive integer', () => {
    expect(() => loadVendorConfig({ VENDOR_API_KEYS: 'key-one', VENDOR_API_PORT: '-1' })).toThrow(
      ConfigError,
    );
  });
});
