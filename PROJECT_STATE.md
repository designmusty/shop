# PROJECT STATE

> Living document. Updated after every verified batch.
> **Never** lists hypothetical features — only what is implemented and verified.

---

## Project Identity

- **Name**: Swiss Marketplace
- **Type**: Multi-store grocery marketplace + delivery platform (PWA)
- **Architecture**: Modular monolith
- **Status**: 🚧 Phase 1 — Foundation
- **Current Batch**: 1 of N (Project Skeleton)

---

## Confirmed Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Next.js 14.2.x (App Router) | Stable; major upgrade deferred to Phase 11.5 (see Frozen Dependencies) |
| Language | TypeScript 5.6, strict mode | Type safety mandatory for money/inventory |
| Database | PostgreSQL via Docker (dev) | No vendor lock-in; standard `DATABASE_URL` everywhere |
| ORM | Prisma 5.22.x | Pinned; v6/v7 upgrade in Phase 11.5 |
| Auth | Auth.js v4 (stable) + **JWT session strategy** | v5 still beta; PrismaAdapter retained for User/Account tables only — sessions live in the JWT cookie, not the DB |
| UI | shadcn/ui + Tailwind | Owned code, accessible, mobile-first |
| i18n | next-intl (non-routed) | No URL prefixes; browser auto-detect |
| PWA | Manifest first, SW deferred | Avoid premature SW caching commitment |
| Deploy artifact | `output: 'standalone'` + Dockerfile | Vercel → VPS portability from day one |

---

## Active Languages

- `fr-CH` (default fallback)
- `de-CH`
- `it-CH`
- `en`

---

## What Has Been Built and Verified

### Batch 1 — Project Skeleton ⏳ PENDING VERIFICATION
- `package.json` (pinned exact versions)
- `tsconfig.json` (strict + `noUncheckedIndexedAccess`)
- `next.config.ts` (`output: 'standalone'`, no vendor APIs)
- `.gitignore`, `.eslintrc.json`, `.prettierrc`, `.prettierignore`
- `postcss.config.mjs`, `tailwind.config.ts`
- `src/styles/globals.css` (Tailwind directives only)
- `src/app/layout.tsx` (minimal)
- `src/app/page.tsx` (placeholder)
- `src/lib/utils.ts` (`cn` helper)
- `README.md`

### Batch 1.5 — Configuration Stabilization ⏳ PENDING VERIFICATION
Surgical fixes, no new features, no dependency upgrades:
- `package.json`: lint script made explicit (`next lint --dir src`); `packageManager` field pinned to `npm@10.8.2`
- `next.config.ts`: added `outputFileTracingRoot` to pin workspace root and silence multi-lockfile ambiguity
- `.npmrc` added: `engine-strict`, `save-exact`, reduced install noise

### Batch 1.6 — ESLint Configuration Fix ⏳ PENDING VERIFICATION
Root cause: Batch 1 `.eslintrc.json` referenced `@typescript-eslint/no-unused-vars` without extending the preset that registers the plugin.
Fix: added `"next/typescript"` to `extends`. Zero new dependencies (plugin already installed transitively via `eslint-config-next@14.2.15`).

### Phase 3 — Core Domain Architecture ⏳ PENDING VERIFICATION
Backend-only. No UI. Includes minimum env + Docker bits from skipped Phase 2.
- `.env.example` — env contract (DATABASE_URL, DIRECT_URL, NEXTAUTH_*)
- `prisma/schema.prisma` — complete Phase 3 domain model
- `src/lib/db/prisma.ts` — Prisma client singleton
- `src/config/roles.ts` — role hierarchy + helpers
- `src/lib/auth/options.ts` — Auth.js v4 config (JWT session, credentials, role injection)
- `src/server/auth/guards.ts` — requireUser, requireRole, requireAnyRole
- `src/types/next-auth.d.ts` — Session.user type augmentation
- `src/app/api/auth/[...nextauth]/route.ts` — Auth.js handler
- `docker-compose.yml` — local Postgres 16
- `package.json` — added `@prisma/client@5.22.0`, `prisma@5.22.0`, `next-auth@4.24.14`, `@next-auth/prisma-adapter@1.0.7`, `bcryptjs@2.4.3`, `@types/bcryptjs@2.4.6`; added `prisma:*` and `postinstall` scripts

**Note**: `postinstall` runs `prisma generate` which only reads `prisma/schema.prisma` (no DB needed). Actual DB connection is required only for `prisma migrate dev`.

### Phase 4 Batch 1 — Marketplace Domain Schema ⏳ PENDING VERIFICATION
Additive schema-only changes. No service code, no API handlers, no UI.

Schema (`prisma/schema.prisma`, 334 → 591 lines):
- Role enum: + `SUPPORT_AGENT`
- New enums: `MarginSource`, `StockMode`, `ImportBatchStatus`, `ImportRowStatus`
- `Product`: + `basePriceCents` `calculatedPriceCents` `marginBpsApplied` `marginSource` (nullable for migration safety), + `stockMode` (default SOFT) `stockOnHand` `stockReserved` `lowStockThreshold`. `priceCents` and `stock` retained unchanged.
- New models: `CourierProfile` (admin-activated 1:1 with User), `ImportBatch` (per-store), `ImportRow` (per-batch, raw + normalized JSON), `MarginAuditLog` (append-only price history)
- Back-relations added to User (`courierProfile`, `uploadedImports`), Store (`importBatches`), Product (`marginAuditLogs`, `importRows`)
- New indexes: `Product.calculatedPriceCents`, `Product.marginSource`, `Product(storeId, stockOnHand)`, `CourierProfile.isActivated`, `ImportBatch(storeId, createdAt)`, `ImportBatch.status`, `ImportBatch.uploadedById`, `ImportRow(batchId, status)`, `ImportRow.productId`, `MarginAuditLog(productId, createdAt)`, `MarginAuditLog.createdAt`

