/**
 * Extract the client IP from a request, respecting common reverse-proxy
 * headers.
 *
 * Trust model:
 *   - In production we sit behind a known reverse proxy (Vercel edge, Nginx,
 *     Cloudflare). The proxy overwrites `X-Forwarded-For` and we trust the
 *     LEFTMOST entry — that is the originating client.
 *   - In direct dev (no proxy), browsers do not send `X-Forwarded-For`, so
 *     we fall through to other headers.
 *
 * Security note:
 *   When NOT behind a trusted proxy, `X-Forwarded-For` is attacker-controlled
 *   and useless for rate-limiting. This module assumes we always deploy
 *   behind a proxy that owns the inbound IP. If you ever expose Next.js
 *   directly to the public internet, REMOVE the XFF branch.
 *
 * Used by:
 *   - Auth.js login rate limiter (composite key)
 *   - Future IP-only limiters (e.g. signup, password reset)
 */

/**
 * Accepts a NodeJS-style headers object (Auth.js v4 passes one as the
 * second `authorize` arg) OR a Fetch Headers instance. Both expose the
 * same lookup semantics for our purposes.
 */
type HeaderLike = {
  [key: string]: string | string[] | undefined;
};

export function getClientIp(
  headers: HeaderLike | Headers | undefined,
): string {
  if (!headers) return "unknown";

  const get = (name: string): string | null => {
    if (headers instanceof Headers) {
      return headers.get(name);
    }
    const v = headers[name] ?? headers[name.toLowerCase()];
    if (Array.isArray(v)) return v[0] ?? null;
    return v ?? null;
  };

  const xff = get("x-forwarded-for");
  if (xff) {
    // Format: "client, proxy1, proxy2" — leftmost is the originating client.
    const first = xff.split(",")[0];
    if (first) {
      const trimmed = first.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }

  const realIp = get("x-real-ip");
  if (realIp && realIp.trim().length > 0) return realIp.trim();

  return "unknown";
}
