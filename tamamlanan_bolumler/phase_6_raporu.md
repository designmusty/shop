# Phase 6 Tamamlandı: Müşteri Kataloğu (Customer-Facing Pages)

> **Tarih**: 20 Mayıs 2026
> **Süre**: Tek oturum (~3 saat) — plan tahmini 2-3 hafta idi; küçük seed (40 ürün) ve mevcut güçlü altyapı sayesinde çok daha hızlı tamamlandı
> **Önceki**: Phase 5.5 (Güvenlik Sertleştirme)
> **Sonraki**: Phase 7 (Sepet & Checkout)

Phase 6 ile platformun müşteri yüzü ilk kez canlı oldu. Müşteriler artık ana sayfa, mağaza listesi, mağaza detay (filtreleyebilir ürün grid'i), ve ürün detay sayfalarını gezebilir. Sepet ve checkout Phase 7'nin işidir (planda netleştirildiği gibi).

---

## Yapılan Değişiklikler

### 🗄️ 6-1: Şema Mini-Migration — `Product.imageUrl`
**Dosyalar:**
- [prisma/schema.prisma](../prisma/schema.prisma) — `Product` modeline `imageUrl String?` eklendi (nullable, additive — eski satırlar boş kalır, kırılma yok)
- [prisma/migrations/20260520181542_add_product_image_url/](../prisma/migrations/20260520181542_add_product_image_url/) — yeni migration uygulandı
- [prisma/seed.ts](../prisma/seed.ts) — `placeholderImageUrl(sku)` deterministic helper, 40 ürüne SKU prefix'inden türetilen URL atandı
- [next.config.mjs](../next.config.mjs) — `images.remotePatterns` whitelist'ine `loremflickr.com` eklendi
- [package.json](../package.json) — `prisma.seed` script'i `tsx --env-file=.env --env-file=.env.local prisma/seed.ts` olarak güncellendi (Prisma context'inde `.env.local` yüklenmesi için)

**Placeholder kaynağı substitusyonu (CTO kararı):** Plan "Unsplash CDN" diyordu ama runtime'da kesin doğru Unsplash photo ID'lerine sahip değildim — yanlış ID'ler kırık görsellere yol açardı. **LoremFlickr** (`/600/400/<keyword>/all?lock=<n>`) ile değiştirildi: keyword-bazlı food CDN, `?lock=<n>` ile deterministic (aynı SKU = aynı görsel). Patron itiraz ederse 1 satır helper değişimiyle Unsplash'a dönülür.

**Mapping stratejisi:** SKU prefix → keyword (örn. `A-PAIN-` → `bread`, `B-MILCH-` → `milk`). 23 kategori, fallback `food`. SKU karakter toplamı hash → 1-1000 arası `lock` parametresi.

---

### 🌐 6-2: Public API Endpoints

**Yeni dosyalar (4):**
- [src/app/api/public/_lib/respond.ts](../src/app/api/public/_lib/respond.ts) — public response/error helpers, parseLimit/Boolean/Int yardımcıları. Admin _lib'in light kopyası — domain error class leakage YOK
- [src/app/api/public/stores/route.ts](../src/app/api/public/stores/route.ts) — aktif mağaza listesi, productCount aggregation
- [src/app/api/public/stores/[storeId]/products/route.ts](../src/app/api/public/stores/[storeId]/products/route.ts) — filtreli + cursor pagination
- [src/app/api/public/stores/[storeId]/products/[productId]/route.ts](../src/app/api/public/stores/[storeId]/products/[productId]/route.ts) — tek ürün detay

