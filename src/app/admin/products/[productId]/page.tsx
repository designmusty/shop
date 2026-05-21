import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { PricingPreview } from "@/app/admin/products/[productId]/_components/pricing-preview";

/**
 * Détail d'un produit.
 *
 * Server component pour les parties statiques (champs produit, historique).
 * L'aperçu et la modification de tarification sont dans un petit composant
 * client embarqué plus bas.
 */
export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: { productId: string };
}) {
  const product = await prisma.product.findUnique({
    where: { id: params.productId },
    select: {
      id: true,
      sku: true,
      ean: true,
      name: true,
      description: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      priceCents: true,
      marginBpsApplied: true,
      marginRateBps: true,
      stockMode: true,
      stockOnHand: true,
      stockReserved: true,
      lowStockThreshold: true,
      isActive: true,
      isBio: true,
      isHalal: true,
      createdAt: true,
      updatedAt: true,
      store: {
        select: {
          id: true,
          name: true,
          currency: true,
        },
      },
      marginAuditLogs: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          oldPriceCents: true,
          newPriceCents: true,
          basePriceCents: true,
          marginBpsApplied: true,
          actor: true,
          reason: true,
          createdAt: true,
        },
      },
    },
  });

  if (!product) notFound();

  const currency = product.store.currency;

  return (
    <div className="space-y-6">
      <div className="text-sm">
        <Link href="/admin/products" className="text-neutral-600 hover:text-neutral-900">
          ← Produits
        </Link>
      </div>

      <header>
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          <span className="font-mono text-xs">{product.sku ?? "sans SKU"}</span>
          {" · "}
          <Link
            href={`/admin/products?storeId=${product.store.id}`}
            className="underline hover:text-neutral-900"
          >
            {product.store.name}
          </Link>
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-md border border-neutral-200 bg-white p-4">
          <h2 className="text-sm font-semibold uppercase text-neutral-500">
            Tarification
          </h2>
          <Field label="Prix de base" value={fmt(product.basePriceCents, currency)} />
          <Field
            label="Prix calculé"
            value={fmt(product.calculatedPriceCents, currency)}
            emphasis
          />
          <Field
            label="Prix soldé"
            value={
              product.discountPriceCents !== null
                ? fmt(product.discountPriceCents, currency)
                : "—"
            }
          />
          <Field
            label="Taux de marge"
            value={`${(product.marginRateBps / 100).toFixed(2)}%`}
          />
          <Field
            label="Marge appliquée"
            value={
              product.marginBpsApplied !== null
                ? `${(product.marginBpsApplied / 100).toFixed(2)}%`
                : "—"
            }
          />
          <Field label="Devise" value={currency} />
        </div>

        <div className="space-y-3 rounded-md border border-neutral-200 bg-white p-4">
          <h2 className="text-sm font-semibold uppercase text-neutral-500">Inventaire</h2>
          <Field label="Mode de stock" value={product.stockMode} />
          <Field
            label="En stock"
            value={
              product.stockOnHand !== null
                ? String(product.stockOnHand)
                : "non suivi"
            }
          />
          <Field label="Réservé" value={String(product.stockReserved)} />
          <Field
            label="Seuil d'alerte"
            value={
              product.lowStockThreshold !== null
                ? String(product.lowStockThreshold)
                : "—"
            }
          />

          <h2 className="mt-6 text-sm font-semibold uppercase text-neutral-500">
            Identifiants
          </h2>
          <Field label="SKU" value={product.sku ?? "—"} mono />
          <Field label="EAN" value={product.ean ?? "—"} mono />

          <h2 className="mt-6 text-sm font-semibold uppercase text-neutral-500">Indicateurs</h2>
          <div className="flex flex-wrap gap-1">
            {product.isBio && (
              <span className="rounded bg-green-50 px-2 py-0.5 text-xs text-green-800">
                bio
              </span>
            )}
            {product.isHalal && (
              <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-800">
                halal
              </span>
            )}
            {product.isActive ? (
              <span className="rounded bg-green-50 px-2 py-0.5 text-xs text-green-800">
                actif
              </span>
            ) : (
              <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                inactif
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase text-neutral-500">
          Aperçu et modification du prix
        </h2>
        <PricingPreview
          productId={product.id}
          currency={currency}
          initialBasePriceCents={product.basePriceCents ?? 0}
          initialDiscountPriceCents={product.discountPriceCents}
          initialMarginRateBps={product.marginRateBps}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase text-neutral-500">
          Historique des modifications de prix (10 dernières)
        </h2>
        <div className="overflow-x-auto rounded-md border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-50 text-xs uppercase text-neutral-600">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Auteur</th>
                <th className="px-3 py-2 font-medium text-right">Ancien</th>
                <th className="px-3 py-2 font-medium text-right">Nouveau</th>
                <th className="px-3 py-2 font-medium">Marge</th>
                <th className="px-3 py-2 font-medium">Motif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {product.marginAuditLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-neutral-500">
                    Aucune entrée d&apos;historique.
                  </td>
                </tr>
              )}
              {product.marginAuditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-neutral-50">
                  <td className="px-3 py-2 text-xs text-neutral-700 tabular-nums">
                    {log.createdAt.toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-neutral-700">
                    {log.actor}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-neutral-700">
                    {log.oldPriceCents !== null
                      ? fmt(log.oldPriceCents, currency)
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">
                    {fmt(log.newPriceCents, currency)}
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-700">
                    {(log.marginBpsApplied / 100).toFixed(2)}%
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-700">
                    {log.reason ?? <span className="text-neutral-400">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  emphasis,
  mono,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-neutral-600">{label}</span>
      <span
        className={[
          "text-right",
          emphasis ? "font-semibold text-neutral-900" : "text-neutral-800",
          mono ? "font-mono text-xs" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {value}
      </span>
    </div>
  );
}

function fmt(cents: number | null, currency: string): string {
  if (cents === null) return "—";
  return new Intl.NumberFormat("fr-CH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
