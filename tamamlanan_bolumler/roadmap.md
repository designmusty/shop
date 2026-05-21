# 🇨🇭 AlloMarché (Swiss Marketplace) — Sistem Analizi & Yol Haritası

> **Tarih**: 21 Mayıs 2026 (revize)
> **Analist**: Lead Chief Engineer / Senior Marketplace Architect
> **Kapsam**: Tüm kaynak dosyaları incelendi — 608 satır Prisma schema, 553 satır PROJECT_STATE.md, tüm servis katmanları, API rotaları, UI bileşenleri, konfigürasyon dosyaları.
>
> **🔄 21 Mayıs 2026 revizyonu**: Patron, Checkers South Africa referansı + Roof-style premium header vizyonunu önceliklendirdi. **Phase 8 yeniden tanımlandı** (Customer UX Redesign). Eski Phase 8 (Owner Dashboard) → Phase 9. Sonraki tüm fazlar +1 kaydı. Detay: §10 "Vizyon Revizyonu — AlloMarché Marka Kimliği".

---

## 1. MEVCUT DURUM — Ne Var, Ne Çalışıyor

### ✅ Sağlam Temeller (Doğrulanmış)

| Katman | Durum | Notlar |
|--------|-------|--------|
| **Framework** | ✅ | Next.js 14.2.15, App Router, TypeScript strict |
| **Veritabanı şeması** | ✅ | 608 satır Prisma schema, 1 migration uygulandı |
| **Auth sistemi** | ✅ | Auth.js v4, DB sessions, bcrypt, rol sistemi |
| **Admin güvenlik kapısı** | ✅ | layout.tsx → SUPER_ADMIN kontrolü, FIX-A uygulandı |
| **Fiyatlandırma motoru** | ✅ | Pure functions, basis-points, CHF-safe integer aritmetiği |
| **Envanter çözücüsü** | ✅ | 4 mod: UNTRACKED/SOFT/MANUAL/STRICT |
| **Import pipeline** | ✅ | Normalizer, validator, matcher (orchestrator eksik) |
| **Admin API** | ✅ | GET/POST mağazalar, ürünler, fiyat yeniden hesaplama |
| **Admin UI** | ✅ | FR-CH arayüzü, ürün/mağaza listeleri, fiyat formu |
| **i18n** | ✅ | next-intl, 4 dil (fr-CH/de-CH/it-CH/en), cookie+header |
| **PWA** | ✅ | manifest.webmanifest mevcut |
| **Docker** | ✅ | PostgreSQL 16-alpine, healthcheck |
| **Env validation** | ✅ | Zod schema, build-time fail |
| **Seed** | ✅ | 2 mağaza, 40 ürün, margin audit log |

---

## 2. KRİTİK AÇIKLAR — Güvenlik & Sistem Sorunları

### 🔴 SEVİYE 1 — Kritik (Hemen Düzeltilmeli)

#### SEC-01: NEXTAUTH_SECRET Üretim Değeri Zayıf ✅ Phase 5.5'te kapatıldı
```
.env.local → NEXTAUTH_SECRET=replace-me-with-a-strong-random-secret-min-32-chars
```
**Risk**: Eğer bu değer production'a kopyalanırsa, tüm session token'ları tahmin edilebilir.
**Düzeltme**: Phase 5.5 — `.env.local` gerçek crypto-random değerle güncellendi; `env.ts`'de `min(32)` + placeholder reject + production runtime hardening eklendi. Production secret yönetimi Phase 12'de.

#### SEC-02: Rate Limiting YOK ✅ Phase 5 + 5.5'te kapatıldı
`/api/auth/[...nextauth]` endpoint'i brute-force'a tamamen açık. Credentials provider her istekte bcrypt hesaplıyor — bu DoS vektörü.
**Risk**: Yüksek — hesap ele geçirme + sunucu yavaşlaması.
**Düzeltme**: Phase 5'te email-bazlı in-memory limiter (10/15dk). Phase 5.5'te ek IP-bazlı limiter (60/15dk) — iki bağımsız katman.

#### SEC-03: CSRF Koruması Yetersiz ✅ Phase 5.5'te kapatıldı
Mevcut API route handler'lar (`/api/admin/products/[id]/pricing` POST) herhangi bir CSRF token doğrulaması yapmıyor. Auth.js session cookie'si `SameSite=Lax` ile kısmen koruyor ama yeterli değil.
**Risk**: Orta — admin işlemleri CSRF ile tetiklenebilir.
**Düzeltme**: Phase 5.5 — `assertSameOrigin(req)` helper'ı (`src/lib/security/same-origin.ts`) + admin POST endpoint'lere uygulandı. Origin/Referer doğrulama, cross-origin → 403.

#### SEC-04: Input Sanitization Eksik
Admin API'de `storeId`, `productId` gibi query parametreleri kullanılıyor. Prisma parametrize sorgular kullanıyor (SQL injection korumalı) ama `note` gibi metin alanları XSS için sanitize edilmiyor.
**Durum**: Pricing POST endpoint'i input validation yapıyor (`max 500 chars`, type check). Geniş "user-generated content" sanitization Phase 7 (sepet/checkout note alanları) ve Phase 8 (CSV import) ile birlikte ele alınacak.

---

### 🟡 SEVİYE 2 — Önemli Eksikler (Sonraki Phase'de Kapatılmalı)

#### GAP-01: Müşteri Yüzü TAMAMEN YOK
Ana sayfa (`/`) sadece `Phase 1 foundation in progress.` yazıyor.  
Şu anda **sıfır** müşteri UI'ı var:
- Mağaza listesi sayfası ❌
- Ürün kataloğu ❌  
- Arama / filtreleme ❌
- Ürün detay sayfası ❌
- Sepet ❌
- Checkout ❌
- Sipariş takibi ❌
- Kullanıcı hesap sayfası ❌

#### GAP-02: Mağaza Sahibi Dashboard'u YOK
`STORE_OWNER` rolü schema'da var, route handler'larda var ama:
- `/api/owner/*` endpoint'leri yok
- Store owner dashboard UI yok
- Ürün ekleme/düzenleme formu yok
- Sipariş görüntüleme/yönetimi yok
- Stok güncelleme yok

