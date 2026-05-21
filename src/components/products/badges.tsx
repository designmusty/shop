import { useTranslations } from "next-intl";
import type { StockStatus } from "@/lib/products/stock-status";

export type { StockStatus };

/**
 * Dietary and pricing badges for product surfaces.
 *
 * Reuses the design tokens from tailwind.config.ts (`diet.bio`, `diet.halal`,
 * `diet.discount`) so a future palette tweak is one-file.
 *
 * These are intentionally simple <span>s — not shadcn Badge — because they
 * carry brand-meaningful colors that don't fit the neutral shadcn variants.
 */

const BASE =
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-white";

export function BioBadge() {
  const t = useTranslations("product");
  return <span className={`${BASE} bg-diet-bio`}>{t("bio")}</span>;
}

export function HalalBadge() {
  const t = useTranslations("product");
  return <span className={`${BASE} bg-diet-halal`}>{t("halal")}</span>;
}

/**
 * Discount badge. Shows `-XX%` when both base and discount prices are present
 * and discount < base (a positive saving). Renders nothing otherwise — the
 * caller doesn't need to guard.
 */
export function DiscountBadge({
  basePriceCents,
  discountPriceCents,
}: {
  basePriceCents: number | null;
  discountPriceCents: number | null;
}) {
  if (
    basePriceCents === null ||
    discountPriceCents === null ||
    discountPriceCents >= basePriceCents ||
    basePriceCents <= 0
  ) {
    return null;
  }
  const pct = Math.round(
    ((basePriceCents - discountPriceCents) / basePriceCents) * 100,
  );
  return <span className={`${BASE} bg-diet-discount`}>{`-${pct}%`}</span>;
}

/**
 * Stock status pill. Server-derived status enum → localized text + color.
 *
 * "unknown" (UNTRACKED mode) renders nothing — the UI doesn't want to scream
 * about a product whose inventory we deliberately don't track.
 *
 * StockStatus type is owned by @/lib/products/stock-status (single source);
 * re-exported above for callers that already import from this file.
 */

export function StockBadge({ status }: { status: StockStatus }) {
  const t = useTranslations("product");

  if (status === "unknown") return null;

  const map: Record<Exclude<StockStatus, "unknown">, { text: string; cls: string }> = {
    in_stock: {
      text: t("inStock"),
      cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    },
    low: {
      text: t("lowStock"),
      cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    },
    out_of_stock: {
      text: t("outOfStock"),
      cls: "bg-red-50 text-red-700 ring-1 ring-red-200",
    },
  };

  const { text, cls } = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
    >
      {text}
    </span>
  );
}
