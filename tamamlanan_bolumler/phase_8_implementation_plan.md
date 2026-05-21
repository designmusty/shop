# Phase 8 — Customer UX Redesign (AlloMarché Marka Kimliği)

> **Faz Sahibi**: Lead Chief Engineer / Senior Marketplace Architect
> **Tarih**: 21 Mayıs 2026
> **Önkoşul**: Phase 7 (Cart + Checkout) tamamlandı ve doğrulandı
> **Tahmini Süre**: 3–4 hafta (7 batch)
> **Beta Launch Etkisi**: +3-4 hafta kayma; gerekçe `roadmap.md §8` "Kayma rasyoneli"

---

## 1. Faz Felsefesi

**Tek cümle**: Backend dondurulur, müşteri yüzü baştan yazılır.

**Dokunulan katmanlar**:
- `src/app/(customer)/**` — sayfalar yeniden düzenlenir
- `src/components/layout/**` — Navbar → RoofHeader, Footer redesign
- `src/components/products/**` — kart tipografi/spacing güncellemesi
- `src/components/categories/**` — **yeni** dizin
- `src/components/brand/**` — **yeni** dizin (logo, roof SVG, delivery car SVG)
- `tailwind.config.ts` — roof token grubu eklenir
- `messages/{fr-CH,de-CH,it-CH,en}.json` — yeni namespace'ler
- `prisma/schema.prisma` — Category modeli (additive)
- `prisma/seed.ts` — kategori atamaları

**ASLA dokunulmayan katmanlar (Hands Off List)**:
- ❌ `src/server/**` (pricing, orders, import, auth guards)
- ❌ `src/app/api/admin/**`, `src/app/api/orders/**`, `src/app/api/auth/**` — contract'lar sabit
- ❌ `src/lib/auth/options.ts`, `src/lib/env.ts`, `src/lib/security/**`
- ❌ `src/lib/cart/store.ts` — Zustand store şekli + StoreMismatchError semantiği
- ❌ Mevcut migration dosyaları (sadece **yeni** migration eklenir)
- ❌ `src/app/admin/**` — admin paneli ayrı surface

**Touch List (sadece UI hook tüketimi)**:
- ✅ `src/lib/cart/store.ts` import edilir (okuma)
- ✅ `next-auth/react` `useSession` (okuma)
- ✅ `next-intl` `useTranslations`, `useLocale` (okuma)

---

## 2. Batch Breakdown

### 8.0 — Category Schema (Additive Migration)
**Süre**: 0.5 gün
**Risk**: düşük (tek additive migration)

**Schema değişiklikleri** (`prisma/schema.prisma`):
```prisma
model Category {
  id          String   @id @default(cuid())
  slug        String   @unique
  parentId    String?
  parent      Category? @relation("CategoryHierarchy", fields: [parentId], references: [id])
  children    Category[] @relation("CategoryHierarchy")
  iconName    String   // lucide-react icon name, e.g. "Croissant", "Apple"
  sortOrder   Int      @default(0)
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  translations CategoryTranslation[]
  products    Product[]

  @@index([parentId, sortOrder])
  @@index([isActive])
}

model CategoryTranslation {
  id          String @id @default(cuid())
  categoryId  String
  category    Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  locale      String   // "fr-CH" | "de-CH" | "it-CH" | "en"
  name        String
  description String?

  @@unique([categoryId, locale])
  @@index([locale])
}

// Product modeline:
// + categoryId  String?
// + category    Category? @relation(fields: [categoryId], references: [id])
// + @@index([categoryId])
```

**Migration adı**: `phase_8_add_category_model`

**Seed güncellemesi**:
- 12 root kategori (slug, iconName + 4 dilde isim):
  `boulangerie`, `boucherie`, `fruits-legumes`, `surgeles`, `boissons`, `epicerie`, `bio`, `halal`, `bebe`, `hygiene`, `animaux`, `cave`
- Mevcut 40 ürüne SKU prefix'ine göre kategori ataması (deterministic)

**Doğrulama**:
- `prisma migrate dev` temiz çalışır
- `prisma generate` typecheck PASS
- Mevcut 40 ürün hâlâ render edilebilir (null categoryId OK)

---

### 8.1 — Design Tokens + Tipografi
**Süre**: 0.5 gün
**Risk**: düşük

