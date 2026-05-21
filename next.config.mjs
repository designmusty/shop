import path from "node:path";
import { fileURLToPath } from "node:url";
import createNextIntlPlugin from "next-intl/plugin";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Standalone output: enables Docker / VPS deployment without bundling
  // the full node_modules. Required for our Vercel -> VPS portability goal.
  output: "standalone",

  // Pin the workspace root so Next stops guessing when multiple lockfiles
  // are present (e.g. a parent folder also has package.json). Without this
  // Next prints a "multiple lockfiles detected" warning and may pick the
  // wrong root, corrupting `outputFileTracing`.
  // Next 14.2 keeps this under `experimental`; it graduates to top-level
  // in Next 15. Move it out of `experimental` when we upgrade.
  experimental: {
    outputFileTracingRoot: __dirname,
  },

  // Whitelist external image hosts that next/image is allowed to optimize.
  // Phase 6 uses LoremFlickr as a temporary placeholder source for seeded
  // product images. Phase 8 will replace this with the owner-upload CDN
  // (our own storage); when that lands, REMOVE loremflickr.com from this
  // list to prevent leaking external traffic into production.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "loremflickr.com" },
    ],
  },

  /**
   * HTTP Security Headers — applied to every response.
   *
   * Deliberately omitted in this batch:
   *   Content-Security-Policy — requires nonce injection via middleware
   *   (Next.js App Router needs a custom setup). Tracked for Phase 12.
   *
   * References:
   *   https://nextjs.org/docs/app/api-reference/next-config-js/headers
   *   https://owasp.org/www-project-secure-headers/
   */
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Prevent this page from being embedded in an iframe (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },

          // Prevent browsers from MIME-sniffing a response away from the
          // declared Content-Type. Stops drive-by downloads in old browsers.
          { key: "X-Content-Type-Options", value: "nosniff" },

          // Send origin+path when navigating to same origin; send only origin
          // for cross-origin; send nothing for downgrade (HTTPS→HTTP).
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },

          // Disable browser features not used by this application.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },

          // Allow DNS prefetching for performance (safe — no privacy risk on
          // same-origin navigations; external links use rel=noreferrer anyway).
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
