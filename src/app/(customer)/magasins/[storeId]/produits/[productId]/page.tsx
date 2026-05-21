import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db/prisma";
import { assertCurrency } from "@/lib/money/currency";
import { format, money } from "@/lib/money/money";
import { deriveStockStatus } from "@/lib/products/stock-status";
import {
  BioBadge,
  DiscountBadge,
  HalalBadge,
  StockBadge,
} from "@/components/products/badges";
import { AddToCartButton } from "@/components/cart/AddToCartButton";

/**
 * Product detail — `/magasins/[storeId]/produits/[productId]`.
 *
 * Server component. Big image, description, price (with strikethrough when
 * discounted), stock pill, dietary badges, breadcrumb back to the store.
 *
 * "Add to cart" button is rendered DISABLED with a "coming soon" label —
 * cart and checkout land in Phase 7. We render it here to validate the
 * page composition without faking a cart flow.
 */
export const dynamic = "force-dynamic";

type PageProps = {
  params: { storeId: string; productId: string };
};

export default async function ProductDetailPage({ params }: PageProps) {
  const tStores = await getTranslations("stores");

  const product = await prisma.product.findFirst({
    where: {
      id: params.productId,
      isActive: true,
      storeId: params.storeId,
      store: { isActive: true },
    },
    select: {
      id: true,
      name: true,
      description: true,
      basePriceCents: true,
      calculatedPriceCents: true,
      discountPriceCents: true,
      stockMode: true,
      stockOnHand: true,
      lowStockThreshold: true,
      isBio: true,
      isHalal: true,
      imageUrl: true,
      store: { select: { id: true, name: true, currency: true } },
    },
  });

  if (!product) notFound();

  const currency = assertCurrency(product.store.currency);
  const stockStatus = deriveStockStatus(
    product.stockMode,
    product.stockOnHand,
    product.lowStockThreshold,
  );

  const wasDiscounted =
    product.discountPriceCents !== null &&
    product.basePriceCents !== null &&
    product.discountPriceCents < product.basePriceCents;

  const final =
    product.calculatedPriceCents !== null
      ? format(money(product.calculatedPriceCents, currency))
      : null;

  const strike =
    wasDiscounted && product.basePriceCents !== null
      ? format(money(product.basePriceCents, currency))
      : null;

  return (
    <section className="container py-8">
      <nav aria-label="breadcrumb" className="text-xs text-swiss-stone">
        <Link href="/magasins" className="hover:text-swiss-red">
          {tStores("title")}
        </Link>
        <span className="mx-1">/</span>
        <Link
          href={`/magasins/${product.store.id}`}
          className="hover:text-swiss-red"
        >
          {product.store.name}
        </Link>
        <span className="mx-1">/</span>
        <span className="text-swiss-ink">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-swiss-mist bg-swiss-mist">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.name}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              priority
            />
          ) : null}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <DiscountBadge
              basePriceCents={product.basePriceCents}
              discountPriceCents={product.discountPriceCents}
            />
            {product.isBio ? <BioBadge /> : null}
            {product.isHalal ? <HalalBadge /> : null}
          </div>
        </div>

        <div className="flex flex-col">
          <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
            {product.name}
          </h1>

          <div className="mt-4 flex items-baseline gap-3">
            {final ? (
              <span className="text-3xl font-bold text-swiss-ink">{final}</span>
            ) : null}
            {strike ? (
              <span className="text-base text-swiss-stone line-through">
                {strike}
              </span>
            ) : null}
          </div>

          <div className="mt-3">
            <StockBadge status={stockStatus} />
          </div>

          {product.description ? (
            <p className="mt-6 max-w-xl text-sm leading-relaxed text-swiss-ink/85">
              {product.description}
            </p>
          ) : null}

          {product.calculatedPriceCents !== null ? (
            <div className="mt-8">
              <AddToCartButton
                productId={product.id}
                name={product.name}
                imageUrl={product.imageUrl}
                unitPriceCents={product.calculatedPriceCents}
                currency={currency}
                storeId={product.store.id}
                storeName={product.store.name}
                stockStatus={stockStatus}
              />
            </div>
          ) : null}

          <p className="mt-6 text-xs text-swiss-stone">
            <Link
              href={`/magasins/${product.store.id}`}
              className="hover:text-swiss-red"
            >
              ← {tStores("back")}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
