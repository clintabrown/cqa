import { createHash, timingSafeEqual } from 'node:crypto';

/** Longer values are rejected before the compare. A real key never exceeds this. */
const MAX_COMPARE_LENGTH = 256;

/**
 * Compares two secrets without leaking the expected value through an early exit.
 * A missing value and a wrong value both fail. The digests are fixed length, so
 * the compare does not throw or return early on a length mismatch.
 */
export function secretEqual(provided: string | undefined, expected: string): boolean {
  const value = provided ?? '';
  const bounded = value.length > MAX_COMPARE_LENGTH ? value.slice(0, MAX_COMPARE_LENGTH) : value;
  const providedHash = createHash('sha256').update(bounded).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  const matches = timingSafeEqual(providedHash, expectedHash);
  return provided !== undefined && value.length <= MAX_COMPARE_LENGTH && matches;
}