**`tailwind.config.ts` değişiklikleri**:
```ts
colors: {
  roof: {
    primary: "#DA291C",   // Swiss kırmızı (mevcut --swiss-red ile uyumlu)
    cream:   "#FAF7F2",   // ana zemin
    ink:     "#0F172A",   // body text
    beam:    "#C8A14A",   // gold aksent (eaves line, hover)
    shade:   "rgba(15,23,42,0.06)", // tek shadow
  },
  // mevcut swiss + diet renkleri korunur
},
fontFamily: {
  sans:    ["var(--font-inter)", "system-ui", "sans-serif"],
  display: ["var(--font-fraunces)", "Georgia", "serif"], // YENİ
},
borderRadius: {
  roof: "8px", // header için sabit, 12px üstüne çıkmaz
},
```

**`src/app/layout.tsx`**:
- `Fraunces` `next/font/google` ile self-host (subsets: `latin`, `latin-ext`, display: `swap`, variable: `--font-fraunces`)
- `<html className={`${inter.variable} ${fraunces.variable}`}>`

**ESLint custom rule (opsiyonel)**:
- `no-emoji-in-jsx` — `src/components/**` içinde emoji unicode bloğu yasak. Patron onayı: önce eklensin mi? **Default: eklenmez**, manuel review ile yetinilir.

**Doğrulama**:
- Build PASS, Fraunces 2 weight (400, 600) FOUT yok
- Mevcut sayfalar font değişiminden olumsuz etkilenmedi (regression smoke)

---

### 8.2 — RoofHeader (Premium Marka İmzası)
**Süre**: 2-3 gün
**Risk**: orta (CSS clip-path tarayıcı uyumluluğu)

**Yeni dosyalar**:
- `src/components/brand/AlloMarcheLogo.tsx` — SVG wordmark, prop: `variant: "default" | "mono" | "icon"`, `size: number`
- `src/components/brand/RoofSilhouette.tsx` — SVG path component, clip-path source veya inline render seçeneği
- `src/components/layout/RoofHeader.tsx` — `Navbar.tsx`'in yerini alır

**Eski dosya** (`src/components/layout/Navbar.tsx`):
- Tamamen silinir VEYA `Navbar.legacy.tsx`'e taşınır (geri dönüş için 1 sprint, sonra silinir)
- `(customer)/layout.tsx` import güncellenir

**Header yapısı**:
```tsx
<header className="bg-roof-cream relative">
  {/* Üst şerit (36px) — location, locale, account */}
  <div className="h-9 bg-roof-ink text-roof-cream text-sm">
    <LocationChip /> <LocaleSwitcher /> <AccountMenu /> <CartButton />
  </div>
  {/* Roof line + ana içerik */}
  <div className="roof-clip bg-roof-cream">
    <Container>
      <AlloMarcheLogo />
      <EavesLine /> {/* 1px gold çizgi */}
      <SearchBar />
    </Container>
  </div>
</header>
```

**CSS roof line tekniği** (`globals.css`):
```css
.roof-clip {
  clip-path: polygon(0 8%, 50% 0, 100% 8%, 100% 100%, 0 100%);
  /* 8% = 8° eğim approximate, mobil için %12'ye gider — media query */
}
@media (max-width: 768px) {
  .roof-clip { clip-path: polygon(0 4%, 50% 0, 100% 4%, 100% 100%, 0 100%); }
}
```

**3 kontrat korunması** (kritik):
- `useSession` çağrısı: account menu için
- `useCart()` (Zustand): cart button badge için
- `useLocale()` + `useTranslations("nav")`: dil switcher + label'lar

**Doğrulama**:
- Chrome/Safari/Firefox/Edge'de clip-path render aynı
- Mobile viewport 375px: header yüksekliği ≤ 100px (toplam)
- Lighthouse: header LCP'yi 200ms üstünde bozmuyor

---

### 8.3 — Kategori Sistemi (CategoryStrip)
**Süre**: 2-3 gün
**Risk**: düşük

**Yeni dosyalar**:
- `src/components/categories/CategoryStrip.tsx` — yatay scroll snap chip bar (mobile + desktop top)
- `src/components/categories/CategoryRail.tsx` — desktop ≥1024px sol rail, collapsible
- `src/components/categories/CategoryChip.tsx` — tek chip atomu (Icon + Label, ≥44px tap target)
- `src/app/(customer)/categories/[slug]/page.tsx` — kategori sayfası
- `src/app/api/public/categories/route.ts` — GET tree
- `src/app/api/public/categories/[slug]/products/route.ts` — cursor pagination, mevcut public products endpoint pattern'i takip eder

**Cookie**: `cat-rail-collapsed=true|false` — kullanıcı tercihi 30 gün

**i18n key'ler** (`messages/*.json` `category` namespace):
- `category.title`, `category.viewAll`, `category.empty`
- `category.names.{boulangerie,boucherie,...}` — chip label'ları