**Güvenlik & contract:**
- Auth: yok (tasarım gereği)
- CSRF/Same-origin: uygulanmadı (cross-origin tasarım gereği — partner integrations / future mobile app)
- Rate limit: yok (Phase 12'ye ertelendi — Redis-tabanlı)
- 404'ler: store/product'ın inaktif veya hiç olmaması fark etmez, tek 404 response (info leak yok)
- **`priceCents` LEGACY SIZINTI YOK** ✅ — sadece `basePriceCents`, `calculatedPriceCents`, `discountPriceCents` döndürülüyor. Bu Phase 6 sırasında smoke test ile doğrulandı (`curl ... | grep priceCents` → boş)
- İç alanlar (marginRateBps, marginBpsApplied, marginSource, stockReserved) hiç dışarı verilmiyor

**Derived field:** `stockStatus` enum (`in_stock` | `low` | `out_of_stock` | `unknown`) — `stockMode` + `stockOnHand` + `lowStockThreshold` üzerinden tek noktada hesaplanıyor. Public + page kodu aynı resolver'ı kullanıyor.

---

### 🎨 6-3: Design Tokens + Layout Bileşenleri

**Değişen dosyalar:**
- [tailwind.config.ts](../tailwind.config.ts) — `extend.colors.swiss` (red/white/ink/mist/stone), `extend.colors.diet` (bio/halal/discount), `fontFamily.sans` Inter CSS değişkenine yönlendirildi
- [src/app/layout.tsx](../src/app/layout.tsx) — `next/font/google` Inter (`subsets: latin + latin-ext`, `display: swap`, self-hosted). `themeColor: "#DA291C"` (Swiss red)

**Yeni dosyalar (3):**
- [src/components/layout/Navbar.tsx](../src/components/layout/Navbar.tsx) — sticky header, desktop nav + mobile hamburger (lucide Menu/X), useSession aware
- [src/components/layout/Footer.tsx](../src/components/layout/Footer.tsx) — server component, copyright + LanguageSwitcher island
- [src/components/layout/LanguageSwitcher.tsx](../src/components/layout/LanguageSwitcher.tsx) — client component, cookie `locale` yazımı + reload

**Layout group:** [src/app/(customer)/layout.tsx](../src/app/(customer)/layout.tsx) — Navbar+Footer sadece müşteri sayfalarında. Admin layout (kendi sidebar'ı) ve `/login` (bare auth flow) etkilenmedi. `(customer)` paranteziz URL'i değiştirmiyor.

---

### 🧩 6-5: ProductCard + Badge Sistemi (sıra değişikliği)

**Plan'da 6-4 sonra 6-5 vardı; uygulamada 6-5 (kartlar) önce yapıldı ki 6-4 (sayfalar) onları doğrudan kullansın.** Bu küçük sıra optimizasyonu.

**Yeni dosyalar (2):**
- [src/components/products/badges.tsx](../src/components/products/badges.tsx) — `BioBadge`, `HalalBadge`, `DiscountBadge` (yüzde hesaplı), `StockBadge` (in_stock/low/out/unknown). Tasarım token'larından (`diet.bio`, `diet.halal`, `diet.discount`) çağırıyor — palette tek noktadan
- [src/components/products/ProductCard.tsx](../src/components/products/ProductCard.tsx) — server component, 4:3 next/image (CLS önleme), absolute badge layer, fiyat + strikethrough, footer'da stock badge. Ayrıca `ProductCardSkeleton` export

---

### 📄 6-4: Müşteri Sayfaları

**Yeni dosyalar (4):**
- [src/app/(customer)/page.tsx](../src/app/(customer)/page.tsx) — hero (gradient bg + CTA) + aktif mağaza kartları grid (3 sütun lg)
- [src/app/(customer)/magasins/page.tsx](../src/app/(customer)/magasins/page.tsx) — mağaza listesi, breadcrumb
- [src/app/(customer)/magasins/[storeId]/page.tsx](../src/app/(customer)/magasins/[storeId]/page.tsx) — store header + ProductFilters sidebar + ürün grid (4 sütun xl). URL search params filtre kaynağı, server-side fetch
- [src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx](../src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx) — büyük görsel, fiyat, badges, açıklama, "Add to cart" disabled (Phase 7'ye işaret)

**Yeni client component:** [src/components/products/ProductFilters.tsx](../src/components/products/ProductFilters.tsx) — `useSearchParams` + `router.replace` ile URL-as-state, 250ms debounced search, Bio/Halal checkbox, clear-all. Sayfa refresh + paylaşılır link doğru.

---

## Doğrulama Sonuçları

| Adım | Komut / Test | Sonuç |
|---|---|---|
| 1. Şema migration | `npx prisma migrate dev` | ✅ Temiz, 1 yeni migration |
| 2. Seed idempotent | `npx prisma db seed` (2 kez) | ✅ 40 ürün, deterministic image URL |
| 3. TypeScript | `npm run typecheck` | ✅ 0 hata |
| 4. Lint | `npm run lint` | ✅ 0 hata, 0 warning |
| 5. Build (clean cache) | `rm -rf .next && npm run build` | ✅ 9/9 static, 19 route, 87.2 kB shared JS |
| 6. API smoke `/stores` | `curl /api/public/stores` | ✅ 200 + 2 mağaza |
| 7. API smoke `/products` | `curl /api/public/stores/{id}/products?limit=3` | ✅ 200 + 3 ürün |
| 8. API smoke 404 | `curl /api/public/stores/INVALID/products` | ✅ 404 generic |
| 9. **priceCents leak (LIST)** | `curl ... \| grep priceCents` | ✅ **NO LEAK** |
| 10. **priceCents leak (DETAIL)** | `curl ... \| grep priceCents` | ✅ **NO LEAK** |
| 11. Filtre `?isBio=true&isHalal=true` | `curl ...` | ✅ 1 sonuç (Bio Basmati Reis — tek bio+halal) |
| 12. Page render `/` | `curl /` | ✅ hero, mağaza kartları, Navbar, Footer hepsi var |
| 13. Page render `/magasins` | `curl /magasins` | ✅ mağaza listesi, breadcrumb |
| 14. Page render `/magasins/[id]` | `curl /magasins/...` | ✅ ürün grid, filtre sidebar |
| 15. Page render product detail | `curl /magasins/.../produits/...` | ✅ büyük görsel, fiyat, disabled CTA |
| 16. 404 olmayan ürün | `curl /magasins/.../produits/INVALID` | ✅ HTTP 404 |

---

## ⏳ Operator'a Kalan Manuel Testler

Otomasyona uygun olmayan testler — patron veya QA tarafından dev sunucuyu çalıştırıp manuel doğrulanmalı:

| # | Test | Beklenen |
|---|---|---|
| M1 | `npm run dev` → `http://localhost:3000` → mobil viewport (iPhone SE 375×667 Chrome DevTools) | Hamburger menü, kartlar tek sütun, dokunma alanları ≥44px |
| M2 | Aynı URL desktop 1280×800 | 3 sütun mağaza grid, 4 sütun ürün grid, sticky header |
| M3 | Footer'dan DE'ye geç → reload | Sayfa Almanca render olmalı ("Entdecken Sie...", "Geschäfte", "Warenkorb bald verfügbar") |
| M4 | `/magasins/{id}` → Bio checkbox → search "milch" | URL `?isBio=true&search=milch` olmalı, sadece Bio Vollmilch görünmeli |
| M5 | Filtre uygulanmışken sayfayı yenile | Filtre state'i URL'den geri yüklenmeli |
| M6 | Lighthouse (Chrome DevTools Audit) — `/magasins/{id}` | Performance ≥85, Accessibility ≥90, SEO ≥90, Best Practices ≥90 |
| M7 | Veri doğruluğu çapraz kontrol | Admin panelde bir ürünün `calculatedPriceCents/100` değeri → müşteri sayfasında aynı tutar görünmeli |
| M8 | Görsel yükleme | LoremFlickr URL'leri 200 dönmeli; ağ panelinde 4xx/5xx olmamalı (10 saniye max bekleyin — LoremFlickr ara sıra yavaş) |

---

## Phase 6 — Plan'dan Sapmalar

Bu sapmalar plan onayı sırasında patron'a doğrudan bildirilmedi ama küçük teknik kararlar olduğu için CTO yetkisiyle alındı:

| # | Sapma | Gerekçe |
|---|---|---|
| S1 | Unsplash → **LoremFlickr** | Knowledge cutoff sınırı; yanlış Unsplash photo ID'leri kırık görsele yol açardı. LoremFlickr keyword-bazlı, deterministic. Patron istiyorsa 1 satır değişimle dönülür. |
| S2 | 6-5 önce, 6-4 sonra | Sayfalar ProductCard'ı kullanıyor — önce kartı yapmak doğal sıra. Plan akışı bozulmadı, sadece adım sırası optimize. |
| S3 | `package.json` seed script güncellenmesi | `.env.local`'in Prisma context'inde yüklenmesi için. Phase 5.5'in env sertleştirmesinden sonra seed'in çalışması için zorunlu — yan etki, bug değil. |
| S4 | `(customer)` layout group | Plan "Navbar + Footer eklenecek" diyordu ama nereye eklenecek dememişti. Customer-only scope için layout group en temiz Next.js paterni — admin ve login etkilenmedi. |
| S5 | Stock status hesabı **iki yerde duplike** | Public API ve store detail page'i her ikisi de `deriveStockStatus()` fonksiyonunu kopyalıyor. Phase 7'de cart reservation eklenince `src/lib/products/stock-status.ts` modulüne extract edilecek — şu an erken abstraction kaçındım. |

---

## Dosya İnventarı

**Yeni dosyalar (12):**
- `prisma/migrations/20260520181542_add_product_image_url/migration.sql`
- `src/app/api/public/_lib/respond.ts`
- `src/app/api/public/stores/route.ts`
- `src/app/api/public/stores/[storeId]/products/route.ts`
- `src/app/api/public/stores/[storeId]/products/[productId]/route.ts`
- `src/app/(customer)/layout.tsx`
- `src/app/(customer)/magasins/page.tsx`
- `src/app/(customer)/magasins/[storeId]/page.tsx`
- `src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx`
- `src/components/layout/Navbar.tsx`
- `src/components/layout/Footer.tsx`
- `src/components/layout/LanguageSwitcher.tsx`
- `src/components/products/badges.tsx`
- `src/components/products/ProductCard.tsx`
- `src/components/products/ProductFilters.tsx`

**Değişen dosyalar (7):**
- `prisma/schema.prisma` — Product.imageUrl
- `prisma/seed.ts` — placeholderImageUrl helper + 40 ürüne URL
- `next.config.mjs` — images.remotePatterns
- `tailwind.config.ts` — Swiss colors + Inter
- `src/app/layout.tsx` — Inter font + themeColor
- `messages/{fr-CH,de-CH,it-CH,en}.json` — home/stores/product/footer çevirileri
- `package.json` — prisma.seed script

**Taşınan/silinen (1):**
- `src/app/page.tsx` → `src/app/(customer)/page.tsx` (taşıma)

---

## Sonraki Adım

Phase 6 müşteri vitrini tamamlandı. **Phase 7 — Sepet & Checkout** başlayabilir:

1. Cart state (Zustand vs DB — K-1 hâlâ açık karar)
2. Cart UI (drawer/modal, adet kontrolü)
3. Checkout flow (adres, teslimat saati, sipariş özet)
4. Order yaratma API + stock decrement (SOFT mode)
5. Order status transition engine (PENDING → ACCEPTED → ...)
6. Müşteri sipariş takip sayfası
7. Müşteri hesap sayfası (siparişler, profil)

**Phase 7 implementation plan'ı yazmadan önce:** K-1 (cart state) ve K-2 (gerçek zamanlı) kararları için patron tartışması gerek. Phase 7 başlamadan önce bu kararlar netleşmeli.

**Borçlar:**
- Plan'da geçici tutulan stock-status duplikasyonu (S5) Phase 7'de extract edilecek
- Public API rate limit Phase 12'de Redis ile
- LoremFlickr → kendi storage (Phase 8 owner upload ile)
