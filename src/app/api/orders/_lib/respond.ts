import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/server/auth/guards";
import {
  OrderError,
  type InsufficientStockError,
  type PriceMismatchError,
  type ProductUnavailableError,
} from "@/server/orders/types";

/**
 * Response helpers for the customer orders API.
 *
 * Goals:
 *   - Consistent { data } / { error } envelope.
 *   - OrderError subclasses map to predictable status codes with their
 *     `code` (snake_case) so the UI can branch on errors and show a
 *     localized message via next-intl.
 *   - Specific fields (which productId, server vs claimed price, available
 *     stock count) ride along in `details` so the UI doesn't have to parse
 *     strings.
 *
 * NOT used for the admin or public APIs — each surface owns its own
 * respond.ts so changes to one don't accidentally leak into the others.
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

export function notFound(message = "Not found"): NextResponse {
  return NextResponse.json(
    { error: { code: "not_found", message } } satisfies ApiErrorBody,
    { status: 404 },
  );
}

export function badRequest(
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { error: { code, message, details } } satisfies ApiErrorBody,
    { status: 400 },
  );
}

/**
 * Wrap a route handler so domain errors become consistent JSON responses.
 * Anything not explicitly handled becomes a generic 500 with the message
 * redacted — never leak internal text to the customer.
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
    return NextResponse.json(
      {
        error: { code: "unauthorized", message: "Authentication required" },
      } satisfies ApiErrorBody,
      { status: 401 },
    );
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json(
      {
        error: { code: "forbidden", message: "Insufficient permissions" },
      } satisfies ApiErrorBody,
      { status: 403 },
    );
  }
  if (err instanceof OrderError) {
    // Include extra fields when relevant (UI uses them to highlight which
    // product failed and why).
    const details = orderErrorDetails(err);
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(details !== null ? { details } : {}),
        },
      } satisfies ApiErrorBody,
      { status: err.httpStatus },
    );
  }

  console.error("[orders-api] unexpected error:", err);
  return NextResponse.json(
    { error: { code: "internal_error", message: "Internal server error" } } satisfies ApiErrorBody,
    { status: 500 },
  );
}

function orderErrorDetails(err: OrderError): unknown {
  if (isProductUnavailable(err)) {
    return { productId: err.productId };
  }
  if (isInsufficientStock(err)) {
    return {
      productId: err.productId,
      available: err.available,
      requested: err.requested,
    };
  }
  if (isPriceMismatch(err)) {
    return {
      productId: err.productId,
      serverPriceCents: err.serverPriceCents,
      claimedPriceCents: err.claimedPriceCents,
    };
  }
  return null;
}

// Type narrowing helpers — `err instanceof X` keeps bundle imports linear.
function isProductUnavailable(err: OrderError): err is ProductUnavailableError {
  return err.code === "product_unavailable";
}
function isInsufficientStock(err: OrderError): err is InsufficientStockError {
  return err.code === "insufficient_stock";
}
function isPriceMismatch(err: OrderError): err is PriceMismatchError {
  return err.code === "price_mismatch";
}
