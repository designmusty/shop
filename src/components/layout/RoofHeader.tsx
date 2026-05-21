"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { Search, User } from "lucide-react";
import { CartButton } from "@/components/cart/CartButton";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AlloMarcheLogo } from "@/components/brand/AlloMarcheLogo";
import { RoofSilhouette } from "@/components/brand/RoofSilhouette";

/**
 * RoofHeader — the AlloMarché premium customer header (Phase 8.2).
 *
 * Replaces the legacy Navbar. Desktop shows two tiers: a thin utility strip
 * (language, store link, account) over the roof area (wordmark + search +
 * cart). Mobile collapses to two rows (~100px) — the utility strip is
 * hidden and language switching stays in the Footer, matching the legacy
 * mobile behaviour.
 *
 * Contracts carried over from the legacy Navbar:
 *   - useSession()      — account state
 *   - useTranslations() — all copy (no hardcoded strings)
 *   - <CartButton/>     — self-contained cart trigger + drawer
 *
 * The header is a plain rectangle carrying a single soft shadow
 * (shadow-roof). The architectural slope is the decorative RoofSilhouette
 * that overhangs below it — the clip-path is never applied to the header,
 * which would crop the cart badge and focus rings.
 */
export function RoofHeader() {
  const t = useTranslations("header");
  const tNav = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const { data: session } = useSession();

  const accountHref = session?.user ? "/commandes" : "/login";
  const accountText = session?.user?.email ?? tAuth("signIn");

  return (
    <header className="sticky top-0 z-40 bg-white shadow-roof">
      {/* Skip link — first focusable element */}
      <a
        href="#main-content"
        className="sr-only rounded-roof bg-roof-primary px-3 py-2 text-sm font-medium text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50"
      >
        {t("skipToContent")}
      </a>

      {/* Utility strip — desktop only */}
      <div className="hidden border-b border-roof-ink/10 bg-roof-cream md:block">
        <div className="container flex h-9 items-center justify-between gap-4">
          <LanguageSwitcher />
          <nav className="flex items-center gap-5 text-sm">
            <Link
              href="/magasins"
              className="font-medium text-roof-ink/80 transition-colors hover:text-roof-primary"
            >
              {tNav("stores")}
            </Link>
            <Link
              href={accountHref}
              className="flex items-center gap-1.5 font-medium text-roof-ink/80 transition-colors hover:text-roof-primary"
            >
              <User className="h-4 w-4" aria-hidden />
              <span className="max-w-[20ch] truncate">{accountText}</span>
            </Link>
          </nav>
        </div>
      </div>

      {/* Roof area — wordmark + search + cart */}
      <div className="container flex flex-col gap-2 py-1.5 md:flex-row md:items-center md:gap-6 md:py-3.5">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" aria-label={t("logoHome")} className="shrink-0">
            <AlloMarcheLogo size="md" />
          </Link>
          {/* Mobile-only account + cart (utility strip is hidden < md) */}
          <div className="flex items-center gap-1 md:hidden">
            <Link
              href={accountHref}
              aria-label={session?.user ? t("account") : tAuth("signIn")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-roof text-roof-ink transition-colors hover:bg-roof-cream"
            >
              <User className="h-5 w-5" aria-hidden />
            </Link>
            <CartButton />
          </div>
        </div>

        <form
          method="GET"
          action="/recherche"
          role="search"
          className="flex w-full items-center gap-2 md:max-w-xl md:flex-1"
        >
          <label htmlFor="roof-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <div className="relative w-full">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-roof-ink/45"
              aria-hidden
            />
            <input
              id="roof-search"
              name="q"
              type="search"
              placeholder={t("searchPlaceholder")}
              className="h-10 w-full rounded-roof border border-roof-ink/15 bg-roof-cream pl-9 pr-3 text-sm text-roof-ink placeholder:text-roof-ink/45 focus-visible:border-roof-beam focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-roof-beam/40"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center rounded-roof bg-roof-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-roof-primary/90"
          >
            {t("searchSubmit")}
          </button>
        </form>

        {/* Desktop-only cart (mobile cart sits in the logo row above) */}
        <div className="hidden md:ml-auto md:block">
          <CartButton />
        </div>
      </div>

      {/* Decorative eaves — overhangs below the header; never clips it */}
      <RoofSilhouette className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full" />
    </header>
  );
}
