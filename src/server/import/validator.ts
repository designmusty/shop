import type {
  NormalizedRow,
  ValidationIssue,
} from "@/server/import/types";

/**
 * Row validator.
 *
 * Pure function: takes a NormalizedRow, returns a list of validation issues.
 * Never throws. Never queries the DB. Multiple issues per row are normal
 * and expected (one row may have 3 missing fields and an invalid EAN).
 *
 * Returns an empty array iff the row is fully valid.
 *
 * The validator is intentionally lenient about EAN/SKU — neither is
 * "required" because a store may import items it sells without scannable
 * codes (in-store-prepared meals, weighed produce). The PRODUCT-LEVEL
 * minimum bar is: name + basePriceCents. Everything else is optional.
 */

/** Hard limit for free-text fields. Keeps payloads sane. */
const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 4_000;

export function validateRow(row: NormalizedRow): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // -- Required fields --
  if (!row.name) {
    issues.push({
      field: "name",
      code: "REQUIRED_FIELD_MISSING",
      message: "Product name is required.",
    });
  }
  if (row.basePriceCents === undefined) {
    issues.push({
      field: "basePriceCents",
      code: "REQUIRED_FIELD_MISSING",
      message: "Base price is required.",
    });
  }

  // -- Numeric integrity --
  // The normalizer guarantees integers, but a sufficiently odd code path
  // (e.g., a future caller bypassing the normalizer) could supply floats.
  // We re-check here so the validator is robust as a standalone gate.
  if (row.basePriceCents !== undefined) {
    if (!Number.isInteger(row.basePriceCents)) {
      issues.push({
        field: "basePriceCents",
        code: "NOT_INTEGER",
        message: "Base price must be a whole number in cents.",
      });
    } else if (row.basePriceCents < 0) {
      issues.push({
        field: "basePriceCents",
        code: "NEGATIVE_VALUE",
        message: "Base price cannot be negative.",
      });
    }
  }

  if (row.discountPriceCents !== undefined) {
    if (!Number.isInteger(row.discountPriceCents)) {
      issues.push({
        field: "discountPriceCents",
        code: "NOT_INTEGER",
        message: "Discount price must be a whole number in cents.",
      });
    } else if (row.discountPriceCents < 0) {
      issues.push({
        field: "discountPriceCents",
        code: "NEGATIVE_VALUE",
        message: "Discount price cannot be negative.",
      });
    } else if (
      row.basePriceCents !== undefined &&
      row.discountPriceCents >= row.basePriceCents
    ) {
      // A discount that is not actually less than the base price is almost
      // certainly a data-entry mistake. Flag it; don't fail hard.
      issues.push({
        field: "discountPriceCents",
        code: "DISCOUNT_GTE_BASE",
        message: "Discount price must be lower than base price.",
      });
    }
  }

  if (row.stockOnHand !== undefined) {
    if (!Number.isInteger(row.stockOnHand)) {
      issues.push({
        field: "stockOnHand",
        code: "NOT_INTEGER",
        message: "Stock must be a whole number.",
      });
    } else if (row.stockOnHand < 0) {
      issues.push({
        field: "stockOnHand",
        code: "NEGATIVE_VALUE",
        message: "Stock cannot be negative.",
      });
    }
  }

  // -- Format checks --
  if (row.ean !== undefined && !/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(row.ean)) {
    issues.push({
      field: "ean",
      code: "INVALID_EAN_FORMAT",
      message: "EAN must be 8, 12, 13, or 14 digits.",
    });
  }

  // -- Length checks --
  if (row.name !== undefined && row.name.length > MAX_NAME_LENGTH) {
    issues.push({
      field: "name",
      code: "STRING_TOO_LONG",
      message: `Product name exceeds ${MAX_NAME_LENGTH} characters.`,
    });
  }
  if (
    row.description !== undefined &&
    row.description.length > MAX_DESCRIPTION_LENGTH
  ) {
    issues.push({
      field: "description",
      code: "STRING_TOO_LONG",
      message: `Description exceeds ${MAX_DESCRIPTION_LENGTH} characters.`,
    });
  }

  return issues;
}

/**
 * Convenience predicate.
 */
export function isRowValid(row: NormalizedRow): boolean {
  return validateRow(row).length === 0;
}
