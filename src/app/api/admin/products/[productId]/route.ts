import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/server/auth/guards";
import { handle, notFound, ok } from "@/app/api/admin/_lib/respond";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/products/[productId]
 *
 * Single product detail. SUPER_ADMIN only.
 * Includes the 10 most recent MarginAuditLog rows so an admin can see
 * recent pricing history without a separate request.
 */
type RouteContext = { params: { productId: string } };

export const GET = handle(async (_req, ctx) => {
  await requireRole("SUPER_ADMIN");

  const { productId } = (ctx as RouteContext).params;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      storeId: true,
      sku: true,
      ean: true,
      name: true,
      description: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      priceCents: true,
      marginBpsApplied: true,
      marginRateBps: true,
      stockMode: true,
      stockOnHand: true,
      stockReserved: true,
      lowStockThreshold: true,
      isActive: true,
      isBio: true,
      isHalal: true,
      createdAt: true,
      updatedAt: true,
      store: {
        select: {
          id: true,
          name: true,
          currency: true,
        },
      },
      marginAuditLogs: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          oldPriceCents: true,
          newPriceCents: true,
          basePriceCents: true,
          marginBpsApplied: true,
          actor: true,
          reason: true,
          createdAt: true,
        },
      },
    },
  });

  if (!product) return notFound("Product not found");

  return ok({ product });
});
