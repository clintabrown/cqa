/**
 * The staff credential stays in the browser for the current tab only.
 * The value is the HTTP Basic Authorization header. Every quote API call sends
 * it; the quote API checks it. The web edge adds the private proxy key.
 */
export const STAFF_AUTH_STORAGE_KEY = 'cqa.staff.authorization';

export type SignInFailureReason = 'invalid' | 'unreachable';

export type SignInResult =
  | { ok: true; authorization: string }
  | { ok: false; reason: SignInFailureReason };

/** Encodes user and password as UTF-8 before the Base64 conversion. */
export function basicAuthorization(user: string, password: string): string {
  const bytes = new TextEncoder().encode(`${user}:${password}`);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `Basic ${btoa(binary)}`;
}

/** Reads the header for the current tab. A blocked sessionStorage acts like no sign-in. */
export function readStoredAuthorization(): string | null {
  try {
    const value = sessionStorage.getItem(STAFF_AUTH_STORAGE_KEY);
    if (value === null || !value.startsWith('Basic ') || value.length <= 'Basic '.length) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function storeAuthorization(authorization: string): void {
  try {
    sessionStorage.setItem(STAFF_AUTH_STORAGE_KEY, authorization);
  } catch {
    // A blocked sessionStorage still allows the current page to stay signed in.
  }
}

export function clearStoredAuthorization(): void {
  try {
    sessionStorage.removeItem(STAFF_AUTH_STORAGE_KEY);
  } catch {
    // There is nothing to clear when sessionStorage is blocked.
  }
}

/**
 * Checks the staff credential through the quote API. On success the route
 * answers 204. The Authorization header is stored only after the check succeeds.
 */
export async function signIn(
  user: string,
  password: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SignInResult> {
  const authorization = basicAuthorization(user, password);
  try {
    const response = await fetchImpl('/v1/session', {
      method: 'POST',
      headers: { authorization },
      cache: 'no-store',
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, reason: 'invalid' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'unreachable' };
    }
    return { ok: true, authorization };
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
}
