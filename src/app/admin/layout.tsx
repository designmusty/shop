import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/guards";
import { SignOutButton } from "@/app/admin/_components/sign-out-button";

/**
 * Admin layout — the security boundary for every page under /admin.
 *
 * Any page added under src/app/admin/* inherits this gate automatically.
 * Pages added OUTSIDE this folder need their own auth check.
 *
 * Gate rules:
 *   - No session         -> redirect to /login (with callbackUrl)
 *   - Session, wrong role -> redirect to /login (lets the user switch
 *     accounts; we don't show a 403 to avoid info-disclosure about which
 *     paths exist behind the wall).
 *
 * Why redirect (not notFound):
 *   notFound would hide the URL from a legitimate operator who just isn't
 *   logged in yet. redirect keeps the path discoverable for the right user
 *   and pushes everyone else to authenticate.
 *
 * force-dynamic: this layout reads cookies via getServerSession, which
 * already opts the tree out of static rendering — declaring it makes the
 * intent explicit and survives future child pages that might otherwise
 * tempt the optimizer.
 */
export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login?callbackUrl=/admin");
  }

  if (user.role !== "SUPER_ADMIN") {
    redirect("/login?callbackUrl=/admin");
  }

  return (
    <div className="flex min-h-screen bg-neutral-50">
      <aside className="flex w-56 flex-col justify-between border-r border-neutral-200 bg-white p-4">
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
              Swiss Marketplace
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">Admin</p>
          </div>
          <nav className="flex flex-col gap-1 text-sm">
            <Link
              href="/admin/stores"
              className="rounded-md px-2 py-1 text-neutral-700 hover:bg-neutral-100"
            >
              Magasins
            </Link>
            <Link
              href="/admin/products"
              className="rounded-md px-2 py-1 text-neutral-700 hover:bg-neutral-100"
            >
              Produits
            </Link>
          </nav>
        </div>

        <div className="space-y-2 border-t border-neutral-200 pt-3">
          <div className="text-xs text-neutral-500">
            <div className="truncate font-medium text-neutral-700">
              {user.email}
            </div>
            <div className="mt-0.5 uppercase tracking-wide">{user.role}</div>
          </div>
          <SignOutButton />
        </div>
      </aside>

      <main className="flex-1 px-8 py-6">{children}</main>
    </div>
  );
}
