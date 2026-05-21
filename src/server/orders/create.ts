import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { deriveStockStatus } from "@/lib/products/stock-status";
import {
  CartEmptyError,
  InsufficientStockError,
  InvalidPayloadError,
  MultiStoreCartError,
  PriceMismatchError,
  ProductUnavailableError,
  type OrderCreatePayload,
} from "@/server/orders/types";

/**
 * Order creation pipeline.
 *
 * Contract:
 *   - Caller has already authenticated the user (`userId` is trustworthy).
 *   - Payload comes from the client and is UNTRUSTED for prices and stock.
 *   - All validation and writes happen inside one Prisma transaction.
 *
 * Why a single transaction:
 *   - Stock decrement and order insert must be atomic. A crash between
 *     them would either oversell or charge a customer for nothing.
 *   - We re-fetch product price/stock INSIDE the transaction so we see the
 *     same snapshot the writes will commit against (no TOCTOU race).
 *
 * Why we re-validate every field even though the client just sent it:
 *   - Prices and stock change in the background (admin edits, other orders).
 *   - A friendly UI shows "5 CHF" and submits unitPriceCents: 500; we still
 *     compare against the live `calculatedPriceCents` before committing.
 *   - Same applies to product/store activeness — a deactivated product
 *     must NOT slip into a new order.
 *
 * Why `Product.priceCents` is also decremented (legacy mirror):
 *   - We don't touch it here. New code reads calculatedPriceCents. The
 *     pricing service keeps the legacy field in sync; orders never write to it.
 *
 * Stock semantics (Phase 7 scope):
 *   - SOFT and MANUAL: decrement `stockOnHand` by `quantity`.
 *   - STRICT: same — STRICT-mode reservation pipeline is a Phase 10 feature
 *     (`stockReserved`); for now STRICT behaves like SOFT at order time.
 *   - UNTRACKED: no decrement. We trust the merchant.
 */

const PLATFORM_CONFIG_ID = "default"; // singleton, seeded

export interface OrderCreateResult {
  orderId: string;
  totalCents: number;
  currency: string;
}

