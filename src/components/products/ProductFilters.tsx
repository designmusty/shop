"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Filter bar for a store's product grid.
 *
 * Writes filter state into URL search params (`?isBio=true&search=...`) so
 * the page is shareable and the server component can read the same source
 * of truth on refresh.
 *
 * Debounces the search input by ~250ms to avoid a navigation per keystroke.
 *
 * Why not a server form: we want incremental updates without a full submit
 * and a clear UX of "type, see results update" — the URL-as-state pattern.
 */
const SEARCH_DEBOUNCE_MS = 250;

export function ProductFilters() {
  const t = useTranslations("product.filters");
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const initialSearch = params.get("search") ?? "";
  const initialBio = params.get("isBio") === "true";
  const initialHalal = params.get("isHalal") === "true";

  const [search, setSearch] = useState(initialSearch);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function pushParams(next: URLSearchParams) {
    startTransition(() => {
      router.replace(`?${next.toString()}`, { scroll: false });
    });
  }

  function setBool(key: "isBio" | "isHalal", value: boolean) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, "true");
    else next.delete(key);
    pushParams(next);
  }

  // Debounced search write-back to URL.
  useEffect(() => {
    if (search === initialSearch) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (search.trim().length > 0) next.set("search", search.trim());
      else next.delete("search");
      pushParams(next);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function clearAll() {
    setSearch("");
    pushParams(new URLSearchParams());
  }

  const hasAnyFilter =
    initialBio || initialHalal || initialSearch.length > 0 || search.length > 0;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-swiss-mist bg-white p-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-swiss-ink">{t("search")}</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("search")}
          className="rounded-md border border-swiss-mist px-3 py-2 text-sm focus:border-swiss-red focus:outline-none focus:ring-1 focus:ring-swiss-red"
        />
      </label>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={initialBio}
            onChange={(e) => setBool("isBio", e.target.checked)}
            className="h-4 w-4 rounded border-swiss-mist text-diet-bio focus:ring-diet-bio"
          />
          <span>{t("bio")}</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={initialHalal}
            onChange={(e) => setBool("isHalal", e.target.checked)}
            className="h-4 w-4 rounded border-swiss-mist text-diet-halal focus:ring-diet-halal"
          />
          <span>{t("halal")}</span>
        </label>

        {hasAnyFilter ? (
          <button
            type="button"
            onClick={clearAll}
            disabled={isPending}
            className="ml-auto text-xs font-medium text-swiss-red hover:underline disabled:opacity-50"
          >
            {t("clear")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
