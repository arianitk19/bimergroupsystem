# Gabimet e gjetura nga QA-ja automatike

Rendi: i fundit lart. Çdo rresht ka provën që e kapi — një gabim pa provë
kthehet.

---

## 1. Vizita e parë ringarkonte faqen nën duart e përdoruesit

**Rëndësia:** e lartë. Prek çdo punëtor, pikërisht herën e parë që hap sistemin.

**Si u gjet:** prova "hyrja me fjalëkalim të gabuar nuk kalon" priste mesazhin
"Përdoruesi ose fjalëkalimi nuk është i saktë" dhe nuk e gjente kurrë. Serveri
kthente 400 saktë, `supabase-js` e kthente gabimin saktë, `authError` e
përkthente saktë — dhe ekrani s'tregonte asgjë.

**Shkaku:** `core/pwa.js` ringarkonte faqen te `controllerchange`. Në instalimin
e parë `skipWaiting + claim` e ndezin atë ngjarje edhe pse s'ka asgjë për të
freskuar — faqja që sapo u hap *është* versioni i ri. Pra: hap aplikacionin,
shkruaj fjalëkalimin, shtyp Kyçu, dhe faqja rifillon pa thënë asgjë. Roja
ekzistuese mbronte vetëm një fletë të hapur, jo një formë duke u plotësuar.

**Rregullimi:** freskimi bëhet vetëm kur **kishte** një kontrollues të
mëparshëm, pra kur një version i ri zëvendëson një të vjetër. Dy rreshta.

**Prova:** para rregullimit prova binte me "nuk u tha asgjë për gabimin";
pas tij kalon. `sw` → v67.

---
