"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

const LOCALES = [
  { code: "fr-CH", label: "FR" },
  { code: "de-CH", label: "DE" },
  { code: "it-CH", label: "IT" },
  { code: "en", label: "EN" },
] as const;

/**
 * Language switcher. Writes the chosen locale to the `locale` cookie
 * (matches src/i18n/request.ts) and triggers a full reload so server
 * components re-render in the new language.
 *
 * No URL prefix: per spec the platform uses cookie-based locale resolution.
 * If the spec ever changes to prefix routing, this component becomes a
 * <Link> set instead and the reload goes away.
 */
export function LanguageSwitcher() {
  const currentLocale = useLocale();
  const t = useTranslations("footer");
  const [isPending, startTransition] = useTransition();

  function switchTo(code: string) {
    if (code === currentLocale) return;
    // 1 year expiry; secure flag only in https (browser ignores secure on
    // http://localhost dev). path=/ so it applies site-wide.
    const oneYear = 60 * 60 * 24 * 365;
    document.cookie = `locale=${code}; path=/; max-age=${oneYear}; samesite=lax`;
    startTransition(() => {
      window.location.reload();
    });
  }

  return (
    <div className="flex items-center gap-2 text-sm" aria-label={t("language")}>
      <span className="text-swiss-stone">{t("language")}:</span>
      <div className="flex gap-1">
        {LOCALES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => switchTo(l.code)}
            disabled={isPending || l.code === currentLocale}
            className={[
              "rounded px-2 py-1 text-xs font-medium transition-colors",
              l.code === currentLocale
                ? "bg-swiss-red text-white"
                : "text-swiss-ink hover:bg-swiss-mist",
              isPending ? "opacity-50" : "",
            ].join(" ")}
            aria-current={l.code === currentLocale ? "true" : undefined}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
