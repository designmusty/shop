import { NextResponse } from "next/server";

/**
 * Response helpers for the PUBLIC API surface.
 *
 * Differs from the admin equivalent:
 *   - No auth/role error mapping (these endpoints are unauthenticated).
 *   - No domain error class leakage. Public consumers (including future
 *     third-party integrations) get stable {code, message} pairs only.
 *   - All errors are generic; we never reveal whether a missing store was
 *     "never existed" vs "soft-deleted" vs "inactive" — same 404 response.
 *
 * Shape:
 *   Success:  { data: T }
 *   Error:    { error: { code, message } }
 */

export type PublicApiErrorBody = {
  error: {
    code: string;
    message: string;
  };
};

export function ok<T>(data: T): NextResponse {
  return NextResponse.json({ data });
}

export function notFound(message = "Not found"): NextResponse {
  const body: PublicApiErrorBody = {
    error: { code: "not_found", message },
  };
  return NextResponse.json(body, { status: 404 });
}

export function badRequest(code: string, message: string): NextResponse {
  const body: PublicApiErrorBody = { error: { code, message } };
  return NextResponse.json(body, { status: 400 });
}

/**
 * Wrap a public handler so unexpected errors don't leak stack traces or
 * internal messages. All non-domain errors map to a generic 500.
 *
 * Domain-level expected outcomes (404, 400) should be returned directly
 * via the helpers above; do NOT throw them inside the handler.
 */
export function handle(
  handler: (req: Request, ctx: unknown) => Promise<NextResponse>,
): (req: Request, ctx: unknown) => Promise<NextResponse> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      console.error("[public-api] unexpected error:", err);
      const body: PublicApiErrorBody = {
        error: { code: "internal_error", message: "Internal server error" },
      };
      return NextResponse.json(body, { status: 500 });
    }
  };
}

/**
 * Parse a query param as a positive integer with an upper bound.
 * Returns the default if missing or invalid. Used for pagination limit.
 */
export function parseLimit(
  raw: string | null,
  defaultValue: number,
  max: number,
): number {
  if (raw === null) return defaultValue;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return defaultValue;
  return Math.min(n, max);
}

/**
 * Parse a query param as a non-negative integer. Returns null if missing
 * or invalid (caller decides whether to use null as a filter-off signal
 * or treat as a 400).
 */
export function parseNonNegativeInt(raw: string | null): number | null {
  if (raw === null) return null;
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

/**
 * Parse a query param as a boolean. Accepts "true" / "false" (case-sensitive).
 * Returns null otherwise — caller treats null as "filter not applied".
 */
export function parseBoolean(raw: string | null): boolean | null {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}
