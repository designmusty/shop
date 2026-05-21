import type { OrderStatus } from "@prisma/client";

/**
 * Domain types for order creation and retrieval.
 *
 * NEVER expose internal Prisma row shapes to the route layer — every field
 * the client sees is defined here, including which optional fields default
 * to what. This is the only place to widen or narrow the customer contract.
 */

/**
 * What the client sends to `POST /api/orders`.
 *
 * `unitPriceCents` is the price the client THINKS it is paying — server
 * re-fetches the live price and rejects with `price_mismatch` on disagreement.
 * Required exactly so the client can't silently accept a server-side price
 * change between cart view and checkout submit.
 */
export interface OrderCreatePayload {
  storeId: string;
  items: ReadonlyArray<{
    productId: string;
    quantity: number;
    unitPriceCents: number;
  }>;
  recipient: {
    name: string;
    phone: string;
  };
  address: {
    line1: string;
    line2?: string;
    postalCode: string;
    city: string;
    country: string;
  };
  note?: string;
}

/**
 * The order shape returned by GET endpoints. Snapshot fields are NOT joined
 * to live Product — historical accuracy is the point.
 */
export interface OrderSummary {
  id: string;
  status: OrderStatus;
  totalCents: number;
  deliveryFeeCents: number;
  currency: string;
  createdAt: string;
  store: {
    id: string;
    name: string;
  };
  itemCount: number;
}

export interface OrderDetail extends OrderSummary {
  deliveryAddress: unknown; // JSON, validated against shape on read
  note: string | null;
  items: ReadonlyArray<{
    productId: string;
    productNameSnapshot: string;
    priceAtPurchaseCents: number;
    quantity: number;
  }>;
}

// ---------------------------------------------------------------------------
// Domain error classes (used by src/server/orders/create.ts)
// ---------------------------------------------------------------------------

/**
 * Base for every error the order pipeline can throw.
 * `code` is the stable machine identifier the route handler maps to JSON.
 */
export abstract class OrderError extends Error {
  abstract readonly code: string;
  abstract readonly httpStatus: number;
}

export class CartEmptyError extends OrderError {
  readonly code = "cart_empty";
  readonly httpStatus = 400;
  constructor() {
    super("Cart is empty");
  }
}

export class MultiStoreCartError extends OrderError {
  readonly code = "multi_store_cart";
  readonly httpStatus = 400;
  constructor() {
    super("Cart must contain items from a single store");
  }
}

export class ProductUnavailableError extends OrderError {
  readonly code = "product_unavailable";
  readonly httpStatus = 400;
  constructor(readonly productId: string) {
    super(`Product ${productId} is not available`);
  }
}

export class InsufficientStockError extends OrderError {
  readonly code = "insufficient_stock";
  readonly httpStatus = 400;
  constructor(
    readonly productId: string,
    readonly available: number,
    readonly requested: number,
  ) {
    super(
      `Insufficient stock for product ${productId}: requested ${requested}, available ${available}`,
    );
  }
}

export class PriceMismatchError extends OrderError {
  readonly code = "price_mismatch";
  readonly httpStatus = 400;
  constructor(
    readonly productId: string,
    readonly serverPriceCents: number,
    readonly claimedPriceCents: number,
  ) {
    super(
      `Price mismatch for product ${productId}: server ${serverPriceCents}, claimed ${claimedPriceCents}`,
    );
  }
}

export class InvalidPayloadError extends OrderError {
  readonly code = "invalid_payload";
  readonly httpStatus = 400;
  constructor(message: string) {
    super(message);
  }
}
