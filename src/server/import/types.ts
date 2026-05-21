import type { Locale } from "@prisma/client";

/**
 * Import pipeline types.
 *
 * The pipeline stages consume and produce these types in sequence:
 *
 *   RawRow + ColumnMap  --[normalizer]-->  NormalizedRow
 *   NormalizedRow       --[validator]-->  ValidationIssue[]
 *   NormalizedRow       --[matcher  ]-->  MatchResult
 *
 * Each stage is pure (types.ts, normalizer.ts, validator.ts) except the
 * matcher, which needs DB access and exposes a factory function.
 */

// ---------------------------------------------------------------------------
// Raw input
// ---------------------------------------------------------------------------

/**
 * One row from a CSV or Excel file, post-parse. Keys are whatever the source
 * file used (free-form, possibly inconsistent across files). Values are
 * always strings — even numbers — because spreadsheet parsers are
 * unreliable about typing.
 *
 * Stored as-is in `ImportRow.rawData`. NEVER mutated.
 */
export type RawRow = Record<string, string>;

// ---------------------------------------------------------------------------
// Column mapping
// ---------------------------------------------------------------------------

/**
 * Canonical product fields the import pipeline can populate. Adding a new
 * field requires:
 *   1. Adding it here.
 *   2. Adding the parser in normalizer.ts.
 *   3. Adding the validation in validator.ts.
 * Three places, all in this directory. No cross-cutting changes.
 */
export type CanonicalField =
  | "sku"
  | "ean"
  | "name"
  | "description"
  | "basePriceCents"
  | "discountPriceCents"
  | "stockOnHand"
  | "isBio"
  | "isHalal";

/**
 * Map from the source file's column header to a canonical field.
 * Example: { "Nom du produit": "name", "Prix HT": "basePriceCents", ... }
 *
 * Stored in `ImportBatch.rawColumnMap` as JSON. Editable by SUPER_ADMIN.
 */
export type ColumnMap = Record<string, CanonicalField>;

// ---------------------------------------------------------------------------
// Normalized row
// ---------------------------------------------------------------------------

/**
 * Result of normalizing one RawRow against a ColumnMap.
 *
 * All fields are optional because:
 *   1. The column map may not cover every canonical field.
 *   2. A column may exist but contain an empty/blank value.
 * Validation happens AFTER normalization and reports missing required fields.
 *
 * Numbers are already integers (cents, units). Booleans are real booleans.
 * Strings are trimmed. Empty strings become `undefined`, not "".
 */
export interface NormalizedRow {
  sku?: string;
  ean?: string;
  name?: string;
  description?: string;
  basePriceCents?: number;
  discountPriceCents?: number;
  stockOnHand?: number;
  isBio?: boolean;
  isHalal?: boolean;

  /**
   * Future: translated fields land here keyed by locale. Reserved now to
   * avoid a future breaking change. Not populated by the current normalizer.
   *
   *   translations: { FR_CH: { name: "Pommes" }, DE_CH: { name: "Äpfel" } }
   */
  translations?: Partial<Record<Locale, { name?: string; description?: string }>>;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * One validation problem on a row. Multiple issues per row are normal.
 *
 * `field` is null for whole-row issues (e.g., "no canonical fields produced").
 * `code` is a stable machine identifier; UI can map it to localized messages.
 */
export interface ValidationIssue {
  field: CanonicalField | null;
  code: ValidationIssueCode;
  message: string;
}

export type ValidationIssueCode =
  | "REQUIRED_FIELD_MISSING"
  | "INVALID_NUMBER"
  | "NEGATIVE_VALUE"
  | "NOT_INTEGER"
  | "INVALID_BOOLEAN"
  | "INVALID_EAN_FORMAT"
  | "STRING_TOO_LONG"
  | "DISCOUNT_GTE_BASE";

// ---------------------------------------------------------------------------
// Matching (duplicate detection)
// ---------------------------------------------------------------------------

/**
 * Result of looking up whether a row's identifiers match an existing Product.
 *
 * Priority: BY_SKU wins over BY_EAN when both produce a hit (store-internal
 * codes are more reliable than industry-shared barcodes).
 *
 * When SKU and EAN match DIFFERENT products, `conflictWithEanProductId` is
 * set so the caller can surface the ambiguity to the operator. The "winner"
 * is still the SKU match.
 */
export type MatchResult =
  | {
      kind: "NONE";
    }
  | {
      kind: "BY_SKU";
      productId: string;
      conflictWithEanProductId?: string;
    }
  | {
      kind: "BY_EAN";
      productId: string;
    };

/**
 * Strategy interface for matching a normalized row against existing products.
 * The default implementation queries Prisma. Tests and previews can supply
 * an in-memory implementation.
 */
export interface ProductMatcher {
  match(row: NormalizedRow): Promise<MatchResult>;
}
