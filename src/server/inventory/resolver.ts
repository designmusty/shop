import type { StockMode } from "@prisma/client";

/**
 * Inputs to the availability resolver. Intentionally a small structural
 * shape — NOT a Prisma row. Lets the function be called from previews,
 * imports, cart validators, anywhere.
 */
export interface InventoryInput {
  stockMode: StockMode;
  /**
   * Real on-hand count. Null is permitted only when stockMode is UNTRACKED;
   * the resolver throws otherwise (it's a data integrity invariant the
   * schema cannot enforce because stockOnHand is nullable for the UNTRACKED case).
   */
  stockOnHand: number | null;
  /** Reserved by in-flight carts (STRICT mode only; defaults 0 elsewhere). */
  stockReserved: number;
  /** Optional alerting threshold. Null = no low-stock alert. */
  lowStockThreshold: number | null;
}

/**
 * Outcome of an availability check. Discriminated union so consumers can
 * exhaustively switch on `state`.
 *
 * `AVAILABLE`: sale is permitted; `effectiveStock` is informational (how
 *              many units the customer could buy right now). Null when
 *              stock is untracked.
 * `LOW`:       sale is permitted but stock has dropped below the alert
 *              threshold. Same fields as AVAILABLE plus the threshold.
 * `OUT`:       sale is NOT permitted. `effectiveStock` is 0.
 */
export type Availability =
  | {
      state: "AVAILABLE";
      effectiveStock: number | null;
    }
  | {
      state: "LOW";
      effectiveStock: number;
      threshold: number;
    }
  | {
      state: "OUT";
      effectiveStock: 0;
    };

/**
 * Resolve the availability of a product given its inventory inputs.
 *
 * Semantics by mode (read-path only — write-path is a service concern):
 *   - UNTRACKED: always AVAILABLE. stockOnHand is ignored.
 *   - SOFT:      AVAILABLE iff stockOnHand > 0. Reservations ignored.
 *                Platform decrements stockOnHand on order placement.
 *   - MANUAL:    AVAILABLE iff stockOnHand > 0. Reservations ignored.
 *                Read-path identical to SOFT; the difference is in writes:
 *                the platform does NOT auto-decrement MANUAL stock. Store
 *                or admin refreshes stockOnHand via CSV imports.
 *   - STRICT:    AVAILABLE iff (stockOnHand - stockReserved) > 0.
 *                Reservation logic itself is owned by the cart service (future);
 *                this function just reads the counters that service maintains.
 *
 * LOW state is emitted only when sale IS permitted AND a threshold is set
 * AND effective stock <= threshold. It is a UI hint, never a hard gate.
 *
 * Pure function. Never mutates inputs. Never calls Prisma.
 */
export function resolveAvailability(input: InventoryInput): Availability {
  const { stockMode, stockOnHand, stockReserved, lowStockThreshold } = input;

  if (stockMode === "UNTRACKED") {
    return { state: "AVAILABLE", effectiveStock: null };
  }

  // From here on, stockOnHand must be a number. Surface the invariant clearly.
  if (stockOnHand === null) {
    throw new InventoryInvariantError(
      `stockOnHand is null but stockMode is ${stockMode}. ` +
        `Set stockOnHand or change mode to UNTRACKED.`,
    );
  }
  if (!Number.isInteger(stockOnHand) || stockOnHand < 0) {
    throw new InventoryInvariantError(
      `stockOnHand must be a non-negative integer; got ${stockOnHand}`,
    );
  }
  if (!Number.isInteger(stockReserved) || stockReserved < 0) {
    throw new InventoryInvariantError(
      `stockReserved must be a non-negative integer; got ${stockReserved}`,
    );
  }

  // Compute effective stock per mode. Exhaustive switch so adding a new
  // StockMode value to the Prisma enum will cause this file to fail to
  // typecheck — the explicit failure forces a deliberate decision.
  let effective: number;
  switch (stockMode) {
    case "SOFT":
    case "MANUAL":
      effective = stockOnHand;
      break;
    case "STRICT":
      effective = Math.max(0, stockOnHand - stockReserved);
      break;
    default: {
      // Compile-time exhaustiveness check: if a new StockMode value is
      // added without handling here, TypeScript will reject this assignment.
      const _exhaustive: never = stockMode;
      throw new InventoryInvariantError(
        `Unhandled stockMode: ${String(_exhaustive)}`,
      );
    }
  }

  if (effective <= 0) {
    return { state: "OUT", effectiveStock: 0 };
  }

  if (lowStockThreshold !== null && effective <= lowStockThreshold) {
    return { state: "LOW", effectiveStock: effective, threshold: lowStockThreshold };
  }

  return { state: "AVAILABLE", effectiveStock: effective };
}

/**
 * Convenience predicate. Equivalent to `resolveAvailability(...).state !== "OUT"`.
 * Throws the same invariants as resolveAvailability.
 */
export function isPurchasable(input: InventoryInput): boolean {
  return resolveAvailability(input).state !== "OUT";
}

/**
 * Thrown when inventory data violates an invariant the DB schema cannot
 * enforce on its own (e.g., null stockOnHand with non-UNTRACKED mode).
 * Distinct error class so callers can recover or surface a useful message.
 */
export class InventoryInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InventoryInvariantError";
  }
}
