# Phase 7 Tamamlandı: Sepet & Checkout

> **Tarih**: 21 Mayıs 2026
> **Süre**: Tek oturum (~4 saat)
> **Önceki**: Phase 6 (Müşteri Kataloğu)
> **Sonraki**: Phase 8 (Mağaza Sahibi Dashboard)

Phase 7 ile platform **ilk kez sipariş alabilen** versiyona ulaştı. Müşteri sepete ürün ekleyebilir, checkout'tan geçebilir, sipariş oluşturabilir, sipariş geçmişini görüntüleyebilir, tek bir siparişin mevcut durumunu görebilir. Otomatik testler (TypeCheck, Lint, Build) sıfır hatayla geçti. 5 otomasyona uygun smoke test geçti; geri kalan kriterler manuel reçetede.

---

## Yapılan Değişiklikler

### 🔧 7-1: Stock-status Helper Extract (Phase 6 borcu kapatıldı)
**Yeni dosya:** [src/lib/products/stock-status.ts](../src/lib/products/stock-status.ts)
- `deriveStockStatus(mode, onHand, lowThreshold): StockStatus` — tek modülde
- Phase 6'da **4 duplikasyon** vardı (plan'da 2 demiştim — gerçekte: 2 public API endpoint + 2 customer page)
- 4 dosya import edip lokal kopyaları kaldırdı
- `badges.tsx` `StockStatus` type'ını helper'dan re-export ediyor (geriye dönük uyumlu)
- Phase 7'de cart validation ve order creation da aynı helper'ı kullanıyor — drift bug class'ı kapandı

### 🛒 7-2: Cart Store (Zustand + localStorage)
**Yeni paket:** `zustand@5.0.2` (exact pin, freeze policy uyumlu)

**Yeni dosyalar (4):**
- [src/lib/cart/types.ts](../src/lib/cart/types.ts) — `CartItem`, `CartState`, `CartActions`, `computeTotals(state)`
- [src/lib/cart/store.ts](../src/lib/cart/store.ts) — Zustand store + `persist` middleware (localStorage key `swiss-marketplace.cart.v1` — versiyon prefix gelecek migration için)
- [src/lib/cart/store-mismatch.ts](../src/lib/cart/store-mismatch.ts) — `StoreMismatchError` + `isStoreMismatchError` type guard

**Tek-mağaza invariant:** `storeId` ilk add'de set edilir, `clear()` çağrılana kadar locked. Farklı mağaza ürün eklenmek istenirse `StoreMismatchError` throw — UI yakalar.

**`"use client"` direktifi** modülde — server'dan import edilirse compile-time hata. Cart asla server'a değmiyor; checkout'ta payload server'a gidip her şey **yeniden valide** ediliyor.

### 🎨 7-3: Cart UI
**Yeni dosyalar (4):**
- [src/components/cart/AddToCartButton.tsx](../src/components/cart/AddToCartButton.tsx) — iki-state (idle / "added" 1.5s flash), `out_of_stock` → disabled, Link içinde click conflict önlenmiş (`e.preventDefault + stopPropagation`)
- [src/components/cart/StoreMismatchDialog.tsx](../src/components/cart/StoreMismatchDialog.tsx) — confirm dialog (shadcn Dialog), iptal/onayla, onayda `cart.clear()` + retry
- [src/components/cart/CartButton.tsx](../src/components/cart/CartButton.tsx) — Navbar trigger + drawer host, item count badge (99+ overflow), hydration-safe (mounted gate)
- [src/components/cart/CartDrawer.tsx](../src/components/cart/CartDrawer.tsx) — Radix Dialog primitives ile slide-in (md+ sağdan, <md alttan sheet). shadcn Sheet eklemek yerine doğrudan Radix kullanıldı — minimal dependency

**Yeni sayfa:** [src/app/(customer)/panier/page.tsx](../src/app/(customer)/panier/page.tsx) — tam-sayfa cart, mobile için ideal

**Navbar güncelleme:** [src/components/layout/Navbar.tsx](../src/components/layout/Navbar.tsx) — desktop nav'a `CartButton`, mobile hamburger'ın yanına `CartButton` (iki yerde)

**ProductCard güncelleme:** [src/components/products/ProductCard.tsx](../src/components/products/ProductCard.tsx) — `storeName` prop'u eklendi, fiyat altına `AddToCartButton compact`

