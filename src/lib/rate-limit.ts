/**
 * In-memory sliding-window rate limiter.
 *
 * ⚠️  SINGLE-INSTANCE ONLY.
 *     In a multi-instance or serverless deployment, replace this with an
 *     Upstash Redis adapter: https://github.com/upstash/ratelimit-js
 *     The public interface (RateLimiter) is intentionally the same shape
 *     so the swap is a one-file change.
 *
 * Design:
 *   - Each key maps to { count, resetAt } in a Map.
 *   - On every `check()` call, expired entries for OTHER keys are pruned to
 *     avoid unbounded memory growth (O(n) prune amortised over calls).
 *   - `reset()` removes a key immediately — used after a successful login
 *     to give the user a fresh window.
 *
 * @example
 *   const limiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
 *
 *   const result = limiter.check("user@example.com");
 *   if (!result.success) {
 *     // rate-limited — return generic error (do NOT reveal rate-limit to caller)
 *     return null;
 *   }
 */

export type RateLimitResult = {
  /** True if the request is allowed. */
  success: boolean;
  /** Remaining attempts in the current window. */
  remaining: number;
  /** Epoch-ms timestamp when the window resets. */
  resetAt: number;
};

export type RateLimiterOptions = {
  /** Maximum number of allowed attempts within the window. */
  max: number;
  /** Window size in milliseconds. */
  windowMs: number;
};

export type RateLimiter = {
  /**
   * Record an attempt for `key` and return the result.
   * The key is caller-defined (e.g. lower-cased email, IP, or a composite).
   */
  check: (key: string) => RateLimitResult;

  /**
   * Immediately clear the counter for `key`.
   * Call this after a successful authentication to give the user a fresh window.
   */
  reset: (key: string) => void;
};

type Entry = {
  count: number;
  resetAt: number; // epoch-ms
};

export function createRateLimiter({
  max,
  windowMs,
}: RateLimiterOptions): RateLimiter {
  const store = new Map<string, Entry>();

  /** Remove expired entries to prevent unbounded memory growth. */
  function prune(): void {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }

  return {
    check(key: string): RateLimitResult {
      prune();

      const now = Date.now();
      const existing = store.get(key);

      // No entry or expired window → start a fresh window.
      if (!existing || existing.resetAt <= now) {
        const entry: Entry = { count: 1, resetAt: now + windowMs };
        store.set(key, entry);
        return { success: true, remaining: max - 1, resetAt: entry.resetAt };
      }

      // Window still active but limit reached.
      if (existing.count >= max) {
        return { success: false, remaining: 0, resetAt: existing.resetAt };
      }

      // Window active, limit not yet reached → increment.
      existing.count += 1;
      return {
        success: true,
        remaining: max - existing.count,
        resetAt: existing.resetAt,
      };
    },

    reset(key: string): void {
      store.delete(key);
    },
  };
}
