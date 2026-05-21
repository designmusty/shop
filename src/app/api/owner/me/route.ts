// This route reads cookies (via getServerSession) — it must never be statically
// pre-rendered at build time.
export const dynamic = "force-dynamic";


import { requireRole } from "@/server/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { ok, handle } from "@/app/api/owner/_lib/respond";

/**
 * GET /api/owner/me
 *
 * Returns the authenticated STORE_OWNER's store record.
 *
 * Response shape:
 *   { data: Store | null }
 *
 * `data: null` is a VALID response — it means the STORE_OWNER user account
 * exists but has not yet been assigned a store (onboarding incomplete).
 * Callers should treat null as an onboarding prompt, not an error.
 *
 * Fields intentionally excluded from the response:
 *   - ownerId (internal FK — already implied by the authenticated session)
 *   - Full import batch history (separate endpoint in Phase 8)
 *
 * Auth:
 *   - Requires STORE_OWNER role (or SUPER_ADMIN via hasRole hierarchy).
 *   - CUSTOMER, COURIER, SUPPORT_AGENT → 403 Forbidden.
 *   - No session → 401 Unauthorized.
 */
export const GET = handle(async () => {
  const user = await requireRole("STORE_OWNER");

  const store = await prisma.store.findUnique({
    where: { ownerId: user.id },
    select: {
      id: true,
      name: true,
      description: true,
      logoUrl: true,
      addressLine1: true,
      addressLine2: true,
      postalCode: true,
      city: true,
      country: true,
      currency: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          products: { where: { isActive: true } },
          orders: true,
        },
      },
    },
  });

  return ok(store);
});
