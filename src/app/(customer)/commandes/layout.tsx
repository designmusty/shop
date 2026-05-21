import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/guards";

/**
 * Auth gate for every page under `/commandes/*`.
 *
 * Centralized here so individual order pages don't need to repeat the
 * `getCurrentUser` + redirect dance. Anonymous visitors get bounced to
 * the login flow with `?callbackUrl=` pointing back to the original URL —
 * Auth.js returns them after a successful sign-in.
 */
export const dynamic = "force-dynamic";

export default async function CommandesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=/commandes");
  }
  return <>{children}</>;
}
