import type {
  CanonicalField,
  ColumnMap,
  NormalizedRow,
  RawRow,
} from "@/server/import/types";

/**
 * Row normalizer.
 *
 * Pure function: takes a raw row and a column map, returns a NormalizedRow.
 * Never throws on bad data — produces best-effort partial results. Use the
 * validator (separate file) to surface problems.
 *
 * Why "best-effort, don't throw":
 *   - A 10'000-row CSV with one malformed cell should not abort the whole
 *     import. The normalizer normalizes what it can; the validator reports
 *     what's wrong; the operator decides whether to apply, fix, or reject.
 *
 * If you need a hard failure mode, call the normalizer, then run the
 * validator, then check for `INVALID_*` codes.
 */

export function normalizeRow(raw: RawRow, columnMap: ColumnMap): NormalizedRow {
  const out: NormalizedRow = {};

  for (const [sourceHeader, canonicalField] of Object.entries(columnMap)) {
    const rawValue = raw[sourceHeader];
    if (rawValue === undefined) continue;

    const trimmed = rawValue.trim();
    if (trimmed === "") continue;

    assignField(out, canonicalField, trimmed);
  }

  return out;
}

/**
 * Per-field parser. Each canonical field has its own type discipline.
 * Failures here leave the field undefined; the validator will report them.
 */
function assignField(
  out: NormalizedRow,
  field: CanonicalField,
  value: string,
): void {
  switch (field) {
    case "sku":
      out.sku = value;
      return;
    case "ean": {
      const parsed = parseEan(value);
      if (parsed !== null) out.ean = parsed;
      return;
    }
    case "name":
      out.name = value;
      return;
    case "description":
      out.description = value;
      return;
    case "basePriceCents": {
      const parsed = parsePriceToCents(value);
      if (parsed !== null) out.basePriceCents = parsed;
      return;
    }
    case "discountPriceCents": {
      const parsed = parsePriceToCents(value);
      if (parsed !== null) out.discountPriceCents = parsed;
      return;
    }
    case "stockOnHand": {
      const parsed = parseInteger(value);
      if (parsed !== null) out.stockOnHand = parsed;
      return;
    }
    case "isBio": {
      const parsed = parseBoolean(value);
      if (parsed !== null) out.isBio = parsed;
      return;
    }
    case "isHalal": {
      const parsed = parseBoolean(value);
      if (parsed !== null) out.isHalal = parsed;
      return;
    }
    default: {
      // Exhaustiveness check — adding a new CanonicalField forces an update here.
      const _exhaustive: never = field;
      throw new ImportNormalizationError(
        `Unhandled canonical field in normalizer: ${String(_exhaustive)}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Parsers — pure helpers, exported for unit tests and reuse.
// ---------------------------------------------------------------------------

/**
 * Parse a price string into integer cents (CHF Rappen, EUR cents, etc.).
 * Accepts Swiss formats with apostrophe thousands separator:
 *   "1'250.50"   -> 125050
 *   "1,250.50"   -> 125050
 *   "1.250,50"   -> 125050   (Italian / European-comma format)
 *   "12.5"       -> 1250
 *   "12"         -> 1200
 *   "CHF 12.50"  -> 1250     (currency prefix stripped)
 *
 * Returns null if the string cannot be confidently parsed. The validator
 * surfaces the INVALID_NUMBER code in that case.
 *
 * Detection heuristic: if both "," and "." appear, the LAST one is the
 * decimal separator. If only one appears, it's the decimal separator iff
 * exactly 2 digits follow it (otherwise it's a thousands separator).
 */
export function parsePriceToCents(input: string): number | null {
  const cleaned = input
    .replace(/\s+/g, "")
    .replace(/'/g, "") // Swiss thousands separator
    .replace(/[A-Za-z€$£¥]/g, ""); // strip currency symbols and codes

  if (cleaned === "" || cleaned === "-" || cleaned === "+") return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  let normalized: string;
  if (lastComma === -1 && lastDot === -1) {
    normalized = cleaned;
  } else if (lastComma === -1) {
    normalized = trailingIsDecimal(cleaned, lastDot)
      ? cleaned
      : cleaned.replace(/\./g, "");
  } else if (lastDot === -1) {
    normalized = trailingIsDecimal(cleaned, lastComma)
      ? cleaned.replace(",", ".")
      : cleaned.replace(/,/g, "");
  } else {
    // Both present — last one is decimal, the other is thousands.
    if (lastDot > lastComma) {
      normalized = cleaned.replace(/,/g, "");
    } else {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    }
  }

  const asFloat = Number(normalized);
  if (!Number.isFinite(asFloat)) return null;

  // Round to integer cents. Math.round handles ties consistently across
  // platforms (rounds half to +infinity); for prices that's acceptable —
  // we never store fractional cents anyway.
  return Math.round(asFloat * 100);
}

function trailingIsDecimal(str: string, sepIndex: number): boolean {
  // The separator is decimal if it's followed by exactly 1, 2, or 3 digits
  // AND no other separator appears (single-separator case). Heuristic:
  // 1-2 digits → decimal; 3 digits → ambiguous but treat as thousands
  // because "1,250" without further context is more often 1250 than 1.25.
  const tail = str.length - sepIndex - 1;
  return tail >= 1 && tail <= 2;
}

/**
 * Parse a non-negative integer. Tolerates Swiss apostrophe thousands.
 * Returns null on any non-integer input including decimals.
 */
export function parseInteger(input: string): number | null {
  const cleaned = input.replace(/\s+/g, "").replace(/'/g, "");
  if (!/^-?\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isInteger(n) ? n : null;
}

/**
 * Parse a boolean from common spreadsheet representations.
 * Accepts (case-insensitive): true/false, yes/no, oui/non, ja/nein,
 * si/no, 1/0, x/(empty).
 */
export function parseBoolean(input: string): boolean | null {
  const v = input.toLowerCase().trim();
  if (["true", "yes", "oui", "ja", "si", "1", "x"].includes(v)) return true;
  if (["false", "no", "non", "nein", "0", ""].includes(v)) return false;
  return null;
}

/**
 * Normalize an EAN/GTIN value. Strips whitespace and validates a numeric-only
 * format of 8, 12, 13, or 14 digits (covers EAN-8, UPC-A, EAN-13, GTIN-14).
 * Returns null if the value cannot be normalized to a valid form.
 *
 * We do NOT verify the GS1 check digit here — many supplier feeds carry
 * malformed-but-still-useful codes. The validator may add a check-digit
 * pass in a later batch.
 */
export function parseEan(input: string): string | null {
  const cleaned = input.replace(/\s+/g, "").replace(/-/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  if (![8, 12, 13, 14].includes(cleaned.length)) return null;
  return cleaned;
}

export class ImportNormalizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportNormalizationError";
  }
}
