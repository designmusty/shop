import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { assertCurrency } from "@/lib/money/currency";
import { deriveStockStatus } from "@/lib/products/stock-status";
import { ProductCard } from "@/components/products/ProductCard";
import { ProductFilters } from "@/components/products/ProductFilters";

/**
 * Store detail + product grid — `/magasins/[storeId]`.
 *
 * Filters are read from the URL (search params), so refresh and share both
 * preserve state. The ProductFilters client component writes back to the URL.
 *
 * No pagination today: we fetch up to 60 products in one shot. Phase 7
 * adds "load more" once the catalog grows past that threshold.
 *
 * Stock status derivation mirrors the public API — same rules so admin
 * → public can verify by inspection.
 */
export const dynamic = "force-dynamic";

type PageProps = {
  params: { storeId: string };
  searchParams: {
    isBio?: string;
    isHalal?: string;
    search?: string;
  };
};

const HARD_LIMIT = 60;

export default async function StoreDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [tStores, tProduct] = await Promise.all([
    getTranslations("stores"),
    getTranslations("product"),
  ]);

  const store = await prisma.store.findFirst({
    where: { id: params.storeId, isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      city: true,
      country: true,
      currency: true,
    },
  });

  if (!store) notFound();

  const isBio = searchParams.isBio === "true" ? true : undefined;
  const isHalal = searchParams.isHalal === "true" ? true : undefined;
  const search = (searchParams.search ?? "").trim();

  const where: Prisma.ProductWhereInput = {
    storeId: store.id,
    isActive: true,
    ...(isBio !== undefined ? { isBio } : {}),
    ...(isHalal !== undefined ? { isHalal } : {}),
    ...(search.length > 0
      ? { name: { contains: search, mode: "insensitive" } }
      : {}),
  };

  const rows = await prisma.product.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: HARD_LIMIT,
    select: {
      id: true,
      name: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      stockMode: true,
      stockOnHand: true,
      lowStockThreshold: true,
      isBio: true,
      isHalal: true,
      imageUrl: true,
    },
  });

  const currency = assertCurrency(store.currency);

  const products = rows.map((p) => ({
    id: p.id,
    name: p.name,
    basePriceCents: p.basePriceCents,
    calculatedPriceCents: p.calculatedPriceCents,
    discountPriceCents: p.discountPriceCents,
    wasDiscounted: p.discountPriceCents !== null,
    stockStatus: deriveStockStatus(
      p.stockMode,
      p.stockOnHand,
      p.lowStockThreshold,
    ),
    isBio: p.isBio,
    isHalal: p.isHalal,
    imageUrl: p.imageUrl,
    currency,
  }));

  return (
    <section className="container py-8">
      <nav aria-label="breadcrumb" className="text-xs text-swiss-stone">
        <Link href="/magasins" className="hover:text-swiss-red">
          {tStores("title")}
        </Link>
        <span className="mx-1">/</span>
        <span>{store.name}</span>
      </nav>

      <header className="mt-4">
        <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
          {store.name}
        </h1>
        <p className="mt-1 text-sm text-swiss-stone">
          {store.city}, {store.country}
        </p>
        {store.description ? (
          <p className="mt-3 max-w-2xl text-sm text-swiss-ink/80">
            {store.description}
          </p>
        ) : null}
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside>
          <ProductFilters />
        </aside>

        <div>
          {products.length === 0 ? (
            <p className="rounded-lg border border-dashed border-swiss-mist p-8 text-center text-sm text-swiss-stone">
              {tProduct("listEmpty")}
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => (
                <li key={p.id}>
                  <ProductCard
                    product={p}
                    storeId={store.id}
                    storeName={store.name}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
