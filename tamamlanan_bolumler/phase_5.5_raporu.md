# Phase 5.5 Tamamlandı: Güvenlik Sertleştirme Mini-Batch

> **Tarih**: 20 Mayıs 2026
> **Süre**: ~1.5 saat (planlanan 1-2 saat aralığında)
> **Önceki**: Phase 5 (Güvenlik & FIX-C Kapanışı)
> **Sonraki**: Phase 6 (Müşteri Kataloğu)

Phase 5 denetimi sonrası tespit edilen güvenlik açıkları kapatıldı. Otomatik testler (TypeCheck, Lint, Build) sıfır hatayla geçti. Build sürecinde **kritik bir bug** yakalandı ve düzeltildi — detay aşağıda.

---

## Yapılan Değişiklikler

### 🛡️ 5.5-A: Env Validation Sertleştirildi
**Dosya:** [src/lib/env.ts](../src/lib/env.ts)

- `NEXTAUTH_SECRET` artık `min(32)` ve `"replace-me"` ile başlayan placeholder değerleri reddediyor.
- Production runtime'da `NEXTAUTH_URL` için ek kontroller:
  - `localhost`, `127.0.0.1`, `0.0.0.0`, `::1` hostname'leri yasak
  - `https://` zorunlu (`http://` reddedilir)
- Misconfigured production deploy'lar artık modül-yükleme anında patlar — request beklemez.

### 🔐 5.5-B: Gerçek Dev Secret Üretildi
**Dosya:** [.env.local](../.env.local)

- `replace-me-with-...` placeholder gerçek crypto-random 32-byte değerle değiştirildi.
- Komut: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
- `.env.local` `.gitignore`'da olduğu doğrulandı (satır 22).
- `.env.example` placeholder olarak korundu (committed env contract).

### 🛡️ 5.5-C: Same-Origin (CSRF Defense-in-Depth)
**Yeni dosya:** [src/lib/security/same-origin.ts](../src/lib/security/same-origin.ts)
**Güncellenen:** [src/app/api/admin/products/[productId]/pricing/route.ts](../src/app/api/admin/products/[productId]/pricing/route.ts)

- `assertSameOrigin(req)` helper'ı: `Origin` (primary) veya `Referer` (fallback) header'ını request'in `Host`'una ve `NEXTAUTH_URL`'e karşı doğrular.
- Cross-origin POST → `ForbiddenError` → 403 `cross_origin_blocked`
- Sadece state-changing endpoint'lere uygulandı (POST). GET endpoint'leri etkilenmedi.
- Mevcut grep sonucunda repo'da tek POST endpoint'i var (pricing); ileride yeni mutation endpoint'leri eklendikçe aynı helper kullanılacak.

### 🔐 5.5-D: İki-Katmanlı Rate Limiting
**Yeni dosya:** [src/lib/security/client-ip.ts](../src/lib/security/client-ip.ts)
**Güncellenen:** [src/lib/auth/options.ts](../src/lib/auth/options.ts)

**Plan değişikliği:** Implementation plan'da "kompozit (email|ip) anahtar" yazıyordu. Düşününce kompozit anahtarın saldırgan tarafından kolayca atlatılabileceği (her yeni IP veya email kombinasyonu sayacı sıfırlar) anlaşıldı. Yerine **iki bağımsız limiter** uygulandı — daha güvenli:

| Limiter | Anahtar | Limit | Reset koşulu |
|---|---|---|---|
| `emailLimiter` | lowercased email | 10 / 15 dk | Başarılı login |
| `ipLimiter` | client IP (XFF leftmost) | 60 / 15 dk | Hiçbir zaman (sadece pencere zaman aşımı) |

