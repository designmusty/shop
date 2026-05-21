"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Trash2, Plus, Minus } from "lucide-react";
import { useCartStore } from "@/lib/cart/store";
import { computeTotals } from "@/lib/cart/types";
import { format, money } from "@/lib/money/money";

/**
 * Full-page cart view — `/panier`.
 *
 * Same data as CartDrawer but laid out for a full viewport. Preferred on
 * mobile (drawer can feel cramped with several items) and when the user
 * wants to review the whole order before checkout.
 *
 * Client component: cart state lives in the browser. There is no SSR
 * value here — the page is meaningful only after Zustand hydrates from
 * localStorage. We show a small skeleton during hydration to avoid
 * flashing "your cart is empty" to a user who has 3 items.
 */
export default function PanierPage() {
  const t = useTranslations("cart");

  const items = useCartStore((s) => s.items);
  const storeId = useCartStore((s) => s.storeId);
  const storeName = useCartStore((s) => s.storeName);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clear = useCartStore((s) => s.clear);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <section className="container py-10">
        <h1 className="text-2xl font-bold text-swiss-ink">{t("title")}</h1>
        <p className="mt-4 text-swiss-stone">…</p>
      </section>
    );
  }

  const totals = computeTotals({ items, storeId, storeName });
  const currency = items[0]?.currency ?? "CHF";

  if (items.length === 0) {
    return (
      <section className="container py-16 text-center">
        <h1 className="text-2xl font-bold text-swiss-ink">{t("title")}</h1>
        <p className="mt-4 text-swiss-stone">{t("empty")}</p>
        <Link
          href="/magasins"
          className="mt-6 inline-block rounded-md bg-swiss-red px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          {t("viewFullCart")}
        </Link>
      </section>
    );
  }

  return (
    <section className="container py-10">
      <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
        {t("title")}
      </h1>
      {storeName ? (
        <p className="mt-1 text-sm text-swiss-stone">
          {t("fromStore", { name: storeName })}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <ul className="space-y-3">
          {items.map((it) => (
            <li
              key={it.productId}
              className="flex gap-4 rounded-lg border border-swiss-mist bg-white p-3"
            >
              <div className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-md bg-swiss-mist md:h-24 md:w-24">
                {it.imageUrl ? (
                  <Image
                    src={it.imageUrl}
                    alt={it.name}
                    fill
                    sizes="(max-width: 768px) 80px, 96px"
                    className="object-cover"
                  />
                ) : null}
              </div>

              <div className="flex flex-1 flex-col gap-1">
                <p className="font-medium text-swiss-ink">{it.name}</p>
                <p className="text-sm text-swiss-stone">
                  {format(money(it.unitPriceCents, it.currency))}
                </p>

                <div className="mt-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateQuantity(it.productId, it.quantity - 1)}
                    aria-label={t("decrement")}
                    className="rounded border border-swiss-mist p-1.5 text-swiss-ink hover:bg-swiss-mist"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <span className="min-w-[2rem] text-center text-sm font-medium">
                    {it.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(it.productId, it.quantity + 1)}
                    aria-label={t("increment")}
                    className="rounded border border-swiss-mist p-1.5 text-swiss-ink hover:bg-swiss-mist"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <span className="ml-3 text-sm font-semibold text-swiss-ink">
                    {format(money(it.unitPriceCents * it.quantity, it.currency))}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(it.productId)}
                    aria-label={t("remove")}
                    className="ml-auto rounded p-1.5 text-swiss-stone hover:bg-red-50 hover:text-diet-discount"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="h-fit rounded-lg border border-swiss-mist bg-white p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-swiss-stone">{t("subtotal")}</span>
            <span className="text-xl font-bold text-swiss-ink">
              {format(money(totals.subtotalCents, currency))}
            </span>
          </div>
          <Link
            href="/checkout"
            className="mt-4 block w-full rounded-md bg-swiss-red px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-red-700"
          >
            {t("checkout")}
          </Link>
          <button
            type="button"
            onClick={() => {
              if (confirm(t("storeMismatchConfirm"))) clear();
            }}
            className="mt-3 block w-full text-center text-xs text-swiss-stone hover:text-swiss-red"
          >
            {t("remove")}
          </button>
        </aside>
      </div>
    </section>
  );
}
