import type { Currency } from "@/lib/money/currency";
import type { Money } from "@/lib/money/money";

/**
 * Pricing types — single-source margin model.
 *
 * History: an earlier design carried a three-tier margin hierarchy
 * (Product > Store > Platform). After FIX-F that hierarchy was deleted —
 * margin lives ONLY on Product.marginRateBps. The types below reflect that.
 *
 * The resolver stays pure: it does not import Prisma client. Callers
 * (services, previews, validators) pass in plain numbers from whatever
 * source they have (DB row, form input, import row).
 */

/**
 * Outcome of a full pricing computation.
 *
 * - `base`: the immutable list price (basePriceCents).
 * - `final`: what the customer pays (becomes calculatedPriceCents).
 * - `marginAppliedBps`: the rate used in this computation. Stored on the
 *   product row at write time as `marginBpsApplied` and on the audit log
 *   so historical reads never depend on the current `marginRateBps` value.
 * - `wasDiscounted`: true if the result came from `discountPriceCents`
 *   short-circuit rather than margin computation.
 *
 * Currency invariant: `base.currency === final.currency`. Cross-currency
 * conversion is OUT OF SCOPE for this resolver.
 */
export interface PricingResult {
  base: Money;
  final: Money;
  marginAppliedBps: number;
  wasDiscounted: boolean;
}

/**
 * Inputs to the pricing function.
 *
 * `basePriceCents` is required — pricing is meaningless without a base.
 * `marginRateBps` is required and non-negative; default at the DB level is 0.
 * `discountPriceCents`, if present, short-circuits margin application
 * entirely (promotional pricing is set in absolute terms by the store).
 */
export interface PricingInput {
  basePriceCents: number;
  discountPriceCents: number | null;
  marginRateBps: number;
  currency: Currency;
}
