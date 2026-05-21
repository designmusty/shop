import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/server/auth/guards";

/**
 * Shared response helpers for the owner API.
 *
 * Mirrors the admin _lib/respond.ts contract intentionally:
 *   { data: T }          on success
 *   { error: { code, message } }  on failure
 *
 * Kept as a separate file so the owner and admin surfaces can diverge
 * independently in the future (different error codes, logging, etc.).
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

export function notFound(message = "Not found"): NextResponse {
  const body: ApiErrorBody = { error: { code: "not_found", message } };
  return NextResponse.json(body, { status: 404 });
}

export function badRequest(
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  const body: ApiErrorBody = { error: { code, message, details } };
  return NextResponse.json(body, { status: 400 });
}

/**
 * Wrap a route handler so domain errors become consistent JSON responses.
 *
 * Usage:
 *   export const GET = handle(async (req) => { ... return ok(data); });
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

  // Unknown error: log server-side, return generic 500.
  console.error("[owner-api] unexpected error:", err);
  const body: ApiErrorBody = {
    error: { code: "internal_error", message: "Internal server error" },
  };
  return NextResponse.json(body, { status: 500 });
}