**Doğrulama**:
- Scroll snap iOS Safari + Chrome Android'de doğru
- Tap target 44px (DevTools ölçümü)
- `/api/public/categories` response shape `{ data: Category[] }` (mevcut public API convention)
- Cookie değişimi reload yapmadan UI'ya yansır mı? Önce `revalidate=0` test, sonra optimize

---

### 8.4 — Home Redesign + Single-Store Davranışı
**Süre**: 1-2 gün
**Risk**: orta (single-store redirect tüm test akışlarını etkileyebilir)

**`src/app/(customer)/page.tsx` yeniden yazılır**:
```tsx
export default async function Home() {
  const stores = await prisma.store.findMany({ where: { isActive: true } });

  // PATRON KARARI (21 Mayıs): tek mağaza ise doğrudan ona git
  if (stores.length === 1) {
    redirect(`/magasins/${stores[0].id}`);
  }

  return (
    <main>
      <LocationChip />
      <CategoryStrip />
      <NearbyStores stores={stores} />
      <FeaturedProducts />
      <TrustSection />
    </main>
  );
}
```

**Cart UI değişikliği** (`src/components/cart/CartDrawer.tsx`, `/panier`):
- `activeStoreCount === 1` durumunda "Tu peux acheter chez un seul magasin à la fois" mesajı **gizlenir**
- `StoreMismatchDialog` JSX hâlâ render edilir ama tetiklenmesi imkânsız (tek store → mismatch yok)
- Backend `lib/cart/store-mismatch.ts` mantığı **dokunulmaz**

**Hesaplama**:
- Active store count nereden? `getStoreCount()` helper `src/lib/stores/count.ts` — Prisma cached read (5 dk in-memory, server-only). Tek mağaza launch senaryosunda her sayfa DB hit etmez.
- Helper Phase 9 owner dashboard'da da kullanılır (DRY ön-hazırlık).

**Doğrulama**:
- Seed 1 store + 1 store + 0 store senaryolarında manuel test
- Cart UI: 2 store seed → mismatch mesajı görünür; 1 store seed → görünmez
- `/` doğrudan store catalog'una git (status 307)

---

### 8.5 — Footer + Delivery Car Brand Asset
**Süre**: 1-2 gün
**Risk**: düşük

**Yeni dosya**:
- `src/components/brand/AlloMarcheCar.tsx` — SVG illustration component
  - Line-art Swiss şehir arabası (Renault Twingo / Smart EQ silüeti benzeri, jenerik)
  - AlloMarché logosu kapı panelinde
  - Plaka: "AM·1291"
  - Tek primary (kırmızı), tek nötr (krem), tek aksent (gold çizgi)

