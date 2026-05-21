import { ForbiddenError } from "@/server/auth/guards";
import { env } from "@/lib/env";

/**
 * CSRF defense-in-depth: assert that a state-changing request originates from
 * an allowed same-origin source.
 *
 * Why this exists alongside SameSite=Lax cookies:
 *   - SameSite=Lax blocks most cross-site form submissions in modern browsers,
 *     but the guarantee is browser-dependent and doesn't cover non-browser
 *     clients (cURL, attack scripts forging cookies via XSS in a sibling app).
 *   - Origin/Referer checking is a cheap second layer that catches what
 *     SameSite misses.
 *
 * When to use:
 *   - Apply to every state-changing endpoint (POST/PUT/PATCH/DELETE) that
 *     performs an authenticated mutation.
 *   - Do NOT apply to GET endpoints (no state change → not a CSRF target).
 *   - Do NOT apply to public/cross-origin-by-design endpoints (e.g. a future
 *     `/api/public/*` consumed by partner integrations).
 *
 * Logic:
 *   - Prefer the `Origin` header (set on POST/fetch in modern browsers).
 *   - Fall back to `Referer` (older browsers, some redirected POSTs).
 *   - The request is allowed if the source origin matches either:
 *       * the request's own host (constructed from the Host header), or
 *       * the configured NEXTAUTH_URL origin.
 *   - Anything else → ForbiddenError (mapped to 403 by `handle`).
 *
 * Failure modes:
 *   - Missing Host header → 403 (malformed request)
 *   - Missing both Origin and Referer → 403 (suspect: most legit POSTs send
 *     at least one of these). If a legit client needs to bypass this — e.g.
 *     a server-to-server integration — it should use a separate API surface
 *     that is NOT guarded by same-origin.
 */
export function assertSameOrigin(req: Request): void {
  const host = req.headers.get("host");
  if (!host) {
    throw new ForbiddenError("missing_host");
  }

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  let source: string | null = null;

  if (origin) {
    source = origin;
  } else if (referer) {
    try {
      source = new URL(referer).origin;
    } catch {
      throw new ForbiddenError("invalid_referer");
    }
  }

  if (!source) {
    throw new ForbiddenError("missing_origin");
  }

  const allowed = new Set<string>([
    `http://${host}`,
    `https://${host}`,
  ]);

  // Include the configured NEXTAUTH_URL origin too. In production this is
  // the canonical public URL; matching against it covers reverse-proxy setups
  // where the inbound Host header differs from the canonical origin.
  try {
    allowed.add(new URL(env.NEXTAUTH_URL).origin);
  } catch {
    // env validation guarantees NEXTAUTH_URL is a valid URL, but stay safe.
  }

  if (!allowed.has(source)) {
    throw new ForbiddenError("cross_origin_blocked");
  }
}
