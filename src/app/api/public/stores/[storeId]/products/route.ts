export const dynamic = "force-dynamic";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { deriveStockStatus } from "@/lib/products/stock-status";
import {
  handle,
  notFound,
  ok,
  parseBoolean,
  parseLimit,
  parseNonNegativeInt,
} from "@/app/api/public/_lib/respond";

/**
 * GET /api/public/stores/[storeId]/products
 *
 * Public catalogue for one store. No authentication.
 *
 * Filters (all optional):
 *   - isBio=true|false       — dietary
 *   - isHalal=true|false     — dietary
 *   - minPrice=<cents>       — lower bound on calculatedPriceCents (inclusive)
 *   - maxPrice=<cents>       — upper bound on calculatedPriceCents (inclusive)
 *   - search=<text>          — case-insensitive `name` contains
 *
 * Pagination:
 *   - limit (default 24, max 60) — small default to keep first-paint fast on
 *     mobile; UI loads more on scroll/click
 *   - cursor (product id) — opaque to clients; same pattern as admin API
 *
 * Auth: none. Same-origin: none (cross-origin allowed by design — future
 * mobile app, partner integrations).
 *
 * Field redaction (CRITICAL — must NOT regress):
 *   The legacy `priceCents` field is DEPRECATED and MUST NOT appear in the
 *   public response. Customers see only:
 *     basePriceCents       (pre-margin "list" price; for UI strike-through)
 *     calculatedPriceCents (final price the customer pays)
 *     discountPriceCents   (optional promotional override)
 *   Internal pricing fields (marginRateBps, marginBpsApplied, marginSource)
 *   are NEVER exposed publicly — they reveal our markup formula.
 *   Stock internals (stockReserved, lowStockThreshold) also stay internal —
 *   the UI gets a derived `stockStatus` enum instead.
 *
 * Returns 404 if the store does not exist or is inactive (same response —
 * we never reveal which it is).
 */
const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;

type RouteContext = { params: { storeId: string } };

export const GET = handle(async (req, ctx) => {
  const { storeId } = (ctx as RouteContext).params;
  const url = new URL(req.url);

  // 1. Store must exist AND be active. Same 404 for both → no info leak.
  const store = await prisma.store.findFirst({
    where: { id: storeId, isActive: true },
    select: { id: true, currency: true },
  });
  if (!store) return notFound("Store not found");

  // 2. Parse filters.
  const isBio = parseBoolean(url.searchParams.get("isBio"));
  const isHalal = parseBoolean(url.searchParams.get("isHalal"));
  const minPrice = parseNonNegativeInt(url.searchParams.get("minPrice"));
  const maxPrice = parseNonNegativeInt(url.searchParams.get("maxPrice"));
  const search = (url.searchParams.get("search") ?? "").trim();
  const limit = parseLimit(url.searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);
  const cursor = url.searchParams.get("cursor");

  const where: Prisma.ProductWhereInput = {
    storeId,
    isActive: true,
    ...(isBio !== null ? { isBio } : {}),
    ...(isHalal !== null ? { isHalal } : {}),
    ...(minPrice !== null || maxPrice !== null
      ? {
          calculatedPriceCents: {
            ...(minPrice !== null ? { gte: minPrice } : {}),
            ...(maxPrice !== null ? { lte: maxPrice } : {}),
          },
        }
      : {}),
    ...(search.length > 0
      ? { name: { contains: search, mode: "insensitive" } }
      : {}),
  };

  // 3. Fetch limit+1 to detect "has next page" without a count query.
  const rows = await prisma.product.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      sku: true,
      name: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      stockMode: true,
      stockOnHand: true,
      lowStockThreshold: true,
      isBio: true,
      isHalal: true,
      imageUrl: true,
    },
  });

  const hasMore = rows.length > limit;
  const sliced = hasMore ? rows.slice(0, limit) : rows;
  const last = sliced[sliced.length - 1];
  const nextCursor = hasMore && last ? last.id : null;

  // 4. Reshape: drop internal fields, add derived stockStatus, never include
  //    the legacy priceCents column even via spread.
  const products = sliced.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    basePriceCents: p.basePriceCents,
    calculatedPriceCents: p.calculatedPriceCents,
    discountPriceCents: p.discountPriceCents,
    wasDiscounted: p.discountPriceCents !== null,
    stockStatus: deriveStockStatus(
      p.stockMode,
      p.stockOnHand,
      p.lowStockThreshold,
    ),
    isBio: p.isBio,
    isHalal: p.isHalal,
    imageUrl: p.imageUrl,
    currency: store.currency,
  }));

  return ok({ products, nextCursor });
});
