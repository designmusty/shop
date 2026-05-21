export const dynamic = "force-dynamic";

import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/server/auth/guards";
import type { OrderDetail } from "@/server/orders/types";
import { handle, notFound, ok } from "@/app/api/orders/_lib/respond";

/**
 * GET /api/orders/[orderId]
 *
 * Returns a single order owned by the authenticated user.
 *
 * Ownership check is the bottleneck of this endpoint — we MUST NOT return
 * an order belonging to another user. Implementation: a single findFirst
 * with `userId: user.id` in the where clause. Mismatched ownership → 404
 * (same response as "doesn't exist") so attackers can't probe for IDs.
 *
 * Status logs are deliberately NOT returned here. They're an internal
 * audit trail; the customer sees only the current status. A future
 * "order history timeline" can hit a separate endpoint with a redacted log
 * (without `actor` identifiers) — Phase 8/9 decision.
 */
type RouteContext = { params: { orderId: string } };

export const GET = handle(async (_req, ctx) => {
  const user = await requireUser();
  const { orderId } = (ctx as RouteContext).params;

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    select: {
      id: true,
      status: true,
      totalCents: true,
      deliveryFeeCents: true,
      deliveryAddress: true,
      note: true,
      createdAt: true,
      store: { select: { id: true, name: true, currency: true } },
      items: {
        select: {
          productId: true,
          productNameSnapshot: true,
          priceAtPurchaseCents: true,
          quantity: true,
        },
      },
    },
  });

  if (!order) return notFound("Order not found");

  const detail: OrderDetail = {
    id: order.id,
    status: order.status,
    totalCents: order.totalCents,
    deliveryFeeCents: order.deliveryFeeCents,
    currency: order.store.currency,
    createdAt: order.createdAt.toISOString(),
    store: { id: order.store.id, name: order.store.name },
    itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
    deliveryAddress: order.deliveryAddress,
    note: order.note,
    items: order.items,
  };

  return ok(detail);
});
