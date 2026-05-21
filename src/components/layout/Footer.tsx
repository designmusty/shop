import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";

/**
 * Customer-facing footer.
 *
 * Server component for the copyright text (no interactivity needed).
 * The language switcher inside is a client component island.
 *
 * Phase 11+ enriches this with: newsletter signup, about/contact links,
 * legal pages (mentions légales, CGV — required for Swiss e-commerce).
 */
export async function Footer() {
  const t = await getTranslations("footer");
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-swiss-mist bg-swiss-mist/40">
      <div className="container flex flex-col items-start justify-between gap-4 py-6 text-sm text-swiss-stone md:flex-row md:items-center">
        <p>{t("copyright", { year })}</p>
        <LanguageSwitcher />
      </div>
    </footer>
  );
}
