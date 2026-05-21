export const dynamic = "force-dynamic";

import { prisma } from "@/lib/db/prisma";
import { deriveStockStatus } from "@/lib/products/stock-status";
import { handle, notFound, ok } from "@/app/api/public/_lib/respond";

/**
 * GET /api/public/stores/[storeId]/products/[productId]
 *
 * Single-product detail for the customer-facing product page.
 *
 * Both store and product must be active. We do NOT distinguish "deleted"
 * from "inactive" from "wrong store" — same 404 response across the board.
 *
 * Same field-redaction rules as the list endpoint apply:
 *   - `priceCents` (legacy) is NEVER returned.
 *   - Internal pricing / inventory fields stay internal.
 *   - `description` is added on top of the list shape.
 */
type RouteContext = { params: { storeId: string; productId: string } };

export const GET = handle(async (_req, ctx) => {
  const { storeId, productId } = (ctx as RouteContext).params;

  // Single query with relation filter — ensures the product belongs to the
  // given store AND the store is active AND the product is active.
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      isActive: true,
      storeId,
      store: { isActive: true },
    },
    select: {
      id: true,
      sku: true,
      name: true,
      description: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      stockMode: true,
      stockOnHand: true,
      lowStockThreshold: true,
      isBio: true,
      isHalal: true,
      imageUrl: true,
      store: { select: { id: true, name: true, currency: true } },
    },
  });

  if (!product) return notFound("Product not found");

  return ok({
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    basePriceCents: product.basePriceCents,
    calculatedPriceCents: product.calculatedPriceCents,
    discountPriceCents: product.discountPriceCents,
    wasDiscounted: product.discountPriceCents !== null,
    stockStatus: deriveStockStatus(
      product.stockMode,
      product.stockOnHand,
      product.lowStockThreshold,
    ),
    isBio: product.isBio,
    isHalal: product.isHalal,
    imageUrl: product.imageUrl,
    currency: product.store.currency,
    store: {
      id: product.store.id,
      name: product.store.name,
    },
  });
});
