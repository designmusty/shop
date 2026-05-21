---
name: feedback-wait-for-go
description: Patron onayı (GO) olmadan kod batch'i başlatma
metadata:
  type: feedback
---

Patron her batch'ten önce **GO sinyali** istiyor. Plan dokümanı yazılır, sunulur, patron "GO" der, **sonra** kod yazılır.

**Why:** Patron CTO-level karar verici. Plan onaylanmadan kod yazılırsa, yanlış yön belirlendiyse iş çöpe gider. Ayrıca patron'un onaylama anı, açık soruları gözden geçirme ve teknik kararı netleştirme zamanı.

**How to apply:**
- Yeni batch için her zaman önce `phase_X_implementation_plan.md` yaz.
- Plan sunumunda açık sorular ve karar noktaları varsa AskUserQuestion ile sor.
- Patron "GO", "başla", "devam" gibi açık onay vermeden Edit/Write tool'ları kod için kullanma. Dokümantasyon dosyaları (plan, memory) GO öncesi yazılabilir.
- İstisna: Patron açıkça "şu küçük şeyi düzelt" gibi spesifik mini-istek yaparsa, ayrı plan yazma — direkt yap.

İlgili: [[feedback-batch-discipline]]
