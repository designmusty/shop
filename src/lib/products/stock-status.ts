import type { StockMode } from "@prisma/client";

/**
 * Customer-facing stock label, derived from internal inventory fields.
 *
 * Single source of truth — used by:
 *   - Public API list/detail endpoints (src/app/api/public/stores/**)
 *   - Customer-facing store and product pages (src/app/(customer)/**)
 *   - Phase 7 cart validation and order creation (src/server/orders/**)
 *
 * Why a shared module instead of inline copies in each call site:
 *   Phase 6 had 4 duplicates of this logic. Phase 7 adds cart and order
 *   validation paths that need the same answer. Drift between sites would
 *   show customers one availability label and the order API another, which
 *   is exactly the bug class we never want.
 *
 * Rules (deliberate, documented):
 *   - UNTRACKED          → "unknown"      — we explicitly don't track this product
 *   - stockOnHand <= 0   → "out_of_stock" — including NULL (treat as zero outside UNTRACKED)
 *   - lowThreshold set & stockOnHand <= lowThreshold → "low"
 *   - otherwise          → "in_stock"
 *
 * Cart-reservation subtraction (stockReserved) is NOT applied here. Phase 7
 * uses `stockOnHand` only for display + order creation; STRICT-mode
 * reservation flow lands together with the cart→reserve→checkout pipeline
 * later (Phase 10+). When that lands, this function becomes the place to
 * apply the subtraction in one edit.
 */

export type StockStatus = "in_stock" | "low" | "out_of_stock" | "unknown";

export function deriveStockStatus(
  mode: StockMode | string,
  onHand: number | null,
  lowThreshold: number | null,
): StockStatus {
  if (mode === "UNTRACKED") return "unknown";
  if (onHand === null || onHand <= 0) return "out_of_stock";
  if (lowThreshold !== null && onHand <= lowThreshold) return "low";
  return "in_stock";
}
