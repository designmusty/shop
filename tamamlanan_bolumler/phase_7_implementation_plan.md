# Phase 7: Sepet & Checkout (Implementation Plan)

> **Tarih**: 20 Mayıs 2026
> **Sorumlu**: Senior Full-Stack / Backend Architect
> **Tahmini Süre**: 2-3 hafta
> **Önkoşul**: Phase 6 tamamlandı ✅
> **Sonraki**: Phase 8 (Mağaza Sahibi Dashboard)

---

## 🎯 Hedef Tanımı

Phase 7, platformun **ilk kez para alabilen** versiyonunu üretir. Müşteri:
1. Ürünleri sepete ekleyebilir (anonim destekli)
2. Checkout flow'da teslimat adresi girebilir
3. Sipariş oluşturabilir (stok düşülür, fiyat snapshot'ı alınır)
4. Sipariş onay sayfasını görür
5. "Siparişlerim" listesini görüntüleyebilir (login'li kullanıcılar)
6. Tek bir siparişin **mevcut** durumunu görür (real-time YOK — Phase 9)

**Önemli sınır:** Bu phase'de **ödeme entegrasyonu yok** (Phase 10 — Stripe/TWINT). Sipariş şu an "ödeme bekleniyor" anlamında değil, **"COD/mağaza tarafında fatura"** modelinde — patron istediği zaman ödeme akışı eklenir.

**Önemli sınır 2:** Mağaza sahibi sipariş kabul UI'sı yok (Phase 8). Sipariş `PENDING` durumunda kalır, status transition motor yazılır ama UI'sı Phase 8'e ait.

---

## 👥 Patron / İşletme Özeti

- **Kazanım:** Platform ilk kez "sipariş alabilir". Patron kendi mağazasında test sipariş açabilir, DB'de Order/OrderItem doğru kaydedildiğini görebilir.
- **Risk Yönetimi:** Stok decrement atomic (transaction) — overselling yok. Fiyat snapshot doğru — sipariş sonrası fiyat değişse bile geçmiş bozulmaz.
- **Süre Etkisi:** Phase 7 sonunda **gerçek satış akışı** baştan sona test edilebilir (mağaza kabul UI hariç).

---

## 🔑 Plan Oturumunda Karara Bağlanan Maddeler

| Konu | Karar | Gerekçe |
|---|---|---|
| **K-1: Cart state** | Zustand + localStorage + **checkout-time server validate** | Hız, anonim kullanıcı, YAGNI (multi-device sync Phase 11'e ertelendi) |
| **K-2: Real-time** | **Phase 9'a ertelendi** | Phase 7'de status değiştiren aktör yok (mağaza UI Phase 8, kurye Phase 9). Müşteri takip sayfası "sayfa açıldığında current status + manuel refresh" |
| **Ödeme** | **Phase 10'a ertelendi** | Sipariş şimdilik COD/fatura modeli — Stripe Phase 10 |
| **Mağaza kabul UI** | **Phase 8'e ertelendi** | Phase 7'de transition motor yazılır, UI sonra |
| **Tek mağaza per sipariş** | Spec gereği — sepete farklı mağaza ürün eklenince uyarı + onayla sepet temizle | Marketplace tasarımı; multi-store cart Phase 10+ |

---

## 🏗️ Mimari Genel Bakış

```
[Customer browse]
    ↓
[ProductCard "Sepete Ekle" butonu]
    ↓ (client)
[Zustand cart store] → localStorage persist
    ↓
[Cart drawer / /panier sayfası]
    ↓ "Devam Et"
[Checkout sayfası: adres + özet]
    ↓ "Siparişi Oluştur"
[POST /api/orders] → atomic transaction:
    1. Server-side validate: stok + fiyat (Phase 6 derive helper'ı kullan)
    2. Stok decrement (SOFT mode için stockOnHand -=)
    3. Order + OrderItem rows + priceAtPurchaseCents snapshot
    4. deliveryAddress JSON snapshot
    ↓
[/commandes/[orderId]/confirmation]
    ↓
[/commandes/[orderId]] ← müşteri takip sayfası (current status + manuel refresh)
[/commandes] ← müşteri sipariş listesi (login'li)
```

---

## 🆕 Schema Değişiklikleri

### `User.address` field — ZATEN MEVCUT ✅
Schema kontrol edildi (`prisma/schema.prisma:192`): `address Json?` zaten var.
Shape: `{ line1, line2?, postalCode, city, country, lat?, lng? }` (yorum'da belirtilmiş).
Order.deliveryAddress aynı shape + `recipientName` + `recipientPhone` ekler (checkout form'undan).

**Migration GEREKMİYOR.** Phase 7 sadece bu field'ı kullanır: ilk siparişte form'dan doldurulur, sonraki siparişlerde pre-fill kaynağı olur.

### `OrderStatusLog` tablosu (yeni) — Phase 7'de ✅ (plan oturumu kararı)
Append-only audit trail. MarginAuditLog ile aynı pattern.
```
model OrderStatusLog {
  id        String      @id @default(cuid())
  orderId   String
  fromStatus OrderStatus?  // null = initial PENDING (order creation)
  toStatus   OrderStatus
  actor      String       // "customer", "store_owner:<id>", "system:<reason>"
  reason     String?
  createdAt  DateTime @default(now())
  order      Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  @@index([orderId, createdAt])
}
```

**Phase 7 kullanımı:** Order creation transaction'ında ilk PENDING log atılır (`actor: "customer"`). Phase 8/9'da status değişimleri eklendikçe geçmiş zenginleşir. Şimdi tabloyu yarat = sonra eksik tarih sorunu yok.

**Order modeline back-relation:** `statusLogs OrderStatusLog[]` eklenmeli (minimal Order modeli değişikliği).

---

## 📋 İş Paketleri ve Adımlar

### Adım 1: Stock-status helper extract (Phase 6 borcu)
**Yeni dosya:** `src/lib/products/stock-status.ts`
- Phase 6'da public API + store detail page'inde duplike olan `deriveStockStatus()` fonksiyonu tek modüle taşınır
- 3 import noktası güncellenir
- Phase 7'de cart validation ve order creation'ın da kullanacağı tek kaynak

### Adım 2: Cart Store (Zustand)
**Yeni dosyalar:**
- `src/lib/cart/store.ts` — Zustand store: `items[]`, `storeId` (tek-mağaza kuralı), `addItem`, `removeItem`, `updateQuantity`, `clear`, `setStore`
- `src/lib/cart/types.ts` — `CartItem` shape: `productId`, `name`, `imageUrl`, `unitPriceCents`, `quantity`, `currency`
- `src/lib/cart/persist.ts` — localStorage hydrate/dehydrate
- `src/lib/cart/store-mismatch.ts` — farklı mağaza ürün eklenince exception (UI yakalar, dialog gösterir)

**Persist key:** `swiss-marketplace.cart.v1` — versioning ile gelecek schema değişikliği uyumluluk

### Adım 3: Cart UI
**Yeni dosyalar:**
- `src/components/cart/CartDrawer.tsx` — sticky right drawer, mobile bottom-sheet
- `src/components/cart/CartButton.tsx` — Navbar'a eklenecek (badge: item count)
- `src/components/cart/StoreMismatchDialog.tsx` — "Farklı mağaza — sepeti temizleyelim mi?" onay diyaloğu
- `src/components/products/AddToCartButton.tsx` — ProductCard ve ürün detay sayfasında kullanılır
- `src/app/(customer)/panier/page.tsx` — tam sayfa sepet (mobile dostu)

**Navbar güncelleme:** mevcut Navbar.tsx'e CartButton eklenir

### Adım 4: Schema Migration — `OrderStatusLog` + Order back-relation
**User.address:** Zaten var, migration gerekmiyor (yukarıda netleştirildi).

**Yeni:** `OrderStatusLog` modeli + `Order.statusLogs` back-relation.
- `prisma/schema.prisma` — yukarıdaki tablo eklenir
- `prisma migrate dev --name add_order_status_log`
- Sadece bu migration; başka schema değişikliği yok

**Checkout form (Adım 5'te):** ilk siparişte `User.address` boşsa form sıfırdan, sonraki siparişlerde pre-fill. `recipientName` defaults to `user.name`, `recipientPhone` defaults to `user.phone`. Kullanıcı düzenleyebilir (başkası için sipariş).

### Adım 5: Checkout Sayfası
**Yeni dosyalar:**
- `src/app/(customer)/checkout/page.tsx` — login zorunlu (yoksa `/login?callbackUrl=/checkout`)
- Form: recipient name/phone + adres + opsiyonel sipariş notu
- Sağ tarafta: sepet özeti (items + total + delivery fee) — donmuş, anlık fiyat
- "Siparişi Oluştur" butonu → POST `/api/orders`
- shadcn `Card`, `Input`, `Label`, `Button` kullanılır

### Adım 6: Order Creation API
**Yeni dosyalar:**
- `src/app/api/orders/route.ts` — POST: yeni sipariş; GET: kullanıcının siparişleri
- `src/app/api/orders/[orderId]/route.ts` — GET: tek sipariş detay (ownership check)
- `src/server/orders/create.ts` — pure logic: cart validate + stock decrement + order create, atomic
- `src/server/orders/types.ts` — Order DTO'lar

**Validation katmanı (KRİTİK):**
1. Cart payload (server'a gönderilen): productId + quantity + claimed unit price
2. Server her item için DB lookup: `product.isActive`, `product.store.isActive`, `product.calculatedPriceCents` claimed price'a EŞIT mi
3. Stock check: `stockMode` ve `stockOnHand - stockReserved` >= quantity
4. Farklı mağaza karışmamalı (storeId tek olmalı)
5. Delivery fee: `PlatformConfig.defaultDeliveryFeeCents`
6. Total = sum(unitPrice × qty) + deliveryFee

**Atomic transaction:**
```
prisma.$transaction(async (tx) => {
  // 1. Re-validate inside transaction (avoid TOCTOU)
  // 2. Update Product.stockOnHand for each item (SOFT mode)
  // 3. Create Order with totalCents + deliveryAddress snapshot
  // 4. Create OrderItem rows with priceAtPurchaseCents + productNameSnapshot
  // 5. (Optional) Create OrderStatusLog with toStatus=PENDING, actor="customer"
})
```

**Hata kodları:**
- `cart_empty` (400)
- `multi_store_cart` (400)
- `product_unavailable` (400, details: which productId)
- `insufficient_stock` (400, details: which productId, available qty)
- `price_mismatch` (400, details: server vs claimed) — kullanıcıya "fiyat güncellendi, lütfen sepeti yenileyin"
- `unauthorized` (401)

### Adım 7: Order Status Transition Engine
**Yeni dosya:** `src/server/orders/transitions.ts`
- Pure state machine: izin verilen geçişler
- Tüm geçişlerin tek noktada validate edildiği fonksiyon: `canTransition(current, target): boolean`
- `applyTransition(orderId, target, actor, reason): Promise<Order>` — transaction içinde Order.status update + OrderStatusLog insert (varsa)

**State machine:**
```
PENDING → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
         ↓           ↓
       CANCELLED   CANCELLED  (PENDING/ACCEPTED/PREPARING'den iptal)
```

**Phase 7'de KULLANIM YOK** — sadece motor yazılır. Phase 8'de owner dashboard, Phase 9'da kurye/admin kullanır.

### Adım 8: Sipariş Sayfaları
**Yeni dosyalar:**
- `src/app/(customer)/commandes/[orderId]/confirmation/page.tsx` — "Siparişiniz alındı" + sipariş numarası + özet + "Takip Et" linki
- `src/app/(customer)/commandes/[orderId]/page.tsx` — tek sipariş detay + current status + manuel "Yenile" butonu (real-time YOK)
- `src/app/(customer)/commandes/page.tsx` — login'li kullanıcının siparişleri listesi (cursor pagination)

**Auth:** `commandes/*` tamamı login zorunlu. Layout'ta middleware check veya server component'te `requireUser()`.

### Adım 9: i18n Çevirileri
4 dile (FR-CH default + DE-CH + IT-CH + EN) ek anahtarlar:
- `cart.*` — item count, remove, total, empty, storeMismatch
- `checkout.*` — recipient, address, deliveryFee, placeOrder, errors
- `order.*` — confirmation, status labels (zaten var), trackingTitle

---

## 🧪 Doğrulama Planı

| # | Kriter | Beklenen |
|---|---|---|
| 1 | `npm run typecheck` | 0 hata |
| 2 | `npm run lint` | 0 hata |
| 3 | `prisma migrate dev` (gerekirse) | Temiz, idempotent |
| 4 | `npm run build` (clean cache) | Tüm yeni route'lar dynamic |
| 5 | Cart store unit testi: storeMismatch | İkinci mağaza ürün eklenince exception |
| 6 | Cart persist | Sayfayı refresh et → sepet duruyor |
| 7 | Cart drawer mobile | iPhone SE 375px viewport — bottom sheet, dokunma alanı ≥44px |
| 8 | Checkout sayfası anonim | `/checkout` → `/login?callbackUrl=/checkout` redirect |
| 9 | Order creation happy path | Login → ürün ekle → checkout → /commandes/[id]/confirmation. DB'de Order + OrderItem doğru, stockOnHand decrement, priceAtPurchaseCents snapshot |
| 10 | **Atomic stok kontrolü** | 2 paralel POST aynı son stoğu ister → biri başarılı, biri `insufficient_stock` |
| 11 | **Price mismatch detection** | Sepet 5 CHF gösteriyor, admin paneli 6 CHF'e çıkardı, POST → `price_mismatch` |
| 12 | Multi-store cart reddi | Sepete A mağazasından, sonra B mağazasından ürün ekle → mismatch dialog |
| 13 | Order status transition motor | Unit test: `canTransition(PENDING, DELIVERED)` → false; `canTransition(PENDING, ACCEPTED)` → true |
| 14 | Siparişlerim listesi | Login'li → `/commandes` → kendi siparişlerini görür; başkasının orderId'sini URL'ye yazsa → 404 |
| 15 | i18n | DE-CH cookie → checkout sayfası Almanca; FR-CH default fallback çalışıyor |
| 16 | Manuel refresh | `/commandes/[id]` sayfasında "Yenile" butonu → mevcut status (Phase 8'siz statik PENDING) |

---

## ⛔ Bu Faz Kapsamı DIŞINDA

- **Ödeme** → Phase 10 (Stripe/TWINT)
- **Mağaza sahibi sipariş kabul UI** → Phase 8
- **Kurye atama + canlı takip** → Phase 9
- **Real-time order status (SSE/Pusher)** → Phase 9 (K-2 ertelendi)
- **Multi-device cart sync** → Phase 11 (cart abandonment ile birlikte gerekirse)
- **Email/SMS sipariş bildirimi** → Phase 11
- **Mağaza açılış saatleri kontrolü** → Phase 9 (StoreHours modeli orada)
- **Min sipariş tutarı / max sepet limiti** → Phase 8 (mağaza-bazlı ayar olmalı)
- **Sipariş iptal etme UI (müşteri tarafı)** → Phase 8 (transition motoru hazır, UI Phase 8/11)
- **Cart abandonment email** → Phase 11
- **PDF fatura** → Phase 10

---

## ✅ Karara Bağlanan Maddeler (plan onay oturumunda)

| Konu | Karar |
|---|---|
| `OrderStatusLog` tablosu | **Phase 7'de yaratılır**, Order creation transaction'ında initial PENDING log atılır. `actor: "customer"`. |
| `User.address` field | **Zaten mevcut** (schema:192). Migration gerekmiyor. Pre-fill için kullanılır. |
| Sipariş notu max uzunluk | **200 karakter** (tweet uzunluğu — mobile-friendly, abuse koruması). Validation client-side + server-side. |
| `PlatformConfig.defaultDeliveryFeeCents` | **500 (5 CHF) global olarak kalır**. Mağaza-bazlı override Phase 8'de `Store.deliveryFeeCents` olarak eklenecek. |

---

## 🚦 Akış

```
1. Patron bu planı onaylar (GO)
   ↓
2. Adım 1 (stock-status extract) → Adım 2 (Zustand) → Adım 3 (Cart UI) →
   Adım 4 (OrderStatusLog migration) → Adım 5 (Checkout) → Adım 6 (Order API) →
   Adım 7 (transition engine) → Adım 8 (Order pages) → Adım 9 (i18n)
   ↓
4. Her adımda typecheck/lint; toplu build sonda
   ↓
5. 16 doğrulama kriteri
   ↓
6. phase_7_raporu.md + roadmap.md ✅ + PROJECT_STATE.md güncelle
   ↓
7. Phase 8 hazırlığı: phase_8_implementation_plan.md
```

---

## 🔮 Phase 7 Sonrası Görünüm

Phase 7 tamamlanınca platform "soft launch" yapabilir:
- Patron kendi mağazasını ekler (CLI script ile, Phase 12-C)
- Bir müşteri olarak sipariş açar
- DB'de Order kayıtlı
- Mağaza sahibi olarak Phase 8'i bekler (sipariş kabul UI)

**Phase 8'in girdisi hazır olur:** `/api/owner/me` zaten var, gelen siparişleri listeleyecek endpoint + sipariş kabul butonu eklenmesi yeterli.