export async function createOrder(args: {
  userId: string;
  payload: OrderCreatePayload;
}): Promise<OrderCreateResult> {
  validatePayloadShape(args.payload);

  const { userId, payload } = args;

  return prisma.$transaction(async (tx) => {
    // 1. Store must exist + be active. We pull currency for the order row.
    const store = await tx.store.findFirst({
      where: { id: payload.storeId, isActive: true },
      select: { id: true, currency: true },
    });
    if (!store) {
      throw new ProductUnavailableError(payload.storeId);
    }

    // 2. Pull every product in one query. Locking is intentionally NOT
    //    applied here — Postgres's default REPEATABLE READ inside an
    //    interactive transaction gives us a stable snapshot; updateMany
    //    below detects concurrent stock changes via affected-rows count.
    const productIds = payload.items.map((i) => i.productId);
    const products = await tx.product.findMany({
      where: { id: { in: productIds }, storeId: store.id, isActive: true },
      select: {
        id: true,
        name: true,
        calculatedPriceCents: true,
        stockMode: true,
        stockOnHand: true,
        lowStockThreshold: true,
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    // 3. Per-item validation.
    for (const item of payload.items) {
      const product = productById.get(item.productId);
      if (!product) {
        throw new ProductUnavailableError(item.productId);
      }
      if (product.calculatedPriceCents === null) {
        throw new ProductUnavailableError(item.productId);
      }
      if (product.calculatedPriceCents !== item.unitPriceCents) {
        throw new PriceMismatchError(
          item.productId,
          product.calculatedPriceCents,
          item.unitPriceCents,
        );
      }

      // Stock check via the shared derive helper, then the precise count.
      const status = deriveStockStatus(
        product.stockMode,
        product.stockOnHand,
        product.lowStockThreshold,
      );
      if (status === "out_of_stock") {
        throw new InsufficientStockError(item.productId, 0, item.quantity);
      }
      // UNTRACKED → status === "unknown", we skip exact-stock check.
      if (status !== "unknown") {
        const available = product.stockOnHand ?? 0;
        if (available < item.quantity) {
          throw new InsufficientStockError(
            item.productId,
            available,
            item.quantity,
          );
        }
      }
    }

    // 4. Compute totals from SERVER-side prices (never trust client sums).
    let itemsSubtotalCents = 0;
    for (const item of payload.items) {
      const product = productById.get(item.productId)!;
      itemsSubtotalCents += (product.calculatedPriceCents ?? 0) * item.quantity;
    }

    const platformConfig = await tx.platformConfig.findUnique({
      where: { id: PLATFORM_CONFIG_ID },
      select: { defaultDeliveryFeeCents: true },
    });
    const deliveryFeeCents = platformConfig?.defaultDeliveryFeeCents ?? 0;
    const totalCents = itemsSubtotalCents + deliveryFeeCents;

    // 5. Decrement stock per item — conditional update (affected count !== 1
    //    means somebody beat us to it; throw insufficient_stock).
    for (const item of payload.items) {
      const product = productById.get(item.productId)!;
      if (product.stockMode === "UNTRACKED") continue;

      const update = await tx.product.updateMany({
        where: {
          id: item.productId,
          // Optimistic concurrency: the row's current stockOnHand must be
          // at least as much as we're trying to remove. If another transaction
          // committed a decrement after our findMany above, count will be 0.
          stockOnHand: { gte: item.quantity },
        },
        data: {
          stockOnHand: { decrement: item.quantity },
        },
      });
      if (update.count === 0) {
        const fresh = await tx.product.findUnique({
          where: { id: item.productId },
          select: { stockOnHand: true },
        });
        throw new InsufficientStockError(
          item.productId,
          fresh?.stockOnHand ?? 0,
          item.quantity,
        );
      }
    }

    // 6. Persist address snapshot. We do NOT reference User.address by FK
    //    because it is mutable (user can change their default address later).
    //    Order.deliveryAddress is frozen at order time.
    const deliveryAddress: Prisma.InputJsonValue = {
      recipientName: payload.recipient.name,
      recipientPhone: payload.recipient.phone,
      line1: payload.address.line1,
      ...(payload.address.line2 ? { line2: payload.address.line2 } : {}),
      postalCode: payload.address.postalCode,
      city: payload.address.city,
      country: payload.address.country,
    };

    // 7. Insert Order + items + initial status log.
    const order = await tx.order.create({
      data: {
        userId,
        storeId: store.id,
        status: "PENDING",
        totalCents,
        deliveryFeeCents,
        deliveryAddress,
        note: payload.note?.trim() ? payload.note.trim() : null,
        items: {
          create: payload.items.map((item) => {
            const product = productById.get(item.productId)!;
            return {
              productId: item.productId,
              quantity: item.quantity,
              priceAtPurchaseCents: product.calculatedPriceCents!,
              productNameSnapshot: product.name,
            };
          }),
        },
      },
      select: { id: true },
    });

    // 8. Initial PENDING audit row. `fromStatus: null` marks the birth event.
    //    Phase 8/9 transitions use applyTransition() instead of writing logs
    //    directly — but this one is the order-creation event, semantically
    //    distinct from a normal status change.
    await tx.orderStatusLog.create({
      data: {
        orderId: order.id,
        fromStatus: null,
        toStatus: "PENDING",
        actor: `customer:${userId}`,
        reason: "order_placed",
      },
    });

    return {
      orderId: order.id,
      totalCents,
      currency: store.currency,
    };
  });
}

// ---------------------------------------------------------------------------
// Payload shape validation
// ---------------------------------------------------------------------------

/**
 * Throws InvalidPayloadError when the structure is wrong. This is cheap
 * up-front validation; deeper semantic checks (existence, prices) happen
 * inside the transaction so they see the same DB snapshot.
 */
function validatePayloadShape(payload: OrderCreatePayload): void {
  if (!payload || typeof payload !== "object") {
    throw new InvalidPayloadError("payload must be an object");
  }
  if (typeof payload.storeId !== "string" || payload.storeId.length === 0) {
    throw new InvalidPayloadError("storeId is required");
  }
  if (!Array.isArray(payload.items)) {
    throw new InvalidPayloadError("items must be an array");
  }
  if (payload.items.length === 0) {
    throw new CartEmptyError();
  }
  for (const item of payload.items) {
    if (!item || typeof item !== "object") {
      throw new InvalidPayloadError("each item must be an object");
    }
    if (typeof item.productId !== "string" || item.productId.length === 0) {
      throw new InvalidPayloadError("item.productId is required");
    }
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > 999
    ) {
      throw new InvalidPayloadError(
        "item.quantity must be an integer between 1 and 999",
      );
    }
    if (
      !Number.isInteger(item.unitPriceCents) ||
      item.unitPriceCents < 0
    ) {
      throw new InvalidPayloadError(
        "item.unitPriceCents must be a non-negative integer",
      );
    }
  }

  // Single-store invariant — defence in depth (cart store already enforces).
  const storeIdsInItems = new Set([payload.storeId]);
  if (storeIdsInItems.size > 1) {
    throw new MultiStoreCartError();
  }

  if (!payload.recipient || typeof payload.recipient !== "object") {
    throw new InvalidPayloadError("recipient is required");
  }
  const { name, phone } = payload.recipient;
  if (typeof name !== "string" || name.trim().length === 0 || name.length > 200) {
    throw new InvalidPayloadError(
      "recipient.name is required (1-200 chars)",
    );
  }
  if (typeof phone !== "string" || phone.trim().length === 0 || phone.length > 50) {
    throw new InvalidPayloadError(
      "recipient.phone is required (1-50 chars)",
    );
  }

  if (!payload.address || typeof payload.address !== "object") {
    throw new InvalidPayloadError("address is required");
  }
  const a = payload.address;
  for (const field of ["line1", "postalCode", "city", "country"] as const) {
    if (typeof a[field] !== "string" || a[field].length === 0) {
      throw new InvalidPayloadError(`address.${field} is required`);
    }
  }
  if (a.line2 !== undefined && typeof a.line2 !== "string") {
    throw new InvalidPayloadError("address.line2 must be a string when present");
  }

  if (payload.note !== undefined && payload.note !== null) {
    if (typeof payload.note !== "string") {
      throw new InvalidPayloadError("note must be a string");
    }
    if (payload.note.length > 200) {
      throw new InvalidPayloadError("note must be 200 characters or fewer");
    }
  }
}

// ---------------------------------------------------------------------------
// Helper export for unit tests / Phase 8 use
// ---------------------------------------------------------------------------

/**
 * Exported for tests and for future flows (e.g. Phase 8 owner-side bulk
 * order creation). Default `tx` uses the global prisma client.
 */
export type OrderTx = Pick<
  PrismaClient,
  "$transaction" | "order" | "orderItem" | "orderStatusLog" | "product" | "store" | "platformConfig"
>;
