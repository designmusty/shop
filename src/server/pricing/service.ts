import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { computePrice } from "@/server/pricing/resolver";
import type { PricingResult } from "@/server/pricing/types";
import { assertCurrency, type Currency } from "@/lib/money/currency";
import { writeMarginAuditLog } from "@/server/pricing/audit";

/**
 * Pricing service.
 *
 * THIS IS THE ONLY PLACE that should compute a final price and persist it.
 * Convention: no file outside `src/server/pricing/` may write
 * `calculatedPriceCents` or `marginBpsApplied` on Product.
 * Enforced by grep + code review, not by the type system.
 *
 * The service composes pure modules:
 *   - resolver.computePrice()      (pure)
 *   - audit.writeMarginAuditLog()  (single-purpose)
 *
 * All work happens inside one Prisma transaction so the Product update and
 * the audit row commit atomically. If anything throws, both roll back.
 */

export interface RecomputeInput {
  productId: string;
  actor: string;
  reason?: string;
}

export interface RecomputeOutput {
  productId: string;
  pricing: PricingResult;
  auditLogId: string;
  /** True if calculatedPriceCents actually changed from its previous value. */
  priceChanged: boolean;
}

/**
 * Recompute and persist a product's price.
 *
 * Loads the product and its store, runs the pure pricing resolver, writes
 * the result to the Product row, writes one MarginAuditLog row, commits
 * the transaction, returns the result.
 *
 * Throws `PricingServiceError` for any domain-level invariant violation.
 * Throws Prisma errors as-is for infrastructure failures (DB unavailable,
 * constraint violations) — caller decides what to do with those.
 */
export async function recomputeProductPrice(
  input: RecomputeInput,
): Promise<RecomputeOutput> {
  return prisma.$transaction(async (tx) => {
    return recomputeProductPriceWithin(tx, input);
  });
}

/**
 * Same as `recomputeProductPrice` but takes an existing transaction client.
 * Used when the caller owns a larger transaction (e.g., import-apply that
 * upserts a Product AND immediately recomputes its price as one atomic unit).
 */
export async function recomputeProductPriceWithin(
  tx: Prisma.TransactionClient,
  input: RecomputeInput,
): Promise<RecomputeOutput> {
  const { productId, actor, reason } = input;

  const product = await tx.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      storeId: true,
      basePriceCents: true,
      discountPriceCents: true,
      calculatedPriceCents: true,
      marginRateBps: true,
      store: {
        select: { currency: true },
      },
    },
  });

  if (!product) {
    throw new PricingServiceError(
      `Product not found: ${productId}`,
      "PRODUCT_NOT_FOUND",
    );
  }

  if (product.basePriceCents === null) {
    throw new PricingServiceError(
      `Product ${productId} has no basePriceCents. Set basePriceCents before recomputing.`,
      "BASE_PRICE_MISSING",
    );
  }

  const currency: Currency = assertCurrency(product.store.currency);

  const pricing = computePrice({
    basePriceCents: product.basePriceCents,
    discountPriceCents: product.discountPriceCents,
    marginRateBps: product.marginRateBps,
    currency,
  });

  const newCalc = pricing.final.amountMinor;
  const oldCalc = product.calculatedPriceCents;
  const priceChanged = oldCalc !== newCalc;

  await tx.product.update({
    where: { id: productId },
    data: {
      calculatedPriceCents: newCalc,
      priceCents: newCalc, // keep legacy field in sync
      marginBpsApplied: pricing.marginAppliedBps,
    },
  });

  const auditLogId = await writeMarginAuditLog(tx, {
    productId,
    oldPriceCents: oldCalc,
    newPriceCents: newCalc,
    basePriceCents: product.basePriceCents,
    marginBpsApplied: pricing.marginAppliedBps,
    actor,
    reason: reason ?? (pricing.wasDiscounted ? "discount_applied" : null),
  });

  return {
    productId,
    pricing,
    auditLogId,
    priceChanged,
  };
}

/**
 * Domain-level errors. Distinct from Prisma errors and from the pure-resolver
 * validation errors. `code` is for programmatic handling; the message is for
 * humans.
 */
export type PricingServiceErrorCode =
  | "PRODUCT_NOT_FOUND"
  | "BASE_PRICE_MISSING";

export class PricingServiceError extends Error {
  constructor(
    message: string,
    readonly code: PricingServiceErrorCode,
  ) {
    super(message);
    this.name = "PricingServiceError";
  }
}
