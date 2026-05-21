"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { CartButton } from "@/components/cart/CartButton";

/**
 * Customer-facing primary navigation.
 *
 * Layout:
 *   - Desktop (md+): sticky top, brand left, links + auth right
 *   - Mobile (<md): hamburger toggles a full-width sheet
 *
 * Auth state:
 *   - Read via NextAuth's useSession hook (the SessionProvider lives in
 *     src/app/providers.tsx, mounted at the root layout).
 *   - Anonymous → "Connexion" link to /login
 *   - Logged in → email label (links to a future account page; for Phase 6
 *     it points to /account which doesn't exist yet — clickable but 404,
 *     which is acceptable for the vitrine MVP. Phase 7 adds /account.)
 *
 * Why client component: needs hamburger state + useSession (client hook).
 */
export function Navbar() {
  const t = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const { data: session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: "/", label: t("home") },
    { href: "/magasins", label: t("stores") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-swiss-mist bg-white/95 backdrop-blur">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-swiss-ink"
        >
          <span className="inline-block h-6 w-6 rounded-sm bg-swiss-red" aria-hidden />
          Swiss Marketplace
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-6 md:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-swiss-ink hover:text-swiss-red"
            >
              {l.label}
            </Link>
          ))}
          <CartButton />
          {session?.user ? (
            <span className="text-sm text-swiss-stone">
              {session.user.email}
            </span>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-swiss-red px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
            >
              {tAuth("signIn")}
            </Link>
          )}
        </nav>

        {/* Mobile: cart + hamburger */}
        <div className="flex items-center gap-1 md:hidden">
          <CartButton />
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-swiss-ink hover:bg-swiss-mist"
            aria-label={mobileOpen ? t("closeMenu") : t("openMenu")}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden />
            ) : (
              <Menu className="h-5 w-5" aria-hidden />
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {mobileOpen ? (
        <div className="border-t border-swiss-mist bg-white md:hidden">
          <nav className="container flex flex-col gap-1 py-3">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-swiss-ink hover:bg-swiss-mist"
              >
                {l.label}
              </Link>
            ))}
            {session?.user ? (
              <div className="border-t border-swiss-mist px-3 py-2 text-sm text-swiss-stone">
                {session.user.email}
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="mt-1 rounded-md bg-swiss-red px-3 py-2 text-center text-sm font-medium text-white hover:bg-red-700"
              >
                {tAuth("signIn")}
              </Link>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