**`src/components/layout/Footer.tsx` yeniden yazılır**:
- 4 sütun layout (mobile: stack):
  - Kolon 1: Logo + tagline ("Le marché de votre quartier, livré.")
  - Kolon 2: Navigation (Catégories, Magasins, À propos)
  - Kolon 3: Yasal (Mentions légales, CGV, Confidentialité — Phase 13'te dolacak)
  - Kolon 4: Güven rozetleri grid (TWINT, CHF, Swiss Made, Retour gratuit)
- En altta: AlloMarcheCar SVG (centered, 200px width mobile / 320px desktop)
- Copyright + LanguageSwitcher

**Doğrulama**:
- SVG file size ≤ 8KB (gzipped) — optimize edilmiş
- Plaka "AM·1291" küçük detay olarak okunabilir kalır (zoom yaptığında)
- Tarayıcılarda SVG fill/stroke render farkı yok

---

### 8.6 — Bottom Navigation (App-like)
**Süre**: 1 gün
**Risk**: düşük

**Yeni dosya**:
- `src/components/layout/BottomNav.tsx` — mobile only (`md:hidden`), sticky bottom, 56px

**5 ikon (Lucide)**:
- `Home` → `/`
- `LayoutGrid` → `/categories`
- `ShoppingCart` → `/panier` (badge dinamik)
- `Receipt` → `/commandes`
- `User` → `/compte` (Phase 9'da gerçek sayfa, şimdilik `/login` veya placeholder)

**Layout entegrasyonu**:
- `(customer)/layout.tsx` → `<main className="pb-16 md:pb-0">` (bottom nav yüksekliği kadar padding)

**Erişilebilirlik**:
- ARIA label + active state (`text-roof-primary`)
- Hesaplama: badge count Zustand'dan hydrate, SSR placeholder 0

**Doğrulama**:
- iPhone SE (375×667) ve iPad'de davranış
- BottomNav arkasına içerik kaymıyor (safe-area-inset-bottom honored)

---

### 8.7 — i18n Genişletme
**Süre**: 0.5 gün
**Risk**: düşük

**Yeni namespace'ler** (4 locale × eşit içerik):
- `nav.*` — RoofHeader üst şerit + ana menü
- `bottomNav.*` — 5 ikon label
- `category.*` — chip strip + kategori sayfası
- `home.*` — nearby stores, featured, trust copy
- `trust.*` — TWINT, CHF, Swiss Made, retour
- `footer.*` — yeni footer linkleri

**Tek kurumsal kural**: hiçbir UI string hard-code edilmez. Kontrol: `grep -r "Catégories\|Boulangerie" src/components` → 0 sonuç (sadece messages/ içinde olmalı).

---

## 3. Verification Plan

### Otomasyon
- `npm run typecheck` — PASS
- `npm run lint` — PASS
- `npm run build` (clean cache) — PASS
- `prisma validate` + `prisma migrate status` — clean
- Smoke test: `/api/public/categories` 200, `/api/public/categories/boulangerie/products` 200, `priceCents` legacy alanı response'ta yok (grep doğrulaması)

### Manuel (Operator)
- Lighthouse mobile: Performance ≥85, Accessibility ≥95, SEO ≥90, BP ≥90
- 4 viewport (375 / 414 / 768 / 1440): roof header doğru clip-path
- Single-store senaryo: seed'de 1 store → `/` redirect → catalog
- Multi-store senaryo: seed'de 2 store → `/` Home render, store grid görünür
- Cart store-mismatch:
  - 1 store: mismatch dialog HİÇ açılmaz
  - 2 store: store A → store B add → dialog açılır
- Kategori chip bar: 44px tap target ölçü, scroll snap iOS + Android
- Locale switching: FR-CH → DE-CH → IT-CH → EN — chip label'ları + nav doğru çevirilir
- BottomNav: badge count Zustand state ile senkron
- WCAG AAA kontrast: roof-primary (#DA291C) üzerinde roof-cream (#FAF7F2) text ≥ 7:1 (devTools)

---

## 4. Riskler & Mitigasyon

| Risk | Olasılık | Etki | Mitigasyon |
|---|---|---|---|
| Roof clip-path Safari ≤14'te kırık | düşük | orta | `@supports (clip-path: polygon(...))` fallback: düz header |
| Single-store redirect → 2. mağaza eklenirken cache invalidation | orta | düşük | `getStoreCount()` cache TTL 5dk; admin yeni store create endpoint'inde manuel invalidate |
| Cart UI'da mismatch mesajı yanlış gizleniyor | düşük | yüksek | Test: 2 store seed ile manuel race; helper unit test |
| Patron logo onayı geciken → tasarım sprint kayar | orta | orta | AlloMarcheLogo skeleton (text-only) ile başla; SVG sonra swap |
| Lucide ikon adı seed'de yanlış (typo) → null render | düşük | düşük | Compile-time mapping: `iconName as keyof typeof LucideIcons` enforce |
| Kategori sayfası multi-store aggregate yavaş (50+ store) | düşük | düşük | YAGNI — şu an 2 store. Phase 13'te ölçülür, gerekirse Postgres FTS / index |

---

## 5. Plan Dışı (Phase 8'de YAPILMAYAN)

- ❌ Push notification altyapısı
- ❌ Service Worker / advanced PWA caching
- ❌ Search autocomplete (sadece basic text search korunur)
- ❌ GPS / geolocation ("yakınımdaki" sadece location chip, gerçek geo Phase 10)
- ❌ Animation library (framer-motion) — CSS transition yeterli (patron onayı yoksa eklenmez)
- ❌ Pull-to-refresh
- ❌ Skeleton loading "shimmer" animation (sabit gray yeterli)

---

## 6. Faz Sonu Çıktıları (Acceptance)

- [ ] `roadmap.md` Phase 8 satırına yeşil ✅ işareti
- [ ] `phase_8_raporu.md` oluşturuldu (gerçekleşen süre, plan'dan sapmalar, operator manuel test sonuçları)
- [ ] `PROJECT_STATE.md`'ye Phase 8 entry eklendi
- [ ] Yeni Category schema bir migration dosyası olarak commit edildi
- [ ] Production build artifact size delta ≤ +50KB (gzipped)
- [ ] Hiçbir Phase 3–7 dosyası değişmedi (`git diff --stat` ile doğrulama)
