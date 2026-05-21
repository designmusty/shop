import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db/prisma";

/**
 * Home page — `/`.
 *
 * Server component. Renders a hero band and an active-store grid.
 *
 * Data: direct Prisma query (not via /api/public/stores). Same shape, but
 * cuts one network roundtrip and one JSON serialization in the SSR path.
 * The HTTP endpoint stays useful for client-side fetches (filter changes,
 * future mobile app).
 *
 * Featured-store feature deliberately omitted (decided in plan): listing
 * all active stores until we have enough merchants to warrant curation.
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [tHome, tStores] = await Promise.all([
    getTranslations("home"),
    getTranslations("stores"),
  ]);

  const stores = await prisma.store.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      city: true,
      _count: { select: { products: { where: { isActive: true } } } },
    },
  });

  return (
    <>
      <section className="bg-gradient-to-b from-swiss-mist/60 to-white">
        <div className="container py-16 md:py-24">
          <div className="max-w-2xl">
            <span className="inline-block rounded-full bg-swiss-red/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-swiss-red">
              CH
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-swiss-ink md:text-5xl">
              {tHome("heroTitle")}
            </h1>
            <p className="mt-4 text-base text-swiss-stone md:text-lg">
              {tHome("heroSubtitle")}
            </p>
            <Link
              href="/magasins"
              className="mt-6 inline-flex items-center rounded-md bg-swiss-red px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
            >
              {tHome("heroCta")}
            </Link>
          </div>
        </div>
      </section>

      <section className="container py-12">
        <h2 className="text-xl font-bold text-swiss-ink md:text-2xl">
          {tHome("storesHeading")}
        </h2>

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
                  <h3 className="text-base font-semibold text-swiss-ink">
                    {s.name}
                  </h3>
                  <p className="mt-1 text-sm text-swiss-stone">{s.city}</p>
                  {s.description ? (
                    <p className="mt-3 line-clamp-2 text-sm text-swiss-ink/80">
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
    </>
  );
}
