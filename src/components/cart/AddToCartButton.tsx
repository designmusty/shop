"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ShoppingCart, Check } from "lucide-react";
import { useCartStore } from "@/lib/cart/store";
import { isStoreMismatchError } from "@/lib/cart/store-mismatch";
import { StoreMismatchDialog } from "@/components/cart/StoreMismatchDialog";
import type { Currency } from "@/lib/money/currency";
import type { StockStatus } from "@/lib/products/stock-status";

/**
 * "Add to cart" trigger. Embedded in ProductCard (grid) and ProductDetail
 * (full page).
 *
 * Two-state UX:
 *   - Idle  → label "Add to cart" + cart icon
 *   - Added → 1.5s success flash with check icon, then back to Idle
 *
 * Disabled when stockStatus === "out_of_stock".
 *
 * Cross-store handling:
 *   - addItem throws StoreMismatchError when cart already holds a different
 *     store's items. We catch and open the confirmation dialog. On confirm,
 *     the dialog calls cart.clear() and we retry the add.
 *
 * Click-conflict isolation:
 *   - This button is sometimes rendered inside a <Link> wrapping the whole
 *     ProductCard. The onClick handler stops propagation and prevents the
 *     default navigation so "Add" doesn't also navigate to detail.
 */
type AddToCartButtonProps = {
  productId: string;
  name: string;
  imageUrl: string | null;
  unitPriceCents: number;
  currency: Currency;
  storeId: string;
  storeName: string;
  stockStatus: StockStatus;
  /** When `true` the button renders compact (icon-only on small screens). */
  compact?: boolean;
};

export function AddToCartButton(props: AddToCartButtonProps) {
  const t = useTranslations("product");
  const addItem = useCartStore((s) => s.addItem);
  const clear = useCartStore((s) => s.clear);

  const [justAdded, setJustAdded] = useState(false);
  const [mismatchOpen, setMismatchOpen] = useState(false);
  const [pendingRetry, setPendingRetry] = useState<{
    incomingStoreName: string;
    currentStoreName: string;
  } | null>(null);

  const disabled = props.stockStatus === "out_of_stock";

  function tryAdd() {
    try {
      addItem({
        productId: props.productId,
        name: props.name,
        imageUrl: props.imageUrl,
        unitPriceCents: props.unitPriceCents,
        quantity: 1,
        currency: props.currency,
        storeId: props.storeId,
        storeName: props.storeName,
      });
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1500);
    } catch (err) {
      if (isStoreMismatchError(err)) {
        setPendingRetry({
          currentStoreName: err.currentStoreName,
          incomingStoreName: err.incomingStoreName,
        });
        setMismatchOpen(true);
        return;
      }
      throw err;
    }
  }

  function onClick(e: React.MouseEvent<HTMLButtonElement>) {
    // ProductCard wraps the whole tile in <Link>. Without these, the click
    // would also navigate to the product detail page.
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    tryAdd();
  }

  function confirmStoreSwitch() {
    clear();
    setMismatchOpen(false);
    setPendingRetry(null);
    tryAdd();
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={disabled ? t("outOfStock") : t("addToCart")}
        className={[
          "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          disabled
            ? "cursor-not-allowed bg-swiss-mist text-swiss-stone"
            : justAdded
              ? "bg-diet-bio text-white"
              : "bg-swiss-red text-white hover:bg-red-700",
          props.compact ? "sm:px-3 sm:py-1.5" : "",
        ].join(" ")}
      >
        {justAdded ? (
          <>
            <Check className="h-4 w-4" aria-hidden />
            <span className={props.compact ? "hidden sm:inline" : ""}>
              {t("addToCart")}
            </span>
          </>
        ) : (
          <>
            <ShoppingCart className="h-4 w-4" aria-hidden />
            <span className={props.compact ? "hidden sm:inline" : ""}>
              {disabled ? t("outOfStock") : t("addToCart")}
            </span>
          </>
        )}
      </button>

      <StoreMismatchDialog
        open={mismatchOpen}
        onOpenChange={setMismatchOpen}
        currentStoreName={pendingRetry?.currentStoreName ?? ""}
        incomingStoreName={pendingRetry?.incomingStoreName ?? ""}
        onConfirm={confirmStoreSwitch}
      />
    </>
  );
}
