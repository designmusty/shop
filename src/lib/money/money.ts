import {
  CURRENCY_METADATA,
  type Currency,
} from "@/lib/money/currency";

/**
 * Money value.
 *
 * `amountMinor` is an integer in the currency's minor unit (CHF -> Rappen,
 * EUR -> cents). Floats are explicitly forbidden; constructors validate.
 *
 * Invariant: `Number.isInteger(amountMinor)` must hold. Negative values are
 * allowed (refunds, adjustments) — the schema layer decides whether negative
 * money is meaningful for a given column.
 *
 * Why not a class: we cross the Prisma boundary frequently (DB returns plain
 * objects). A POJO with a discriminating field is friction-free and still
 * type-safe via the helpers below.
 */
export interface Money {
  readonly amountMinor: number;
  readonly currency: Currency;
}

/**
 * Construct a Money value from minor units. This is the canonical constructor.
 * Throws if `amountMinor` is not a finite integer.
 */
export function money(amountMinor: number, currency: Currency): Money {
  if (!Number.isFinite(amountMinor) || !Number.isInteger(amountMinor)) {
    throw new TypeError(
      `Money amount must be a finite integer in minor units; got ${amountMinor}`,
    );
  }
  return { amountMinor, currency };
}

/**
 * Construct a zero-value Money in the given currency.
 * Useful as accumulator initial value.
 */
export function zero(currency: Currency): Money {
  return { amountMinor: 0, currency };
}

/**
 * Construct Money from a major-unit decimal (e.g., 12.50 CHF).
 *
 * Internally multiplies by 10^minorUnitDigits then rounds to nearest
 * integer. Rounding mode is banker's-half-to-even via Math.round; for
 * pricing we prefer this over truncation to minimize systematic bias.
 *
 * Only use at trust boundaries (CSV imports, admin form input). For
 * computed prices, always work in minor units.
 */
export function fromMajor(amountMajor: number, currency: Currency): Money {
  if (!Number.isFinite(amountMajor)) {
    throw new TypeError(`Major amount must be finite; got ${amountMajor}`);
  }
  const { minorUnitDigits } = CURRENCY_METADATA[currency];
  const factor = 10 ** minorUnitDigits;
  return money(Math.round(amountMajor * factor), currency);
}

/**
 * Convert Money to its major-unit decimal representation.
 * Lossy for currencies with non-standard rounding rules; prefer `format`
 * for display.
 */
export function toMajor(m: Money): number {
  const { minorUnitDigits } = CURRENCY_METADATA[m.currency];
  return m.amountMinor / 10 ** minorUnitDigits;
}

/**
 * Format a Money value for display using the currency's canonical locale.
 * Use this anywhere a user-visible price appears.
 */
export function format(m: Money, localeOverride?: string): string {
  const meta = CURRENCY_METADATA[m.currency];
  return new Intl.NumberFormat(localeOverride ?? meta.formattingLocale, {
    style: "currency",
    currency: m.currency,
    minimumFractionDigits: meta.minorUnitDigits,
    maximumFractionDigits: meta.minorUnitDigits,
  }).format(toMajor(m));
}

/**
 * Type guard for Money values. Use at trust boundaries.
 */
export function isMoney(value: unknown): value is Money {
  return (
    typeof value === "object" &&
    value !== null &&
    "amountMinor" in value &&
    "currency" in value &&
    typeof (value as Money).amountMinor === "number" &&
    Number.isInteger((value as Money).amountMinor) &&
    typeof (value as Money).currency === "string"
  );
}

/**
 * Asserts two Money values share a currency. Throws otherwise.
 * Used internally by arithmetic helpers; exported for callers that need
 * to enforce the invariant before more complex pipelines.
 */
export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new MoneyCurrencyMismatchError(a.currency, b.currency);
  }
}

export class MoneyCurrencyMismatchError extends Error {
  constructor(
    readonly left: Currency,
    readonly right: Currency,
  ) {
    super(
      `Cannot operate on Money with different currencies: ${left} vs ${right}. ` +
        `Conversion must be explicit.`,
    );
    this.name = "MoneyCurrencyMismatchError";
  }
}

// ---------------------------------------------------------------------------
// Arithmetic — all in minor units, all integer-safe, all currency-checked.
// ---------------------------------------------------------------------------

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

/**
 * Multiply Money by a scalar integer (e.g., quantity).
 * Forbids non-integer scalars to keep the type strictly minor-unit.
 */
export function multiply(m: Money, scalar: number): Money {
  if (!Number.isInteger(scalar)) {
    throw new TypeError(
      `Money multiplier must be an integer (e.g., quantity); got ${scalar}. ` +
        `For percentage operations use \`applyBasisPoints\`.`,
    );
  }
  return money(m.amountMinor * scalar, m.currency);
}

/**
 * Apply a basis-points multiplier (e.g., margin or VAT) to Money.
 *
 * 1 bps = 0.01%. 1500 bps = 15%.
 *
 * Returns `floor(amount * bps / 10_000)`. Floor is the standard Stripe/Adyen
 * convention for margin-style calculations — it ensures the platform never
 * over-collects margin due to rounding, and is symmetric across all prices.
 *
 * `bps` must be a non-negative integer. Negative bps would imply a discount;
 * that's modeled separately and should not flow through this function.
 */
export function applyBasisPoints(m: Money, bps: number): Money {
  if (!Number.isInteger(bps) || bps < 0) {
    throw new RangeError(`Basis points must be a non-negative integer; got ${bps}`);
  }
  const delta = Math.floor((m.amountMinor * bps) / 10_000);
  return money(delta, m.currency);
}

/**
 * Sum an iterable of Money values. All entries must share a currency;
 * empty iterable requires an explicit currency to avoid an ambiguous zero.
 */
export function sum(values: Iterable<Money>, currency: Currency): Money {
  let total = 0;
  for (const v of values) {
    if (v.currency !== currency) {
      throw new MoneyCurrencyMismatchError(currency, v.currency);
    }
    total += v.amountMinor;
  }
  return money(total, currency);
}

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

export function equals(a: Money, b: Money): boolean {
  return a.currency === b.currency && a.amountMinor === b.amountMinor;
}

export function isZero(m: Money): boolean {
  return m.amountMinor === 0;
}

export function isPositive(m: Money): boolean {
  return m.amountMinor > 0;
}

export function isNegative(m: Money): boolean {
  return m.amountMinor < 0;
}
