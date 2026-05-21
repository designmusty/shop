import type { Metadata, Viewport } from "next";
import { Inter, Fraunces } from "next/font/google";
import "@/styles/globals.css";
import { Providers } from "@/app/providers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";

/**
 * Inter via next/font: self-hosted by Next at build time. No external font
 * request at runtime → no FOIT, no privacy leak to fonts.googleapis.com,
 * stable in CI. `variable` exposes a CSS custom property that Tailwind's
 * `font-sans` reads from (see tailwind.config.ts).
 */
const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

/**
 * Fraunces serif via next/font — self-hosted at build time alongside Inter.
 * Variable font, weight axis only (no explicit weight list, mirroring the
 * Inter declaration above). Drives the AlloMarché wordmark and display
 * headings through Tailwind's `font-display`.
 */
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AlloMarché",
  description: "Swiss multi-store digital marketplace and delivery platform",
  manifest: "/manifest.webmanifest",
  icons: {
    // Standard browser favicon
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    // iOS Safari "Add to Home Screen" icon
    apple: [{ url: "/icons/icon-maskable.svg" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#DA291C",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${inter.variable} ${fraunces.variable}`}>
      <body className="min-h-screen bg-white font-sans text-swiss-ink antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
