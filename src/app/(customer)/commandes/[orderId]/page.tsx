import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/server/auth/guards";
import { assertCurrency } from "@/lib/money/currency";
import { format, money } from "@/lib/money/money";

/**
 * Customer order detail / tracking page — `/commandes/[orderId]`.
 *
 * Renders the current status and order content. NO real-time updates —
 * customer presses the "Refresh" button (or browser reload) to see new
 * status. Real-time deferred to Phase 9 (kurye + canlı takip) per plan.
 *
 * Ownership: findFirst with `userId: user.id`. Mismatched → 404, same
 * response as truly missing — no information leak.
 *
 * Address rendering: deliveryAddress is JSON; we narrow defensively in
 * case a legacy row has a different shape.
 */
export const dynamic = "force-dynamic";

type PageProps = { params: { orderId: string } };

export default async function OrderDetailPage({ params }: PageProps) {
  const user = await requireUser();
  const [tOrder, tCheckout, tCart] = await Promise.all([
    getTranslations("order"),
    getTranslations("checkout"),
    getTranslations("cart"),
  ]);

  const order = await prisma.order.findFirst({
    where: { id: params.orderId, userId: user.id },
    select: {
      id: true,
      status: true,
      totalCents: true,
      deliveryFeeCents: true,
      deliveryAddress: true,
      note: true,
      createdAt: true,
      store: { select: { id: true, name: true, currency: true } },
      items: {
        select: {
          productId: true,
          productNameSnapshot: true,
          priceAtPurchaseCents: true,
          quantity: true,
        },
      },
    },
  });

  if (!order) notFound();

  const currency = assertCurrency(order.store.currency);
  const address = parseAddress(order.deliveryAddress);
  const subtotalCents = order.totalCents - order.deliveryFeeCents;

  return (
    <section className="container py-10">
      <nav aria-label="breadcrumb" className="text-xs text-swiss-stone">
        <Link href="/commandes" className="hover:text-swiss-red">
          {tOrder("myOrders")}
        </Link>
        <span className="mx-1">/</span>
        <span>#{order.id.slice(-8)}</span>
      </nav>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
            {tOrder("orderNumber")} #{order.id.slice(-8)}
          </h1>
          <p className="mt-1 text-sm text-swiss-stone">
            {tOrder("placedAt", {
              date: order.createdAt.toLocaleString("fr-CH"),
            })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusPill status={order.status} label={tOrder(`status.${order.status}`)} />
          {/* Manual refresh — Phase 7 has no real-time channel.
              Form-based POST-to-self would be over-engineered;
              an <a> linking to itself triggers a full reload. */}
          <a
            href={`/commandes/${order.id}`}
            className="text-xs font-medium text-swiss-stone hover:text-swiss-red"
          >
            ↻ {tOrder("refresh")}
          </a>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-lg border border-swiss-mist bg-white p-4">
            <h2 className="text-sm font-semibold text-swiss-ink">
              {tOrder("items")}
            </h2>
            <ul className="mt-3 divide-y divide-swiss-mist">
              {order.items.map((it) => (
                <li
                  key={it.productId}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="line-clamp-1 text-swiss-ink">
                    {it.productNameSnapshot}
                    <span className="ml-1 text-swiss-stone">× {it.quantity}</span>
                  </span>
                  <span className="whitespace-nowrap text-swiss-ink">
                    {format(money(it.priceAtPurchaseCents * it.quantity, currency))}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-swiss-mist bg-white p-4">
            <h2 className="text-sm font-semibold text-swiss-ink">
              {tOrder("deliveryAddress")}
            </h2>
            {address ? (
              <address className="mt-2 not-italic text-sm text-swiss-ink/85">
                <div>{address.recipientName}</div>
                <div>{address.recipientPhone}</div>
                <div className="mt-1">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}
                </div>
                <div>
                  {address.postalCode} {address.city}
                </div>
                <div>{address.country}</div>
              </address>
            ) : (
              <p className="mt-2 text-sm text-swiss-stone">—</p>
            )}
          </section>

          {order.note ? (
            <section className="rounded-lg border border-swiss-mist bg-white p-4">
              <h2 className="text-sm font-semibold text-swiss-ink">
                {tCheckout("note")}
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm text-swiss-ink/85">
                {order.note}
              </p>
            </section>
          ) : null}
        </div>

        <aside className="h-fit space-y-2 rounded-lg border border-swiss-mist bg-white p-4 text-sm">
          <h2 className="font-semibold text-swiss-ink">
            {tCart("fromStore", { name: order.store.name })}
          </h2>
          <hr className="border-swiss-mist" />
          <div className="flex justify-between text-swiss-stone">
            <span>{tCheckout("subtotal")}</span>
            <span>{format(money(subtotalCents, currency))}</span>
          </div>
          <div className="flex justify-between text-swiss-stone">
            <span>{tCheckout("deliveryFee")}</span>
            <span>{format(money(order.deliveryFeeCents, currency))}</span>
          </div>
          <div className="flex justify-between border-t border-swiss-mist pt-2 text-base font-bold text-swiss-ink">
            <span>{tCheckout("total")}</span>
            <span>{format(money(order.totalCents, currency))}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}

function StatusPill({ status, label }: { status: string; label: string }) {
  const cls = pillClass(status);
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${cls}`}
    >
      {label}
    </span>
  );
}

function pillClass(status: string): string {
  switch (status) {
    case "PENDING":
      return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
    case "ACCEPTED":
    case "PREPARING":
      return "bg-blue-50 text-blue-700 ring-1 ring-blue-200";
    case "OUT_FOR_DELIVERY":
      return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200";
    case "DELIVERED":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    case "CANCELLED":
      return "bg-red-50 text-red-700 ring-1 ring-red-200";
    default:
      return "bg-swiss-mist text-swiss-ink";
  }
}

interface ParsedAddress {
  recipientName: string;
  recipientPhone: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  country: string;
}

/**
 * Defensive parse of the deliveryAddress JSON snapshot. Returns null when
 * the row predates the current shape so the UI can degrade rather than crash.
 */
function parseAddress(raw: unknown): ParsedAddress | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const s = (v: unknown): string => (typeof v === "string" ? v : "");
  if (!s(o.line1)) return null;
  return {
    recipientName: s(o.recipientName),
    recipientPhone: s(o.recipientPhone),
    line1: s(o.line1),
    ...(typeof o.line2 === "string" ? { line2: o.line2 } : {}),
    postalCode: s(o.postalCode),
    city: s(o.city),
    country: s(o.country) || "CH",
  };
}
