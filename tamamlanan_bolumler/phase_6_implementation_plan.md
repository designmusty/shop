# Phase 6: Müşteri Kataloğu ve Arayüzü (Implementation Plan — Revize)

> **Revize tarihi:** 20 Mayıs 2026 (Phase 5.5 sonrası)
> **Sorumlu:** Senior Full-Stack / UI Architect
> **Tahmini Süre:** 2-3 hafta
> **Önkoşul:** Phase 5.5 tamamlandı ✅
> **Sonraki:** Phase 7 (Sepet & Checkout)

---

## 🎯 Hedef Tanımı

Bu aşamanın ana hedefi, Swiss Marketplace platformunun **"Müşteri Yüzünü"** (Customer-Facing Pages) inşa etmektir. Şu an platformda güçlü bir backend ve güvenli bir altyapı bulunmasına rağmen, siteye dışarıdan giren bir müşterinin mağazaları ve ürünleri görebileceği bir arayüz eksiktir. Phase 6 ile bu eksiklik giderilerek sistemin en temel kullanım senaryosu hayata geçirilecektir.

**Bu aşama sepet/satın alma içermez.** Sadece "vitrin" — müşteri bakar, gezer, ürün detayı görür. Sepet ve checkout Phase 7'nin işidir.

---

## 👥 Patron / İşletme Özeti

- **Kazanım:** Müşteriler aktif mağazaları listeleyebilecek, her mağazanın kataloğuna göz atabilecek, ürün detaylarını ve fiyatları şık bir arayüzde görebilecek.
- **Odak Noktası:** İsviçre standartlarına uygun, modern, mobil cihazlarda mükemmel çalışan (Mobile-First) ve yüksek performanslı (hızlı açılan) bir tasarım.
- **Süreç:** Şema mini-migration → public API → design system → sayfalar → kartlar → doğrulama.

---

## 🆕 Phase 5.5 Sonrası Eklenen / Değişen Kararlar

