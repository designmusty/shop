import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/server/auth/guards";
import { handle, ok, parseLimit } from "@/app/api/admin/_lib/respond";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/products
 *
 * Lists products. SUPER_ADMIN only.
 *
 * Query params:
 *   - storeId  : optional, filters to a single store
 *   - limit    : default 50, max 200
 *   - cursor   : optional product id; returns the page AFTER this id
 *   - activeOnly: "true" to filter isActive=true (default: include all)
 *
 * Response:
 *   { data: { products: [...], nextCursor: string | null } }
 *
 * Cursor pagination: stable under inserts (offset pagination would skew).
 * The cursor is the last product id of the previous page. To get the next
 * page, pass it as `cursor`. When `nextCursor` is null, the list is exhausted.
 */
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export const GET = handle(async (req) => {
  await requireRole("SUPER_ADMIN");

  const url = new URL(req.url);
  const storeId = url.searchParams.get("storeId");
  const cursor = url.searchParams.get("cursor");
  const limit = parseLimit(url.searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);
  const activeOnly = url.searchParams.get("activeOnly") === "true";

  // Fetch limit+1 to detect "has next page" without a separate count query.
  const rows = await prisma.product.findMany({
    where: {
      ...(storeId ? { storeId } : {}),
      ...(activeOnly ? { isActive: true } : {}),
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      storeId: true,
      sku: true,
      ean: true,
      name: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      priceCents: true, // legacy mirror; expose for now during deprecation window
      marginBpsApplied: true,
      marginRateBps: true,
      stockMode: true,
      stockOnHand: true,
      stockReserved: true,
      lowStockThreshold: true,
      isActive: true,
      isBio: true,
      isHalal: true,
      updatedAt: true,
      store: { select: { id: true, name: true, currency: true } },
    },
  });

  const hasMore = rows.length > limit;
  const products = hasMore ? rows.slice(0, limit) : rows;
  const last = products[products.length - 1];
  const nextCursor = hasMore && last ? last.id : null;

  return ok({ products, nextCursor });
});
