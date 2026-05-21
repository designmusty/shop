# DEVİR NOTU — AlloMarché (Swiss Marketplace)

> **Tarih**: 21 Mayıs 2026
> **Bırakan**: Lead Chief Engineer (önceki oturum)
> **Devralan**: Bir sonraki uzman mühendis
> **Amaç**: Soğuk başlangıçtan tüm bağlamı 30 dakikada toplamayı sağlamak.

---

## 1. ÖNCE BUNLARI OKU (Sırayla)

| Sıra | Dosya | Ne için |
|---|---|---|
| 1 | `PROJECT_STATE.md` | Phase 1→7 faz faz ne bittiği, doğrulama durumu, dondurulan paketler |
| 2 | `tamamlanan_bolumler/roadmap.md` | Tüm yol haritası, 21 Mayıs revizyonu, §10 vizyon notu |
| 3 | `tamamlanan_bolumler/phase_8_implementation_plan.md` | Şu an başlamak üzere olduğumuz fazın tam planı |
| 4 | `tamamlanan_bolumler/dependency_freeze_policy.md` | Paket dondurma politikası — Phase 11.5'e kadar geçerli |
| 5 | `tamamlanan_bolumler/phase_7_raporu.md` | En son bitmiş fazın raporu (örnek standart) |
| 6 | `prisma/schema.prisma` | Domain modeli (608 satır) |

**`memory/MEMORY.md`** dizininde önceki oturumun AI-internal memory dosyaları var — yeni uzman için anlamlı değil, görmezden gelebilir veya silebilir.

---

## 2. PROJE NEDİR — TEK PARAGRAF

AlloMarché, İsviçre için **multi-store grocery marketplace + delivery** platformudur. Modüler monolith mimari, Next.js 14 (App Router, App Router pinned), TypeScript strict, PostgreSQL + Prisma 5.22, Auth.js v4 (JWT), next-intl (4 dil: fr-CH default, de-CH, it-CH, en), shadcn/ui + Tailwind. **Production-grade ticari proje, demo değil.** Launch potansiyeli: belki 1 mağaza ile (ama buyume potansiyeli olan coklu magaza).

---

## 3. ŞU AN NEREDEYİZ

**Backend (Phase 3–7) tamamen oturmuş ve doğrulanmış:**
- Domain modeli, pricing engine (basis-points, CHF integer), inventory resolver (4 mod), atomic order pipeline (race-safe conditional stock decrement), order status state machine, audit logs, JWT auth + iki katmanlı rate limit (email + IP), CSRF defense-in-depth, env validation hardening.
- Customer akışı uçtan uca çalışıyor: browse → cart (Zustand + localStorage, single-store invariant) → checkout → order create → status tracking.
- Admin paneli FR-CH (stores, products, pricing form).

**Frontend müşteri katmanı çok ince:**
- `src/components/layout/`: sadece Navbar.tsx + Footer.tsx + LanguageSwitcher.tsx
- `src/components/products/`: ProductCard, ProductFilters, badges
- `src/app/(customer)/`: page.tsx + magasins + panier + checkout + commandes

**Yapılmayan/yapılmayacak (deferred):**
- Owner Dashboard → Phase 9
- Delivery system → Phase 10
- Payment (Stripe/TWINT) → Phase 11
- Notifications + queues + Service Worker → Phase 12
- Production prep (CI/CD, Sentry, legal pages, secret rotation) → Phase 13

---

## 4. 21 MAYIS 2026 — PATRON DİREKTİFİ (KRİTİK)

