import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { format, money } from "@/lib/money/money";
import type { Currency } from "@/lib/money/currency";
import {
  BioBadge,
  DiscountBadge,
  HalalBadge,
  StockBadge,
  type StockStatus,
} from "@/components/products/badges";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Customer-facing product card.
 *
 * Designed for grids: the card spans its container's column and presents
 * everything a customer needs to decide whether to open the detail page —
 * image, name, price, dietary attributes, stock indicator.
 *
 * Server component: no client interactivity (the whole card is a single
 * <Link>). If we later add inline "add to cart" we'll extract the button
 * into a client island instead of converting the whole card.
 *
 * Image:
 *   - next/image with fixed aspect (4:3) — prevents CLS
 *   - placeholder gracefully handled when imageUrl is null (Phase 8 will
 *     introduce owner upload; until then seed always sets a URL).
 *
 * Price display:
 *   - `calculatedPriceCents` is the always-shown final price.
 *   - When `discountPriceCents !== null` AND `< basePriceCents`, the
 *     base price is shown struck-through next to it (classic "was/now").
 *     We use `basePriceCents` for the strikethrough — not the legacy
 *     `priceCents` (which is not in our public API anyway).
 */
export interface ProductCardData {
  id: string;
  name: string;
  basePriceCents: number | null;
  calculatedPriceCents: number | null;
  discountPriceCents: number | null;
  wasDiscounted: boolean;
  stockStatus: StockStatus;
  isBio: boolean;
  isHalal: boolean;
  imageUrl: string | null;
  currency: Currency;
}

export function ProductCard({
  product,
  storeId,
  storeName,
}: {
  product: ProductCardData;
  storeId: string;
  storeName: string;
}) {
  const t = useTranslations("product");
  const href = `/magasins/${storeId}/produits/${product.id}`;

  const final =
    product.calculatedPriceCents !== null
      ? format(money(product.calculatedPriceCents, product.currency))
      : null;

  const showStrike =
    product.wasDiscounted &&
    product.basePriceCents !== null &&
    product.discountPriceCents !== null &&
    product.discountPriceCents < product.basePriceCents;

  const strike = showStrike
    ? format(money(product.basePriceCents as number, product.currency))
    : null;

  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-lg border border-swiss-mist bg-white transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swiss-red"
      aria-label={t("viewDetails")}
    >
      <div className="relative aspect-[4/3] w-full bg-swiss-mist">
        {product.imageUrl ? (
          <Image
            src={product.imageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-hidden
            className="flex h-full w-full items-center justify-center text-swiss-stone"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.2}
              stroke="currentColor"
              className="h-12 w-12"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
              />
            </svg>
          </div>
        )}

        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          <DiscountBadge
            basePriceCents={product.basePriceCents}
            discountPriceCents={product.discountPriceCents}
          />
          {product.isBio ? <BioBadge /> : null}
          {product.isHalal ? <HalalBadge /> : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold text-swiss-ink">
          {product.name}
        </h3>

        <div className="mt-auto flex items-end justify-between">
          <div className="flex items-baseline gap-2">
            {final ? (
              <span className="text-base font-bold text-swiss-ink">{final}</span>
            ) : null}
            {strike ? (
              <span className="text-xs text-swiss-stone line-through">
                {strike}
              </span>
            ) : null}
          </div>
          <StockBadge status={product.stockStatus} />
        </div>

        {product.calculatedPriceCents !== null ? (
          <div className="pt-2">
            <AddToCartButton
              productId={product.id}
              name={product.name}
              imageUrl={product.imageUrl}
              unitPriceCents={product.calculatedPriceCents}
              currency={product.currency}
              storeId={storeId}
              storeName={storeName}
              stockStatus={product.stockStatus}
              compact
            />
          </div>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * Loading-state skeleton, same outer dimensions as a real card so the grid
 * doesn't reflow when data lands.
 */
export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-swiss-mist bg-white">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-col gap-2 p-3">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="mt-1 flex items-center justify-between">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-4 w-12" />
        </div>
      </div>
    </div>
  );
}
