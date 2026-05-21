import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { CheckoutForm, type CheckoutPrefill } from "@/app/(customer)/checkout/_components/CheckoutForm";

/**
 * Checkout server wrapper.
 *
 * Responsibilities:
 *   - Gate the page behind authentication (redirect to /login?callbackUrl=).
 *   - Look up the user's saved address + name + phone to pre-fill the form.
 *   - Fetch PlatformConfig.defaultDeliveryFeeCents so the form shows the
 *     fee BEFORE the user submits (no surprise totals).
 *
 * The cart itself lives in the browser; this server component knows
 * nothing about it. The CheckoutForm (client) reads the cart from
 * Zustand and submits it together with the form data.
 *
 * If the cart is empty when the user lands here, the client component
 * shows an empty-state with a link back to /magasins.
 */
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=/checkout");
  }

  const [userRow, platform] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, phone: true, address: true },
    }),
    prisma.platformConfig.findUnique({
      where: { id: "default" },
      select: { defaultDeliveryFeeCents: true },
    }),
  ]);

  const prefill = normalizePrefill(userRow);
  const deliveryFeeCents = platform?.defaultDeliveryFeeCents ?? 0;

  return (
    <CheckoutForm prefill={prefill} deliveryFeeCents={deliveryFeeCents} />
  );
}

/**
 * Map the User row to the strict prefill shape the client form consumes.
 *
 * `address` is `Json?` in Prisma — we narrow it carefully. Any value that
 * doesn't match the expected shape is dropped silently (no crash on legacy
 * rows with a different shape).
 */
function normalizePrefill(
  userRow: { name: string | null; phone: string | null; address: unknown } | null,
): CheckoutPrefill {
  if (!userRow) {
    return { name: "", phone: "", line1: "", line2: "", postalCode: "", city: "", country: "CH" };
  }

  const addr = userRow.address;
  const isAddrObject =
    addr !== null && typeof addr === "object" && !Array.isArray(addr);
  const a = (isAddrObject ? (addr as Record<string, unknown>) : {}) as Record<string, unknown>;
  const str = (v: unknown): string => (typeof v === "string" ? v : "");

  return {
    name: userRow.name ?? "",
    phone: userRow.phone ?? "",
    line1: str(a.line1),
    line2: str(a.line2),
    postalCode: str(a.postalCode),
    city: str(a.city),
    country: str(a.country) || "CH",
  };
}
