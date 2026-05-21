import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";

interface SearchPageProps {
  searchParams: { [key: string]: string | string[] | undefined };
}

/**
 * /recherche — destination for the RoofHeader search form.
 *
 * Phase 8.2 ships an honest placeholder: there is no global multi-store
 * search backend yet (products are store-scoped). The page echoes the
 * submitted query and states that global search is on the way. When the
 * search backend lands (8.3+), only this page body changes — the header
 * form contract (`GET /recherche?q=`) stays fixed.
 *
 * Plain server component: no `src/server`, no API route, no DB access.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const t = await getTranslations("header");
  const raw = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const query = raw.slice(0, 80);

  return (
    <div className="container flex flex-col items-center py-16 text-center md:py-24">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-roof-cream">
        <Search className="h-6 w-6 text-roof-primary" aria-hidden />
      </span>
      <h1 className="mt-6 max-w-2xl break-words font-display text-2xl font-semibold text-roof-ink md:text-3xl">
        {query ? t("searchResultsFor", { query }) : t("searchLabel")}
      </h1>
      <p className="mt-3 max-w-md text-roof-ink/70">{t("searchComingSoon")}</p>
    </div>
  );
}