| Konu | Karar | Gerekçe |
|---|---|---|
| **Ürün görselleri** | `Product.imageUrl: String?` şema alanı eklenecek, seed placeholder URL'ler (Unsplash food kategorisi) | Görsel olmadan vitrin sığ kalır. Tam upload altyapısı (cloud storage, signed URL, moderation, EXIF strip, variants) **Phase 8** owner dashboard ile birlikte yapılacak. Şimdi sadece şema + display. |
| **Ana sayfa "Vitrin Mağazaları"** | Şimdilik özel kategori YOK — sistemde aktif olan tüm mağazalar (şu an 2 tane) listelenir | Feature feature olarak gerçek anlam kazanır 10+ mağaza olduğunda. Erken implementasyon ölü kod olur. Phase 10 sonrası reklam/öne çıkarma feature'ı olarak ele alınır. |
| **priceCents legacy alanı** | Public API'de **kesinlikle döndürülmeyecek**. Sadece `calculatedPriceCents` (final fiyat) ve `basePriceCents` (göstermek istersek karşılaştırma için) | Phase 5.5 güvenlik denetiminde tespit edildi — admin API'de hâlâ döndürülüyor ama public surface'e taşımak deprecation borcunu artırır. |
| **Same-origin koruması** | Public API endpoint'lerinde `assertSameOrigin` UYGULANMAYACAK | Bu endpoint'ler tasarım gereği cross-origin'e açık (partner integrations, mobile app gelecekte). CSRF risk değil — read-only GET. |
| **Public API rate limit** | Phase 6 sonu / Phase 7 başında eklenecek | Phase 6 lokal trafik testlerini engellemesin. Production deploy öncesi (Phase 12) Redis-tabanlı limiter ile. |
| **Auth-gerektirmeyen sayfalar** | `/`, `/magasins`, `/magasins/[id]`, `/magasins/[id]/produits/[id]` — hiçbiri auth gerektirmez | Müşteri vitrini halka açık. |
| **i18n** | Customer sayfalarında **next-intl tam entegre** kullanılacak (admin'in aksine) | Müşteri yüzü çok dilli olmak ZORUNDA — fr-CH default, de-CH, it-CH, en. Admin sadece FR-CH'de kalmaya devam (Phase 8'de revisit). |
| **Görsel optimizasyonu** | `next/image` kullanılacak, `next.config.mjs` `images.remotePatterns`'a placeholder kaynağı (örn. `images.unsplash.com`) eklenecek | Performans + CDN dostluğu. Phase 8'de kendi storage'ımızın domain'i eklenir. |

---

## 🏗️ Mimari ve Sayfa Yapısı

```
/                                          → Ana sayfa (hero + aktif mağaza kartları)
/magasins                                  → Mağaza listesi (hepsi)
/magasins/[storeId]                        → Mağaza detay + ürün grid + filtre
/magasins/[storeId]/produits/[productId]   → Ürün detay
```

**Server Components** (varsayılan) — SEO + ilk yükleme hızı.
**Client Components** sadece interaktivite gereken yerlerde (filtre formu, arama input).

URL paterni FR-CH (`/magasins`, `/produits`) — Phase 7+ için locale-prefixed URL kararı verilirse migration kolay olur (path → params).

---

## 📋 İş Paketleri

### Adım 1: Şema Mini-Migration — `Product.imageUrl`
**Dosyalar:**
- `prisma/schema.prisma` — `Product` modeline `imageUrl String?` (nullable, additive)
- `prisma/migrations/{timestamp}_add_product_image/` — yeni migration
- `prisma/seed.ts` — 40 mevcut ürüne placeholder URL atama

**Placeholder strateji:** Unsplash food kategorisi URL'leri (örn. `https://images.unsplash.com/photo-XXX?w=600`). Deterministic — her ürüne SKU'sundan türetilen sabit bir görsel.

**Doğrulama:**
- `npx prisma migrate dev --name add_product_image`
- `npx prisma db seed` (idempotent kalmalı)
- Görseller browser'da yükleniyor

---

### Adım 2: Public API Endpoints

#### `GET /api/public/stores`
- Aktif (`isActive: true`) mağazaları listele
- Response: `{ data: { stores: [{ id, name, description, logoUrl, city, currency, productCount }] } }`
- Pagination yok (mağaza sayısı düşük)
- Auth yok, CSRF yok, same-origin yok

#### `GET /api/public/stores/[storeId]/products`
- Mağazadaki aktif (`isActive: true`) ürünleri listele
- Query params: `isBio`, `isHalal`, `minPrice`, `maxPrice`, `search`, `cursor`, `limit`
- Pagination: cursor-based (admin API ile aynı pattern)
- Response field'ları:
  ```
  id, storeId, name, sku, ean,
  basePriceCents, calculatedPriceCents, discountPriceCents, wasDiscounted,
  stockMode, stockOnHand, lowStockThreshold,  // sadece "in stock" / "low" / "out" hesabı için
  isBio, isHalal,
  imageUrl,
  currency
  ```
- **DÖNMEYECEK:** `priceCents` (legacy), `marginBpsApplied`, `marginRateBps`, `marginSource`, `stockReserved`, internal audit alanları
- 404 eğer storeId yok veya store inaktif

#### `GET /api/public/stores/[storeId]/products/[productId]`
- Tek ürün detayı (aynı field listesi + `description`)
- Aktif ürün + aktif mağaza şartı; aksi 404

**Yeni dosyalar:**
- `src/app/api/public/stores/route.ts`
- `src/app/api/public/stores/[storeId]/products/route.ts`
- `src/app/api/public/stores/[storeId]/products/[productId]/route.ts`
- `src/app/api/public/_lib/respond.ts` (admin respond.ts'in light kopyası — no error class leak)

---

### Adım 3: Design Tokens + Layout Bileşenleri

#### Tailwind config genişletme
- Renk paleti: Swiss minimalizm — `swiss.red`, `swiss.white`, neutral grays, accent (yeşil → bio, mavi → halal, kırmızı → discount)
- Tipografi: Inter (Google Fonts via `next/font`) — `font-sans` default
- Spacing scale: Tailwind default'ları yeter

#### `src/styles/globals.css`
- CSS variables (Tailwind dark/light mode için hazır) — `--background`, `--foreground`, `--primary`
- shadcn/ui CSS reset için gerekli base

#### `src/components/layout/Navbar.tsx`
- Desktop: sticky top, sol logo + sağ link (`Magasins`, `Connexion`)
- Mobile: hamburger menü (shadcn `Sheet` component — yoksa şimdi ekle)
- Auth state aware (sessionProvider üzerinden): login değilse "Connexion", login ise email + dropdown

#### `src/components/layout/Footer.tsx`
- Basit: copyright, language switcher (fr/de/it/en cookie change)
- Phase 11'de zenginleşir (newsletter, about, contact)

#### `src/app/layout.tsx` güncellemesi
- Inter font import
- Navbar + Footer wrap
- Admin layout etkilenmez (kendi içinde override eder)

---

### Adım 4: Customer Sayfaları

#### `src/app/page.tsx` — Ana sayfa
- Hero section (statik text, "Swiss Marketplace" karşılama)
- Aktif mağaza kartları grid
- `getTranslations()` ile çok dilli

#### `src/app/magasins/page.tsx` — Mağaza listesi
- `GET /api/public/stores` veya direkt server-side Prisma çağrısı (RSC içinde — daha hızlı, dış API roundtrip yok)
- Mağaza kartları (logo, ad, şehir, ürün sayısı)
- Boş state: "Henüz mağaza yok"
- Skeleton fallback

#### `src/app/magasins/[storeId]/page.tsx` — Mağaza detay + ürün grid
- Server-side ilk N ürün fetch
- Client-side filtre: Bio/Halal checkbox, fiyat aralığı (slider), arama (debounced)
- Filtre değişince client `/api/public/...` çağrısı
- "Load more" butonu (cursor pagination)

#### `src/app/magasins/[storeId]/produits/[productId]/page.tsx` — Ürün detay
- Büyük görsel, ürün adı, açıklama
- Fiyat (eski/yeni karşılaştırma eğer discount varsa)
- Stok durumu badge ("Stokta", "Az kaldı", "Tükendi")
- Bio/Halal badge
- "Sepete ekle" butonu **disabled** + tooltip "Phase 7'de aktif" (UI placeholder, henüz işlevsel değil)
- Mağazaya geri dön linki

---

### Adım 5: `ProductCard` + Badge Sistemi

**Yeni dosya:** `src/components/products/ProductCard.tsx`

```
┌─────────────────────────┐
│   [next/image cover]    │
│  [Bio] [Halal] [-20%]   │  ← badge'ler görsel üzerinde absolute
│                         │
├─────────────────────────┤
│  Ürün Adı               │
│  CHF 12.50  ̶C̶H̶F̶ ̶1̶5̶.̶0̶0̶   │  ← discount varsa eski fiyat üstü çizili
│  ✓ Stokta               │  ← veya "⚠ Az kaldı" / "✗ Tükendi"
└─────────────────────────┘
```

**Badge bileşenleri:** shadcn `Badge` üzerine kurulu wrapper'lar:
- `BioBadge` — yeşil
- `HalalBadge` — mavi  
- `DiscountBadge` — kırmızı, `-XX%` hesaplı
- `StockBadge` — `stockMode` + `stockOnHand` + `lowStockThreshold` resolver'ı kullanır

**Skeleton variant:** `ProductCardSkeleton` (shadcn `Skeleton`).

---

## 🛠️ Teknik Bileşenler (UI & Tasarım)

**Tasarım Dili:**
- Renk paleti: İsviçre minimalizmi (beyaz, açık gri, kırmızı accent) — `tailwind.config.ts`'de `extend.colors.swiss`
- Tipografi: `Inter` (Google Fonts via `next/font/google`)
- Spacing: Tailwind default, mobile-first

**Shadcn/ui Kullanımı:**
Phase 5'te eklenen 10 bileşen (Card, Badge, Skeleton, Dialog, Sheet için Phase 6'da eklenecek mobil hamburger, vs.) yoğun kullanılacak.

**`next/image`:**
- `images.remotePatterns` → `images.unsplash.com` (placeholder dönemi için)
- Sizes attribute responsive — mobil: `100vw`, tablet: `50vw`, desktop: `25vw`

---

## 🧪 Doğrulama Planı

| Adım | Kriter |
|---|---|
| 1. Şema | `prisma migrate dev` temiz, `prisma db seed` idempotent |
| 2. TypeScript | `npm run typecheck` 0 hata |
| 3. Lint | `npm run lint` 0 hata |
| 4. Build | `npm run build` clean cache başarılı |
| 5. API smoke | `curl /api/public/stores` 200 + JSON, `curl /api/public/stores/{invalid}/products` 404 |
| 6. **priceCents leak kontrolü** | `curl /api/public/stores/{id}/products \| grep priceCents` boş dönmeli (yalnız `calculatedPriceCents` ve `basePriceCents` olmalı) |
| 7. Görsel test (desktop) | 1280px viewport: ana sayfa, mağaza listesi, mağaza detay, ürün detay — layout doğru, görseller yükleniyor |
| 8. Görsel test (mobile) | 375px viewport (iPhone SE): hamburger çalışıyor, kartlar tek sütun, dokunma alanları ≥44px |
| 9. **Lighthouse** | Mağaza detay sayfası: Performance ≥85, Accessibility ≥90, SEO ≥90, Best Practices ≥90 |
| 10. i18n smoke | Cookie `NEXT_LOCALE=de-CH` → Almanca metinler görünmeli (placeholder olsa bile) |
| 11. Veri doğruluğu | Müşteri sayfasında `calculatedPriceCents`/100 = admin panelinde gösterilen fiyat |

---

## ⛔ Bu Faz Kapsamı DIŞINDA

- **Sepet ve Checkout** → Phase 7
- **Görsel upload altyapısı** (cloud storage, signed URL, moderation, EXIF) → Phase 8
- **Owner ürün ekleme UI** → Phase 8
- **Public API rate limiting (Redis)** → Phase 12 (in-memory dev için yeter)
- **CDN konfigürasyonu** → Phase 12 deploy
- **Vitrin/öne çıkan mağaza feature** → Phase 10+ (10+ mağaza olunca)
- **Müşteri hesap sayfası** → Phase 7 (sepet ile birlikte gelir)
- **Arama (server-side, ranking)** → Phase 9 (PostGIS + arama beraber ele alınır)
- **Locale URL prefix** (`/fr/magasins` vs `/magasins`) → Phase 7 kararı

---

## ✅ Karara Bağlanan Maddeler (plan onay oturumunda)

| Konu | Karar |
|---|---|
| Placeholder kaynağı | **Unsplash CDN** — `images.unsplash.com`, deterministic (SKU hash → sabit URL). `next.config.mjs` `images.remotePatterns`'a eklenir. Phase 8'de upload aktif olunca temizlenir. |
| Ana sayfa hero copy | **Phase 6'da placeholder yazılır** (FR-CH default + 3 dil için minimal çeviri). Phase 11/12 marketing pass'inde patron + copywriter ile revize. |

---

## 🚦 Akış

```
1. Patron bu revize planı onaylar (GO)
   ↓
2. Adım 1 (şema) → Adım 2 (API) → Adım 3 (design) → Adım 4 (sayfalar) → Adım 5 (kartlar)
   ↓
3. Her adımda typecheck/lint kontrol; toplu build sonda
   ↓
4. Doğrulama planı 11 adım
   ↓
5. phase_6_raporu.md yazılır
   ↓
6. roadmap.md Phase 6 ✅ işaretlenir
   ↓
7. PROJECT_STATE.md güncellenir
   ↓
8. Phase 7 hazırlığı: phase_7_implementation_plan.md
```
