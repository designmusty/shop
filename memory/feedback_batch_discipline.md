---
name: feedback-batch-discipline
description: Her phase/batch için 3-belge zorunluluğu — plan, rapor, roadmap işaretleme
metadata:
  type: feedback
---

Her phase (ve mini-batch) için üç dokümantasyon adımı **zorunlu**:

1. **Öncesinde:** `tamamlanan_bolumler/phase_X_implementation_plan.md` — hedef, sayfa yapısı, teknik bileşenler, iş paketleri, doğrulama planı, açık sorular. Patron onayı (GO) bekle, sonra kod yaz.
2. **Sırasında/sonrasında:** `tamamlanan_bolumler/phase_X_raporu.md` — yapılan değişiklikler, dosya listesi, doğrulama sonuçları (typecheck/lint/build), sonraki adım önerisi.
3. **Sonrasında:** `tamamlanan_bolumler/roadmap.md` ilgili maddelerine ✅ YEŞİL OK işareti. `PROJECT_STATE.md`'ye batch entry ekleme.

**Why:** Ekip projesi — başka ekip arkadaşları aynı repo üzerinde çalışıyor. Patron gün sonu repo'ya bakınca ne yapıldığını, neyin yarım kaldığını, neyin sonraki olduğunu anlayabilmeli. Dokümantasyon olmadan teslimat sayılmaz.

**How to apply:** Küçük batch'lerde bile (Phase 5.5 gibi 1-2 saatlik işler) bu disiplin uygulanır. Atlanmaz. Mevcut format için referans: `phase_6_implementation_plan.md` ve `phase_5_raporu.md`.

İlgili: [[feedback-wait-for-go]], [[reference-completed-batches]]
