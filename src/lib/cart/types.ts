import type { Currency } from "@/lib/money/currency";

/**
 * A single line in the customer's cart.
 *
 * `unitPriceCents` is the displayed price at the time the item was added —
 * NOT a price the server trusts. Server re-validates against the live
 * `Product.calculatedPriceCents` at checkout (price-mismatch is a 400 error).
 *
 * `name` and `imageUrl` are snapshots for UI rendering after the source
 * page is gone (cart drawer, /panier page). They are NOT used for the
 * order — server takes a fresh snapshot via `productNameSnapshot` in
 * OrderItem at order creation time.
 */
export interface CartItem {
  productId: string;
  name: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  currency: Currency;
}

/**
 * Persisted cart shape. Single-store invariant: every item must belong to
 * `storeId`. When `items.length === 0`, `storeId` MUST be null — so the
 * "first add" can set the store freely without a mismatch event.
 */
export interface CartState {
  storeId: string | null;
  storeName: string | null;
  items: CartItem[];
}

/**
 * Cart store action surface.
 *
 * `addItem` is the only mutation that needs the store id — it enforces the
 * single-store invariant by throwing `StoreMismatchError` when the caller
 * tries to add an item from a different store. UI catches the error and
 * presents a "clear cart and switch?" dialog.
 */
export interface CartActions {
  /**
   * Add or increment an item. Throws StoreMismatchError if the cart already
   * holds items from a different store.
   */
  addItem: (
    args: {
      storeId: string;
      storeName: string;
    } & CartItem,
  ) => void;

  /** Remove an item entirely. No-op if not in cart. */
  removeItem: (productId: string) => void;

  /**
   * Set absolute quantity. Quantity <= 0 removes the item. Caller is
   * responsible for any stock-on-hand bounds — the cart is dumb storage.
   */
  updateQuantity: (productId: string, quantity: number) => void;

  /** Empty the cart and forget the store. Idempotent. */
  clear: () => void;
}

export type CartStore = CartState & CartActions;

/**
 * Computed totals view — derived, not stored. Components call this when
 * they need cents/count without re-summing inline.
 */
export interface CartTotals {
  itemCount: number;
  subtotalCents: number;
}

export function computeTotals(state: CartState): CartTotals {
  let itemCount = 0;
  let subtotalCents = 0;
  for (const item of state.items) {
    itemCount += item.quantity;
    subtotalCents += item.unitPriceCents * item.quantity;
  }
  return { itemCount, subtotalCents };
}
