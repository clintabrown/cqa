/** A fixed-window counter. It rejects a call once the window is full. */
export interface RateLimiter {
  tryTake(): boolean;
}

/** A cap on vendor calls that are in progress. */
export interface InFlightLimiter {
  tryEnter(): boolean;
  leave(): void;
}

/** Creates a fixed-window rate limiter. The clock is injectable for tests. */
export function createRateLimiter(
  max: number,
  windowMs: number,
  now: () => number = Date.now,
): RateLimiter {
  const hits: number[] = [];
  return {
    tryTake(): boolean {
      const current = now();
      while (hits.length > 0 && hits[0] !== undefined && current - hits[0] >= windowMs) {
        hits.shift();
      }
      if (hits.length >= max) {
        return false;
      }
      hits.push(current);
      return true;
    },
  };
}

/** Creates a limiter that fails when too many vendor calls are already running. */
export function createInFlightLimiter(max: number): InFlightLimiter {
  let active = 0;
  return {
    tryEnter(): boolean {
      if (active >= max) {
        return false;
      }
      active += 1;
      return true;
    },
    leave(): void {
      if (active > 0) {
        active -= 1;
      }
    },
  };
}
