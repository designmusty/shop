import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  MatchResult,
  NormalizedRow,
  ProductMatcher,
} from "@/server/import/types";

/**
 * Product matcher.
 *
 * Strategy: for a given normalized import row, find an existing Product
 * that the row should UPDATE rather than create anew.
 *
 * Priority:
 *   1. (storeId, sku) — store-internal codes are reliable. Decisive winner.
 *   2. (ean)          — global barcode. Falls back here if no SKU match.
 *
 * Conflict surfacing: if a row has BOTH a SKU and an EAN, and they point to
 * different products, the SKU wins but the result carries
 * `conflictWithEanProductId` so the caller can warn the operator.
 *
 * Why a factory pattern: the matcher needs Prisma + storeId. Passing both on
 * every call would be tedious and error-prone. The factory binds them once.
 *
 * Why an interface: future implementations may use a cache, an in-memory
 * test fixture, or a remote supplier API. The pipeline consumes the
 * interface, not the concrete implementation.
 */

/**
 * Accepts a PrismaClient or a TransactionClient. Use a tx client when
 * matching inside an import-apply transaction so reads see uncommitted
 * upserts from earlier in the same batch.
 */
export type MatcherClient = PrismaClient | Prisma.TransactionClient;

/**
 * Construct a matcher bound to a specific store. The returned object
 * implements ProductMatcher and is safe to reuse across many rows.
 */
export function createDbProductMatcher(
  client: MatcherClient,
  storeId: string,
): ProductMatcher {
  return {
    async match(row: NormalizedRow): Promise<MatchResult> {
      return matchOne(client, storeId, row);
    },
  };
}

async function matchOne(
  client: MatcherClient,
  storeId: string,
  row: NormalizedRow,
): Promise<MatchResult> {
  const { sku, ean } = row;

  // 1. Try SKU first (store-scoped).
  let skuMatchId: string | undefined;
  if (sku !== undefined) {
    const found = await client.product.findFirst({
      where: { storeId, sku },
      select: { id: true },
    });
    if (found) skuMatchId = found.id;
  }

  // 2. Try EAN (global, but we still scope to the store — different stores
  //    selling the same EAN are distinct products in our model).
  //    Spec: indexed `(ean)` is global. We deliberately scope to storeId here
  //    because cross-store updates would be a footgun for an import. A
  //    future cross-store deduplication phase can change this policy.
  let eanMatchId: string | undefined;
  if (ean !== undefined) {
    const found = await client.product.findFirst({
      where: { storeId, ean },
      select: { id: true },
    });
    if (found) eanMatchId = found.id;
  }

  // 3. Decide.
  if (skuMatchId !== undefined) {
    if (eanMatchId !== undefined && eanMatchId !== skuMatchId) {
      return {
        kind: "BY_SKU",
        productId: skuMatchId,
        conflictWithEanProductId: eanMatchId,
      };
    }
    return { kind: "BY_SKU", productId: skuMatchId };
  }

  if (eanMatchId !== undefined) {
    return { kind: "BY_EAN", productId: eanMatchId };
  }

  return { kind: "NONE" };
}