**Ürün detay sayfası güncelleme:** [src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx](../src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx) — disabled mock button yerine gerçek `AddToCartButton`

### 🗄️ 7-4: Schema Migration — `OrderStatusLog`
**Dosyalar:**
- [prisma/schema.prisma](../prisma/schema.prisma) — `OrderStatusLog` model + Order.statusLogs back-relation
- [prisma/migrations/20260520215340_add_order_status_log/](../prisma/migrations/20260520215340_add_order_status_log/) — yeni migration

**Şema:**
- `fromStatus: OrderStatus?` (null = initial PENDING birth event)
- `toStatus: OrderStatus`
- `actor: String` (format: `"customer:<id>"`, `"store_owner:<id>"`, `"courier:<id>"`, `"system:<reason>"`)
- `reason: String?`
- Append-only, MarginAuditLog ile aynı pattern
- İndeks: `(orderId, createdAt)` + `(createdAt)` global admin görünümü için

### 🛠 7-5: Checkout Sayfası
**Yeni dosyalar (2):**
- [src/app/(customer)/checkout/page.tsx](../src/app/(customer)/checkout/page.tsx) — server wrapper: auth gate (anonim → /login redirect), User.address + PlatformConfig fetch, prefill normalize
- [src/app/(customer)/checkout/_components/CheckoutForm.tsx](../src/app/(customer)/checkout/_components/CheckoutForm.tsx) — client form: recipient/address/note (200 char) + sepet özet + POST /api/orders + hata kodlarını localized mesaja map

**UX detayları:**
- `User.address` pre-fill (kullanıcı düzenleyebilir, "başkası için sipariş" senaryosu desteklenir)
- `User.name` → recipientName default, `User.phone` → recipientPhone default
- Hata kodları (cart_empty, multi_store_cart, product_unavailable, insufficient_stock, price_mismatch, invalid_payload, unauthorized, internal_error) `checkout.errors.*` namespace'ten localized

