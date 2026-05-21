"use client";

import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * Confirmation dialog shown when the customer tries to add a product from
 * a store different from the one already in the cart.
 *
 * Single-store invariant is a business rule (spec: one order = one store).
 * We surface this to the customer rather than silently accepting and then
 * failing at checkout.
 *
 * UX choice: destructive action (clear cart) requires explicit confirm —
 * accidental click on "Add to cart" should not empty an in-progress cart.
 */
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentStoreName: string;
  incomingStoreName: string;
  onConfirm: () => void;
};

export function StoreMismatchDialog({
  open,
  onOpenChange,
  currentStoreName,
  incomingStoreName,
  onConfirm,
}: Props) {
  const tCart = useTranslations("cart");
  const tCommon = useTranslations("common");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tCart("storeMismatchTitle")}</DialogTitle>
          <DialogDescription>
            {tCart("storeMismatchBody", {
              current: currentStoreName,
              incoming: incomingStoreName,
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            type="button"
          >
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            className="bg-swiss-red text-white hover:bg-red-700"
          >
            {tCart("storeMismatchConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
