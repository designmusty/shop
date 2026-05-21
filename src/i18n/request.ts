import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies, headers } from "next/headers";

export const locales = ["fr-CH", "de-CH", "it-CH", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr-CH";

function resolveLocale(
  cookieLocale: string | undefined,
  acceptLanguage: string,
): Locale {
  if (cookieLocale && (locales as readonly string[]).includes(cookieLocale)) {
    return cookieLocale as Locale;
  }
  const tags = acceptLanguage
    .split(",")
    .map((p) => p.trim().split(";")[0]!.trim());
  for (const tag of tags) {
    if ((locales as readonly string[]).includes(tag)) return tag as Locale;
    const base = tag.split("-")[0]!;
    const match = locales.find((l) => l === base || l.startsWith(base + "-"));
    if (match) return match;
  }
  return defaultLocale;
}

export default getRequestConfig(async () => {
  const cookieLocale = cookies().get("locale")?.value;
  const acceptLanguage = headers().get("accept-language") ?? "";
  const locale = resolveLocale(cookieLocale, acceptLanguage);

  return {
    locale,
    messages: (
      await import(`../../messages/${locale}.json`)
    ).default as AbstractIntlMessages,
  };
});
