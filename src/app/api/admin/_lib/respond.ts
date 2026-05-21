import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/server/auth/guards";
import { PricingServiceError } from "@/server/pricing/service";

/**
 * Shared response helpers for the admin API.
 *
 * Goals:
 *   - Consistent JSON shape across all admin endpoints.
 *   - Map domain error classes to HTTP status codes in ONE place.
 *   - Never leak internal error messages or stack traces.
 *
 * Convention:
 *   - Success payloads:  { data: T }
 *   - Error payloads:    { error: { code, message, details? } }
 *
 * `code` is a stable machine identifier (snake-case). UI maps it to a
 * localized message. `message` is a human-readable fallback for logs and dev.
 */

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T): NextResponse {
  return NextResponse.json({ data }, { status: 201 });
}

export function badRequest(
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  const body: ApiErrorBody = { error: { code, message, details } };
  return NextResponse.json(body, { status: 400 });
}

export function notFound(message = "Not found"): NextResponse {
  const body: ApiErrorBody = { error: { code: "not_found", message } };
  return NextResponse.json(body, { status: 404 });
}

/**
 * Wrap a handler so domain errors become consistent JSON responses.
 *
 * Catches:
 *   - UnauthorizedError      -> 401
 *   - ForbiddenError         -> 403
 *   - PricingServiceError    -> 400 or 404 depending on code
 *   - Anything else          -> 500 (message redacted)
 *
 * Usage:
 *   export const GET = handle(async (req) => { ... return ok(data) })
 */
export function handle(
  handler: (req: Request, ctx: unknown) => Promise<NextResponse>,
): (req: Request, ctx: unknown) => Promise<NextResponse> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return mapErrorToResponse(err);
    }
  };
}

function mapErrorToResponse(err: unknown): NextResponse {
  if (err instanceof UnauthorizedError) {
    const body: ApiErrorBody = {
      error: { code: "unauthorized", message: "Authentication required" },
    };
    return NextResponse.json(body, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    const body: ApiErrorBody = {
      error: { code: "forbidden", message: "Insufficient permissions" },
    };
    return NextResponse.json(body, { status: 403 });
  }
  if (err instanceof PricingServiceError) {
    const status = err.code === "PRODUCT_NOT_FOUND" ? 404 : 400;
    const body: ApiErrorBody = {
      error: {
        code: err.code.toLowerCase(),
        message: err.message,
      },
    };
    return NextResponse.json(body, { status });
  }

  // Unknown error: log server-side, return generic 500.
  console.error("[admin-api] unexpected error:", err);
  const body: ApiErrorBody = {
    error: { code: "internal_error", message: "Internal server error" },
  };
  return NextResponse.json(body, { status: 500 });
}

// ---------------------------------------------------------------------------
// Hand-rolled validation helpers
// ---------------------------------------------------------------------------

/**
 * Parses a URL query param as a positive integer with an upper bound.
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
 * Validates that a value is a non-negative integer. Returns null on failure.
 * For pricing preview body validation.
 */
export function asNonNegativeInt(value: unknown): number | null {
  if (typeof value !== "number") return null;
  if (!Number.isInteger(value)) return null;
  if (value < 0) return null;
  return value;
}

/**
 * Validates that a value is null or a non-negative integer.
 */
export function asNullableNonNegativeInt(value: unknown): number | null | "INVALID" {
  if (value === null || value === undefined) return null;
  const v = asNonNegativeInt(value);
  return v === null ? "INVALID" : v;
}
