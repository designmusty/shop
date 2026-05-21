"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ShoppingBag } from "lucide-react";
import { useCartStore } from "@/lib/cart/store";
import { CartDrawer } from "@/components/cart/CartDrawer";

/**
 * Navbar cart trigger + drawer host.
 *
 * Renders a button with an item-count badge; clicking opens the CartDrawer.
 * Single owner of the drawer's open/close state so we don't end up with
 * two drawers fighting if a future feature adds another opener.
 *
 * Hydration:
 *   Zustand `persist` writes happen on the client only. To avoid the SSR
 *   HTML rendering "0" and the client immediately re-rendering "3" (causing
 *   a layout shift), we gate the badge behind a `mounted` flag.
 *   The button itself renders identically server- and client-side.
 */
export function CartButton() {
  const t = useTranslations("cart");
  const items = useCartStore((s) => s.items);

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const count = mounted ? items.reduce((n, i) => n + i.quantity, 0) : 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-md text-swiss-ink hover:bg-swiss-mist"
      >
        <ShoppingBag className="h-5 w-5" aria-hidden />
        {mounted && count > 0 ? (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-swiss-red px-1 text-[10px] font-bold text-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>
      <CartDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}
