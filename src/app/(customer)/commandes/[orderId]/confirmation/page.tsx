import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/server/auth/guards";
import { assertCurrency } from "@/lib/money/currency";
import { format, money } from "@/lib/money/money";

/**
 * Order confirmation — `/commandes/[orderId]/confirmation`.
 *
 * Landing page after successful checkout. Friendly success state, order
 * id reminder, and a clear CTA to the tracking page.
 *
 * Re-uses the ownership check pattern: findFirst with `userId: user.id`.
 * A user landing here for someone else's order id gets 404 — same as
 * non-existent — to avoid leaking ID existence.
 */
export const dynamic = "force-dynamic";

type PageProps = { params: { orderId: string } };

export default async function OrderConfirmationPage({ params }: PageProps) {
  const user = await requireUser();
  const tOrder = await getTranslations("order");

  const order = await prisma.order.findFirst({
    where: { id: params.orderId, userId: user.id },
    select: {
      id: true,
      totalCents: true,
      store: { select: { name: true, currency: true } },
    },
  });

  if (!order) notFound();

  const currency = assertCurrency(order.store.currency);
  const shortId = order.id.slice(-8);

  return (
    <section className="container py-16">
      <div className="mx-auto max-w-md text-center">
        <CheckCircle2
          className="mx-auto h-16 w-16 text-diet-bio"
          aria-hidden
        />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
          {tOrder("confirmationTitle")}
        </h1>
        <p className="mt-3 text-sm text-swiss-stone">
          {tOrder("confirmationBody", { id: shortId })}
        </p>

        <dl className="mt-6 rounded-lg border border-swiss-mist bg-white p-4 text-left text-sm">
          <div className="flex justify-between py-1">
            <dt className="text-swiss-stone">{tOrder("orderNumber")}</dt>
            <dd className="font-mono font-medium text-swiss-ink">#{shortId}</dd>
          </div>
          <div className="flex justify-between py-1">
            <dt className="text-swiss-stone">{tOrder("total")}</dt>
            <dd className="font-bold text-swiss-ink">
              {format(money(order.totalCents, currency))}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href={`/commandes/${order.id}`}
            className="rounded-md bg-swiss-red px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            {tOrder("trackOrder")}
          </Link>
          <Link
            href="/magasins"
            className="rounded-md border border-swiss-mist px-5 py-2.5 text-sm font-semibold text-swiss-ink hover:bg-swiss-mist"
          >
            {tOrder("myOrders")}
          </Link>
        </div>
      </div>
    </section>
  );
}