Patron, Checkers South Africa (https://www.checkers.co.za/) referansı + 3 görsel kaynak göndererek **AlloMarché marka kimliği** vizyonunu önceliklendirdi:

**Onaylanmış kararlar** (`roadmap.md §10.2`):
- Marka adı: **AlloMarché**
- Header tipi: **Roof-style premium** (mimari çizgi, ornek url: https://i.hizliresim.com/bx6uy3y.jpg)
- Logo ornegi: **resimde sagdaki tipografik** (ornek resim url: https://i.hizliresim.com/5q0yky6.png) 
- Kategori sistemi: **"Quick Shops" terimi tasfiye edildi → "Catégories"**, **her zaman görünür** chip bar (mobile dahil)
- İkonografi: sadece **lucide-react** (emoji yasak)
- Delivery brand asset: **AlloMarché car SVG** (motosiklet değil ornek resim url: https://i.hizliresim.com/98zqjl2.png) 
- Tek mağaza UX: `activeStoreCount === 1` ise cart'taki "bu sepet sadece X mağazasından" mesajı **gizlenir** admin panelinde ac kapa ozelligi olsun (backend logic dokunulmaz)
- Backend Phase 3–7 sermayesi **dokunulmaz**

**Yol haritası kayması**: Eski Phase 8 (Owner Dashboard) → Phase 9. Yeni Phase 8 = **Customer UX Redesign**. Beta launch hedefi: Ocak → Ocak/Şubat 2027 (+3-4 hafta).

---

## 5. SIRADAKİ İŞ — PHASE 8 BATCH'LERİ

Plan dosyası: `tamamlanan_bolumler/phase_8_implementation_plan.md` (7 batch breakdown'ı, riskler, doğrulama planı, hands-off listesi)

**Batch sırası**:
- 8.0 — Category schema (additive migration)
- 8.1 — Design tokens + Fraunces font
- 8.2 — RoofHeader component
- 8.3 — CategoryStrip + CategoryRail + `/categories/[slug]`
- 8.4 — Home redesign + single-store redirect + cart mismatch UI guard
- 8.5 — Footer + AlloMarché delivery car SVG
- 8.6 — BottomNav (mobile)
- 8.7 — i18n namespaces (4 locale × 6 namespace)

**Patron'a sunulan başlangıç seçenekleri** (cevap bekleyen):
- **A)** 8.0 ile başla (schema-first, sonrası UI)
- **B)** 8.1 + 8.2 ile başla (görsel kimlik erken, schema 8.3'te) — **önerilen**

⚠️ **Patron henüz A/B onayı vermedi.** Yeni uzman önce bu onayı almadan kod yazmaya başlamamalı.

---

## 6. DEĞİŞMEYECEK SINIRLAR (Hands Off)

Phase 8 boyunca ASLA dokunulmayacak:
- `src/server/**` (pricing, orders, import, auth guards)
- `src/app/api/admin/**`, `/api/orders/**`, `/api/auth/**` — response shape contract'ları sabit
- `src/lib/auth/options.ts`, `src/lib/env.ts`, `src/lib/security/**`
- `src/lib/cart/store.ts` Zustand store şekli + StoreMismatchError semantiği (UI gizleme tamam, mantık dokunulmaz)
- Mevcut migration dosyaları (`prisma/migrations/`) — sadece yeni migration eklenir
- `src/app/admin/**` — ayrı surface, customer redesign'dan etkilenmez

**Frozen Dependencies Policy** (`tamamlanan_bolumler/dependency_freeze_policy.md`) Phase 11.5'e kadar yürürlükte: `next@14.2.x`, `next-auth@4.24.x`, `prisma@5.22.x`, `react@18.3.x`, `next-intl@3.x`. Major upgrade YASAK; sadece patch + security CVE.

---

## 7. PATRON İLETİŞİM PROFİLİ

- **Dil**: Türkçe (mesajlar ağırlıklı Türkçe, kod/dosya İngilizce). Yeni uzman profesyonel Türkçe ile cevap vermeli.
- **Rol**: Patron + tek owner + epicerie sahibi olabilir (launch'ta kendi mağazası).
- **Beklenti**: CTO / Principal Engineer kalitesinde danışmanlık + supervised code. "Basic coding assistant" değil.
- **Karar verme**: Stratejik kararları patron verir, mühendis seçenek + risk sunar. K-1…K-7 açık karar listesi roadmap §7'de.
- **Belge disiplini**: Her major iş için `phase_x_implementation_plan.md` + `phase_x_raporu.md`. Roadmap her tamamlanan faz sonrası yeşil ✅ ile güncellenir. `PROJECT_STATE.md` her batch sonrası genişler.
- **Dürüstlük**: Patron eleştirel teknik geri bildirim ister ("dürüst uyar"). Sycophancy yok.

---

## 8. BU OTURUMDA YAPILAN İŞLER (21 Mayıs 2026)

**Değiştirilen dosyalar**:
- `tamamlanan_bolumler/roadmap.md` — Phase 8 yeniden tanım, faz numaraları kaydırıldı, §10 vizyon revizyon bölümü eklendi, zaman çizelgesi güncellendi

**Yeni dosyalar**:
- `tamamlanan_bolumler/phase_8_implementation_plan.md` — 7 batch'lik tam plan
- `HANDOVER.md` — bu dosya

**Yapılmayan**: Hiçbir kod, schema, migration, paket dokunulmadı. Sadece yol haritası ve plan dokümantasyonu hazırlandı. Patron Phase 8 başlangıç onayı bekliyor (A/B seçeneği).

---

## 9. AÇIK SORULAR / PATRON ONAYI BEKLEYEN

| # | Konu | Durum |
|---|---|---|
| Q1 | Phase 8 başlangıç batch'i (A: 8.0 önce / B: 8.1+8.2 önce) | Öneri B, **patron cevabı bekleniyor** |
| Q2 | Logo SVG kaynak — patron mı çizecek, biz mi taslak hazırlayacağız | Belirsiz; plan §4 logo skeleton fallback önerdi |
| Q3 | `framer-motion` paketi (micro-animation için) eklenecek mi | Default: hayır (freeze policy uyumu için), CSS transition yeterli |
| Q4 | ESLint custom rule "no-emoji-in-jsx" eklensin mi | Default: hayır, manuel review |
| Q5 | K-1…K-7 stratejik kararlar (roadmap §7) | Tamamı hâlâ açık, ödeme/deploy/queue/cdn kararları |
| Q6 | Tek mağaza launch'ta `/` redirect davranışı (Phase 8.4) | Karar verildi: redirect yapılır; PROJECT_STATE L475'teki eski "open UX question" kapandı |

---

## 10. DEV ENVIRONMENT — KOMUT REFERANSI

```powershell
# Setup (tek seferlik)
docker-compose up -d            # PostgreSQL 16
npx prisma migrate deploy       # Mevcut migration'ları uygula
npx tsx scripts/create-admin.ts # SUPER_ADMIN oluştur
npx prisma db seed              # 2 store + 40 ürün

# Geliştirme
npm run dev                     # localhost:3000

# Doğrulama (her batch sonu)
npm run typecheck
npm run lint
npm run build                   # clean cache build, mutlaka geçmeli
npx prisma validate
npx prisma migrate status
```

**Kritik test akışları** (her batch sonrası operator-manuel):
- Anonim `/admin/stores` → `/login?callbackUrl=/admin` redirect
- SUPER_ADMIN giriş → admin paneli render
- Customer akış: add to cart → /panier → /checkout → /commandes/[id]/confirmation
- 2 store seed: store mismatch dialog tetiklenmeli
- Cookie `locale=de-CH` → UI Almanca

---

## 11. UYARI — TEKNİK BORÇ VE TUZAKLAR

- **`src/app/login/page.tsx`** — `useSearchParams()` Suspense içinde olmalı (FIX-A öncesi build kırmıştı). Yeni mühendis benzer pattern'ler eklerse Suspense boundary unutmamalı.
- **`NODE_ENV=production` build sırasında otomatik aktif olur** — env validation production-only check'leri yanlış tetikler. `NEXT_PHASE=phase-production-build` ayrımı var (`src/lib/env.ts`).
- **`prisma db seed` deploy pipeline'ından çıkarılmalı** Phase 13'te. Test owner email pattern: `*@swiss-marketplace.local`.
- **`priceCents` legacy alanı public API'da ASLA dönmemeli** — Phase 6'da temizlendi, grep smoke test ile kontrol edilir.
- **Money arithmetic**: tüm fiyatlar **integer minor units** (CHF rappen). `parseFloat` veya bare numbers `Money` helper'ları dışında YASAK.
- **`(customer)` route group'u** admin/login layout'larını etkilemez — yeni mühendis kafa karışıklığına düşmesin.
- **i18n**: hiçbir hard-coded UI string olmamalı. `grep -r "Catégories\|Connexion" src/components` ile kontrol edilir; sonuç sıfır olmalı, sadece `messages/*.json` içinde.

---

## 12. SON SÖZ

Proje sağlam temelde. Backend production-grade. Phase 8 sırf bir görsel/UX katmanı — backend disiplinli korunursa risk düşük. Patron Türkçe profesyonel iletişim ve CTO-seviyesi dürüstlük bekliyor. Her major iş için plan+rapor dokümantasyon disiplini bu projenin DNA'sı; bozma.

**İlk eylem**: PROJECT_STATE.md + roadmap.md + phase_8_implementation_plan.md'yi oku, patron'a Phase 8 A/B seçeneği için onay sor, onay aldıktan sonra batch 8.0 veya 8.1 ile başla.

İyi çalışmalar.
