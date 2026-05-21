export const dynamic = "force-dynamic";

import { prisma } from "@/lib/db/prisma";
import { handle, ok } from "@/app/api/public/_lib/respond";

/**
 * GET /api/public/stores
 *
 * Lists all ACTIVE stores. No authentication required — this is the
 * customer-facing storefront index.
 *
 * No pagination: store count is expected to stay in the low hundreds.
 * If it grows further, add cursor pagination here (same pattern as the
 * admin products list).
 *
 * Fields exposed:
 *   - id, name, description, logoUrl
 *   - city, country, currency
 *   - productCount (active products only — what a customer can actually buy)
 *
 * Fields intentionally NOT exposed:
 *   - ownerId / owner.* (internal)
 *   - addressLine1, addressLine2, postalCode (precise address not needed
 *     for the storefront index; revealed on store-detail or order)
 *   - isActive (always true — we filter it server-side)
 *   - createdAt / updatedAt (no SEO value, mild data minimization)
 */
export const GET = handle(async () => {
  const stores = await prisma.store.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      logoUrl: true,
      city: true,
      country: true,
      currency: true,
      _count: {
        select: {
          products: { where: { isActive: true } },
        },
      },
    },
  });

  // Reshape `_count.products` -> `productCount` so the public contract is
  // independent of Prisma's internal aggregation field name.
  const data = stores.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    logoUrl: s.logoUrl,
    city: s.city,
    country: s.country,
    currency: s.currency,
    productCount: s._count.products,
  }));

  return ok({ stores: data });
});
