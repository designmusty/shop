# Dependency Freeze Policy

> **Yürürlük tarihi:** 20 Mayıs 2026 (Phase 5.5 ile kabul edildi)
> **Açılma tarihi:** Phase 11.5 — Framework Modernization (planlandı: Kasım 2026)
> **Sahibi:** Tüm geliştirme ekibi

---

## Niye var?

Swiss Marketplace, kritik path üzerinde **müşteri-açan özellikleri** (Phase 6-10) inşa ediyor: katalog, sepet, checkout, mağaza dashboard, kurye, ödeme. Bu pencerede framework upgrade yapmak iki riski birden taşır:

1. **Hata kaynağı belirsizleşir.** Phase 6 sırasında bir sayfa beklenmedik şekilde davranırsa "Next 15 async params bug mı, bizim hata mı?" sorusu saatler kaybettirir.
2. **Breaking change birikimi yönetilemez.** Next 15 + React 19 + Auth.js v5 + Prisma 6 — hepsi birlikte yapılırsa yan etkileri ayrıştırmak imkansız hale gelir.

Bu yüzden major upgrade'leri **kasıtlı, ayrı bir batch'e** topluyoruz: **Phase 11.5 — Framework Modernization**.

---

## Dondurulan paketler

| Paket | Pinned sürüm | Açılma |
|---|---|---|
| `next` | 14.2.x | Phase 11.5 |
| `next-auth` | 4.24.x | Phase 11.5 |
| `@prisma/client` | 5.22.x | Phase 11.5 |
| `prisma` | 5.22.x | Phase 11.5 |
| `react`, `react-dom` | 18.3.x | Phase 11.5 |
| `next-intl` | 3.x | Phase 11.5 |

`package.json`'da bu sürümler exact (`5.22.0` formatında, `^` veya `~` olmadan) pinned. Bu, kazara yükseltmeyi engeller.

---

## İzin verilen değişiklikler

✅ **Patch-level güncellemeler** — örn. `14.2.15 → 14.2.16`. Sürüm notlarını kontrol et, breaking change yoksa uygula.

✅ **Security CVE patch'leri** — derhal uygulanır. Patch ay içinde yayınlanan major sürüme atlama gerektiriyorsa, ekip toplantısı + PROJECT_STATE'e not.

✅ **Yeni paket eklemek** — proje için faydalı, hafif, well-maintained bir paket eklenebilir. Ama:
  - Sürüm exact pin (`"package": "1.2.3"`, `^` yok)
  - Bundle size etkisi kontrol edilir
  - License kontrol edilir (GPL gibi viral lisanslar reddedilir)

---

## Yasaklanan değişiklikler

❌ `npm update` — toplu güncelleme komutu. Çalıştırma.

❌ `npm install <pkg>@latest` — yukarıdaki listede olan paketler için. Yeni paketler için OK.

❌ Dependabot / Renovate otomatik major PR'ları — Phase 12'de yapılandırılacak, şimdilik kapalı tut.

❌ "Bir denedim, kırılmadı" gerekçeli major upgrade — denemen kırılmaz, prod kırılır.

---

## İstisna prosedürü

Dondurulan bir paketi major sürüme çekmek **gerçekten gerekiyorsa**:

1. GitHub Issue aç: "Dependency unfreeze request: <package>"
2. Issue içeriği:
   - Hangi paket, mevcut sürüm → hedef sürüm
   - **Neden şimdi gerekli?** (CVE, kritik bug, kullanılamaz hale gelmiş feature)
   - Phase 11.5'e kadar bekleyememe gerekçesi
   - Test planı
3. CTO/patron onayı
4. Ayrı branch'te yapılır, full regression test
5. Merge sonrası PROJECT_STATE.md güncellenir, freeze listesinden çıkarılır

---

## Phase 11.5'te ne yapılacak?

Tahmini Kasım 2026'da açılacak batch:

- `next` 14 → 15 (veya o günkü en güncel stable): async `params`/`searchParams`/`cookies()`/`headers()` migration, caching default değişiklikleri
- `react` 18 → 19: Server Components değişiklikleri, `use()` API kullanımı, ref-as-prop
- `next-auth` v4 → v5: import path değişikliği, middleware API yenilenmesi, edge runtime desteği
- `prisma` 5 → 6/7: schema-engine değişiklikleri, migration komutları
- `next-intl` 3 → 4: config format migration

Tüm bu işler **tek bir Phase 11.5 batch'inde**, ayrı branch'te, full QA testi ile yapılır. Production'a deploy edilmeden önce staging'de minimum 1 hafta soak test.

---

## Sorular?

Bu policy hakkında sorular `feedback-batch-discipline` çizgisinde patron'a sorulur. Policy değişikliği patron + CTO onayı gerektirir; değişiklik bu dosyaya ve `PROJECT_STATE.md` "Frozen Dependencies Policy" tablosuna işlenir.
