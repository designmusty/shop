"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Trash2, Plus, Minus } from "lucide-react";
import { useCartStore } from "@/lib/cart/store";
import { computeTotals } from "@/lib/cart/types";
import { format, money } from "@/lib/money/money";

/**
 * Cart side panel.
 *
 * Layout:
 *   - md+ screens: slide-in from the right, 420px wide
 *   - <md screens: full-width bottom sheet (slides up)
 *
 * Built directly on Radix Dialog primitives rather than adopting a new
 * shadcn Sheet component — fewer files, same accessibility (focus trap,
 * Esc to close, body scroll lock).
 *
 * Hydration safety:
 *   Zustand `persist` hydrates from localStorage on the client only. The
 *   `mounted` gate prevents an SSR/CSR HTML mismatch when items already
 *   exist in storage but the server rendered the empty default.
 */
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CartDrawer({ open, onOpenChange }: Props) {
  const t = useTranslations("cart");

  const items = useCartStore((s) => s.items);
  const storeId = useCartStore((s) => s.storeId);
  const storeName = useCartStore((s) => s.storeName);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const totals = mounted
    ? computeTotals({ items, storeId, storeName })
    : { itemCount: 0, subtotalCents: 0 };

  const currency = items[0]?.currency ?? "CHF";
  const empty = mounted && items.length === 0;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in data-[state=closed]:fade-out" />
        <Dialog.Content
          className={[
            "fixed z-50 flex flex-col bg-white shadow-xl",
            // Mobile: bottom sheet
            "inset-x-0 bottom-0 max-h-[85vh] rounded-t-2xl",
            // Desktop: right side panel
            "md:inset-y-0 md:right-0 md:bottom-auto md:max-h-none md:w-[420px] md:rounded-none md:border-l md:border-swiss-mist",
          ].join(" ")}
        >
          <header className="flex items-center justify-between border-b border-swiss-mist px-4 py-3">
            <Dialog.Title className="text-base font-bold text-swiss-ink">
              {t("title")}
              {totals.itemCount > 0 ? (
                <span className="ml-2 text-sm font-normal text-swiss-stone">
                  ({totals.itemCount})
                </span>
              ) : null}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-md p-1 text-swiss-stone hover:bg-swiss-mist"
                aria-label={t("close")}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </Dialog.Close>
          </header>

          {storeName ? (
            <p className="border-b border-swiss-mist bg-swiss-mist/40 px-4 py-2 text-xs text-swiss-stone">
              {t("fromStore", { name: storeName })}
            </p>
          ) : null}

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {empty ? (
              <p className="py-10 text-center text-sm text-swiss-stone">
                {t("empty")}
              </p>
            ) : (
              <ul className="space-y-3">
                {items.map((it) => (
                  <li
                    key={it.productId}
                    className="flex gap-3 rounded-lg border border-swiss-mist p-2"
                  >
                    <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md bg-swiss-mist">
                      {it.imageUrl ? (
                        <Image
                          src={it.imageUrl}
                          alt={it.name}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                      <p className="line-clamp-2 text-sm font-medium text-swiss-ink">
                        {it.name}
                      </p>
                      <p className="text-xs text-swiss-stone">
                        {format(money(it.unitPriceCents, it.currency))}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(it.productId, it.quantity - 1)
                          }
                          aria-label={t("decrement")}
                          className="rounded border border-swiss-mist p-1 text-swiss-ink hover:bg-swiss-mist"
                        >
                          <Minus className="h-3 w-3" aria-hidden />
                        </button>
                        <span className="min-w-[1.5rem] text-center text-sm font-medium">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(it.productId, it.quantity + 1)
                          }
                          aria-label={t("increment")}
                          className="rounded border border-swiss-mist p-1 text-swiss-ink hover:bg-swiss-mist"
                        >
                          <Plus className="h-3 w-3" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(it.productId)}
                          aria-label={t("remove")}
                          className="ml-auto rounded p-1 text-swiss-stone hover:bg-red-50 hover:text-diet-discount"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!empty ? (
            <footer className="border-t border-swiss-mist px-4 py-3">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-sm text-swiss-stone">
                  {t("subtotal")}
                </span>
                <span className="text-lg font-bold text-swiss-ink">
                  {format(money(totals.subtotalCents, currency))}
                </span>
              </div>
              <Link
                href="/checkout"
                onClick={() => onOpenChange(false)}
                className="block w-full rounded-md bg-swiss-red px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-red-700"
              >
                {t("checkout")}
              </Link>
              <Link
                href="/panier"
                onClick={() => onOpenChange(false)}
                className="mt-2 block w-full text-center text-xs text-swiss-stone hover:text-swiss-red"
              >
                {t("viewFullCart")}
              </Link>
            </footer>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
