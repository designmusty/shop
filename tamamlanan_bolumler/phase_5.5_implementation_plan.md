# Phase 5.5: Güvenlik Sertleştirme Mini-Batch (Implementation Plan)

> **Tarih**: 20 Mayıs 2026
> **Sorumlu**: Senior Security/SaaS Architect
> **Tahmini Süre**: 1-2 saat
> **Önkoşul**: Phase 5 tamamlandı (rate-limit, headers, owner endpoint).
> **Sonraki**: Phase 6 (Müşteri Kataloğu) — bu mini-batch geçmeden başlamaz.

---

## 🎯 Hedef Tanımı

Phase 5 raporu birkaç güvenlik maddesini "tamamlandı" olarak işaretlemiş, ancak güvenlik denetiminde **dokümantasyon ile gerçek kod arasında tutarsızlıklar** ve **yarım kalan iyileştirmeler** tespit edildi. Phase 6'da müşteri-açan endpoint'ler eklemeden önce bu açıkları kapatıyoruz — public API'ler internete açılınca saldırı yüzeyi ciddi şekilde genişler.

Phase 5.5, **sıfır yeni özellik** içerir. Sadece güvenlik sertleştirme + dokümantasyon doğrulama.

---

## 👥 Patron / İşletme Özeti

- **Kazanım:** Production deploy öncesi en kritik güvenlik açıkları kapatılmış olur. Phase 6 ile public API'ler internete açılırken sistem brute-force, CSRF ve placeholder secret risklerine karşı dayanıklı olur.
- **Risk Yönetimi:** Bu mini-batch yapılmazsa, Phase 6 müşteri sayfaları canlıya çıktığında bilinen açıklarla yayında oluruz — bu, sorumluluk dağılımı açısından kabul edilemez.
- **Süre Etkisi:** Phase 6 takvimi etkilenmez. 1-2 saatlik bir blok sonrası Phase 6'ya geçilir.

---

## 🔒 Kapatılacak Açıklar (Phase 5 denetim sonrası)

| Kod | Açıklama | Önem |
|---|---|---|
| **SEC-NEW-1** | `src/lib/env.ts` `NEXTAUTH_SECRET: z.string().min(1)` — tek karakter geçer | 🔴 KRİTİK |
| **SEC-01** | `.env.local` hâlâ `replace-me-with-...` placeholder içeriyor (Phase 5 raporu "tamamlandı" demişti — doğru değil) | 🔴 KRİTİK |
| **SEC-03** | Custom mutation endpoint'lerde Origin/Referer doğrulama yok (CSRF defense-in-depth) | 🟡 ÖNEMLİ |
| **SEC-NEW-2** | Rate limit sadece email-bazlı; IP-bazlı ikinci katman ve kompozit anahtar yok | 🟡 ÖNEMLİ |
| **SEC-NEW-3** | `PROJECT_STATE.md` "DB session" diyor ama gerçek kod JWT strategy — dokümantasyon tutarsız | 🟢 BİLGİ |

---

## 🛠️ Dosya Bazlı Değişiklik Planı

### 5.5-A: env validation güçlendir
**Dosya:** [src/lib/env.ts](src/lib/env.ts)

**Değişiklik:**
```ts
NEXTAUTH_SECRET: z
  .string()
  .min(32, "NEXTAUTH_SECRET must be at least 32 characters")
  .refine(
    (s) => !s.toLowerCase().startsWith("replace-me"),
    "NEXTAUTH_SECRET cannot be a placeholder value"
  ),
```

Ek olarak `NODE_ENV === "production"` durumunda:
- `NEXTAUTH_URL` `localhost`/`127.0.0.1` içeremez
- `NEXTAUTH_SECRET` zaten yukarıdaki kontrolden geçer (min 32 + placeholder reject)

**Etki:** Build veya server start anında zayıf konfigürasyon erken yakalanır.

---

### 5.5-B: Gerçek dev secret üret
**Dosyalar:**
- [.env.local](.env.local) — güncellenecek (commit edilmemeli)
- [.env.example](.env.example) — placeholder olarak kalır
- [.gitignore](.gitignore) — `.env.local` zaten içinde olduğu doğrulanacak