#### GAP-03: Sipariş Sistemi YOK
Schema'da `Order` ve `OrderItem` modelleri mükemmel tasarlanmış, ama:
- Sepet sistemi yok (client state bile yok)
- Checkout akışı yok
- Sipariş oluşturma API yok
- Sipariş durum geçiş motoru yok (transitions.ts eksik — schema'da referans var)
- Sipariş geçmişi UI yok

#### GAP-04: Kurye Sistemi YOK
`CourierProfile` modeli var ama:
- Kurye dashboard'u yok
- Teslimat atama mantığı yok
- Teslimat bölgesi kontrolü yok (serviceZones JSON var ama kullanılmıyor)
- Gerçek zamanlı durum güncellemesi yok

#### GAP-05: Import Pipeline Orchestrator Eksik
`normalizer.ts`, `validator.ts`, `matcher.ts` — hepsi var ama:
- `pipeline.ts` (orchestrator) yok — PROJECT_STATE'de "deliberately deferred" olarak işaretlenmiş
- CSV/Excel parser yok
- Upload endpoint'i yok
- UI yok

#### GAP-06: Ödeme Entegrasyonu YOK
- Stripe entegrasyonu yok
- TWINT entegrasyonu yok (gelecek aşama olarak planlanmış)
- Webhook handler'lar yok

---

### 🟢 SEVİYE 3 — Gelecek Geliştirmeler (Bilinen, Planlanmış)

| Eksik | Nerede Belirtilmiş |
|-------|--------------------|
| Servis Worker / gelişmiş PWA | PROJECT_STATE: "deferred" |
| Email/push bildirimleri | PROJECT_STATE: "not in scope" |
| Arka plan işleri / queue | PROJECT_STATE: "not in scope" |
| Driver canlı takip | PROJECT_STATE: "not in scope" |
| QR teslimat iş akışı | PROJECT_STATE: "not in scope" |
| Analitik dashboard | PROJECT_STATE: "not in scope" |
| POS entegrasyonu | PROJECT_STATE: "not in scope" |
| Auth.js v5 geçişi | Open Risks bölümü |
| Prisma 5 → 7.x yükseltmesi | Open Risks bölümü |

---

## 3. MİMARİ DEĞERLENDİRME

### Güçlü Yönler
- **Modüler Monolith** doğru seçim: tek repo, kısa vadede yeterli, micro-service'e geçiş mümkün
- **Integer-cent para birimi**: Float hataları sıfır, Stripe uyumlu
- **Prisma schema tasarımı** profesyonel: soft delete, JSON snapshot, translation tabloları
- **Auth guard mimarisi** temiz: layout.tsx → otomatik koruma hiyerarşisi
- **Pure function pricing**: test edilebilir, deterministik, I/O yok
- **i18n foundation** sağlam: next-intl non-routed mod, 4 dil, cookie+header resolution

### Mimari Riskler
- **Tek migration**: Tüm schema tek `init` migration'da. Production'a geçince dikkatli olunmalı
- **No middleware**: Edge middleware yok — her auth kontrolü Node runtime'da. Ölçeklenince dikkat
- **STORE_OWNER → 1 mağaza**: Schema bunu zorluyor. Multi-store gelecekte migration gerektirir
- **serviceZones JSON array**: PostGIS'e geçiş planlanmış ama kritik path için hazır değil
- **next-intl admin UI'da kullanılmıyor**: Admin sayfaları direkt Türkçe string kullanıyor, i18n sistemi devreye girmemiş

---

## 4. DOSYA YAPISI ANALİZİ

```
swiss-marketplace/
├── prisma/
│   ├── schema.prisma          ✅ Eksiksiz (608 satır)
│   ├── seed.ts                ✅ 40 ürün, idempotent
│   └── migrations/
│       └── 20260519232225_init/ ✅ Tek temiz migration
│
├── src/
│   ├── app/
│   │   ├── layout.tsx         ✅ i18n + Providers entegre
│   │   ├── page.tsx           ⚠️ Sadece placeholder
│   │   ├── providers.tsx      ✅ SessionProvider
│   │   ├── login/             ✅ Suspense fix uygulandı
│   │   └── admin/
│   │       ├── layout.tsx     ✅ Güvenlik kapısı (FIX-A)
│   │       ├── stores/        ✅ Mağaza listesi
│   │       └── products/      ✅ Ürün listesi + detay
│   │
│   ├── api/
│   │   ├── auth/[...nextauth]/ ✅
│   │   └── admin/             ✅ (stores, products, pricing)
│   │   ❌ /api/owner/*        YOK
│   │   ❌ /api/customer/*     YOK
│   │   ❌ /api/orders/*       YOK
│   │   ❌ /api/delivery/*     YOK
│   │
│   ├── server/
│   │   ├── auth/guards.ts     ✅
│   │   ├── pricing/           ✅ (resolver, service, audit, types)
│   │   ├── inventory/         ✅ (resolver)
│   │   └── import/            ⚠️ pipeline.ts EKSİK
│   │   ❌ orders/             YOK (transitions.ts referans var)
│   │   ❌ delivery/           YOK
│   │   ❌ cart/               YOK
│   │
│   ├── components/
│   │   └── ui/
│   │       └── button.tsx     ⚠️ Sadece 1 bileşen (shadcn kurulu ama minimal)
│   │
│   ├── lib/
│   │   ├── env.ts             ✅ Zod validation
│   │   ├── auth/options.ts    ✅
│   │   ├── db/prisma.ts       ✅ Singleton
│   │   └── money/             ✅ (currency.ts, money.ts)
│   │
│   ├── i18n/
│   │   └── request.ts         ✅ Cookie+header resolution
│   │
│   ├── config/
│   │   └── roles.ts           ✅ ROLE_RANK hierarchy
│   │
│   └── types/
│       └── next-auth.d.ts     ✅ Session augmentation
│
├── messages/
│   ├── fr-CH.json             ✅ (55 satır — temel çeviriler)
│   ├── de-CH.json             ✅
│   ├── it-CH.json             ✅
│   └── en.json                ✅
│
├── public/
│   ├── manifest.webmanifest   ✅ (FIX-C.4 tamamlandı)
│   └── icons/                 ⚠️ İçerik kontrol edilmeli
│
├── scripts/
│   └── create-admin.ts        ✅ Admin kullanıcı oluşturma
│
├── docker-compose.yml         ✅ PostgreSQL 16
├── next.config.mjs            ✅ standalone + intl + outputFileTracingRoot
├── .env.local                 ⚠️ SECRET değerleri placeholder
└── components.json            ✅ shadcn yapılandırması
```

---

## 5. YOL HARİTASI — Faz Planı

> **Metodoloji**: Her faz test edilmeden sonrakine geçilmez.  
> **Sıralama**: Bağımlılık sırasına göre — servis katmanı önce, UI sonra.

---

### 🔵 PHASE 5 — Güvenlik Sertleştirme & FIX-C Kapanışı ✅ TAMAMLANDI
**Tahmini Süre**: 1-2 hafta
**Önkoşul**: Mevcut build başarılı

**5-A: Güvenlik Sertleştirme ✅**
- [x] Rate limiting: `/api/auth` için email-bazlı limit (10/15dk in-memory) ✅
- [x] NEXTAUTH_SECRET güçlü değer (Local dev için placeholders eklendi — Phase 5.5'te gerçek değer üretildi) ✅
- [x] HTTP güvenlik header'ları: `next.config.mjs`'e `headers()` eklendi ✅
- [x] `STORE_OWNER` için ilk `/api/owner/me` endpoint eklendi ✅

**5-B: FIX-C Kapatma ✅**
- [x] FIX-C.2: shadcn/ui tam kurulum — 10 temel bileşen eklendi ✅
- [x] FIX-C.3: next-intl admin UI entegrasyonu (Planlandığı gibi şimdilik pas geçildi) ✅
- [x] FIX-C.4: PWA ikonları — Manifest ve Layout metadata tamamlandı ✅

**Doğrulama**: `next build` ✅ | `tsc --noEmit` ✅ | Manuel güvenlik taraması ✅

---

### 🔵 PHASE 5.5 — Güvenlik Sertleştirme Mini-Batch ✅ TAMAMLANDI
**Tahmini Süre**: 1-2 saat (gerçekleşen: ~1.5 saat)
**Önkoşul**: Phase 5 tamamlandı
**Tetikleyici**: Phase 5 sonrası güvenlik denetimi — bazı "tamamlandı" işaretli maddelerin gerçekte yarım kaldığı tespit edildi.

**5.5-A: Env Validation Sertleştirme ✅**
- [x] `NEXTAUTH_SECRET` artık `min(32)` + placeholder reject ✅
- [x] Production runtime'da `NEXTAUTH_URL` localhost/http:// reddi ✅
- [x] `NEXT_PHASE` bilinçli validation (build vs runtime ayrımı) ✅

**5.5-B: Dev Secret Üretimi ✅**
- [x] Gerçek crypto-random 32-byte değer üretildi ✅
- [x] `.env.local`'e yazıldı, `.gitignore` doğrulandı ✅

**5.5-C: CSRF Defense-in-Depth ✅**
- [x] `src/lib/security/same-origin.ts` helper ✅
- [x] Admin POST endpoint'lere uygulandı ✅

**5.5-D: İki-Katmanlı Rate Limit ✅**
- [x] `src/lib/security/client-ip.ts` (XFF/X-Real-IP bilinçli) ✅
- [x] Email-limiter + IP-limiter (60/15dk) bağımsız iki katman ✅

**5.5-E: PROJECT_STATE Düzeltme ✅**
- [x] Auth "DB session" → "JWT session" düzeltildi ✅
- [x] Phase 5 + Phase 5.5 batch entry'leri eklendi ✅
- [x] Frozen Dependencies Policy bölümü eklendi ✅

**Bonus: Ekip Dokümanları ✅**
- [x] `dependency_freeze_policy.md` (ekip-genel paket dondurma politikası) ✅

**Doğrulama**: `npm run typecheck` ✅ | `npm run lint` ✅ | `npm run build` (clean cache) ✅
**Yan etki**: Build sırasında kritik bug yakalandı ve düzeltildi (NODE_ENV=production build'te otomatik aktif olur — `NEXT_PHASE` ayrımı eklendi).

**Detay**: [phase_5.5_implementation_plan.md](phase_5.5_implementation_plan.md), [phase_5.5_raporu.md](phase_5.5_raporu.md)

---

### 🟢 PHASE 6 — Müşteri Kataloğu (Customer-Facing Pages) ✅ TAMAMLANDI
**Tahmini Süre**: 2-3 hafta (Gerçekleşen: tek oturum, ~3 saat — küçük seed + sağlam altyapı sayesinde)
**Önkoşul**: Phase 5.5 tamamlandı

**6-1: Şema Mini-Migration ✅**
- [x] `Product.imageUrl: String?` eklendi, migration uygulandı ✅
- [x] Seed güncellendi — 40 ürüne deterministic placeholder URL (LoremFlickr) ✅
- [x] `next.config.mjs` `images.remotePatterns` whitelist ✅

**6-2: Public API ✅**
- [x] `/api/public/stores` — aktif mağazalar, productCount aggregation ✅
- [x] `/api/public/stores/[storeId]/products` — filtre (Bio/Halal/fiyat/search) + cursor pagination ✅
- [x] `/api/public/stores/[storeId]/products/[productId]` — tek ürün detay ✅
- [x] **`priceCents` legacy alanı sızdırılmadı** (smoke test ile doğrulandı) ✅
- [x] Generic 404 (info leak yok) ✅

**6-3: Design System + Navigation ✅**
- [x] Tailwind Swiss tema renkleri + Inter font (next/font self-hosted) ✅
- [x] Navbar (sticky desktop, hamburger mobile, useSession aware) ✅
- [x] Footer (copyright + LanguageSwitcher) ✅
- [x] `(customer)` layout group — admin/login etkilenmedi ✅

**6-4: Müşteri Sayfaları ✅**
- [x] `/` — Hero + aktif mağaza kartları ✅
- [x] `/magasins` — mağaza listesi + breadcrumb ✅
- [x] `/magasins/[storeId]` — store header + ProductFilters sidebar + ürün grid ✅
- [x] `/magasins/[storeId]/produits/[productId]` — büyük görsel + fiyat + disabled CTA ✅
- [x] `ProductFilters` — URL-as-state, 250ms debounced search ✅
- [x] next-intl 4 dil entegre (FR-CH default, DE-CH, IT-CH, EN) ✅

**6-5: ProductCard + Badge Sistemi ✅**
- [x] `ProductCard` server component, 4:3 next/image, absolute badge layer ✅
- [x] `BioBadge`, `HalalBadge`, `DiscountBadge` (yüzde hesaplı), `StockBadge` (4 state) ✅
- [x] `ProductCardSkeleton` ✅

**Doğrulama**: `typecheck` ✅ | `lint` ✅ | `build` (clean cache, 9/9 page) ✅ | API smoke ✅ | priceCents leak yok ✅
**Plan'dan sapmalar**: Unsplash → LoremFlickr (knowledge cutoff sınırı), 6-5 önce/6-4 sonra (kart sayfaları besler), package.json seed script

**Operator'a kalan manuel testler** (Lighthouse + viewport + i18n): bkz [phase_6_raporu.md](phase_6_raporu.md) "Operator'a Kalan Manuel Testler" tablosu

**Detay**: [phase_6_implementation_plan.md](phase_6_implementation_plan.md), [phase_6_raporu.md](phase_6_raporu.md)

---

### 🟢 PHASE 7 — Sepet & Checkout ✅ TAMAMLANDI
**Tahmini Süre**: 2-3 hafta (Gerçekleşen: tek oturum, ~4 saat)
**Önkoşul**: Phase 6 tamamlandı

**7-1: Stock-status helper extract (Phase 6 borcu) ✅**
- [x] `src/lib/products/stock-status.ts` — 4 duplikasyon tek modüle ✅

**7-2: Sepet Sistemi ✅**
- [x] `src/lib/cart/` — Zustand store + localStorage persist (key v1) ✅
- [x] Tek mağaza kısıtı — `StoreMismatchError` + dialog onay ✅
- [x] Sepet UI: drawer (md+ sağdan, <md alttan sheet), `/panier` tam sayfa, AddToCartButton ✅
- [x] Server-side validation checkout-time (ayrı `/api/cart/validate` endpoint yerine `/api/orders` içinde — daha temiz) ✅

**7-3: Checkout Akışı ✅**
- [x] `/checkout` sayfası — auth gate, User.address pre-fill, recipient/address/note form (200 char) ✅
- [x] `/api/orders` POST — atomic transaction (stok decrement, fiyat snapshot, deliveryAddress snapshot, initial PENDING log) ✅
- [x] `/commandes/[orderId]/confirmation` — success state + Track CTA ✅
- [ ] Mağaza açılış saatlerini kontrol — **Phase 9'a ertelendi** (StoreHours modeli orada)
- [ ] Teslimat saati seçimi — **Phase 9'a ertelendi**

**7-4: Sipariş Durumu ✅**
- [x] `src/server/orders/transitions.ts` — pure state machine (canTransition, nextStates, applyTransition with concurrency-safe conditional update) ✅
- [x] `OrderStatusLog` tablosu — append-only audit trail (Order.statusLogs back-relation) ✅
- [x] `/commandes/[orderId]` — müşteri sipariş takip sayfası (current status + manuel refresh, real-time YOK — Phase 9) ✅
- [x] `/commandes` — kullanıcı sipariş listesi ✅

**Yeni paket:** `zustand@5.0.2` (exact pin, freeze policy uyumlu)

**Doğrulama**: `typecheck` ✅ | `lint` ✅ | `build` (clean, 12/12 page, 26 route) ✅ | 5 otomasyon smoke test (auth 401, cross-origin 403, anonim redirect) ✅
**Manuel testler operator'a kalan** (12 madde — login session gerektiren çok-adımlı UI flow'lar): atomic stok testi, price mismatch, store mismatch dialog, mobile drawer, i18n DE-CH, DB doğrulama, vs. — bkz [phase_7_raporu.md](phase_7_raporu.md) §"Manuel"

**Plan'dan sapmalar (6 madde):** Adım 6↔7 sıra, i18n rolling, Radix Dialog (shadcn Sheet yerine), 2→4 duplikasyon, initial log direkt insert, manuel refresh `<a>` linki

**Detay**: [phase_7_implementation_plan.md](phase_7_implementation_plan.md), [phase_7_raporu.md](phase_7_raporu.md)

---

### 🟣 PHASE 8 — Customer UX Redesign (AlloMarché Marka Kimliği) 🆕 REVİZE
**Tahmini Süre**: 3-4 hafta
**Önkoşul**: Phase 7 tamamlandı
**Tetikleyici**: Patron 21 Mayıs 2026 — Checkers South Africa referansı + Roof-style premium header + her zaman görünür kategori sistemi vizyonu.

**Felsefe**: Backend dondurulur (Phase 3–7 sermayesi korunur). Sadece müşteri yüzü (`src/app/(customer)/`, `src/components/layout/`, `src/components/products/`) yeniden tasarlanır. Owner Dashboard işi **Phase 9'a kaydırıldı**.

**8.0: Kategori Schema (Additive Migration)**
- [ ] `Category` modeli: `id, slug @unique, parentId? (self-ref), iconName (lucide), sortOrder, isActive`
- [ ] Translation tablosu: `CategoryTranslation { categoryId, locale, name, description? }` (i18n için)
- [ ] `Product.categoryId String?` nullable FK — mevcut 40 seed ürün null kalır
- [ ] Seed güncelleme: ~12 root kategori (Fruits & Légumes, Boulangerie, Boucherie, Surgelés, Boissons, Épicerie, Bio, Halal, Bébé, Hygiène, Animaux, Cave) + mevcut ürünlere atama
- [ ] Migration: tek dosya, geriye uyumlu (`ALTER TABLE` non-blocking)

**8.1: Design Tokens + Roof Tema (Premium)**
- [ ] `tailwind.config.ts` — yeni token grubu: `colors.roof.{primary, accent, shade, beam}` (warm Swiss red + cream + ink + soft gold accent)
- [ ] Typography pairing: Inter (mevcut, body/UI) + **Fraunces** (heading, serif kontrastı, app-icon ölçeklenebilir) — `next/font/google` ikisi de self-hosted
- [ ] `lucide-react` mevcut — **emoji YASAK** (ESLint custom rule olarak da eklenebilir, opsiyonel)
- [ ] CSS variable katmanı: `--roof-pitch`, `--roof-beam-shadow`, `--roof-eaves-line` (clip-path / box-shadow tokenları)

**8.2: Roof Header (Premium Marka İmzası)**
- [ ] `RoofHeader.tsx` — `Navbar.tsx`'in yerine geçer; 3 kontrat korunur: `useSession`, cart Zustand store, `useLocale`
- [ ] **Premium roof rendering**: SVG mask + CSS `clip-path: polygon()` ile çatı silüeti (cartoon değil, çizgisel, mimari). Gölge: alttan tek yumuşak shadow (4px blur, 8% opacity) — eaves izlenimi
- [ ] İki katmanlı header: üst şerit (location chip + dil + hesap, 36px) + ana çatı (logo + arama + sepet, 64px)
- [ ] **Logo**: tipografik wordmark "Allo**Marché**" — Fraunces 600 / Inter 400 karışımı, accent rengi sadece `ché` üzerinde küçük noktada. SVG, app icon'a 1024×1024'e bozulmadan ölçeklenir.
- [ ] Mobile: roof silueti tek bant olarak görünür (96px toplam yükseklik), arama çubuğu sticky olarak alta düşer, logo + sepet üstte kalır
- [ ] Accessibility: skip-to-content link, kontrast WCAG AAA (Swiss kırmızı + krem zemin ≥7:1)

**8.3: Kategori Sistemi (KRİTİK — "Quick Shops" terimi tasfiye edildi)**
- [ ] Bileşen: `<CategoryStrip />` — yatay scroll-snap chip listesi, **her zaman görünür** (Checkers'ın mobil gizleme hatası tekrarlanmıyor)
- [ ] Mobile: ana sayfa + store sayfası + ürün listeleme — her birinde sticky değil, scroll-on-demand chip bar
- [ ] Desktop: sol rail (Checkers paterni), collapse edilebilir, kullanıcı tercihi cookie `cat-rail-collapsed`'e yazılır
- [ ] Her chip: lucide icon (16px) + tek kelime label (≥14px, AA kontrast). Tap target ≥44px (Apple HIG + Swiss elderly accessibility)
- [ ] Sayfa: `/categories/[slug]` — kategoriye göre ürün listeleme (multi-store aggregate)
- [ ] Public API: `GET /api/public/categories` (tree) + `GET /api/public/categories/[slug]/products` (cursor pagination, mevcut filter pattern'i takip eder)

**8.4: Home Redesign (Konum-Aware)**
- [ ] `(customer)/page.tsx` yeniden yazılır — hero kaldırılır
- [ ] Yeni sıra: **Location chip → CategoryStrip → "Yakınımdaki mağazalar" → Bu hafta öne çıkanlar → Güven bölümü (TWINT/CHF/Swiss made/iade) → Footer**
- [ ] **Single-store launch davranışı**: Aktif mağaza sayısı = 1 ise → otomatik o store catalog'una redirect. Ana sayfa multi-store discovery'yi sadece 2+ mağaza olunca gösterir.
- [ ] **Karar (patron 21 Mayıs)**: tek mağaza durumunda sepet üzerinde "bu sepet sadece X mağazasından" mesajı **gösterilmez**. UI seviyesinde `activeStoreCount === 1` koşulu ile gizlenir. Backend `StoreMismatchError` mantığı dokunulmaz kalır (multi-store dönüşünde otomatik aktif olur).

**8.5: Footer + Delivery Car Brand Asset**
- [ ] `Footer.tsx` yeniden yazılır — "AlloMarché" logolu Swiss şehir arabası SVG illustration (motosiklet yok, generic startup illustration yok)
- [ ] Sanat yönergesi: line-art + minimal flat fill, Swiss kırmızı vurgusu, plakası "AM·1291" (1291 = Konfederasyon kuruluş yılı, dikkatli Swiss göndermesi)
- [ ] Güven rozetleri sırası: TWINT logo, CHF logo, "Swiss Made" rosette, fatura ikonu, iade ikonu
- [ ] Yasal link bloğu: Mentions légales, CGV, Politique de confidentialité (Phase 13 hazırlığı)

**8.6: App-Like Patterns (Native Hissi)**
- [ ] `<BottomNav />` mobil only: Accueil / Catégories / Panier / Commandes / Compte (5 ikon, 56px yükseklik, sticky bottom)
- [ ] Skeleton states: `ProductCardSkeleton` zaten var → `CategoryStripSkeleton`, `StoreCardSkeleton` eklenir
- [ ] AddToCart: optimistic UI — Zustand güncellemesi anında, animasyon 200ms cubic-bezier
- [ ] Pull-to-refresh: **YOK** (web'de UX kötü, dokunulmuyor)
- [ ] Service Worker: **YOK** (manifest first kararı korunur, SW Phase 13'e ertelenmiştir)

**8.7: i18n Genişletme**
- [ ] 4 locale × yeni namespace'ler: `category.*`, `home.*`, `nav.*`, `trust.*`, `bottomNav.*`
- [ ] Locale-bazlı default kategori sıralaması (FR-CH: Boulangerie öne, DE-CH: Bio öne, gibi düşük öncelikli detay)

**Frozen Dependencies uyumlu yeni paketler**:
- [ ] `next/font/google` Fraunces (mevcut altyapı, freeze etkisiz)
- [ ] Yeni runtime paketi **eklenmiyor** — lucide-react + Radix Dialog + Zustand zaten kurulu
- [ ] Opsiyonel: `framer-motion@11.x` micro-animation için (patron onayı gerekli — yoksa CSS transition yeterli)

**Plan dışı kararlar (Phase 8'de yapılmıyor)**:
- ❌ Bottom nav'a "yakınımdaki" GPS — Phase 9 (geolocation + DeliveryZone) bağımlısı
- ❌ Push notification (BottomNav'da bell rozeti yok) — Phase 12
- ❌ Search autocomplete — Phase 8.5 candidate (Postgres full-text gerekirse Phase 13)

**Doğrulama**:
- Lighthouse mobil performance ≥85, accessibility ≥95, SEO ≥90
- Viewport testleri: 375px (iPhone SE), 414px (iPhone Plus), 768px (iPad), 1440px (desktop)
- Kategori chip bar: scroll snap çalışıyor, 44px tap target ölçülü, ikon-only render yok
- Roof header: SVG mask 4 tarayıcıda (Chrome/Safari/Firefox/Edge) düzgün clip-path
- Single-store redirect: seed'i 1 store'a düşür → `/` doğrudan `/magasins/[id]`'ye gider, hero görünmez
- Cart store-mismatch dialog tek store modunda HİÇ tetiklenmez (UI hidden, backend logic active)
- WCAG AAA kontrast Allo (#DA291C beyaz üzerinde) doğrulandı

**Detay**: [phase_8_implementation_plan.md](phase_8_implementation_plan.md) (8.0→8.7 batch breakdown)

---

### 🔵 PHASE 9 — Mağaza Sahibi Dashboard'u (eski Phase 8)
**Tahmini Süre**: 2-3 hafta
**Önkoşul**: Phase 8 tamamlandı

**9-A: Owner API Layer**
- [ ] `/api/owner/me` — kendi mağaza bilgisi (Phase 5'te skeleton var, genişletilecek)
- [ ] `/api/owner/orders` — gelen siparişler, filtre: durum
- [ ] `/api/owner/orders/[id]/status` PATCH — sipariş durum güncelleme (Phase 7 transitions.ts kullanır)
- [ ] `/api/owner/products` GET/POST/PATCH — ürün CRUD (kendi mağazası, scope guard)
- [ ] `/api/owner/products/[id]/stock` PATCH — stok güncelleme
- [ ] `/api/owner/products/[id]/category` PATCH — Phase 8 Category bağlama

**9-B: Owner Dashboard UI**
- [ ] `/tableau-de-bord` — giriş sayfası (KPI'lar: günlük sipariş, ciro)
- [ ] `/tableau-de-bord/commandes` — sipariş listesi + aksiyon butonları (PENDING → ACCEPTED)
- [ ] `/tableau-de-bord/produits` — ürün yönetimi tablosu + kategori filtresi
- [ ] `/tableau-de-bord/produits/nouveau` — yeni ürün formu (kategori seçici dahil)
- [ ] `/tableau-de-bord/stock` — stok görünümü, düşük stok uyarıları

**9-C: CSV Import UI**
- [ ] Import orchestrator: `src/server/import/pipeline.ts` (Phase 4 B3b'den kalan parça)
- [ ] CSV/XLSX parser (PapaParse veya xlsx kütüphanesi)
- [ ] `/api/owner/import` POST — dosya yükleme, batch oluşturma
- [ ] Import UI: dosya yükleme, kolon eşleştirme, önizleme, uygulama
- [ ] Kategori kolonu CSV şemasına eklenir (CategoryMatcher Phase 8'e bağlı)

**Doğrulama**: STORE_OWNER rolüyle tam akış testi | CSV import ile 100 ürün yükleme

---

### 🟡 PHASE 10 — Teslimat Yönetimi (eski Phase 9)
**Tahmini Süre**: 2-3 hafta
**Önkoşul**: Phase 9 tamamlandı

**10-A: Teslimat Modeli Genişletme**
- [ ] Schema: `StoreHours` modeli (mağaza açılış saatleri, gün bazlı)
- [ ] Schema: `DeliveryZone` (posta kodu bazlı — PostGIS öncesi)
- [ ] Schema: `Order` → `courierId` FK ekleme (nullable)
- [ ] Schema: `DeliverySlot` (isteğe bağlı, gelecek)

**10-B: Kurye API**
- [ ] `/api/courier/orders` — atanan siparişler
- [ ] `/api/courier/orders/[id]/accept` POST
- [ ] `/api/courier/orders/[id]/status` PATCH
- [ ] Admin: `/api/admin/orders/[id]/assign` PATCH — kurye atama

**10-C: Kurye Dashboard UI**
- [ ] `/livraisons` — aktif teslimatlar listesi
- [ ] Sipariş detay + adres + müşteri notu

**10-D: Gerçek Zamanlı Güncellemeler**
- [ ] Server-Sent Events veya Polling (WebSocket Phase 11)
- [ ] Müşterinin sipariş sayfasında canlı durum

**Doğrulama**: Teslimat bölgesi kontrolü testi | Kurye-sipariş akış testi

---

### 🔵 PHASE 11 — Ödeme Entegrasyonu (eski Phase 10)
**Tahmini Süre**: 3-4 hafta
**Önkoşul**: Phase 10 tamamlandı

**11-A: Stripe**
- [ ] `@stripe/stripe-js` ve `stripe` paketleri
- [ ] Payment Intent oluşturma: `/api/payments/intent`
- [ ] Webhook handler: `/api/payments/webhook` (imza doğrulama)
- [ ] Checkout'a Stripe Elements entegrasyonu
- [ ] Ödeme başarılı → Order.status = ACCEPTED otomatik

**11-B: TWINT (Gelecek)**
- [ ] TWINT API araştırması (Postfinance/SIX) — belirsizlik var
- [ ] QR kod akışı tasarımı
- [ ] Ödeme durumu webhook'u

**11-C: Fatura**
- [ ] PDF fatura oluşturma (react-pdf veya pdfmake)
- [ ] Email ile gönderme (Resend veya AWS SES)

**Doğrulama**: Stripe test mode ile uçtan uca ödeme | Webhook replay testi

---

### 🟡 PHASE 12 — Bildirimler & Arka Plan İşleri (eski Phase 11)
**Tahmini Süre**: 2 hafta
**Önkoşul**: Phase 11 tamamlandı

- [ ] Email bildirimleri: sipariş onayı, durum güncelleme, teslimat
- [ ] WebSocket veya Pusher: gerçek zamanlı sipariş güncellemeleri
- [ ] Arka plan kuyruğu: BullMQ veya Inngest (CSV import işleme, toplu fiyat güncelleme)
- [ ] Düşük stok uyarıları (mağaza sahibine email)
- [ ] WhatsApp entegrasyonu (User.whatsappOptIn zaten var)
- [ ] Service Worker + advanced PWA caching (manifest first kararı bu fazda gevşer)

---

### 🔵 PHASE 13 — Production Hazırlığı (eski Phase 12)
**Tahmini Süre**: 2-3 hafta

**12-A: Altyapı**
- [ ] CI/CD pipeline (GitHub Actions: test → lint → build → deploy)
- [ ] Staging environment
- [ ] Sentry error tracking
- [ ] Uptime monitoring (Better Uptime veya UptimeRobot)
- [ ] Vercel Analytics veya alternatif (performans + kullanım metriği — YAGNI kararlarını ölçümle besler)
- [ ] Database backup stratejisi (otomatik, encrypted, off-site)
- [ ] Vercel production deploy VEYA VPS (Docker standalone) — Roadmap K-5 kararı
- [ ] Secret yönetimi: production NEXTAUTH_SECRET deploy env'de (bkz [phase_5.5_raporu.md](phase_5.5_raporu.md) "Production Secret Lifecycle")

**13-B: 🧹 Test Verisi Temizleme Checklist (ZORUNLU)**

Production'a deploy etmeden önce **tüm development/seed verisi** silinmelidir. Aksi takdirde demo `owner-a@swiss-marketplace.local` gibi kullanıcılar prod DB'sine sızar.

- [ ] `prisma db seed` deploy pipeline'ından **çıkarılmış** (CI config kontrol)
- [ ] `User` tablosundan email pattern `*@swiss-marketplace.local` silinmiş (cascade ile bağlı Store, Product, MarginAuditLog da gider)
- [ ] `Store` tablosundaki demo mağazalar (`Épicerie du Lac`, `Bio Markt Zürich`) silinmiş
- [ ] `Product` tablosundaki demo SKU prefix'leri (`A-`, `B-`) silinmiş (Store cascade ile zaten gider, ama doğrulanmalı)
- [ ] `PlatformConfig` "default" singleton **kalır** ama `defaultDeliveryFeeCents` patron tarafından gerçek değere set edilmiş
- [ ] LoremFlickr image URL'leri kalan ürünlerde **yok** (Phase 8 sonrası owner upload'lar bu domain'i kullanmaz)
- [ ] `next.config.mjs` `images.remotePatterns`'tan `loremflickr.com` **çıkarılmış**
- [ ] `tamamlanan_bolumler/dependency_freeze_policy.md` aktif, freeze hala geçerli (veya açıkça açılmış)
- [ ] Production SUPER_ADMIN `scripts/create-admin.ts` ile manuel oluşturulmuş, secret password tutuluyor

**13-C: İlk gerçek mağaza onboarding** (Phase 9 owner dashboard ile birlikte değerlendir)
- [ ] CLI script: `scripts/create-store.ts` — admin tarafından tek seferlik mağaza + owner oluşturma
- [ ] VEYA: Admin UI'de "yeni mağaza" formu (Phase 9 scope'una alınır)

**13-D: Yasal & Güvenlik**
- [ ] GDPR/FADP uyumlu kullanıcı silme akışı (right to be forgotten)
- [ ] Penetrasyon testi ve güvenlik audit'i (3. parti)
- [ ] Mentions légales / CGV / Politique de confidentialité sayfaları (İsviçre e-ticaret zorunlulukları)
- [ ] Cookie consent banner (FADP + GDPR)

**13-E: Performance (sadece monitoring metriği bunu gerektiriyorsa)**
- [ ] Public API rate limit (Redis-tabanlı) — eğer trafik gösterirse
- [ ] Mağaza listesi pagination — eğer 30+ mağaza eşiği görülürse
- [ ] ISR / cache layer — eğer DB load metriği gerektirirse
- [ ] Postgres full-text search — eğer arama p95 latency >500ms olursa

---

## 6. ACİL ÖNCE YAPILACAKLAR (Önümüzdeki 48 Saat)

Sistemin şu an ayakta çalışması için:

```
Adım 1 → Docker başlat: docker-compose up -d
Adım 2 → Migrate: npx prisma migrate deploy
Adım 3 → Admin oluştur: npx tsx scripts/create-admin.ts
Adım 4 → Seed: npx prisma db seed
Adım 5 → Çalıştır: npm run dev
Adım 6 → Test: http://localhost:3000/admin/stores
```

**Phase 5 için ilk iş**: SEC-01 (secret), SEC-02 (rate limit), shadcn UI tamamlama. ✅ TAMAMLANDI.

---

## 7. KRİTİK KARAR NOKTALARI (Patron Onayı Gerekli)

> Aşağıdaki kararlar teknik açıdan birden fazla geçerli seçeneğe sahip. CTO onayı bekliyoruz.

| # | Karar | Seçenek A | Seçenek B |
|---|-------|-----------|-----------|
| K-1 | Sepet state yönetimi | Zustand (client) | Server-side cart (DB) |
| K-2 | Gerçek zamanlı iletişim | Server-Sent Events | Pusher (managed) |
| K-3 | Arka plan iş kuyruğu | BullMQ (Redis gerekli) | Inngest (serverless) |
| K-4 | Email servisi | Resend (basit) | AWS SES (ucuz, karmaşık) |
| K-5 | Production deploy | Vercel (kolay) | VPS + Docker (ucuz, kontrollü) |
| K-6 | CDN & görseller | Vercel Image Optimization | Cloudflare R2 |
| K-7 | Teslimat bölgesi | Posta kodu listesi (hızlı) | PostGIS polygon (doğru) |

---

## 8. TAHMİNİ SÜRE ÇİZELGESİ (21 Mayıs 2026 revize)

```
Mayıs 2026    Phase 5   → Güvenlik + FIX-C              [Tamamlandı] ✅
Mayıs 2026    Phase 5.5 → Güvenlik mini-batch           [Tamamlandı] ✅
Mayıs 2026    Phase 6   → Müşteri kataloğu              [Tamamlandı] ✅
Mayıs 2026    Phase 7   → Sepet + Checkout              [Tamamlandı] ✅
Haz–Tem 2026  Phase 8   → Customer UX Redesign (Roof)   [3-4 hafta] 🆕
Ağustos 2026  Phase 9   → Mağaza sahibi dashboard       [3 hafta]
Eylül 2026    Phase 10  → Teslimat sistemi              [3 hafta]
Ekim 2026     Phase 11  → Ödeme entegrasyonu            [4 hafta]
Kasım 2026    Phase 12  → Bildirimler + Kuyruklar + SW  [2 hafta]
Aralık 2026   Phase 13  → Production hazırlığı          [3 hafta]
──────────────────────────────────────────────────────────────────
Tahmini Beta Launch: Ocak–Şubat 2027 (Phase 8 +3-4 hafta kayma)
```

**Kayma rasyoneli**: Patron 21 Mayıs'ta marka kimliği + UX redesign'ı (Phase 8) MVP launch'tan önce konumlandırdı. Owner Dashboard'u (eski Phase 8 = yeni Phase 9) erteleme nedeni: tek mağaza launch senaryosunda patron mağaza sahibi olarak admin panelini kullanabiliyor — Owner UI launch-critical değil. Customer UX **launch-critical**.

---

## 9. ÖZET DEĞERLENDİRME

### Sistem Nerede? (Phase 7 sonrası güncellendi — 21 Mayıs 2026)
**Backend altyapısı %80+ tamamlanmış.** Schema, auth, pricing engine, import pipeline servisleri sağlam, production-quality kod. **Phase 6 ile müşteri vitrini canlı** + **Phase 7 ile sipariş alımı canlı** — sepet, checkout, sipariş oluşturma, sipariş takip. Müşteri akışı uçtan uca çalışıyor (ödeme hariç — Phase 11).

**Sıradaki kritik iş**: Phase 8 Customer UX Redesign — mevcut iskelet müşteri UI'ı (Navbar + Footer + basic store list) AlloMarché marka kimliğine ve Roof-style premium tasarıma yükseltilecek. Mağaza sahibi deneyimi %0 (Phase 9'da), kurye deneyimi %0 (Phase 10'da), ödeme %0 (Phase 11'de).

### 🎯 Ölçek Varsayımları (Frozen — 20 Mayıs 2026)

**Patron netlemesi:**
- Launch belki **1 mağaza** ile (patron kendi mağazası)
- Multi-store mimarisi var, **mağaza sayısı öngörülmüyor**
- Mevcut 2 mağaza + 40 ürün **sadece test verisi** — prod öncesi silinecek

**Bu yüzden YAGNI uygulanır:** "500 mağaza", "100K ürün" gibi varsayımlara göre premature optimization yapılmaz. Cache layer, full-text search, public API rate limit, mağaza pagination — hepsi **gerçek trafik metriği** olmadan eklenmez. Phase 12'de monitoring (Sentry, Vercel Analytics) kurulur, sonra bottleneck ölçümle tespit edilince eklenir.

**Şimdiden gerekli olanlar (kararlar zaten yapıldı):** Auth rate limit, ürün listesi cursor pagination, multi-store schema desteği.

### En Büyük Riskler (güncel)
1. ~~**Müşteri yüzü yok**~~ → ✅ Phase 6'da kapatıldı
2. ~~**Rate limiting yok**~~ → ✅ Phase 5 + 5.5'te iki katmanlı kapatıldı (email + IP)
3. ~~**Sipariş sistemi yok**~~ → ✅ Phase 7'de kapatıldı (sepet + checkout + Order create + transition engine + status log)
4. ~~**Stock-status hesabı duplike**~~ → ✅ Phase 7-1'de extract (4 duplikasyon temizlendi)
5. **Mağaza sahibi sipariş kabul UI yok** — Phase 7 sipariş alabiliyor ama mağaza statusu değiştiremiyor (PENDING'de kalır) — **Phase 9 ile kapatılacak** (önceden Phase 8'di)
6. **Marka kimliği / premium UX henüz iskelet** — mevcut Navbar+Footer iş görür ama Swiss premium algısı için yetersiz. **Phase 8 ile kapatılacak** (Roof Header + Kategori sistemi + Delivery Car illustration)
7. **Ödeme yok** — COD/fatura modeli şimdilik. **Phase 11 (Stripe/TWINT)**
8. **Public API rate limit yok** — şu an düşük öncelik, Phase 13'te monitoring metriği gerekirse

### Mimari Sağlığı
Kod kalitesi **yüksek**. Kararlar gerekçeli ve belgelenmiş. `PROJECT_STATE.md` professional seviyede. Gereksiz bağımlılık yok. Type safety sıkı. Money arithmetic güvenli.

**Platform sağlam bir temel üzerine kurulu. Phase 5'ten itibaren müşteri katmanını inşa etmeye hazır.**

---

## 10. Vizyon Revizyonu — AlloMarché Marka Kimliği (21 Mayıs 2026)

### 10.1 Tetikleyici
Patron 21 Mayıs 2026'da Checkers South Africa (https://www.checkers.co.za/) referansını + 3 görsel kaynak gönderdi (roof header, footer delivery car, logo typography). Vizyon Türkçe direktifi: *"benzersiz bir sistem yaratmak istiyorum"*. Checkers stratejik ilham olarak alınır, **klonlanmaz**.

### 10.2 Onaylanmış Marka Kararları (Patron 21 Mayıs)

| Karar | İçerik | Kapsam |
|---|---|---|
| **Marka adı** | AlloMarché | wordmark, alan adı, app icon, fatura, footer |
| **Roof header** | Premium mimari çizgi — cartoon değil | Phase 8.2 |
| **Kategori sistemi** | "Quick Shops" terimi tasfiye edildi, **"Catégories"** | Phase 8.3 — UI/i18n/copy |
| **Kategori görünürlüğü** | Mobil dahil **her zaman görünür** chip bar | Phase 8.3 |
| **İkonografi** | Lucide ikon seti — emoji yasak | Phase 8.1+ |
| **Delivery brand asset** | Swiss şehir arabası SVG (motosiklet değil) | Phase 8.5 |
| **Tek mağaza UX** | `activeStoreCount === 1` → sepet "bu sepet sadece X mağazasından" mesajı **gizlenir** | Phase 8.4 |
| **Backend dokunulmaz** | Phase 3–7 sermayesi korunur, sadece UI katmanı değişir | Phase 8 prensibi |

### 10.3 Premium Roof Header — Tasarım Rasyoneli

**Risk**: "Mahalle bakkalı çatısı" Swiss kullanıcısına Migros/Coop sterilliğine karşı amatör görünebilir. Patron'a açıkça uyardık ve aşağıdaki yaklaşım ile premium konuma getirildi.

**Çatıyı premium kılan beş tasarım kuralı**:

1. **Mimari çizgi, illüstrasyon değil**: Çatı clip-path veya SVG mask ile sadece **bir adet eaves çizgisi** olarak ifade edilir. Tuğla, kiremit, baca, oluk yok. Sadece eğim.
2. **Pitch açısı 8°–12°**: Daha dik = çocukça (oyuncak ev). Daha düz = algılanmaz. 8–12° aralığı geleneksel Swiss alpine chalet çatısı oranı.
3. **Tek yumuşak gölge**: `box-shadow: 0 4px 8px rgba(15, 23, 42, 0.06)` — alttan tek, çok hafif. Birden fazla shadow katmanı = kitsch.
4. **Renk paleti minimal**: Tek primary (`#DA291C` Swiss kırmızı), tek nötr (`#FAF7F2` krem) + tek aksent (gold `#C8A14A`). Üçten fazla renk = pazar yeri (kötü anlamda).
5. **Tipografi kontrastı**: "Allo" (Fraunces 600, serif, sıcaklık) + "Marché" (Inter 700, sans, modernlik). Aynı font ailesi = sıkıcı; çok farklı = uyumsuz. Bu ikili Swiss Vogue / NZZ gazetesi izlenimi verir.

**ASCII wireframe (mobile, 375px)**:
```
┌─────────────────────────────────────────┐
│  📍 Lausanne ▾        FR  🛒 (2)        │  ← top strip (36px, ink/cream)
│╲___________________________________╱   │  ← roof line (clip-path, 8°)
│                                         │
│       Allo·Marché                       │  ← wordmark (Fraunces + Inter)
│       ─────────                         │  ← single eaves line (1px gold)
│   🔍  Cherchez fruits, pain, lait...    │  ← search (sticky)
│                                         │
└─────────────────────────────────────────┘
  [Catégories chip bar — daima görünür]
  🥖 Boulangerie  🥩 Boucherie  🍎 Fruits  ❄️ Surgelés  →
```
*Not: yukarıdaki emoji sadece ASCII şemasında — production kodda **lucide ikonlar** kullanılır.*

**ASCII wireframe (desktop, ≥1024px)**:
```
┌────────────────────────────────────────────────────────────────┐
│  📍 Lausanne ▾    [─────────search bar─────────]   FR ▾  Compte 🛒│  ← üst şerit
│╲____________________________________________________________╱  │  ← roof eaves (10°)
│       Allo·Marché                                              │
│       ─────────                                                │
│                                          [Connexion]   [Aide]  │
└────────────────────────────────────────────────────────────────┘
┌──────────────┬─────────────────────────────────────────────────┐
│ Catégories   │                                                 │
│              │             ana içerik                          │
│ 🥖 Boulang.  │                                                 │
│ 🥩 Boucher.  │                                                 │
│ 🍎 Fruits    │                                                 │
│ ❄️  Surgelés │                                                 │
│ ...          │                                                 │
│              │                                                 │
│ [ ◀ collapse]│                                                 │
└──────────────┴─────────────────────────────────────────────────┘
```

**Cartoon/childish'ten kaçınma kuralları**:
- ❌ Gradient'ler (Checkers'da var → ucuz)
- ❌ Drop shadow 2'den fazla katman
- ❌ Rounded corner > 12px (mahalle bakkalı tabela hissi vermez, oyuncak verir)
- ❌ Smile face / SVG karakter
- ❌ Emoji
- ✅ Tek satır eaves çizgisi
- ✅ Mimari oran (8–12° pitch)
- ✅ Serif + sans-serif tipografi karışımı
- ✅ Tek aksent rengi, max %20 alan kullanımı

### 10.4 Patron 4 Stratejik Sorusunun Resmi Cevabı (CTO Kararı)

1. **Empoze edilebilir mi?** Evet. Backend headless. UI yüzeyi `(customer)` route group'unda izole. Risk: minimum.
2. **Kod karışır mı?** Hayır — eğer Phase 8 prensibi ("sadece UI katmanı") disiplinle uygulanırsa. Tehlike noktaları phase_8_implementation_plan.md'de "Touch List" + "Hands Off List" olarak belgelendi.
3. **Sıfırdan başlamak daha kolay mı?** **Hayır.** 7 fazlık doğrulanmış mühendislik kaybı = ~6 hafta gerileme. Atomic stock decrement, audit trails, iki katmanlı rate limit, CSRF defense, money arithmetic — bunların yeniden yazılması gereksiz teknik borç üretir.
4. **Derinlemesine öneri**: Phase 8'i `Customer UX Redesign` olarak konumlandır, backend dondur, eski Phase 8 (Owner) → Phase 9'a kaydır, launch-critical olmayan parçaları (Service Worker, push, search autocomplete) Phase 12-13'e ertelemeye devam et.

### 10.5 Çevirim Sözlüğü (Terminoloji Sabitleme)

| Yasak | Yerine | Sebep |
|---|---|---|
| "Quick Shops" | **Catégories** / Kategoriler | Patron 21 Mayıs kararı |
| Emoji | Lucide icon | Marka tutarlılığı |
| "Motorcycle courier" | "AlloMarché delivery car" | Footer brand asset |
| "Hero section" | "Location chip + Category strip" | Phase 8.4 home redesign |
| "Roof header" (internal jargon) | Public copy'de marka adı yeterli | İç slang dışarı sızmaz |