Config:
- `src/config/roles.ts`: `SUPPORT_AGENT` added to `ROLE_RANK` (rank 5) and `ALL_ROLES`

**No file outside these two was touched.** No service code, no API, no migration applied yet — user runs `prisma migrate dev` next.

### Phase 4 Batch 2 — Pricing & Inventory Resolvers ⏳ PENDING VERIFICATION
Pure function modules. No Prisma runtime imports (only `import type`). No I/O. No new dependencies.

New files (5):
- `src/lib/money/currency.ts` — `Currency` typed union (CHF/EUR/USD), `CurrencyMetadata`, guards
- `src/lib/money/money.ts` — `Money` POJO type, integer-cent arithmetic, basis-points apply, cross-currency refusal
- `src/server/pricing/types.ts` — `MarginContext` (category slot reserved), `MarginResolution`, `PricingResult`, `PricingInput`
- `src/server/pricing/resolver.ts` — `resolveMargin()` (Product > Store > Platform), `computePrice()` (discount short-circuit + margin)
- `src/server/inventory/resolver.ts` — `resolveAvailability()` over `StockMode`, `isPurchasable()`, `InventoryInvariantError`

Properties:
- Pure: no Prisma client, no DB calls. All inputs structural.
- Currency-safe: bare numbers refused at compile time outside Money helpers.
- Future-safe: category-tier margin is a one-block addition; resolver structure already accepts it.
- All money values are integer minor units; `Math.floor` on margin matches Stripe convention.

**Untouched**: schema, package.json, all Phase 3 files, all Phase 4 Batch 1 files except this PROJECT_STATE.md.

