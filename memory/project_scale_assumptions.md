---
name: project-scale-assumptions
description: Ölçek varsayımları — bilinmeyen üst-bound, YAGNI prensibi, test verisi production öncesi silinecek
metadata:
  type: project
---

**20 Mayıs 2026 — Patron netlemesi:**

## Ölçek Varsayımları

- **Launch durumu:** Belki 1 mağaza ile başlayacak (patron kendi mağazasıyla).
- **Hedef:** Multi-store sistemi destekleyecek ama mağaza sayısı **öngörülmüyor**.
- **Yanlış varsayımdan kaçın:** "500 mağaza", "100K ürün", "10K eşzamanlı kullanıcı" **HEDEF DEĞİL** — sadece üst-bound örneği. Bu varsayımlara göre premature optimization yapma.

## YAGNI Prensibi (You Aren't Gonna Need It)

Premature optimization listesi — bunları **gerçek bottleneck olmadan** ekleme:

- ❌ Public API'lere Redis cache layer (Phase 12'de "belki" not düştü ama trafik veri görmeden eklenmez)
- ❌ Postgres full-text search / pg_trgm (B-tree index 1-2K ürün için yeter)
- ❌ ISR (Incremental Static Regeneration) ile katalog sayfası caching
- ❌ Public API rate limit (in-memory) — düşük trafik için Phase 12 öncesi gerek yok
- ❌ Mağaza listesinde pagination — 30+ mağaza eşiği görülmeden eklenmez

**Doğru yaklaşım:** Şu an çalışsın, **monitoring koy** (Sentry, Vercel Analytics — Phase 12), gerçek metrik ile bottleneck tespit ettiğinde **ölçüm verisiyle** ekle.

**İstisna — şimdiden gerekli olanlar:** Auth rate limit (saldırı yüzeyi), cursor pagination ürün listesi (tek mağaza bile 200+ ürünlü olabilir), multi-store schema desteği (zaten var).

## Test Verisi Lifecycle

**Şu an DB'de:**
- 2 mağaza (`Épicerie du Lac`, `Bio Markt Zürich`)
- 40 ürün
- 2 demo user (`owner-a@swiss-marketplace.local`, `owner-b@...`) — şifresiz, login yapamaz
- `PlatformConfig` "default" singleton (defaultDeliveryFeeCents=500)

**Bunların hepsi sadece development/test içindir.** Patron production'a aktarmadan önce **tamamı silinecek** (Phase 12 deploy checklist'i bunu tutuyor).

**How to apply:**
- `prisma db seed` production deploy script'inde **çalıştırılmaz** (gitignore notu Phase 12'de)
- Production'da `scripts/create-admin.ts` ile SUPER_ADMIN oluşturulur
- İlk gerçek mağaza eklenmesi: Phase 8 (owner dashboard) öncesi CLI script önerildi
- Demo email pattern `@swiss-marketplace.local` görülürse → bu test verisi, prod'a gitmemeli

## Anasayfa UX — Açık Soru

Tek mağaza varken `/` "Mağazaları keşfedin" hero + 1 mağaza grid → garip görünür. 3 strateji açık (auto-redirect / hero değişimi / olduğu gibi bırak). **Karar henüz alınmadı** — patron gerçek tek mağazasını ekleyince Phase 7 sonrası karar verilir.

İlgili: [[project-frozen-deps]]
