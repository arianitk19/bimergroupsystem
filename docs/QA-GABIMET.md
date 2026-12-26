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

## 2. Baza e provës ishte më e lirshme se prodhimi

**Rëndësia:** e lartë — jo si defekt i sistemit, por sepse ul vlerën e çdo
prove mbi të.

**Si u gjet:** në prodhim anonimi merr `401 / 42501`; te provat merrte `[]`.

**Shkaku:** bazën e provës e ngrita me dorë dhe i dhashë anon-it
`grant select on all tables`. Migrimet thonë të kundërtën:
`revoke all on all tables in schema public from anon, authenticated`, pastaj
japin pikërisht sa duhet. Pra provat ekzekutoheshin mbi një qëndrim sigurie
më të dobët se i vërteti — një e drejtë e harruar në prodhim nuk do të kapej.

**Rregullimi:** `scripts/qa/baza-prove.sh` nuk shkruan asnjë GRANT. Krijon
vetëm rolet që Supabase i ka gati dhe lë migrimet të vendosin çdo të drejtë.
Në fund kontrollon vetë: **anon 0 të drejta, authenticated 88**; nëse anon ka
qoftë edhe një, skripti ndalet.

**Prova:** `anonimi refuzohet, nuk merr listë bosh` — pret 401, jo listë bosh.

---

## 3. Përditësimi i versionit mund të fshinte punën e pashkruar

**Rëndësia:** e mesme-lartë. Prek çdo rol, në çdo ekran ku shkruhet diçka.

**Si u gjet:** duke provuar kërkesën "asgjë e shkruar nuk guxon të humbë" me
një përditësim të vërtetë të service worker-it, me fushën e kërkimit të
mbushur.

**Shkaku:** roja ekzistuese priste vetëm një fletë të hapur. Një fjalëkalim i
shkruar përgjysmë, një koment ose emri i një pike të re nuk e ndalnin
ringarkimin.

**Rregullimi i parë ishte i gabuar dhe prova e kapi:** vendosja e
"a kishte kontrollues" në ngarkim bënte që një faqe e hapur para se të
ekzistonte shërbimi të mos përditësohej **kurrë** gjatë gjithë sesionit.
Vendimi tani merret në çastin e ngjarjes: marrja e parë e kontrollit
kapërcehet, çdo ndërrim pas saj është version i ri.

**Rregullimi:** ringarkimi pret sa ka tekst të pashkruar; pas ~1 minute nuk
hiqet dorë, por bëhet kur përdoruesi e lë faqen — çasti më i sigurt që ka.

**Prova:** `përditësimi pret sa punëtori të shkruajë, pastaj bëhet`, në të tre
motorrat. Provon të dyja anët: nuk ringarkon me fushën e mbushur, dhe
ringarkon sapo zbrazet. `sw` → v69.
