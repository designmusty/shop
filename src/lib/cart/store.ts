"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { StoreMismatchError } from "@/lib/cart/store-mismatch";
import type { CartStore } from "@/lib/cart/types";

/**
 * Customer cart store — Zustand with localStorage persistence.
 *
 * Single-store invariant:
 *   `storeId` is set on first add and locked until `clear()`. Adding a
 *   different store's product throws StoreMismatchError; UI catches and
 *   prompts the user.
 *
 * Persistence:
 *   localStorage key `swiss-marketplace.cart.v1`. The `v1` suffix is the
 *   schema version: when CartItem shape changes incompatibly, bump to v2
 *   and ship a one-time migration (or simply drop, accepting that users
 *   lose their cart). Always-on hydration via Zustand `persist` middleware.
 *
 * Server-side rendering:
 *   This module declares `"use client"`. Importing from server components
 *   is a compile-time error — exactly what we want. The cart NEVER touches
 *   server code; it is a pure UI concern until checkout. At checkout, the
 *   client POSTs the cart payload and the server re-validates EVERYTHING
 *   (prices, stock, store consistency, product existence).
 *
 * Why not a Context + reducer:
 *   Persistence + selector subscriptions out of the box, ~1KB, well-tested.
 *   Context would force every cart-aware component to re-render on any
 *   change; Zustand's selectors give us granular subscriptions for free.
 */
export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      storeId: null,
      storeName: null,
      items: [],

      addItem: ({ storeId, storeName, ...item }) => {
        const current = get();

        // Cross-store guard. Empty cart accepts any store; otherwise must match.
        if (
          current.storeId !== null &&
          current.storeId !== storeId &&
          current.items.length > 0
        ) {
          throw new StoreMismatchError(
            current.storeId,
            current.storeName ?? current.storeId,
            storeId,
            storeName,
          );
        }

        const existingIndex = current.items.findIndex(
          (i) => i.productId === item.productId,
        );

        if (existingIndex >= 0) {
          // Increment quantity. Re-snapshot name/imageUrl/price on every add
          // so the customer sees the latest UI string — but server still
          // re-validates at checkout.
          const nextItems = current.items.map((i, idx) =>
            idx === existingIndex
              ? {
                  ...i,
                  quantity: i.quantity + item.quantity,
                  name: item.name,
                  imageUrl: item.imageUrl,
                  unitPriceCents: item.unitPriceCents,
                  currency: item.currency,
                }
              : i,
          );
          set({ storeId, storeName, items: nextItems });
          return;
        }

        set({
          storeId,
          storeName,
          items: [...current.items, item],
        });
      },

      removeItem: (productId) => {
        const next = get().items.filter((i) => i.productId !== productId);
        // When emptying, also forget the store so the next add can pick freely.
        if (next.length === 0) {
          set({ storeId: null, storeName: null, items: [] });
        } else {
          set({ items: next });
        }
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        const next = get().items.map((i) =>
          i.productId === productId ? { ...i, quantity } : i,
        );
        set({ items: next });
      },

      clear: () => set({ storeId: null, storeName: null, items: [] }),
    }),
    {
      name: "swiss-marketplace.cart.v1",
      storage: createJSONStorage(() => localStorage),
      // Only persist data, not actions (Zustand handles this by default but
      // an explicit partialize documents the intent).
      partialize: (state) => ({
        storeId: state.storeId,
        storeName: state.storeName,
        items: state.items,
      }),
    },
  ),
);
