import {
  STAFF_AUTH_STORAGE_KEY,
  basicAuthorization,
  clearStoredAuthorization,
  readStoredAuthorization,
  signIn,
  storeAuthorization,
} from '../api/staff-auth';

function decodeAuthorization(value: string): string {
  return atob(value.slice('Basic '.length));
}

describe('staff credential encoding', () => {
  it('encodes the user and password as a Basic header', () => {
    const header = basicAuthorization('staff', 'staff-password-16');
    expect(header.startsWith('Basic ')).toBe(true);
    expect(decodeAuthorization(header)).toBe('staff:staff-password-16');
  });

  it('encodes non-ASCII characters as UTF-8', () => {
    const header = basicAuthorization('staff', 'pässword-16');
    expect(
      new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0))),
    ).toBe('staff:pässword-16');
  });
});

describe('stored staff credential', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('stores and reads the header for the current tab', () => {
    storeAuthorization('Basic abc');
    expect(readStoredAuthorization()).toBe('Basic abc');
    expect(sessionStorage.getItem(STAFF_AUTH_STORAGE_KEY)).toBe('Basic abc');
  });

  it('ignores a missing or malformed value', () => {
    expect(readStoredAuthorization()).toBeNull();
    sessionStorage.setItem(STAFF_AUTH_STORAGE_KEY, 'Bearer abc');
    expect(readStoredAuthorization()).toBeNull();
    sessionStorage.setItem(STAFF_AUTH_STORAGE_KEY, 'Basic ');
    expect(readStoredAuthorization()).toBeNull();
  });

  it('clears the header on sign-out', () => {
    storeAuthorization('Basic abc');
    clearStoredAuthorization();
    expect(readStoredAuthorization()).toBeNull();
  });

  it('acts signed out when sessionStorage is blocked', () => {
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const removeItem = jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readStoredAuthorization()).toBeNull();
    expect(() => storeAuthorization('Basic abc')).not.toThrow();
    expect(() => clearStoredAuthorization()).not.toThrow();

    getItem.mockRestore();
    setItem.mockRestore();
    removeItem.mockRestore();
  });
});

describe('staff sign-in check', () => {
  it('returns the header when the quote API accepts the credential', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const result = await signIn('staff', 'staff-password-16', fetchImpl as unknown as typeof fetch);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(decodeAuthorization(result.authorization)).toBe('staff:staff-password-16');
    }
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/session',
      expect.objectContaining({
        method: 'POST',
        cache: 'no-store',
        headers: { authorization: basicAuthorization('staff', 'staff-password-16') },
      }),
    );
  });

  it('reports a rejected credential', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(null, { status: 401 }));

    await expect(
      signIn('staff', 'wrong-password-16', fetchImpl as unknown as typeof fetch),
    ).resolves.toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports a forbidden credential as invalid', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(null, { status: 403 }));

    await expect(
      signIn('staff', 'staff-password-16', fetchImpl as unknown as typeof fetch),
    ).resolves.toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports a service failure as unreachable', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(null, { status: 500 }));

    await expect(
      signIn('staff', 'staff-password-16', fetchImpl as unknown as typeof fetch),
    ).resolves.toEqual({ ok: false, reason: 'unreachable' });
  });

  it('reports a network failure as unreachable', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new TypeError('network down'));

    await expect(
      signIn('staff', 'staff-password-16', fetchImpl as unknown as typeof fetch),
    ).resolves.toEqual({ ok: false, reason: 'unreachable' });
  });
});
