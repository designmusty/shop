---
name: project-frozen-deps
description: Next.js 14.2.x ve tüm major bağımlılıklar Phase 11.5'e kadar donduruldu — kasıtlı karar
metadata:
  type: project
---

**Dondurulan sürümler (2026-05-20 tarihinde patron ile mutabakat):**
- Next.js 14.2.x (15+ ertelendi)
- Auth.js v4.24.x (v5 ertelendi)
- Prisma 5.22.x (6/7 ertelendi)
- React 18.x (19 ertelendi)
- next-intl v3.x (config formatı değişikliği nedeniyle)

**Why:** Phase 6-10 müşteri-açan özellikler kritik path. Framework upgrade yan yana yapılırsa "Next 15 async params bug mı, benim hatam mı?" sorusu Phase 6'yı geciktirir. Auth.js v4→v5 + Next 15 + React 19 birlikte yapılırsa breaking change birikimi yönetilemez hale gelir.

**How to apply:**
- `npm update`, `npm install <pkg>@latest` gibi komutlar yasak.
- Patch-level (14.2.15 → 14.2.x) güncellemeler kabul.
- Security CVE patch'i istisnası: 14.2.x içinde kalan security release uygulanabilir.
- Dependabot/Renovate PR'larını kapat veya patch-only filtre kur.
- Phase 11 (bildirimler) bittikten sonra **Phase 11.5: Framework Modernization** açılacak: Next 15+/16+, Auth.js v5, React 19, Server Actions optimizasyonu, Turbopack production.
- PROJECT_STATE.md "Confirmed Architectural Decisions" tablosundaki Next 14.2.x kararı bu memory ile aynı çizgide — değiştirilirse memory de güncellenmeli.