### Phase 4 Batch 3a — Schema Additions (sub-batch) ⏳ PENDING VERIFICATION
Additive only. No service code yet (that's Batch 3b after this verifies).

Schema:
- `StockMode` enum: + `MANUAL` (UNTRACKED retained; both have distinct meanings)
- `Product`: + `sku String?`, `+ ean String?` (both nullable, no UNIQUE constraint)
- `Product` indexes: + `@@index([storeId, sku])`, `+ @@index([ean])`

Resolver:
- `src/server/inventory/resolver.ts` updated:
  - Doc comment now covers MANUAL semantics (read-path same as SOFT; write-path is service-layer concern, not handled here)
  - Switch made exhaustive with compile-time `never` check so future StockMode additions fail to typecheck unless handled

No new dependencies. No other files touched.

### Phase 4 Batch 3b — Service Layer Architecture ⏳ PENDING VERIFICATION
Service files for pricing engine and import pipeline architecture. No UI, no orchestrator, no parsers.

Pricing service (2 files):
- `src/server/pricing/audit.ts` — `writeMarginAuditLog()`. Accepts `PrismaClient | TransactionClient`. Append-only.
- `src/server/pricing/service.ts` — `recomputeProductPrice()` and `recomputeProductPriceWithin(tx, ...)`. Transactional. Uses Batch 2 `computePrice`. Writes Product + MarginAuditLog atomically. Defines `PricingServiceError` with codes.

Import pipeline architecture (4 files):
- `src/server/import/types.ts` — `RawRow`, `ColumnMap`, `CanonicalField`, `NormalizedRow`, `ValidationIssue`, `MatchResult`, `ProductMatcher`. Locale-keyed `translations` slot reserved for future multilingual imports.
- `src/server/import/normalizer.ts` — `normalizeRow()`, plus exported `parsePriceToCents`, `parseInteger`, `parseBoolean`, `parseEan`. Swiss number formats (apostrophe thousands), currency-symbol stripping, EAN length validation (8/12/13/14). Pure.
- `src/server/import/validator.ts` — `validateRow()`. Returns `ValidationIssue[]`; never throws. Required: name + basePriceCents. Surfaces DISCOUNT_GTE_BASE, INVALID_EAN_FORMAT, NEGATIVE_VALUE, STRING_TOO_LONG, etc.
- `src/server/import/matcher.ts` — `createDbProductMatcher(client, storeId)` factory returning `ProductMatcher`. SKU first, EAN second; surfaces SKU/EAN conflicts in result.

Architecture properties verified by grep:
- Only `service.ts` and `auth/options.ts` import `@/lib/db/prisma`. Pure modules remain free of Prisma runtime.
- Nothing outside `src/server/pricing/` writes `calculatedPriceCents` / `marginBpsApplied` / `marginSource`.

Deliberately deferred to a later batch:
- `pipeline.ts` orchestrator (normalize → validate → match → apply)
- Apply step (Product create/update from a validated, matched row)
- CSV/Excel file parsers (transport concern, separate from pipeline shape)
- Pricing batch operations (recompute all products in a store) — `recomputeProductPriceWithin` enables this; the loop is its own batch.

Decisions made unilaterally and documented:
- Audit row written for every recompute call, including no-ops and discount short-circuits. Reason: complete history beats selective logging at this scale.
- Matcher returns SKU > EAN priority; cross-store EAN matching disabled (matcher scopes by storeId). Conservative default.

### Phase 4 — Sandbox Seed (Option A extended) ⏳ PENDING VERIFICATION
Tooling and demo dataset. Adds one devDependency (`tsx`), registers Prisma seed hook, generates a realistic sandbox.

Files modified:
- `package.json`: + `"tsx": "4.22.1"` to devDependencies; + `"prisma": { "seed": "tsx prisma/seed.ts" }` block
- `prisma/seed.ts`: new — idempotent seed script

Seed contents (after `npx prisma db seed`):
- 1 × `PlatformConfig` (id="default", margin 1500 bps, delivery 500 cents)
- 2 × `User` (store owners, no password hash — cannot log in)
- 2 × `Store`: Épicerie du Lac (Lausanne, no margin override) and Bio Markt Zürich (Zürich, 1800 bps override)
- 40 × `Product` (20 per store) with CHF prices, mixed: bio/halal flags, with/without EAN, MANUAL/SOFT/UNTRACKED stock modes, 3 discounted, 2 with PRODUCT-level margin overrides
- 40 × pricing engine runs inline via `recomputeProductPriceWithin` — every product lands with `calculatedPriceCents`, `marginBpsApplied`, `marginSource` populated and one `MarginAuditLog` row appended

Margin source distribution: ~17 PLATFORM, ~18 STORE, 2 PRODUCT, 3 discount short-circuit. All four margin code paths exercised.

Idempotency: re-running the seed is safe. Upserts on email/ownerId/sku.

**Untouched**: schema, all `src/` files, all earlier batches.

### Phase 4 Batch 5a — Admin API Layer ⏳ PENDING VERIFICATION
Lightweight read-only and pricing endpoints + admin user creation script. Zero new dependencies.

New files (6):
- `src/app/api/admin/_lib/respond.ts` — `ok`, `notFound`, `badRequest`, `handle` wrapper; error→HTTP mapping for UnauthorizedError/ForbiddenError/PricingServiceError; hand-rolled validation helpers
- `src/app/api/admin/stores/route.ts` — GET, lists all stores with `_count` of products/orders
- `src/app/api/admin/products/route.ts` — GET, cursor-paginated, optional `storeId`/`activeOnly` filters
- `src/app/api/admin/products/[productId]/route.ts` — GET, single product + 10 most recent MarginAuditLog rows
- `src/app/api/admin/products/[productId]/pricing/route.ts` — GET (pure preview with query-param overrides), POST (recompute, writes Product + audit row)
- `scripts/create-admin.ts` — interactive script for creating a SUPER_ADMIN user. Refuses to run in NODE_ENV=production.

All 5 admin endpoints gated by `requireRole("SUPER_ADMIN")`. Verified by grep. No `STORE_OWNER` access on this surface — that's reserved for future `/api/owner/*` endpoints with different authority.

Response shape conventions:
- Success: `{ data: T }`
- Error: `{ error: { code, message, details? } }`
- Cursor pagination: `{ data: { products, nextCursor: string | null } }`

**Untouched**: schema, all `src/server/` services, all `src/lib/` modules, Auth.js config, all Phase 1-4 prior files.

### Phase 4 Batch 5b — Minimal Operational Admin UI ⏳ PENDING VERIFICATION
Browser-inspectable admin surface. Login + admin layout + stores/products/product detail + pricing preview. Plain Tailwind, no shadcn yet, no charts/realtime/analytics.

New files (9):
- `src/app/providers.tsx` — `<Providers>` client wrapper for `SessionProvider`
- `src/app/login/page.tsx` — login form via `next-auth/react` `signIn()`
- `src/app/admin/layout.tsx` — **the security boundary**: `getCurrentUser()` → role check → redirect. Sidebar with sign-out.
- `src/app/admin/page.tsx` — redirects `/admin` → `/admin/stores`
- `src/app/admin/_components/sign-out-button.tsx` — tiny client component using `signOut()`
- `src/app/admin/stores/page.tsx` — server component, direct Prisma read, stores table with product/order counts
- `src/app/admin/products/page.tsx` — server component, cursor pagination via `?cursor=`, optional `?storeId=` filter
- `src/app/admin/products/[productId]/page.tsx` — server component, product detail + 10 most recent audit log rows
- `src/app/admin/products/[productId]/_components/pricing-preview.tsx` — client component, calls Batch 5a GET preview & POST recompute endpoints

Modified files (1):
- `src/app/layout.tsx` — added `<Providers>` wrapper around `{children}` and import for it

Architectural notes:
- Server components read Prisma directly (faster than self-fetching the admin API; same process). Admin API stays available for external consumers.
- Auth check lives only in `src/app/admin/layout.tsx`. Any future page added under `src/app/admin/*` inherits the gate. Pages added outside `src/app/admin/*` need their own gate.
- Pricing preview/recompute uses fetch with same-origin cookies (no manual auth header).
- No new dependencies (`next-auth/react` and `next/navigation` already in scope).
- No middleware (DB-session strategy + Node-runtime gating = correct architecture for this setup).

Disclosure: contamination found in `src/app/login/`, `src/app/admin/`, and various `_components/` from prior sandbox activity. All deleted before writing the deliberate versions. Verified clean before delivery.

### Phase 1 Audit (2026-05-19) ✅ FIX-A + FIX-B applied
Comprehensive review by new engineer. Findings + repairs:

**FIX-A — Critical security hole**:
- `src/app/admin/layout.tsx` was missing despite Batch 5b notes describing it as "the security boundary". Admin pages (`/admin/stores`, `/admin/products`, `/admin/products/[id]`) were anonymously accessible and leaked store/product/pricing/audit data via direct Prisma calls in server components.
- Repaired: wrote `src/app/admin/layout.tsx` with `getCurrentUser()` + `SUPER_ADMIN` role check + redirect to `/login?callbackUrl=/admin`. Sidebar + user info + sign-out integrated. `dynamic = "force-dynamic"` declared.

**FIX-B — Configuration / docs sync**:
- `next.config.mjs`: removed `experimental.turbo.root` (Turbopack alpha, irrelevant to prod build); added `experimental.outputFileTracingRoot: __dirname` resolved via `fileURLToPath(import.meta.url)`. Fixes multi-lockfile workspace ambiguity claimed by Batch 1.5. Note: this key is under `experimental` in Next 14.2; it graduates to top-level in Next 15 — move it then.
- `PROJECT_STATE.md`: roadmap section and verification table rewritten to reflect reality (this commit).

**Build bug discovered during verification**:
- `src/app/login/page.tsx` called `useSearchParams()` outside any `<Suspense>` boundary → `next build` crashed with CSR-bailout error in Batch 5b. Repaired: extracted `LoginForm` and wrapped in `<Suspense>` inside the default export. Build now passes.

**FIX-F — Margin simplification + Swiss French locale (2026-05-20)**:
- Scope decision (per user): keep TVA / Category / receipt / design-system work for a later phase. Now: remove Store-level and Platform-level margin entirely, keep only Product margin, and translate admin UI to fr-CH.
- Schema (single clean baseline — old 3 migrations dropped, single new `init` migration applied to sandbox):
  - DROP `Store.marginOverrideBps`
  - DROP `PlatformConfig.defaultMarginBps`
  - DROP `Product.marginSource`, `Product @@index([marginSource])`
  - DROP `MarginAuditLog.marginSource`
  - DROP `MarginSource` enum
  - RENAME `Product.marginOverrideBps` → `Product.marginRateBps`; nullable → `Int @default(0)` (NOT NULL)
- Server (`src/server/pricing/*`): single-source margin model. `types.ts` collapsed (no MarginContext / no PlatformMarginCarrier). `resolver.computePrice` takes `marginRateBps` directly. `service.recomputeProductPriceWithin` reads `marginRateBps` from Product. `audit.writeMarginAuditLog` no longer writes `marginSource`.
- API:
  - `/api/admin/stores` removed `marginOverrideBps` from SELECT
  - `/api/admin/products` and `/api/admin/products/[id]` switched to `marginRateBps`; removed `marginSource`, `marginOverrideBps`
  - `/api/admin/products/[id]/pricing`: query params + body fields collapsed to product-only (`marginRateBps`); response no longer returns `marginSource`. Backwards-compat behavior of empty body = pure recompute preserved.
- UI translated to Swiss French:
  - `Magasins` (Stores), `Produits` (Products), `Se déconnecter` (Sign out)
  - Login page: `Connexion`, `Adresse e-mail`, `Mot de passe`, `Se connecter`
  - Stores table: `Nom / Localisation / Propriétaire / Devise / Produits / Commandes / Statut` (no more margin column)
  - Products table: `SKU / Nom / Magasin / Prix de base / Prix calculé / Marge / Stock / Indicateurs`
  - Product detail: `Tarification`, `Inventaire`, `Identifiants`, `Indicateurs`, `Historique des modifications de prix`. Removed: "Store margin override", "Product margin override" (replaced by single "Taux de marge"), "Margin source"
  - Pricing form: 5 inputs → 3 (Prix de base CHF, Prix soldé CHF, Taux de marge %). Button: `Enregistrer et recalculer`. Swiss comma decimal accepted.
- Seed updated: `PlatformConfig` no longer carries `defaultMarginBps`; stores no longer carry `marginOverrideBps`. Each seed product carries explicit `marginRateBps` (Store A defaults 1500 bps, Store B defaults 1800 bps, two products keep their own 1000 / 2200 bps overrides).
- Sandbox reset clean: 1 migration, 40 products priced.

**FIX-E — Pricing edit UX bug (found during smoke test)**:
- Reported: typing a new margin/price in the product detail and clicking "Recompute" produced no change. Confirmed: the form values were never sent to the server; "Recompute" was a no-op edit. POST `/api/admin/products/[id]/pricing` only used current DB values.
- Repaired (atomic, single transaction):
  - `src/app/api/admin/products/[productId]/pricing/route.ts`: POST body now accepts optional `basePriceCents`, `discountPriceCents`, `marginOverrideBps` (with `null` to clear an override), and `reason`. Uses `prisma.$transaction` to apply the patch and then call `recomputeProductPriceWithin` — both succeed or both roll back. Backwards-compatible: empty body still works as a pure recompute.
  - `src/app/admin/products/[productId]/_components/pricing-preview.tsx` rewritten: money inputs are CHF (e.g. `12.50`), margin inputs are percent (e.g. `15` or `12.5`). Conversion to integer cents/bps happens client-side at submit. Backend API contract is unchanged.
  - Button renamed "Recompute" → "Save & Recompute" to match the new semantics.
  - Store and platform margin fields are kept for preview-only (they live on different entities; editing them needs a separate batch/endpoint).
  - Swiss comma decimal (`12,50`) is accepted as well as dot.
  - Sanity: percent > 100 rejected client-side; non-numeric input rejected with inline error.

---

## What Has NOT Yet Been Built (revised — accurate)

> Phase 1 Foundation debts that must be closed BEFORE any new Phase 4 domain work begins.

1. **FIX-C.1 — Env contract**: `src/lib/env.ts` zod-validated `process.env` parse (DATABASE_URL, DIRECT_URL, NEXTAUTH_SECRET, NEXTAUTH_URL). Build must fail when required vars are absent.
2. **FIX-C.2 — shadcn/ui foundation**: `components.json`, Tailwind CSS variables in `globals.css`, smoke-test `button` component.
3. **FIX-C.3 — next-intl (non-routed)**: install package, `messages/{fr-CH,de-CH,it-CH,en}.json` stubs, `getRequestConfig` with cookie + `Accept-Language` resolution, `NextIntlClientProvider` inside `<Providers>`. URL prefix forbidden by spec.
4. **FIX-C.4 — PWA foundation**: `public/manifest.webmanifest` + icon placeholders + `metadata.manifest` wiring. Service Worker deferred (decision: "manifest first").

After FIX-C.* lands and is verified, Phase 4 may continue with:
- Orders / cart domain
- Checkout flow (single-store MVP per spec)
- Delivery workflow scaffolding
- CSV upload UI (matcher/normalizer/validator already exist server-side)

### Phase 5 — Security & FIX-C Closure ✅
- `src/lib/rate-limit.ts` — in-memory sliding-window limiter (single-instance only, Redis swap planned for Phase 12)
- `src/lib/auth/options.ts` — email-keyed login rate limit, 10 / 15 min (later superseded in Phase 5.5)
- `next.config.mjs` — `headers()` block: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(),microphone=(),geolocation=()`, `X-DNS-Prefetch-Control: on`. CSP deliberately deferred to Phase 12 (nonce injection needs middleware).
- `src/app/api/owner/me/route.ts` + `src/app/api/owner/_lib/respond.ts` — first STORE_OWNER endpoint (returns own store record, null = onboarding incomplete)
- shadcn/ui components: `input`, `label`, `card`, `badge`, `dialog`, `select`, `textarea`, `alert`, `separator`, `skeleton` + `lucide-react`
- PWA: `apple-touch-icon` + maskable icon definitions, `lang`/`dir`/`categories` added to manifest

### Phase 5.5 — Security Hardening (closing Phase 5 gaps) ✅
Surgical fixes after a security audit revealed Phase 5 had marked items "done" that were not actually delivered.

- `src/lib/env.ts` — `NEXTAUTH_SECRET` now `min(32)` with placeholder rejection; production-only check that `NEXTAUTH_URL` is `https://` and not `localhost`/`127.0.0.1`/`0.0.0.0`/`::1`. Misconfigured production deploys fail at module load.
- `.env.local` — placeholder `replace-me-...` replaced with a cryptographically random 32-byte dev secret. `.env.local` confirmed in `.gitignore`. `.env.example` keeps the placeholder (it is the committed contract).
- `src/lib/security/same-origin.ts` (new) — `assertSameOrigin(req)` helper. CSRF defense-in-depth on top of `SameSite=Lax` cookies. Applied to `/api/admin/products/[productId]/pricing` POST. Throws `ForbiddenError` → 403 via existing `handle` wrapper.
- `src/lib/security/client-ip.ts` (new) — `getClientIp(headers)` honoring `X-Forwarded-For` (leftmost) and `X-Real-IP`. Assumes deployment behind a trusted reverse proxy; documented in source.
- `src/lib/auth/options.ts` — TWO independent rate limiters: email-keyed (10/15min, reset on success) AND IP-keyed (60/15min, never reset). Rationale: a composite (email|ip) key is trivially defeated by rotating either axis. IP limit runs FIRST (cheaper) and stops password-spray before the DB lookup.
- `PROJECT_STATE.md` — corrected the "DB session" claim (always was JWT); added explicit Phase 5 entry (was missing); added Phase 5.5 entry (this one); added Frozen Dependencies policy below.
- `tamamlanan_bolumler/dependency_freeze_policy.md` (new) — team-wide policy document for the dependency freeze through Phase 11.

**Smoke tests added (Phase 5.5)**:
- `.env.local` with `NEXTAUTH_SECRET` shorter than 32 chars → `npm run dev` exits at module load
- `.env.local` with `NEXTAUTH_SECRET=replace-me-...` → `npm run dev` exits at module load
- 11 failed logins in 15 min for one email → 11th and later return null (existing) — and 61 failed logins from one IP across different emails → 61st returns null (new)
- POST to `/api/admin/products/[id]/pricing` with `Origin: https://evil.com` → 403 `cross_origin_blocked`

### Phase 6 — Customer-Facing Catalogue ✅
First public surface of the platform. Customers can now browse stores and products. NO cart/checkout (Phase 7).

**Schema (additive migration `20260520181542_add_product_image_url`)**:
- `Product.imageUrl: String?` (nullable, additive — existing rows stay null, no break)

**Seed**:
- `prisma/seed.ts` — `placeholderImageUrl(sku)` helper: SKU prefix → keyword mapping (23 categories) → LoremFlickr URL with deterministic `?lock` from SKU hash
- All 40 seeded products carry a stable image URL

**Public API (3 endpoints, no auth, no CSRF, cross-origin allowed by design)**:
- `GET /api/public/stores` — active stores + productCount aggregation
- `GET /api/public/stores/[storeId]/products` — filters (isBio/isHalal/minPrice/maxPrice/search) + cursor pagination (default 24, max 60)
- `GET /api/public/stores/[storeId]/products/[productId]` — single product detail
- **`priceCents` legacy field IS NEVER RETURNED** — verified via `grep` smoke test
- Internal fields (margin*, stockReserved, lowStockThreshold) never exposed
- Derived `stockStatus` enum: `in_stock` | `low` | `out_of_stock` | `unknown`
- Generic 404 (no info leak about deleted vs inactive vs wrong-store)
- `src/app/api/public/_lib/respond.ts` — light copy of admin respond.ts, no domain error class leakage

**Design system**:
- `tailwind.config.ts` — `colors.swiss` (red/white/ink/mist/stone), `colors.diet` (bio/halal/discount), Inter font via CSS variable
- `src/app/layout.tsx` — `next/font/google` Inter (self-hosted, subsets latin + latin-ext, display swap), themeColor `#DA291C`

**Layout group** `src/app/(customer)/`:
- `layout.tsx` — wraps customer pages with Navbar + Footer
- Admin (`/admin/*`) and `/login` NOT affected — separate layouts
- Old `src/app/page.tsx` moved to `src/app/(customer)/page.tsx`

**Components**:
- `src/components/layout/Navbar.tsx` — sticky desktop header, mobile hamburger (lucide), `useSession` aware
- `src/components/layout/Footer.tsx` — server component, copyright + LanguageSwitcher island
- `src/components/layout/LanguageSwitcher.tsx` — client, writes cookie `locale` + reload (matches `src/i18n/request.ts`)
- `src/components/products/badges.tsx` — `BioBadge`, `HalalBadge`, `DiscountBadge` (percent-calculating), `StockBadge` (4 states; unknown renders nothing)
- `src/components/products/ProductCard.tsx` — server component, 4:3 next/image (CLS-safe), absolute badge overlay, was/now price display. Includes `ProductCardSkeleton` export.
- `src/components/products/ProductFilters.tsx` — client, URL-as-state, 250ms debounced search, Bio/Halal checkboxes, clear-all

**Pages** (all server components, force-dynamic, direct Prisma):
- `/` — hero (gradient bg + CTA) + active store cards
- `/magasins` — store list + breadcrumb
- `/magasins/[storeId]` — store header + ProductFilters sidebar + product grid (read URL search params server-side)
- `/magasins/[storeId]/produits/[productId]` — large image, price w/ strikethrough, badges, description, disabled "Add to cart" pointing to Phase 7

**i18n**: all 4 locales updated with `home/stores/product.filters/footer` keys. FR-CH default, DE-CH, IT-CH, EN.

**Config**:
- `next.config.mjs` — `images.remotePatterns` whitelists `loremflickr.com` (Phase 8 removes this)
- `package.json` — `prisma.seed` script: `tsx --env-file=.env --env-file=.env.local prisma/seed.ts` (env chain for Prisma context post-Phase 5.5 secret hardening)

**Plan deviations** (CTO authority, documented in `phase_6_raporu.md` §"Plan'dan Sapmalar"):
- S1: Unsplash → LoremFlickr (knowledge-cutoff certainty on photo IDs)
- S2: 6-5 before 6-4 (cards feed pages)
- S3: package.json seed script update (env loading)
- S4: `(customer)` layout group (cleanest Next.js pattern for partial wrapping)
- S5: `deriveStockStatus()` duplicated in public API + store page — extracted in Phase 7 when cart reservations land

### 21 Mayıs 2026 — Patron Direktifi + Devir Noktası
Patron Checkers South Africa referansı + Roof-style premium header + her zaman görünür kategori vizyonunu önceliklendirdi. Phase 8 yeniden tanımlandı (Customer UX Redesign), eski Phase 8 (Owner Dashboard) → Phase 9'a kaydırıldı, sonraki tüm fazlar +1. Detay: `tamamlanan_bolumler/roadmap.md §10` + `tamamlanan_bolumler/phase_8_implementation_plan.md`. Proje bir sonraki uzman mühendise devredildi. **Devir notu**: `HANDOVER.md` (kök dizin) — bağlam, açık sorular, hands-off listesi, patron iletişim profili.

Bu oturumda **hiçbir kod, schema, migration, paket dokunulmadı**; sadece yol haritası + Phase 8 planı + handover belgeleri hazırlandı. Phase 8 başlangıç batch'i için patron A/B onayı bekleniyor.

---

### Phase 7 — Cart & Checkout ✅
First revenue-capable surface. Customer can browse → cart → checkout → place an order. NO payment (Phase 10 — COD/invoice model for now) and NO store-owner acceptance UI (Phase 8). Order stays in PENDING until Phase 8 ships.

**Schema (additive migration `20260520215340_add_order_status_log`)**:
- `OrderStatusLog` model (append-only audit trail, MarginAuditLog pattern)
  - `fromStatus: OrderStatus?` (null = initial PENDING birth)
  - `toStatus`, `actor` (format `customer:<id>` / `store_owner:<id>` / `courier:<id>` / `system:<reason>`), `reason?`
  - Indexes: `(orderId, createdAt)` + `(createdAt)` for admin views
- `Order.statusLogs OrderStatusLog[]` back-relation

**New dependency**: `zustand@5.0.2` (exact pin, freeze policy compliant)

**Stock-status extract (Phase 6 debt closed)**:
- `src/lib/products/stock-status.ts` — single source `deriveStockStatus()`
- Was 4 duplicates across public API list/detail + store page + product detail; now one module
- `badges.tsx` re-exports `StockStatus` type for back-compat

**Cart (client-only)**:
- `src/lib/cart/{types,store,store-mismatch}.ts` — Zustand + localStorage `swiss-marketplace.cart.v1`
- Single-store invariant: `addItem` throws `StoreMismatchError` on cross-store add; UI catches with confirm dialog
- `"use client"` directive prevents accidental server imports
- Components: `AddToCartButton` (with click-conflict isolation for Link-wrapped cards), `StoreMismatchDialog`, `CartButton` (Navbar badge), `CartDrawer` (Radix Dialog slide-in — md+ right, <md bottom sheet; no shadcn Sheet — minimal dep)
- Pages: `/panier` full-page cart for mobile

**Orders pipeline (server-side, atomic)**:
- `src/server/orders/types.ts` — DTOs + 6 domain errors (`OrderError` base; `CartEmptyError`, `MultiStoreCartError`, `ProductUnavailableError`, `InsufficientStockError`, `PriceMismatchError`, `InvalidPayloadError`)
- `src/server/orders/create.ts` — single Prisma transaction:
  1. Store active check
  2. Bulk product fetch
  3. Per-item validation (existence + price match + stock via shared derive helper)
  4. Server-side total (no client trust)
  5. **Conditional stock decrement** (`WHERE stockOnHand >= quantity` for race safety — affected count !== 1 → InsufficientStock)
  6. `deliveryAddress` JSON snapshot (frozen — not FK to mutable User.address)
  7. Order + OrderItem rows + initial `OrderStatusLog` (`fromStatus: null, toStatus: PENDING`)
- `src/server/orders/transitions.ts` — pure state machine
  - `canTransition`, `nextStates`, `applyTransition` (concurrency-safe conditional update)
  - Legal transitions: PENDING→ACCEPTED→PREPARING→OUT_FOR_DELIVERY→DELIVERED + CANCELLED from PENDING/ACCEPTED/PREPARING
  - **Used in Phase 7 only for the initial log; Phase 8 (owner) + Phase 9 (courier) wire it in**

**Orders API (3 endpoints)**:
- `src/app/api/orders/_lib/respond.ts` — order-specific response helpers; OrderError → JSON with `details` (productId, available/requested, server/claimed prices)
- `POST /api/orders` — `assertSameOrigin` + `requireUser` + `createOrder()`. 401 anonymous, 403 cross-origin, 400 domain errors
- `GET /api/orders` — current user's orders with cursor pagination
- `GET /api/orders/[orderId]` — single order detail (ownership check; mismatch → 404, no existence leak)

**Customer pages (4 new)**:
- `/checkout` — server wrapper (auth gate + User.address/PlatformConfig prefetch) + `CheckoutForm` client (Zustand cart + form + POST + localized error code mapping)
- `/commandes` (with layout-level auth gate) — order list with status pills
- `/commandes/[orderId]` — detail + manual "Refresh" link (real-time deferred to Phase 9)
- `/commandes/[orderId]/confirmation` — success landing after checkout

**Navbar update**: `CartButton` (badge with item count) in desktop nav AND mobile (next to hamburger). Hydration-safe (mounted gate prevents SSR/CSR mismatch).

**i18n (4 locales × 3 namespaces, 55+ keys total)**:
- `cart.*` — close, fromStore, increment/decrement, itemCount (ICU plural), storeMismatch*, viewFullCart, subtotal
- `checkout.*` — title, recipient/address/note fields + 8 error code translations
- `order.*` — myOrders, noOrders, orderNumber, placedAt, items, deliveryFee, total, refresh, confirmation*, viewOrder, trackOrder, deliveryAddress + 6 status labels

**Plan deviations** (CTO authority, documented in `phase_7_raporu.md` §"Plan'dan Sapmalar"):
- S1: Step 6 ↔ 7 order (pure transition engine before order API that consumes it)
- S2: Step 9 (i18n) rolling instead of last — next-intl rejects missing keys at runtime
- S3: Radix Dialog primitives for `CartDrawer` instead of adding shadcn Sheet (one less file, same a11y)
- S4: Plan said 2 stock-status duplicates; reality was 4 (all extracted)
- S5: Initial PENDING log via direct insert in `create.ts`, not `applyTransition()` (birth event ≠ status transition)
- S6: Customer "Refresh" is plain `<a>` self-link, not form (over-engineering avoided; SSE/Pusher in Phase 9)

**Verification**:
- Automated: typecheck ✅ | lint ✅ | clean-cache build (12/12 pages, 26 routes) ✅ | 5 smoke tests (401/403/307 auth-gate checks) ✅
- Manual (operator, 12 tests in `phase_7_raporu.md`): atomic stock test, price mismatch, mismatch dialog, mobile drawer, DB verification, i18n switching, etc.

---

## Frozen Dependencies Policy (in effect through Phase 11)

| Package | Pinned | Reason | Unblocks at |
|---|---|---|---|
| `next` | 14.2.x | Avoid React 19 + async `params` churn during customer-facing build-out | Phase 11.5 |
| `next-auth` | 4.24.x | v5 requires App Router migration, paired with Next 15 upgrade | Phase 11.5 |
| `@prisma/client`, `prisma` | 5.22.x | v6/v7 introduce schema-engine changes; defer until framework upgrade | Phase 11.5 |
| `react`, `react-dom` | 18.3.x | Pinned by Next 14 | Phase 11.5 |
| `next-intl` | 3.x | v4 config format diverges; coordinate with Next 15 upgrade | Phase 11.5 |

**Allowed without approval:** patch-level bumps (14.2.15 → 14.2.x), security CVE patches.
**Forbidden:** `npm update`, `npm install <pkg>@latest`, automated Renovate/Dependabot major PRs.
**Open at:** Phase 11.5 — Framework Modernization (planned: Kasım 2026), as a dedicated batch.

See [tamamlanan_bolumler/dependency_freeze_policy.md](tamamlanan_bolumler/dependency_freeze_policy.md) for the full policy.

---

## Scale Assumptions (Frozen — 20 Mayıs 2026)

Patron-confirmed reality check, applied across every batch:

- **Launch:** likely **1 store** (owner = patron themselves).
- **Target:** multi-store architecture supported; **store count is unknown / unforecast**.
- **Demo data:** the current 2 stores + 40 products + 2 owner accounts (`*@swiss-marketplace.local`) exist **solely for development**. They are wiped before production deploy (see Phase 12-B cleanup checklist in [roadmap.md](tamamlanan_bolumler/roadmap.md)).

**Policy: YAGNI applied to scale optimizations.** Do not pre-build for "500 stores" or "100K products" — those numbers are upper-bound examples, not goals. Premature optimization (Redis cache, full-text search, public API rate limit, store-list pagination) is **deferred until real monitoring data shows a bottleneck**. Phase 12 introduces observability (Sentry, Vercel Analytics); Phase 12-E scales features based on measured metrics, not speculation.

**Optimizations done now anyway** (justified by code-correctness, not speculation):
- Auth rate limit (security surface, not scale)
- Cursor pagination on product lists (one store can carry 200+ products)
- Multi-store schema (the only one-way decision — adding multi-tenancy later is expensive)

**Open UX question** (decide post-Phase 7): when a single store is live, should `/` auto-redirect to that store's catalog, or keep the "discover stores" hero with a single card? Documented but not decided.

---

## NOT yet in scope (explicitly deferred to later phases)

- Marketplace customer-facing pages (browse / search / cart UI)
- Payment integrations (Stripe, Twint)
- Driver live tracking
- QR delivery workflow
- POS integrations
- Analytics dashboards
- Service Worker caching strategy
- Email / push notifications
- Background jobs / queues

---

## Open Risks (tracked)

- Auth.js v4 long-term: v5 will eventually be required. Mitigation: auth code isolated in `src/lib/auth/` + `src/server/auth/` for clean swap.
- Prisma 5.22 → 7.x: major upgrade available. Deferred — pinned versions strategy, upgrade as its own batch.
- shadcn/ui CSS variables not yet in `globals.css` — added by `shadcn init` in FIX-C.2.
- `next-intl` `getRequestConfig` in non-routed mode requires careful cookie handling — to be reviewed in FIX-C.3.
- `src/lib/auth/options.ts` uses JWT strategy + PrismaAdapter. Adapter is mostly inert under JWT; keeping it preserves the upgrade path to database sessions without code churn.

---

## Verification Status (2026-05-19, PowerShell on Windows)

| Phase / Batch | typecheck | lint | build | prisma generate | prisma validate | migrate status |
|---|---|---|---|---|---|---|
| Batch 1 (skeleton) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Batch 1.5 (config) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Batch 1.6 (eslint) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 3 (core domain) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ up to date |
| Phase 4 B1 (schema) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ up to date |
| Phase 4 B2 (pricing/inventory) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 4 B3a (schema ext) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ up to date |
| Phase 4 B3b (service layer) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 4 Seed | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 4 B5a (admin API) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 4 B5b (admin UI) | ✅ | ✅ | ✅ (after Suspense fix) | n/a | n/a | n/a |
| FIX-A (admin layout gate) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| FIX-B (config sync) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| FIX-E (pricing edit UX) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| FIX-F (margin simplify + FR-CH) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 1 migration |
| Phase 5 (security + FIX-C) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 5.5 (security hardening) | ✅ | ✅ | ✅ | n/a | n/a | n/a |
| Phase 6 (customer catalogue) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 2 migrations |
| Phase 7 (cart + checkout) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 3 migrations |

**Smoke tests pending (localhost, manual by operator)**:
- Anonymous visit to `/admin/stores` → should redirect to `/login?callbackUrl=/admin`
- Sign in as SUPER_ADMIN → `/admin/stores` should render the stores table
- Sign in as a non-SUPER_ADMIN role → `/admin` should redirect to `/login`

**Phase 6 manual tests** (operator runs `npm run dev` and verifies):
- `/` renders hero + 2 store cards (FR-CH default)
- Mobile viewport (375px): hamburger menu works, single-column grid, tap targets ≥44px
- Footer language switcher → DE-CH → page reloads in German
- `/magasins/[id]?isBio=true&search=milch` → only Bio Vollmilch shows; refresh preserves filter
- Lighthouse on `/magasins/[id]` (Chrome DevTools): Performance ≥85, Accessibility ≥90, SEO ≥90
- Admin product price (`calculatedPriceCents/100`) matches customer-page displayed price
- LoremFlickr images load (2xx in Network tab) within ~10s

**Phase 7 manual tests** (operator runs `npm run dev`, signs in as a user, then verifies):
- Add product to cart → Navbar `CartButton` badge shows "1"
- Add product from store A, then try from store B → `StoreMismatchDialog` opens; confirm clears + retries
- Refresh page with items in cart → cart hydrates from localStorage, badge persists
- Mobile viewport (375px) → CartButton → bottom-sheet drawer (max 85vh)
- Submit checkout → lands on `/commandes/[id]/confirmation`, cart empty
- DB verify: Order row + OrderItem snapshots + OrderStatusLog (fromStatus null, toStatus PENDING, actor `customer:<id>`) + Product.stockOnHand decremented by quantity
- **Atomic stock test:** two browser tabs, race POST same last-unit → one 201, other 400 `insufficient_stock` with details
- **Price mismatch:** add at 5 CHF, admin raises to 6 CHF, POST → 400 `price_mismatch` with serverPriceCents/claimedPriceCents
- `/commandes` lists own orders only; `/commandes/<other-user-order-id>` URL → 404
- `/commandes/[id]` "Refresh" link reloads page with current status
- Cookie `locale=de-CH` → `/checkout` renders German labels and German error messages
