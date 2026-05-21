export const dynamic = "force-dynamic";

import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/server/auth/guards";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { createOrder } from "@/server/orders/create";
import {
  InvalidPayloadError,
  type OrderCreatePayload,
  type OrderSummary,
} from "@/server/orders/types";
import { created, handle, ok } from "@/app/api/orders/_lib/respond";

/**
 * Customer orders collection endpoint.
 *
 *   POST /api/orders   — place a new order from the cart payload
 *   GET  /api/orders   — list the authenticated user's orders (newest first)
 *
 * Auth: requires a signed-in user (any role). Customer-only in practice,
 * but admins and store owners are also human users who may place orders;
 * we don't restrict by role.
 *
 * Same-origin: applied to POST (mutation). GET is read-only and excluded.
 *
 * Pagination: cursor on Order.id, same paradigm as /api/admin/products.
 */
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// ---------------------------------------------------------------------------
// POST — place order
// ---------------------------------------------------------------------------

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const user = await requireUser();

  const payload = await parseJsonBody(req);
  const result = await createOrder({
    userId: user.id,
    payload,
  });

  return created({
    orderId: result.orderId,
    totalCents: result.totalCents,
    currency: result.currency,
  });
});

// ---------------------------------------------------------------------------
// GET — list current user's orders
// ---------------------------------------------------------------------------

export const GET = handle(async (req) => {
  const user = await requireUser();

  const url = new URL(req.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  const cursor = url.searchParams.get("cursor");

  const rows = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      status: true,
      totalCents: true,
      deliveryFeeCents: true,
      createdAt: true,
      store: { select: { id: true, name: true, currency: true } },
      _count: { select: { items: true } },
    },
  });

  const hasMore = rows.length > limit;
  const sliced = hasMore ? rows.slice(0, limit) : rows;
  const last = sliced[sliced.length - 1];
  const nextCursor = hasMore && last ? last.id : null;

  const orders: OrderSummary[] = sliced.map((o) => ({
    id: o.id,
    status: o.status,
    totalCents: o.totalCents,
    deliveryFeeCents: o.deliveryFeeCents,
    currency: o.store.currency,
    createdAt: o.createdAt.toISOString(),
    store: { id: o.store.id, name: o.store.name },
    itemCount: o._count.items,
  }));

  return ok({ orders, nextCursor });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function parseJsonBody(req: Request): Promise<OrderCreatePayload> {
  const text = await req.text();
  if (text.length === 0) {
    throw new InvalidPayloadError("Request body is empty");
  }
  try {
    return JSON.parse(text) as OrderCreatePayload;
  } catch {
    throw new InvalidPayloadError("Request body must be valid JSON");
  }
}

function parseLimit(raw: string | null): number {
  if (raw === null) return DEFAULT_LIMIT;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}
