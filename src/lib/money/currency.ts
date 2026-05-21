/**
 * Currency contract.
 *
 * Currencies are represented as ISO 4217 codes via a typed string union.
 * This is the single point of truth for which currencies the platform
 * supports. Adding a currency = adding one union member + one entry in
 * CURRENCY_METADATA.
 *
 * Why not a Prisma enum: Postgres can't enforce currency consistency
 * across multiple columns anyway, and we don't have cross-currency
 * transactions today. The TypeScript layer is the right boundary.
 *
 * Why not "string": passing `"chf"` lowercase or `"chf "` with a space
 * would silently slip through. The union catches it at compile time.
 */

export type Currency = "CHF" | "EUR" | "USD";

/**
 * Metadata for each supported currency.
 * `minorUnitDigits` is the number of decimal places — used to convert
 * between major units (CHF) and minor units (cents/Rappen).
 *
 * For CHF: 1.00 CHF = 100 Rappen, so minorUnitDigits = 2.
 * For JPY (future): 1 JPY = 1 minor unit, so minorUnitDigits = 0.
 */
export interface CurrencyMetadata {
  code: Currency;
  minorUnitDigits: number;
  symbol: string;
  /** Locale used by Intl.NumberFormat for canonical formatting. */
  formattingLocale: string;
}

export const CURRENCY_METADATA: Readonly<Record<Currency, CurrencyMetadata>> = {
  CHF: {
    code: "CHF",
    minorUnitDigits: 2,
    symbol: "CHF",
    formattingLocale: "fr-CH",
  },
  EUR: {
    code: "EUR",
    minorUnitDigits: 2,
    symbol: "€",
    formattingLocale: "fr-CH",
  },
  USD: {
    code: "USD",
    minorUnitDigits: 2,
    symbol: "$",
    formattingLocale: "en-US",
  },
};

export const SUPPORTED_CURRENCIES: readonly Currency[] = ["CHF", "EUR", "USD"] as const;

/**
 * Runtime type guard. Use at trust boundaries (request bodies, import rows,
 * database reads of legacy `string` currency columns) to validate the
 * value before letting it into the type system.
 */
export function isCurrency(value: unknown): value is Currency {
  return (
    typeof value === "string" &&
    (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
  );
}

/**
 * Throws if `value` is not a supported currency. Use when the value
 * MUST be valid and a fallback would mask a bug.
 */
export function assertCurrency(value: unknown): Currency {
  if (!isCurrency(value)) {
    throw new Error(
      `Unsupported currency: ${JSON.stringify(value)}. ` +
        `Supported: ${SUPPORTED_CURRENCIES.join(", ")}.`,
    );
  }
  return value;
}
