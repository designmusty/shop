export const dynamic = 'force-dynamic';
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/server/auth/guards";
import { handle, ok } from "@/app/api/admin/_lib/respond";

/**
 * GET /api/admin/stores
 *
 * Lists all stores. SUPER_ADMIN only.
 *
 * No pagination: this endpoint serves the platform admin who needs to see
 * every store. The expected count is in the dozens to low hundreds; if it
 * grows further, add pagination here (cursor on Store.id, same pattern as
 * /products).
 *
 * Returns minimal fields. Counts (products, orders) are aggregated via
 * Prisma `_count` so the UI can show "12 products, 348 orders" without
 * extra round-trips.
 */
export const GET = handle(async () => {
  await requireRole("SUPER_ADMIN");

  const stores = await prisma.store.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      city: true,
      country: true,
      currency: true,
      isActive: true,
      createdAt: true,
      ownerId: true,
      owner: { select: { id: true, email: true, name: true } },
      _count: {
        select: {
          products: true,
          orders: true,
        },
      },
    },
  });

  return ok({ stores });
});
