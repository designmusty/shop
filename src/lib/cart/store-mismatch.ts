/**
 * Thrown by the cart store when a caller attempts to add an item from a
 * store that does not match the cart's current `storeId`.
 *
 * UI contract:
 *   - Catch this in the AddToCart click handler
 *   - Show the StoreMismatchDialog asking the user to confirm clearing the
 *     current cart and switching stores
 *   - On confirm: call `cart.clear()` then retry the addItem call
 *
 * Why a typed error and not a return-status enum:
 *   addItem returns void; callers can `try { addItem(...) } catch (e) {}`
 *   without branching on every successful call. The mismatch is the
 *   exceptional path, not the common one.
 */
export class StoreMismatchError extends Error {
  readonly name = "StoreMismatchError";
  constructor(
    readonly currentStoreId: string,
    readonly currentStoreName: string,
    readonly incomingStoreId: string,
    readonly incomingStoreName: string,
  ) {
    super(
      `Cart already contains items from store ${currentStoreId}; ` +
        `cannot add from ${incomingStoreId}.`,
    );
  }
}

export function isStoreMismatchError(
  err: unknown,
): err is StoreMismatchError {
  return err instanceof StoreMismatchError;
}