### 🔥 7-6: Order Creation API + Atomic Transaction
**Yeni dosyalar (4):**
- [src/server/orders/types.ts](../src/server/orders/types.ts) — DTO'lar + 6 domain error class (`OrderError` base + `CartEmptyError`, `MultiStoreCartError`, `ProductUnavailableError`, `InsufficientStockError`, `PriceMismatchError`, `InvalidPayloadError`)
- [src/server/orders/create.ts](../src/server/orders/create.ts) — pure pipeline, tek transaction içinde
- [src/app/api/orders/_lib/respond.ts](../src/app/api/orders/_lib/respond.ts) — orders API response/error helpers (`details` ile spesifik bilgi sızdırmadan UI'a productId/price/stock geçer)
- [src/app/api/orders/route.ts](../src/app/api/orders/route.ts) — POST (create) + GET (kullanıcının siparişleri, cursor pagination)
- [src/app/api/orders/[orderId]/route.ts](../src/app/api/orders/[orderId]/route.ts) — GET tek sipariş (ownership check, mismatch → 404)

**Atomic transaction (yedi adım):**
1. Store exists + active (currency çıkar)
2. Tüm ürünleri tek sorgu (productIds in)
3. Per-item validation: existence + price match + stock check (derive helper)
4. Server-side total (`itemsSubtotalCents + deliveryFeeCents` from PlatformConfig)
5. Stock decrement **conditional update** (`stockOnHand >= quantity` WHERE clause — race-safe; affected count !== 1 ise InsufficientStock throw)
6. `Order.deliveryAddress` JSON snapshot (mutable User.address'e bağlı değil — frozen)
7. Order + OrderItem rows + initial `OrderStatusLog` (`fromStatus: null, toStatus: PENDING, actor: "customer:<id>"`)

**Güvenlik:**
- `assertSameOrigin(req)` POST'ta
- `requireUser()` her endpoint'te (POST + GET'ler)
- Ownership check her GET [orderId]'de — başkasının sipariş ID'sini URL'ye yazınca 404 (existence leak yok)

### 🤖 7-7: Order Status Transition Engine
**Yeni dosya:** [src/server/orders/transitions.ts](../src/server/orders/transitions.ts)

**Pure state machine:**
- `canTransition(from, to): boolean` — UI guards için (hangi butonlar render edilsin)
- `nextStates(current): readonly OrderStatus[]` — owner/admin UI helper
- `applyTransition(tx, args): Promise<{from, to}>` — transaction içinde Order.status update + OrderStatusLog insert
- Conditional update ile optimistic concurrency (başka bir writer status değiştirdiyse `IllegalTransitionError`)

**Domain error'lar:** `IllegalTransitionError` (409 Conflict mapping önerilir), `OrderNotFoundError`

**Phase 7'de KULLANILMAZ** — sadece motor yazılır. Initial PENDING log create.ts içinde direkt insert (engine değil, çünkü "birth event" özel). Phase 8 owner kabul + Phase 9 kurye dispatch bu engine'i kullanacak.

### 📄 7-8: Sipariş Sayfaları
**Yeni dosyalar (4):**
- [src/app/(customer)/commandes/layout.tsx](../src/app/(customer)/commandes/layout.tsx) — auth gate (anonim → /login redirect)
- [src/app/(customer)/commandes/page.tsx](../src/app/(customer)/commandes/page.tsx) — kullanıcının sipariş listesi (20 sayfa), status pill + total
- [src/app/(customer)/commandes/[orderId]/page.tsx](../src/app/(customer)/commandes/[orderId]/page.tsx) — sipariş detay + status + items + adres + note. Manuel refresh linki (real-time YOK — Phase 9). Defensive `parseAddress` (legacy row shape için)
- [src/app/(customer)/commandes/[orderId]/confirmation/page.tsx](../src/app/(customer)/commandes/[orderId]/confirmation/page.tsx) — checkout sonrası landing, success state + Track / My Orders CTAs

**Status pill renkleri:** semantic (PENDING=amber, ACCEPTED/PREPARING=blue, OUT_FOR_DELIVERY=indigo, DELIVERED=emerald, CANCELLED=red)

### 🌍 7-9: i18n Çevirileri (4 dil × cart + checkout + order)
**Güncellenen dosyalar:** `messages/{fr-CH,de-CH,it-CH,en}.json`

**Eklenen namespace'ler:**
- `cart.*` (16 anahtar) — close, fromStore, increment, decrement, itemCount (plural), storeMismatch*, viewFullCart, subtotal
- `checkout.*` (24 anahtar) — title, recipient/address/note + 8 error code
- `order.*` (15 anahtar) — myOrders, noOrders, orderNumber, placedAt, items, deliveryFee, total, refresh, confirmation*, viewOrder, trackOrder, deliveryAddress + 6 status label (PENDING/ACCEPTED/PREPARING/OUT_FOR_DELIVERY/DELIVERED/CANCELLED)

**Plan'dan sapma:** Adım 9 plan'da en sonda idi; pratikte rolling i18n yaptım (cart key'leri Adım 3'te, checkout/order key'leri Adım 5 öncesi). Sebep: next-intl hardcoded string'i tolere etmiyor, key kullanıldığında dosyada bulunmalı.

---

## 🐛 Süreç Olayları

**Olay 1 — `prisma generate` file lock**
Migration sonrası `prisma generate` çalıştırırken dev server hala arka planda çalışıyordu — Windows'ta `query_engine-windows.dll.node` dosyası lock'ta. `pkill` Windows'ta yok; `taskkill /F /IM node.exe` ile çözüldü. Phase 7 raporundan ders: dev sunucu açıkken Prisma migration sonrası generate planlanan iş.

**Olay 2 — Adım sıra değişikliği**
Plan'da Adım 6 (Order API) → Adım 7 (transition engine) sıralanmıştı. Pratikte transition engine pure (DB yok, hızlı), Adım 6 onu import edebilir — önce 7, sonra 6 yapıldı. Plan akışı bozulmadı, sadece yerel optimizasyon.

**Olay 3 — Adım 9 (i18n) rolling**
Plan'da en sonda tek adım, pratikte iki bölüm: cart key'leri Adım 3 sırasında, checkout+order key'leri Adım 5 öncesi. next-intl runtime'da missing key tolere etmediği için ileri taşımak gerekti.

**Olay 4 — Plan'da 2, gerçekte 4 stock-status duplikasyonu**
Phase 6 raporunda "2 duplikasyon" demiştim. Phase 7 başlarken grep ile baktım — gerçekte **4 yerde** (`badges.tsx` type tanımı + 2 public API endpoint + 2 customer page = 5 dosyada, ama type kısmı zaten paylaşılıyordu). Extract sonuçta 4 implementation kopyasını sildi, type'ı tek noktada konsolide etti.

---

## Doğrulama Sonuçları

### Otomatik (yapıldı — hepsi geçti)

| # | Adım | Sonuç |
|---|---|---|
| 1 | `npm run typecheck` | ✅ 0 hata |
| 2 | `npm run lint` | ✅ 0 hata, 0 warning |
| 3 | `prisma migrate dev --name add_order_status_log` | ✅ Temiz |
| 4 | `npm run build` (clean cache) | ✅ 12/12 page, 26 route, hepsi dynamic |
| 5 | Anonim POST /api/orders | ✅ 401 unauthorized |
| 6 | Anonim GET /api/orders | ✅ 401 unauthorized |
| 7 | Cross-origin POST /api/orders | ✅ 403 forbidden |
| 8 | Anonim /checkout | ✅ 307 redirect → /login?callbackUrl=/checkout |
| 9 | Anonim /commandes | ✅ 307 redirect → /login?callbackUrl=/commandes |

### Manuel (operator çalıştıracak)

Aşağıdaki testler login session + multi-step UI flow gerektiriyor — otomasyon için aşırı complex. Patron veya QA dev sunucuyu çalıştırıp manuel doğrulamalı:

| # | Test | Beklenen |
|---|---|---|
| M1 | Login (admin@... veya yeni user) → ürün detay → Sepete Ekle | Navbar'da CartButton badge "1" görünür |
| M2 | İlk ürünü A mağazasından sepete, sonra B mağazasından sepete eklemeye çalış | StoreMismatchDialog açılır; iptal → sepet korunur; onayla → sepet temizlenir, B ürünü eklenir |
| M3 | Sepetli sayfayı refresh | Sepet localStorage'dan hidrate olur, badge sayısı korunur |
| M4 | Mobile viewport (375px) → CartButton → drawer bottom sheet | Alttan slide-up, max %85 viewport |
| M5 | `/checkout` POST'tan sonra → confirmation sayfası | URL `/commandes/[id]/confirmation`, sepet boş, çek/sipariş özeti görünür |
| M6 | DB doğrulama (Order/OrderItem/OrderStatusLog/Product) | Order satırı oluştu, items snapshot doğru, OrderStatusLog'da `fromStatus: null, toStatus: PENDING, actor: "customer:<userId>"`, Product.stockOnHand decrement |
| M7 | **Atomic stok testi:** İki tarayıcı sekmesinde aynı son stoğu ister → her ikisini hızla POST | Biri 201 created, diğeri 400 `insufficient_stock` (details: available, requested) |
| M8 | **Price mismatch:** Sepete 5 CHF ürün, admin paneli ile fiyatı 6 CHF yap, POST | 400 `price_mismatch` (details: serverPriceCents, claimedPriceCents) |
| M9 | `/commandes` (login'li) | Kendi siparişleri listesi, status pill, total |
| M10 | `/commandes/<başkasının-orderId>` URL'ye yaz | 404 (existence leak yok) |
| M11 | `/commandes/[id]` "Yenile" linki | Sayfa reload, status mevcut değeri gösterir |
| M12 | Dil değişimi (cookie DE-CH) → checkout sayfası | Almanca metinler ("Empfänger", "Strasse und Nummer", error mesajları) |

---

## 📂 Dosya İnventarı

**Yeni dosyalar (24):**

| Modül | Dosya |
|---|---|
| Stock helper | `src/lib/products/stock-status.ts` |
| Cart (lib) | `src/lib/cart/types.ts`, `store.ts`, `store-mismatch.ts` |
| Cart (UI) | `src/components/cart/{AddToCartButton,StoreMismatchDialog,CartButton,CartDrawer}.tsx` |
| Cart sayfa | `src/app/(customer)/panier/page.tsx` |
| Orders (server) | `src/server/orders/{types,create,transitions}.ts` |
| Orders (API) | `src/app/api/orders/{_lib/respond,route}.ts`, `src/app/api/orders/[orderId]/route.ts` |
| Checkout | `src/app/(customer)/checkout/{page,_components/CheckoutForm}.tsx` |
| Commandes | `src/app/(customer)/commandes/{layout,page}.tsx`, `[orderId]/{page,confirmation/page}.tsx` |
| Migration | `prisma/migrations/20260520215340_add_order_status_log/migration.sql` |

**Değişen dosyalar (8):**
- `prisma/schema.prisma` — OrderStatusLog model + Order.statusLogs
- `src/components/products/badges.tsx` — StockStatus re-export
- `src/components/products/ProductCard.tsx` — storeName prop + AddToCartButton entegre
- `src/app/(customer)/magasins/[storeId]/page.tsx` — ProductCard storeName geçişi
- `src/app/(customer)/magasins/[storeId]/produits/[productId]/page.tsx` — disabled mock → AddToCartButton
- `src/app/api/public/stores/[storeId]/products/route.ts` — deriveStockStatus import (duplikasyon silindi)
- `src/app/api/public/stores/[storeId]/products/[productId]/route.ts` — aynı
- `src/components/layout/Navbar.tsx` — CartButton iki yere
- `messages/{fr-CH,de-CH,it-CH,en}.json` — cart/checkout/order namespace'leri
- `package.json` — `zustand@5.0.2` exact pin

**Yeni paket:** `zustand@5.0.2` (frozen-deps policy uyumlu, exact pin)

---

## 🎯 Plan'dan Sapmalar (CTO authority, dokümante edildi)

| # | Sapma | Gerekçe |
|---|---|---|
| S1 | Adım 6 ↔ Adım 7 sıra değişikliği | Pure transition engine önce, Adım 6 onu kullanır |
| S2 | i18n rolling (Adım 9 → Adım 3 + Adım 5 öncesi) | next-intl hardcoded string'i kabul etmez |
| S3 | shadcn Sheet eklemek yerine Radix Dialog primitives ile özel CartDrawer | Minimal dependency, aynı a11y (focus trap, Esc, body lock) |
| S4 | Phase 6 raporunda "2 duplikasyon" demişim, gerçekte 4 | Şimdi 4 hepsi temizlendi |
| S5 | Initial PENDING log create.ts içinde direkt insert (transition engine kullanılmadı) | "Birth event" semantic olarak status transition değil — daha temiz |
| S6 | Customer manual refresh `<a>` linki (form değil) | Form-based POST-to-self over-engineered; Phase 9 SSE/Pusher real-time için bekleyecek |

---

## 🔮 Phase 7 Sonrası Görünüm

Platform artık **"soft launch"** yapabilir:

1. Patron CLI script ile gerçek mağazasını ekler (Phase 12-C)
2. Bir müşteri olarak sipariş açar (test akışı)
3. DB'de `Order` + `OrderItem` + `OrderStatusLog` kayıtlı
4. Mağaza sahibi olarak Phase 8'i bekler — sipariş kabul UI

**Phase 8'in girdisi hazır:**
- `/api/owner/me` zaten var (Phase 5)
- Order tablosunda `storeId` ile filtreleme ile gelen siparişler listelenir
- `transitions.ts` `applyTransition()` ile owner status update yapacak
- `OrderStatusLog` tarihi log için hazır

---

## Borçlar (Phase 8/9/12'ye)

| Borç | Hedef phase | Notlar |
|---|---|---|
| Real-time order status (SSE/Pusher) | Phase 9 | Kurye + canlı takip ile birlikte K-2 karar verilecek |
| Cart abandonment analytics | Phase 11 | DB cart migration gerekirse multi-device sync ile beraber |
| Public API rate limit | Phase 12 | Redis-tabanlı, monitoring metriği gerektirirse |
| Min sipariş tutarı / max sepet limiti | Phase 8 | Mağaza-bazlı `Store.minOrderCents` |
| Mağaza-bazlı delivery fee override | Phase 8 | `Store.deliveryFeeCents` (şimdi PlatformConfig global) |
| STRICT stockReserved pipeline | Phase 10+ | Cart-time reservation, race koruması daha sıkı |
| Sipariş iptal etme UI (müşteri tarafı) | Phase 8/11 | transitions motor hazır, sadece UI |
| PDF fatura | Phase 10 | Ödeme entegrasyonu ile |
| Email/SMS sipariş bildirimi | Phase 11 | bildirim katmanıyla |
