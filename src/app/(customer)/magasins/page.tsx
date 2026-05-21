import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db/prisma";

/**
 * Store index page — `/magasins`.
 *
 * Full list of active stores (no pagination today — see public API note).
 * Server-side Prisma query for the same reason as the home page.
 */
export const dynamic = "force-dynamic";

export default async function StoresPage() {
  const [tStores, tNav] = await Promise.all([
    getTranslations("stores"),
    getTranslations("nav"),
  ]);

  const stores = await prisma.store.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      city: true,
      country: true,
      _count: { select: { products: { where: { isActive: true } } } },
    },
  });

  return (
    <section className="container py-10">
      <nav aria-label="breadcrumb" className="mb-4 text-xs text-swiss-stone">
        <Link href="/" className="hover:text-swiss-red">
          {tNav("home")}
        </Link>
        <span className="mx-1">/</span>
        <span>{tStores("title")}</span>
      </nav>

      <h1 className="text-2xl font-bold tracking-tight text-swiss-ink md:text-3xl">
        {tStores("title")}
      </h1>

      {stores.length === 0 ? (
        <p className="mt-6 text-swiss-stone">{tStores("empty")}</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((s) => (
            <li key={s.id}>
              <Link
                href={`/magasins/${s.id}`}
                className="block h-full rounded-lg border border-swiss-mist bg-white p-5 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swiss-red"
              >
                <h2 className="text-base font-semibold text-swiss-ink">
                  {s.name}
                </h2>
                <p className="mt-1 text-sm text-swiss-stone">
                  {s.city}, {s.country}
                </p>
                {s.description ? (
                  <p className="mt-3 line-clamp-3 text-sm text-swiss-ink/80">
                    {s.description}
                  </p>
                ) : null}
                <p className="mt-4 text-xs font-medium text-swiss-stone">
                  {tStores("productCount", { count: s._count.products })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
