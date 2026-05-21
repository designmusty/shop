"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useCartStore } from "@/lib/cart/store";
import { computeTotals } from "@/lib/cart/types";
import { format, money } from "@/lib/money/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface CheckoutPrefill {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  country: string;
}

type Props = {
  prefill: CheckoutPrefill;
  deliveryFeeCents: number;
};

/**
 * Checkout client form.
 *
 * Two columns on desktop, single column on mobile. Left: recipient + address
 * + note inputs. Right: order summary that mirrors the cart, plus a sticky
 * submit button at the bottom of the column.
 *
 * Server contract:
 *   POST /api/orders with { storeId, items, recipient, address, note }
 *   Errors come back as { error: { code, message, details? } }.
 *   We map well-known codes to friendly localized strings.
 *
 * After a successful submit:
 *   - cart.clear()
 *   - router.push(`/commandes/${orderId}/confirmation`)
 *
 * Hydration:
 *   Cart lives in localStorage. We gate the visible state until mounted so
 *   we don't flash "empty cart" to a user who actually has 3 items.
 */
export function CheckoutForm({ prefill, deliveryFeeCents }: Props) {
  const tCheckout = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const tOrder = useTranslations("order");
  const router = useRouter();

  const items = useCartStore((s) => s.items);
  const storeId = useCartStore((s) => s.storeId);
  const storeName = useCartStore((s) => s.storeName);
  const clear = useCartStore((s) => s.clear);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [form, setForm] = useState({
    name: prefill.name,
    phone: prefill.phone,
    line1: prefill.line1,
    line2: prefill.line2,
    postalCode: prefill.postalCode,
    city: prefill.city,
    country: prefill.country || "CH",
    note: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  function setField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const totals = mounted
    ? computeTotals({ items, storeId, storeName })
    : { itemCount: 0, subtotalCents: 0 };
  const currency = items[0]?.currency ?? "CHF";
  const totalCents = totals.subtotalCents + deliveryFeeCents;
  const cartEmpty = mounted && items.length === 0;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!storeId || items.length === 0) return;
    setSubmitting(true);
    setErrorCode(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPriceCents: i.unitPriceCents,
          })),
          recipient: { name: form.name.trim(), phone: form.phone.trim() },
          address: {
            line1: form.line1.trim(),
            ...(form.line2.trim() ? { line2: form.line2.trim() } : {}),
            postalCode: form.postalCode.trim(),
            city: form.city.trim(),
            country: form.country.trim(),
          },
          ...(form.note.trim() ? { note: form.note.trim() } : {}),
        }),
      });

      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        const code = body?.error?.code ?? "internal_error";
        setErrorCode(code);
        setSubmitting(false);
        return;
      }

      const orderId = body?.data?.orderId as string | undefined;
      if (!orderId) {
        setErrorCode("internal_error");
        setSubmitting(false);
        return;
      }

      clear();
      router.push(`/commandes/${orderId}/confirmation`);
    } catch {
      setErrorCode("internal_error");
      setSubmitting(false);
    }
  }

  if (!mounted) {
    return (
      <section className="container py-10">
        <h1 className="text-2xl font-bold text-swiss-ink">{tCheckout("title")}</h1>
        <p className="mt-4 text-swiss-stone">…</p>
      </section>
    );
  }

  if (cartEmpty) {
    return (
      <section className="container py-16 text-center">
        <h1 className="text-2xl font-bold text-swiss-ink">{tCheckout("title")}</h1>
        <p className="mt-4 text-swiss-stone">{tCart("empty")}</p>
        <Link
          href="/magasins"
          className="mt-6 inline-block rounded-md bg-swiss-red px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          {tCart("viewFullCart")}
        </Link>
      </section>
    );
  }

  return (
    <section className="container py-10">
      <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
        {tCheckout("title")}
      </h1>
      {storeName ? (
        <p className="mt-1 text-sm text-swiss-stone">
          {tCart("fromStore", { name: storeName })}
        </p>
      ) : null}

      <form
        onSubmit={onSubmit}
        className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]"
      >
        <div className="space-y-6">
          <fieldset className="space-y-3 rounded-lg border border-swiss-mist bg-white p-4">
            <legend className="px-2 text-sm font-semibold text-swiss-ink">
              {tCheckout("recipient")}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="name">{tCheckout("recipientName")}</Label>
                <Input
                  id="name"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="phone">{tCheckout("recipientPhone")}</Label>
                <Input
                  id="phone"
                  type="tel"
                  required
                  maxLength={50}
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-swiss-mist bg-white p-4">
            <legend className="px-2 text-sm font-semibold text-swiss-ink">
              {tCheckout("address")}
            </legend>
            <div className="flex flex-col gap-1">
              <Label htmlFor="line1">{tCheckout("addressLine1")}</Label>
              <Input
                id="line1"
                required
                maxLength={200}
                value={form.line1}
                onChange={(e) => setField("line1", e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="line2">{tCheckout("addressLine2")}</Label>
              <Input
                id="line2"
                maxLength={200}
                value={form.line2}
                onChange={(e) => setField("line2", e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[120px_1fr_120px]">
              <div className="flex flex-col gap-1">
                <Label htmlFor="postalCode">{tCheckout("postalCode")}</Label>
                <Input
                  id="postalCode"
                  required
                  maxLength={20}
                  value={form.postalCode}
                  onChange={(e) => setField("postalCode", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="city">{tCheckout("city")}</Label>
                <Input
                  id="city"
                  required
                  maxLength={100}
                  value={form.city}
                  onChange={(e) => setField("city", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="country">{tCheckout("country")}</Label>
                <Input
                  id="country"
                  required
                  maxLength={2}
                  value={form.country}
                  onChange={(e) =>
                    setField("country", e.target.value.toUpperCase())
                  }
                />
              </div>
            </div>
          </fieldset>

          <div className="space-y-1 rounded-lg border border-swiss-mist bg-white p-4">
            <Label htmlFor="note">{tCheckout("note")}</Label>
            <Textarea
              id="note"
              maxLength={200}
              rows={3}
              value={form.note}
              onChange={(e) => setField("note", e.target.value)}
            />
            <p className="text-xs text-swiss-stone">
              {tCheckout("noteHint")} ({form.note.length}/200)
            </p>
          </div>

          {errorCode ? (
            <div
              role="alert"
              className="rounded-md border border-diet-discount/40 bg-red-50 p-3 text-sm text-diet-discount"
            >
              {translateError(tCheckout, errorCode)}
            </div>
          ) : null}
        </div>

        <aside className="h-fit space-y-3 rounded-lg border border-swiss-mist bg-white p-4">
          <h2 className="text-sm font-semibold text-swiss-ink">
            {tCheckout("summary")}
          </h2>
          <ul className="space-y-2 text-sm">
            {items.map((it) => (
              <li key={it.productId} className="flex justify-between gap-2">
                <span className="line-clamp-1 text-swiss-ink">
                  {it.name}{" "}
                  <span className="text-swiss-stone">× {it.quantity}</span>
                </span>
                <span className="whitespace-nowrap text-swiss-ink">
                  {format(money(it.unitPriceCents * it.quantity, it.currency))}
                </span>
              </li>
            ))}
          </ul>
          <hr className="border-swiss-mist" />
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-swiss-stone">
              <span>{tCheckout("subtotal")}</span>
              <span>{format(money(totals.subtotalCents, currency))}</span>
            </div>
            <div className="flex justify-between text-swiss-stone">
              <span>{tCheckout("deliveryFee")}</span>
              <span>{format(money(deliveryFeeCents, currency))}</span>
            </div>
            <div className="flex justify-between border-t border-swiss-mist pt-2 text-base font-bold text-swiss-ink">
              <span>{tCheckout("total")}</span>
              <span>{format(money(totalCents, currency))}</span>
            </div>
          </div>
          <Button
            type="submit"
            disabled={submitting || items.length === 0}
            className="w-full bg-swiss-red text-white hover:bg-red-700"
          >
            {submitting ? tCheckout("submitting") : tCheckout("placeOrder")}
          </Button>
          <p className="text-center text-xs text-swiss-stone">
            {tOrder("confirmationTitle")}
          </p>
        </aside>
      </form>
    </section>
  );
}

/**
 * Map server `error.code` to a localized message via the checkout.errors
 * dictionary. Unknown codes fall back to internal_error.
 */
function translateError(
  t: ReturnType<typeof useTranslations<"checkout">>,
  code: string,
): string {
  const known = new Set([
    "cart_empty",
    "multi_store_cart",
    "product_unavailable",
    "insufficient_stock",
    "price_mismatch",
    "invalid_payload",
    "unauthorized",
    "internal_error",
  ]);
  const safeCode = known.has(code) ? code : "internal_error";
  // next-intl typing on errors.* requires a literal — narrow via switch.
  switch (safeCode) {
    case "cart_empty":
      return t("errors.cart_empty");
    case "multi_store_cart":
      return t("errors.multi_store_cart");
    case "product_unavailable":
      return t("errors.product_unavailable");
    case "insufficient_stock":
      return t("errors.insufficient_stock");
    case "price_mismatch":
      return t("errors.price_mismatch");
    case "invalid_payload":
      return t("errors.invalid_payload");
    case "unauthorized":
      return t("errors.unauthorized");
    default:
      return t("errors.internal_error");
  }
}
