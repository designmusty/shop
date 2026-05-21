import Link from "next/link";
import { prisma } from "@/lib/db/prisma";

/**
 * Page Produits.
 *
 * Server component. Pagination par curseur via le paramètre `cursor`.
 * « Charger plus » est un Link côté serveur vers `?cursor=<lastId>` —
 * aucun JS client requis. Chaque clic = navigation pleine page (acceptable
 * pour un outil d'admin).
 *
 * Si `storeId` est dans la query string, la liste est filtrée sur ce magasin.
 */
const PAGE_SIZE = 50;

export const dynamic = "force-dynamic";

type SearchParams = {
  storeId?: string;
  cursor?: string;
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { storeId, cursor } = searchParams;

  const rows = await prisma.product.findMany({
    where: storeId ? { storeId } : {},
    orderBy: { id: "asc" },
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      sku: true,
      ean: true,
      name: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      marginRateBps: true,
      stockMode: true,
      stockOnHand: true,
      isActive: true,
      isBio: true,
      isHalal: true,
      store: { select: { id: true, name: true, currency: true } },
    },
  });

  const hasMore = rows.length > PAGE_SIZE;
  const products = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
  const lastId = products[products.length - 1]?.id;

  const filteredStoreName =
    storeId && products[0] ? products[0].store.name : null;

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Produits</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {filteredStoreName
              ? `Filtré sur : ${filteredStoreName}`
              : `Jusqu'à ${PAGE_SIZE} produits par page.`}
          </p>
        </div>
        {storeId && (
          <Link href="/admin/products" className="text-sm text-neutral-700 underline">
            Effacer le filtre
          </Link>
        )}
      </header>

      <div className="overflow-x-auto rounded-md border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase text-neutral-600">
            <tr>
              <th className="px-4 py-2.5 font-medium">SKU</th>
              <th className="px-4 py-2.5 font-medium">Nom</th>
              <th className="px-4 py-2.5 font-medium">Magasin</th>
              <th className="px-4 py-2.5 font-medium text-right">Prix de base</th>
              <th className="px-4 py-2.5 font-medium text-right">Prix calculé</th>
              <th className="px-4 py-2.5 font-medium">Marge</th>
              <th className="px-4 py-2.5 font-medium">Stock</th>
              <th className="px-4 py-2.5 font-medium">Indicateurs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {products.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-neutral-500">
                  Aucun produit sur cette page.
                </td>
              </tr>
            )}
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-mono text-xs text-neutral-700">
                  {p.sku ?? <span className="text-neutral-400">—</span>}
                </td>
                <td className="px-4 py-2.5">
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="font-medium text-neutral-900 underline-offset-2 hover:underline"
                  >
                    {p.name}
                  </Link>
                  {p.ean && (
                    <div className="font-mono text-xs text-neutral-500">{p.ean}</div>
                  )}
                </td>
                <td className="px-4 py-2.5 text-neutral-700">{p.store.name}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-neutral-700">
                  {p.basePriceCents !== null
                    ? formatCurrency(p.basePriceCents, p.store.currency)
                    : <span className="text-neutral-400">—</span>}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                  {p.calculatedPriceCents !== null
                    ? formatCurrency(p.calculatedPriceCents, p.store.currency)
                    : <span className="text-neutral-400">—</span>}
                  {p.discountPriceCents !== null && (
                    <div className="text-xs font-normal text-amber-600">soldé</div>
                  )}
                </td>
                <td className="px-4 py-2.5 text-xs text-neutral-700 tabular-nums">
                  {(p.marginRateBps / 100).toFixed(2)}%
                </td>
                <td className="px-4 py-2.5 text-xs text-neutral-700">
                  <div>{p.stockMode}</div>
                  {p.stockOnHand !== null && (
                    <div className="text-neutral-500 tabular-nums">{p.stockOnHand}</div>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {p.isBio && (
                      <span className="rounded bg-green-50 px-1.5 py-0.5 text-xs text-green-800">
                        bio
                      </span>
                    )}
                    {p.isHalal && (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-800">
                        halal
                      </span>
                    )}
                    {!p.isActive && (
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600">
                        inactif
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-xs text-neutral-500">
          {products.length} produit{products.length === 1 ? "" : "s"} sur cette page
        </div>
        {hasMore && lastId && (
          <Link
            href={
              storeId
                ? `/admin/products?storeId=${storeId}&cursor=${lastId}`
                : `/admin/products?cursor=${lastId}`
            }
            className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50"
          >
            Charger plus →
          </Link>
        )}
      </div>
    </div>
  );
}

function formatCurrency(cents: number, currency: string): string {
  return new Intl.NumberFormat("fr-CH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
