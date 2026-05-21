import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/server/auth/guards";
import { assertCurrency } from "@/lib/money/currency";
import { format, money } from "@/lib/money/money";

/**
 * Customer order list — `/commandes`.
 *
 * Server component, direct Prisma query (skips the /api/orders roundtrip
 * for the SSR path). Same data shape conceptually; the API is used by the
 * client when paginating with `Load more`. Phase 7 ships the first page
 * SSR only — "load more" can land in a small follow-up if traffic shows
 * value.
 *
 * Status pill colour mirrors the badge palette (semantic colours), not
 * arbitrary Tailwind picks, so future status additions stay consistent.
 */
export const dynamic = "force-dynamic";

const PAGE_LIMIT = 20;

export default async function CommandesIndexPage() {
  const user = await requireUser();
  const [tOrder, tNav] = await Promise.all([
    getTranslations("order"),
    getTranslations("nav"),
  ]);

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_LIMIT,
    select: {
      id: true,
      status: true,
      totalCents: true,
      createdAt: true,
      store: { select: { id: true, name: true, currency: true } },
      _count: { select: { items: true } },
    },
  });

  return (
    <section className="container py-10">
      <nav aria-label="breadcrumb" className="text-xs text-swiss-stone">
        <Link href="/" className="hover:text-swiss-red">
          {tNav("home")}
        </Link>
        <span className="mx-1">/</span>
        <span>{tOrder("myOrders")}</span>
      </nav>

      <h1 className="mt-3 text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
        {tOrder("myOrders")}
      </h1>

      {orders.length === 0 ? (
        <p className="mt-6 text-swiss-stone">{tOrder("noOrders")}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => {
            const currency = assertCurrency(o.store.currency);
            return (
              <li key={o.id}>
                <Link
                  href={`/commandes/${o.id}`}
                  className="block rounded-lg border border-swiss-mist bg-white p-4 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swiss-red"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-swiss-stone">
                        #{o.id.slice(-8)}
                      </p>
                      <p className="text-sm font-medium text-swiss-ink">
                        {o.store.name}
                      </p>
                      <p className="text-xs text-swiss-stone">
                        {o.createdAt.toLocaleDateString("fr-CH")}{" "}
                        · {o._count.items} {tOrder("items").toLowerCase()}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <StatusPill status={o.status} label={tOrder(`status.${o.status}`)} />
                      <span className="text-base font-bold text-swiss-ink">
                        {format(money(o.totalCents, currency))}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StatusPill({ status, label }: { status: string; label: string }) {
  const cls = pillClass(status);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}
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