**Adım:**
1. `openssl rand -base64 32` veya `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` ile gerçek değer üret
2. `.env.local`'e yaz (sadece local dev için)
3. `.env.example` placeholder olarak kalır (yeni geliştiriciler için referans)
4. `.gitignore`'da `.env.local` satırını doğrula — yoksa ekle

**Not:** Production secret'ları **bu repo'da değil**, deploy ortamının secret manager'ında tutulacak (Vercel env vars / VPS systemd env). Phase 12 deploy hazırlığında dokümante edilecek.

---

### 5.5-C: Same-origin (CSRF defense-in-depth) helper'ı
**Yeni dosya:** `src/lib/security/same-origin.ts`

```ts
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const host = req.headers.get("host");

  if (!host) throw new ForbiddenError("missing_host");

  const allowed = [
    `http://${host}`,
    `https://${host}`,
    env.NEXTAUTH_URL,
  ];

  const source = origin ?? (referer ? new URL(referer).origin : null);
  if (!source) throw new ForbiddenError("missing_origin");
  if (!allowed.some((a) => a === source)) {
    throw new ForbiddenError("cross_origin_blocked");
  }
}
```

**Uygulanacak endpoint'ler:**
- [src/app/api/admin/products/[productId]/pricing/route.ts](src/app/api/admin/products/[productId]/pricing/route.ts) (POST)
- Mevcut diğer admin mutation endpoint'leri (varsa) — grep ile bulunacak

**Not:** GET endpoint'lerinde uygulanmaz (CSRF risk değil). Public API'lerde (Phase 6) **uygulanmaz** — onlar zaten cross-origin'e açık olmalı.

---

### 5.5-D: Rate limit kompozit anahtar + IP-only ikinci limiter
**Dosya:** [src/lib/auth/options.ts](src/lib/auth/options.ts)

**Değişiklik:**
1. Email-bazlı mevcut limiter aynı kalır (10/15dk) — bilinen account'a brute-force koruması
2. Yeni: IP-bazlı ikinci limiter (60 deneme / 15dk) — bilinmeyen email'lerle DB lookup spam'ini engeller
3. Authorize fonksiyonunda her iki limiter çalışacak

**IP çıkarma yardımcı:** `src/lib/security/client-ip.ts`
```ts
export function getClientIp(req: Request): string {
  // Behind a reverse proxy (Vercel/Nginx): trust the first IP in x-forwarded-for
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
```

**Önemli not:** Auth.js v4 CredentialsProvider `authorize` fonksiyonu `req` parametresini ikinci argümanda alır. IP'yi oradan çıkaracağız.

**Sınır değerleri:**
- Email-bazlı: 10 / 15dk (mevcut, değişmez)
- IP-bazlı: 60 / 15dk (yeni)
- Her ikisi de aynı `null` döner — bilgi sızıntısı yok

---

### 5.5-E: PROJECT_STATE.md tutarsızlıklarını düzelt
**Dosya:** [PROJECT_STATE.md](PROJECT_STATE.md)

**Değişiklikler:**
1. "Confirmed Architectural Decisions" tablosunda:
   - `Auth | Auth.js v4 (stable) | ...` satırı: "v4 supports App Router via route handlers" sonrası "(JWT session strategy + PrismaAdapter for User/Account)" notu eklenecek
2. Yeni batch entry: "Phase 5.5 — Security Hardening" — yapılan güncellemeler listesi
3. Dependency freeze politikası: "Frozen Dependencies" başlığı eklenecek — Phase 11.5'e kadar major upgrade yasak

---

### 5.5 Bonus: Dokümantasyon notu
**Yeni dosya:** `tamamlanan_bolumler/dependency_freeze_policy.md`

Kısa policy belgesi: hangi paketler donduruldu, neden, ne zaman açılacak, istisna (security CVE) prosedürü. Ekip arkadaşları kazara `npm update` yapmasın diye.

---

## 🧪 Doğrulama Planı

Her değişiklik sonrası ve toplu commit öncesi:

| Adım | Komut | Beklenen |
|---|---|---|
| 1 | `npm run typecheck` | 0 hata |
| 2 | `npm run lint` | 0 hata |
| 3 | `npm run build` | clean cache ile başarılı |
| 4 | Dev sunucu manuel test: Admin login | Başarılı |
| 5 | Dev sunucu manuel test: Yanlış password 11 kez | 11. denemeden itibaren null |
| 6 | Origin header sahteleyerek POST denemesi (curl) | 403 Forbidden |
| 7 | `.env.local`'de secret'ı 5 karaktere düşür | `npm run dev` başlamamalı |
| 8 | `.env.local`'de `NEXTAUTH_SECRET=replace-me-...` koy | `npm run dev` başlamamalı |

**Manuel curl testleri:**
```bash
# Same-origin reject testi:
curl -X POST http://localhost:3000/api/admin/products/{id}/pricing \
  -H "Origin: https://evil.com" -H "Cookie: <session>" \
  -d '{}' | grep "cross_origin_blocked"
```

---

## 📋 Frozen Dependencies — Politika Notu

Bu batch'in parçası olarak, ekip-genel bir teknik karar dokümante ediliyor:

**Dondurulan major versiyonlar (geçerlilik: Phase 11 sonuna kadar):**
- `next@14.2.x` — Next 15+ ertelendi
- `next-auth@4.24.x` — v5 ertelendi
- `@prisma/client@5.22.x`, `prisma@5.22.x` — v6/v7 ertelendi
- `react@18.3.x`, `react-dom@18.3.x` — React 19 ertelendi
- `next-intl@3.x` — v4+ ertelendi

**İzin verilen:**
- Patch-level güncellemeler (14.2.15 → 14.2.16) — manuel onay sonrası
- Security CVE patch'leri — derhal uygulanır, raporlanır

**Yasaklanan:**
- `npm update` (toplu güncelleme)
- `npm install <pkg>@latest`
- Dependabot/Renovate'in otomatik major PR'ları (yapılandırma Phase 12'de)

**Açılma zamanı:** Phase 11.5 — Framework Modernization (planlandı: Kasım 2026)

---

## ❓ Açık Sorular

> [!IMPORTANT]
> 1. **Production NEXTAUTH_URL nereden gelecek?** Şu an Vercel mi VPS mi kararı verilmedi (Roadmap K-5). Bu batch'te env validation'ı koyacağız ama "production'da neye bakacak" sorusu açık. Önerim: `env.ts` sadece "localhost olmasın" + "http:// değil https:// olmalı" kontrolü yapsın, deploy ortamı kararı Phase 12'ye kalsın.
> 2. **Dev secret'ı sen mi üreteceksin yoksa ben mi?** Önerim: ben `openssl rand -base64 32` çalıştırıp değeri `.env.local`'e yazayım. Sen sadece dev makinende — production değil — bu değeri görürsün. Production secret'ı **asla** burada üretilmez.

---

## 🚦 Akış

```
1. Patron bu planı onaylar (GO)
   ↓
2. 5.5-A → 5.5-B → 5.5-C → 5.5-D → 5.5-E sırasıyla uygulanır
   ↓
3. Her adımda doğrulama (typecheck/lint/build)
   ↓
4. Tüm adımlar yeşil → phase_5.5_raporu.md yazılır
   ↓
5. roadmap.md'de SEC-* maddelerine ✅ işaretlenir
   ↓
6. PROJECT_STATE.md güncellenir
   ↓
7. Phase 6 hazırlığı başlar (yeni plan dokümanı zaten mevcut: phase_6_implementation_plan.md)
```

---

## ⛔ Bu Faz Kapsamı DIŞINDA

Aşağıdakiler **Phase 5.5'in işi değil**, karıştırılmamalı:
- Müşteri sayfaları (Phase 6)
- Public API endpoint'leri (Phase 6)
- Görsel yükleme altyapısı (Phase 8)
- CSP header (Phase 12 — nonce injection için middleware gerek)
- Audit logging (Phase 11/12)
- CAPTCHA (Phase 12 — production öncesi)
- Account lockout politikası (Phase 12)
- Penetration test (Phase 12)
