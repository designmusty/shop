import { add, applyBasisPoints, money, type Money } from "@/lib/money/money";
import type { Currency } from "@/lib/money/currency";
import type { PricingInput, PricingResult } from "@/server/pricing/types";

/**
 * Compute the final price for a product.
 *
 * Pipeline:
 *   1. If discountPriceCents is set, return it as the final price. Margin
 *      does NOT apply to discounts — stores set absolute promotional prices.
 *      `marginAppliedBps` is still echoed for traceability, but
 *      `wasDiscounted = true` so callers know.
 *   2. Otherwise: apply marginRateBps on top of basePriceCents.
 *
 * Pure function. No DB, no audit-log writes — callers are responsible for
 * persisting `calculatedPriceCents` / `marginBpsApplied` and for inserting
 * MarginAuditLog rows.
 */
export function computePrice(input: PricingInput): PricingResult {
  validatePricingInput(input);

  const base = moneyFromCents(input.basePriceCents, input.currency);

  if (input.discountPriceCents !== null) {
    const discounted = moneyFromCents(input.discountPriceCents, input.currency);
    return {
      base,
      final: discounted,
      marginAppliedBps: input.marginRateBps,
      wasDiscounted: true,
    };
  }

  const marginDelta = applyBasisPoints(base, input.marginRateBps);
  const final = add(base, marginDelta);

  return {
    base,
    final,
    marginAppliedBps: input.marginRateBps,
    wasDiscounted: false,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers (not exported — implementation detail of the resolver)
// ---------------------------------------------------------------------------

function moneyFromCents(amountMinor: number, currency: Currency): Money {
  if (!Number.isInteger(amountMinor)) {
    throw new TypeError(
      `Pricing requires integer minor units (cents/Rappen); got ${amountMinor}`,
    );
  }
  return money(amountMinor, currency);
}

function validatePricingInput(input: PricingInput): void {
  if (!Number.isInteger(input.basePriceCents) || input.basePriceCents < 0) {
    throw new RangeError(
      `basePriceCents must be a non-negative integer; got ${input.basePriceCents}`,
    );
  }
  if (
    input.discountPriceCents !== null &&
    (!Number.isInteger(input.discountPriceCents) || input.discountPriceCents < 0)
  ) {
    throw new RangeError(
      `discountPriceCents must be a non-negative integer or null; got ${input.discountPriceCents}`,
    );
  }
  if (!Number.isInteger(input.marginRateBps) || input.marginRateBps < 0) {
    throw new RangeError(
      `marginRateBps must be a non-negative integer; got ${input.marginRateBps}`,
    );
  }
}
