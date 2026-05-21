import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Audit-log writer for pricing changes.
 *
 * Single responsibility: persist one MarginAuditLog row. Append-only.
 * Never updates, never deletes.
 *
 * The function takes a Prisma client OR a transaction client. Most callers
 * pass a transaction client (`tx`) so the audit row is committed atomically
 * with the price update — if the price write fails, the audit row is
 * rolled back too. This is the only correct way to keep the log honest.
 */

export type AuditClient = PrismaClient | Prisma.TransactionClient;

export interface MarginAuditEntry {
  productId: string;
  /** null only when this is the very first calculation for the product. */
  oldPriceCents: number | null;
  newPriceCents: number;
  basePriceCents: number;
  marginBpsApplied: number;
  /**
   * Free-form actor identifier. Conventions:
   *   "system:initial_calc"
   *   "system:import:<importBatchId>"
   *   "admin:<userId>"
   *   "service:margin_change"
   * Becomes a proper FK to User in a later phase.
   */
  actor: string;
  /** Optional human-readable reason. Stored as TEXT. */
  reason?: string | null;
}

/**
 * Append a single audit row. Returns the created row's id.
 */
export async function writeMarginAuditLog(
  client: AuditClient,
  entry: MarginAuditEntry,
): Promise<string> {
  const row = await client.marginAuditLog.create({
    data: {
      productId: entry.productId,
      oldPriceCents: entry.oldPriceCents,
      newPriceCents: entry.newPriceCents,
      basePriceCents: entry.basePriceCents,
      marginBpsApplied: entry.marginBpsApplied,
      actor: entry.actor,
      reason: entry.reason ?? null,
    },
    select: { id: true },
  });
  return row.id;
}