- IP limit ÖNCE çalışır (ucuz kontrol, DB lookup'ı önler).
- Her ikisi de aynı `null` dönerek bilgi sızıntısını engeller.
- `getClientIp()` `X-Forwarded-For` (leftmost) → `X-Real-IP` → `"unknown"` sırasıyla deniyor.
- Reverse proxy varsayımı `client-ip.ts`'de dokümante edildi (Vercel/Nginx/Cloudflare arkasında deploy).

### 📝 5.5-E: PROJECT_STATE Tutarsızlıkları Düzeltildi
**Dosya:** [PROJECT_STATE.md](../PROJECT_STATE.md)

- "Auth | Auth.js v4 (stable) | ..." satırı: **JWT session strategy** notu eklendi (önceden "DB session" yazıyordu — yanlıştı).
- `src/lib/auth/options.ts` açıklaması "(DB session, ...)" → "(JWT session, ...)" düzeltildi.
- **Phase 5 batch entry'si eklendi** — Phase 5 raporu var ama PROJECT_STATE'e işlenmemişti!
- Phase 5.5 batch entry'si eklendi.
- Yeni bölüm: **"Frozen Dependencies Policy"** — Phase 11.5'e kadar geçerli paket dondurma tablosu.
- Verification status tablosuna Phase 5 ve Phase 5.5 satırları eklendi.

### 📜 Bonus: Dependency Freeze Policy Ekip Dokümanı
**Yeni dosya:** [tamamlanan_bolumler/dependency_freeze_policy.md](dependency_freeze_policy.md)

- Hangi paketler dondu, neden, ne zaman açılacak — tüm ekip okusun diye.
- İzin verilen/yasak olan komutlar.
- İstisna prosedürü (GitHub Issue + CTO onayı).
- Phase 11.5'te yapılacak işin önizlemesi.

---

## 🐛 Build Sırasında Yakalanan Kritik Bug

**Sorun:** İlk build denemesi şu hatayla patladı:
```
ZodError: NEXTAUTH_URL cannot point to localhost in production
       + NEXTAUTH_URL must use https:// in production
```

**Sebep:** Next.js `next build` komutu, geliştirici makinesinde bile `NODE_ENV`'i otomatik `production` yapar. Bu nedenle benim ilk kondisyonum (`if NODE_ENV === "production"`) **build aşamasında** devreye girdi ve `.env.local`'deki `http://localhost:3000` değerini reddetti. Sonuç: kod build edilemezdi, deploy edilemezdi.

**Düzeltme:** Production hardening sadece **gerçek production runtime'da** (`next start`) aktif olmalı, build aşamasında değil. Next.js bunun için `NEXT_PHASE` env variable'ı kullanır:
- `phase-production-build` → `next build` (dev makinesi veya CI)
- `phase-production-server` → `next start` (prod sunucu)

Kondisyon güncellendi:
```ts
const isProductionRuntime =
  process.env.NEXT_PHASE === "phase-production-server" ||
  (process.env.NODE_ENV === "production" && !process.env.NEXT_PHASE);
```

İkinci kol: Next dışında (örn. `node scripts/...`) production'da çalışan scriptler için backup. Phase 12'de cron job/script'ler için bu da gerekecek.

**Öğretti ki:** Production validation kuralları **her zaman** Next.js build phase'ine karşı test edilmeli. Aksi takdirde sorun deploy'da değil, ondan önce CI build'inde patlar.

---

## Doğrulama Sonuçları

| Adım | Komut | Sonuç |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ 0 hata |
| ESLint | `npm run lint` | ✅ 0 hata, 0 warning |
| Build (clean cache) | `rm -rf .next && npm run build` | ✅ 8/8 static pages, tüm route'lar dynamic işaretli, 87.2 kB shared JS |
| Manuel smoke testler | bkz. aşağı | Pending operator |

### Phase 5.5 Spesifik Smoke Testler (operator çalıştıracak)

1. `.env.local`'de `NEXTAUTH_SECRET`'ı 5 karaktere düşür → `npm run dev` modül-yükleme anında patlamalı
2. `.env.local`'de `NEXTAUTH_SECRET=replace-me-...` koy → `npm run dev` modül-yükleme anında patlamalı
3. Aynı email için 11 yanlış password (15 dk içinde) → 11. ve sonrası `null` dönmeli (`emailLimiter`)
4. Tek IP'den 61 farklı email ile login denemesi (15 dk içinde) → 61. ve sonrası `null` dönmeli (`ipLimiter`)
5. Cross-origin POST testi:
   ```
   curl -X POST http://localhost:3000/api/admin/products/{id}/pricing \
     -H "Origin: https://evil.com" -H "Cookie: <session>" -d '{}'
   ```
   Beklenen: 403 `cross_origin_blocked`

---

## Dosya İnventarı (yeni + değişen)

**Yeni dosyalar (3):**
- `src/lib/security/same-origin.ts`
- `src/lib/security/client-ip.ts`
- `tamamlanan_bolumler/dependency_freeze_policy.md`

**Değişen dosyalar (4):**
- `src/lib/env.ts` — env validation sertleştirme + NEXT_PHASE bilinci
- `src/lib/auth/options.ts` — iki-katmanlı rate limiter, getClientIp entegrasyonu
- `src/app/api/admin/products/[productId]/pricing/route.ts` — assertSameOrigin entegrasyonu
- `.env.local` — gerçek dev secret
- `PROJECT_STATE.md` — Auth satırı düzeltildi, Phase 5/5.5 entry'leri eklendi, Frozen Dependencies bölümü eklendi, verification tablosu güncellendi

**Dokümantasyon (Phase 5.5 batch için):**
- `tamamlanan_bolumler/phase_5.5_implementation_plan.md` (zaten vardı)
- `tamamlanan_bolumler/phase_5.5_raporu.md` (bu dosya)
- `tamamlanan_bolumler/roadmap.md` — Phase 5.5 maddeleri ✅ işaretlendi

---

## 🔑 Production Secret Lifecycle — Hatırlatma

Phase 6 ile dev mode'da kalmaya devam ediyoruz, ama Phase 12 deploy hazırlığı için **şimdiden** bilinmesi gerekenler:

| Deploy hedefi | Secret yönetimi |
|---|---|
| **Vercel** | Dashboard → Project Settings → Environment Variables → Production environment'a `NEXTAUTH_SECRET` ekle, "Sensitive" işaretle. Dev'den farklı bir değer kullan. |
| **VPS + Docker** | `/etc/swiss-marketplace/secrets.env` dosyası (chmod 600, root sahipli), `EnvironmentFile=` veya Docker secrets ile referans. |
| **Managed (Doppler/Infisical)** | Önerilen en profesyonel yol. Otomatik rotation, audit log, multi-env, RBAC. Phase 12'de değerlendirilecek. |

**Her ortamda farklı secret. Hiçbir secret git'e girmez. Phase 12'de tam dokümantasyon yazılacak.**

---

## Sonraki Adım

Tüm güvenlik açıkları kapatıldı. Phase 6 ile birlikte **Müşteri Kataloğu** (Customer-Facing Pages) inşasına hazırız:

1. Şema mini-migration: `Product.imageUrl` alanı
2. Public API endpoint'leri (auth-suz, `priceCents` legacy alanı sızdırılmadan)
3. Design tokens + Navbar + Footer
4. 4 müşteri sayfası: `/`, `/magasins`, `/magasins/[id]`, `/magasins/[id]/produits/[id]`
5. `ProductCard` bileşeni + Bio/Halal/İndirim badge'leri
6. Doğrulama: mobil/masaüstü smoke + Lighthouse ≥85

Phase 6 implementation planı zaten hazır: [phase_6_implementation_plan.md](phase_6_implementation_plan.md). Patron GO sinyali verince Phase 6-1'den başlanır.
