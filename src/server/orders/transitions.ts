import type { OrderStatus, PrismaClient } from "@prisma/client";

/**
 * Order status state machine.
 *
 * Phase 7 introduces the engine; only `customer:placed-order` (initial
 * PENDING) is actually fired in this phase. Phase 8 wires the
 * store-owner-driven forward transitions, Phase 9 wires the courier-driven
 * delivery transitions.
 *
 * Diagram:
 *
 *   ┌──────────┐   accept    ┌──────────┐   prepare   ┌───────────┐
 *   │ PENDING  ├────────────►│ ACCEPTED ├────────────►│ PREPARING │
 *   └────┬─────┘             └────┬─────┘             └─────┬─────┘
 *        │ cancel                  │ cancel                  │ cancel
 *        ▼                         ▼                         ▼  dispatch
 *   ┌──────────┐             ┌──────────┐             ┌─────────────────┐
 *   │ CANCELLED│             │ CANCELLED│             │ OUT_FOR_DELIVERY│
 *   └──────────┘             └──────────┘             └────────┬────────┘
 *                                                              │ deliver
 *                                                              ▼
 *                                                       ┌───────────┐
 *                                                       │ DELIVERED │
 *                                                       └───────────┘
 *
 * Rules:
 *   - Forward path is strictly linear; no skipping (PENDING → DELIVERED
 *     directly is invalid even by admin — use the steps).
 *   - CANCELLED is reachable from PENDING, ACCEPTED, PREPARING.
 *     NOT from OUT_FOR_DELIVERY (a courier with the goods can't unship)
 *     or DELIVERED (refund flow, separate model — Phase 10+).
 *   - DELIVERED and CANCELLED are terminal — no outbound edges.
 *
 * The same-currency / same-status invariants on the row itself live in the
 * DB. This module covers only the legal graph; persistence is the caller's
 * job (applyTransition runs inside an existing or new transaction).
 */

/** All transitions the platform considers valid. */
const TRANSITIONS: ReadonlyArray<readonly [OrderStatus, OrderStatus]> = [
  ["PENDING", "ACCEPTED"],
  ["PENDING", "CANCELLED"],
  ["ACCEPTED", "PREPARING"],
  ["ACCEPTED", "CANCELLED"],
  ["PREPARING", "OUT_FOR_DELIVERY"],
  ["PREPARING", "CANCELLED"],
  ["OUT_FOR_DELIVERY", "DELIVERED"],
];

const TRANSITION_SET = new Set(TRANSITIONS.map(([f, t]) => `${f}→${t}`));

/**
 * Pure predicate: is `target` reachable from `current` in one legal step?
 * Used by UI guards (which buttons to show) and as a safety check before
 * any actual mutation.
 */
export function canTransition(
  current: OrderStatus,
  target: OrderStatus,
): boolean {
  if (current === target) return false;
  return TRANSITION_SET.has(`${current}→${target}`);
}

/**
 * Lists the legal next states for a given status. Useful for owner/admin
 * UI ("what buttons should I render?").
 */
export function nextStates(current: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS.filter(([f]) => f === current).map(([, t]) => t);
}

/**
 * Domain error thrown when applyTransition is called with an illegal pair.
 * Maps to 409 Conflict in route handlers (state didn't allow the requested
 * change), not 400 (the request itself was well-formed).
 */
export class IllegalTransitionError extends Error {
  readonly name = "IllegalTransitionError";
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`Illegal order status transition: ${from} → ${to}`);
  }
}

export class OrderNotFoundError extends Error {
  readonly name = "OrderNotFoundError";
  constructor(readonly orderId: string) {
    super(`Order ${orderId} not found`);
  }
}

/**
 * Apply a status transition inside a transaction.
 *
 * `tx` is a Prisma transaction client — caller is responsible for opening
 * the transaction so multi-step flows (e.g. accept + send-email) can be
 * atomic. For a one-shot transition use `prisma.$transaction(async (tx) =>
 * applyTransition(tx, ...))`.
 *
 * Concurrency safety:
 *   The status check + update is done in one `updateMany` with a WHERE on
 *   the current status. If another writer raced ahead, count === 0 and we
 *   throw — no silent overwrite.
 */
export async function applyTransition(
  tx: Pick<PrismaClient, "order" | "orderStatusLog">,
  args: {
    orderId: string;
    target: OrderStatus;
    actor: string;
    reason?: string;
  },
): Promise<{ from: OrderStatus; to: OrderStatus }> {
  const order = await tx.order.findUnique({
    where: { id: args.orderId },
    select: { status: true },
  });
  if (!order) throw new OrderNotFoundError(args.orderId);

  if (!canTransition(order.status, args.target)) {
    throw new IllegalTransitionError(order.status, args.target);
  }

  // Conditional update — guards against a concurrent writer who changed
  // status between the read above and this write. updateMany returns the
  // affected count without throwing.
  const result = await tx.order.updateMany({
    where: { id: args.orderId, status: order.status },
    data: { status: args.target },
  });

  if (result.count === 0) {
    // Someone else moved the order; the engine refuses to retry — caller
    // decides whether to re-fetch and try again.
    throw new IllegalTransitionError(order.status, args.target);
  }

  await tx.orderStatusLog.create({
    data: {
      orderId: args.orderId,
      fromStatus: order.status,
      toStatus: args.target,
      actor: args.actor,
      reason: args.reason ?? null,
    },
  });

  return { from: order.status, to: args.target };
}
