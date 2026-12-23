# BIMER GROUP SYSTEM

Sistem për menaxhimin e agjentëve, terreneve, vizitave dhe distribuimit.

Frontend: HTML, CSS dhe JavaScript i pastër (pa React, pa Vue), PWA.
Backend: Supabase — PostgreSQL, Auth, RLS, Realtime, Storage.
Publikimi: Vercel.

Pa asnjë varësi në kohë ekzekutimi: edhe klienti i Supabase-s edhe shkruesi
i skedarëve Excel janë brenda repo-s. Faqja e kyçjes shkarkon 187 KB të
ngjeshura; pas kyçjes së parë gjithçka vjen nga pajisja.

---

## Gjendja

| Faza | Statusi |
| --- | --- |
| 1 — Auditimi i katër Excel-ave | përfunduar |
| 2 — Arkitektura, skema, migrimet | përfunduar, 50 migrime |
| 3 — Importimi dhe validimi | përfunduar në Supabase reale |
| 4 — Kyçja dhe guacka | përfunduar |
| 5 — Paneli i agjentit | përfunduar |
| 6 — Panelet e menaxherit dhe distributorit | përfunduar |
| 7 — Paneli i administratorit dhe raportet | përfunduar |
| 8 — Cilësia e të dhënave dhe raportet e mbulimit | përfunduar |
| 9 — Pa internet: radha e veprimeve | përfunduar |
| 10 — Njoftimet: radha, orari, kambana, dërguesi | përfunduar; presin dy çelësa |
| 11 — Problemet e terrenit me foto | përfunduar |

Të dhënat në Supabase: **2.572 klientë**, 2.326 me adresë nga Excel-i,
57 plane, 26 terrene, 4 rajone, 2.857 rreshta importi.

Koordinata GPS **nuk ka ende asnjë**, dhe kjo është me qëllim: ato nuk u
importuan nga askund, por ruhen një nga një nga agjenti që qëndron te dera
e pikës. Një koordinatë e hamendësuar është më e keqe se asnjëra — ajo e
dërgon agjentin diku me bindje.

---

## Ngritja nga e para

### 1. Baza e të dhënave

Migrimet zbatohen me radhë, sipas emrit:

```bash
for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -f "$f"; done
psql "$DATABASE_URL" -f supabase/seed/klientet.sql
```

Seed-i është idempotent: mund të rizbatohet pa dyfishuar asgjë.

### 2. Cilësimet e Supabase-s

Në **Authentication → Sign In / Providers**:

- **Allow new users to sign up** → i fikur. Llogaritë i krijon vetëm
  administratori; me të ndezur, kushdo me çelësin publik mund të regjistrohet.
- **Confirm email** → i fikur. Adresat janë `@bimergroup.local`, domen që nuk
  ekziston, prandaj email-i i konfirmimit nuk arrin kurrë. Nëse lihet i ndezur,
  te çdo llogari duhet shënuar **Auto Confirm User**.

### 3. Llogaritë

Krijohen te **Authentication → Users → Add user**, vetëm me email dhe
fjalëkalim. Emri i përdoruesit nxirret nga email-i, ndërsa roli, emri dhe
rajoni merren vetvetiu nga tabela `app.account_plan`:

| Email | Roli | Rajoni |
| --- | --- | --- |
| `njomzajusaj@bimergroup.local` | administrator | — |
| `nerxhivanekasumi@bimergroup.local` | agjent | Prishtina |
| `endritpacolli@bimergroup.local` | agjent | Tereni New |
| `edonitzogjani@bimergroup.local` | agjent | Anamorava |
| `lorentmjekiqi@bimergroup.local` | agjent | Dukagjini |
| `lumnijepantina@bimergroup.local` | menaxher | *caktohet në panel* |
| `edonasylejmani@bimergroup.local` | menaxher | *caktohet në panel* |
| `ali@` `egzon@` `qamil@` `diar@` | distributor | — |

Fjalëkalimet i vendos administratori dhe **nuk ruhen askund në kod**.
Çdo llogari e re hyn me `must_change_password = true`, pra në kyçjen e parë
detyrohet të vendosë një fjalëkalim të vetin.

**Agjenti** pa rajon nuk sheh asnjë plan — 0 plane, 0 terrene. Në panelin e
administratorit shfaqet me shënimin **pa rajon — nuk sheh asgjë**.

**Menaxherja është ndryshe.** Ajo i sheh të 57 planet dhe të 26 terrenet
edhe pa rajon: pamja e saj nuk varet nga rajoni. Ky dokument dikur pohonte
të kundërtën, dhe po ashtu paneli — i thoshte administratores se një
menaxhere nuk sheh asgjë, ndërsa ajo i shihte të gjitha. U mat në bazë dhe
u ndreq. Provat `U1` dhe `U2` te `03_siguria.sql` e mbajnë rregullin: nëse
dikush ia ngushton përsëri pamjen menaxheres, `U2` bie dhe thotë se
paralajmërimi duhet rikthyer.

### 4. Publikimi në Vercel

Variablat e mjedisit:

```
SUPABASE_URL        = https://<projekti>.supabase.co
SUPABASE_ANON_KEY   = sb_publishable_...
AUTH_EMAIL_DOMAIN   = bimergroup.local
```

Çelësin e merr te **Supabase → Settings → API Keys → "Publishable key"**.
Projektet e reja nuk kanë më JWT-në e vjetër `anon`; emri i variablës mbetet
`SUPABASE_ANON_KEY` për thjeshtësi. Ai çelës është publik nga natyra dhe vetëm
lejon kyçjen — e verifikuar drejtpërdrejt: me të, pa u kyçur, çdo tabelë kthen
`401`. Çelësin **Secret** mos e vendos kurrë në frontend.

`scripts/build-config.js` e krijon `public/js/core/config.js` gjatë build-it.
Ai skedar është në `.gitignore` dhe nuk hyn kurrë në git.

### 5. Njoftimet në telefon

Njoftimi ndërtohet në tri hapa, dhe secili punon edhe pa tjetrin:

1. **Ora** (`pg_cron`, çdo 10 minuta) thërret `puna_e_orarit()`, e cila
   lexon orën **lokale** dhe vendos vetë çfarë duhet bërë: plani i mëngjesit
   në 07:30, përmbledhja në 19:00, kujtesat, mbyllja e vizitave të harruara.
   Ora nuk ngulitet në cron me qëllim: `pg_cron` punon në UTC, dhe një orar
   si "06:30 UTC" do të thoshte 07:30 dimrit por **08:30 verës** — njoftimi
   do të zhvendosej në fundjavën e fundit të marsit pa e kuptuar askush.
2. **Dërguesi** (`pg_cron`, çdo 5 minuta) thërret `nis_derguesin()`, e cila
   e lexon çelësin nga **Vault** dhe thërret Edge Function-in `derguesi`.
3. **Kambana** në kokë lexon të njëjtën tabelë. Pra një njoftim që nuk
   mbërriti në telefon — leje e mohuar, telefon pa internet, sistem që e
   hoqi — gjendet gjithsesi kur hapet aplikacioni.

Duhen dy çelësa, dhe rrinë në **dy vende të ndryshme**:

| Çelësi | Ku | Emri |
| --- | --- | --- |
| Çelësi privat i push-it | Edge Functions → Secrets | `VAPID_PRIVATE_KEY` |
| Çelësi i dërguesit | Project Settings → Vault | `derguesi_sekret` |

Asnjëri nuk rri në kod, në migrime apo në git. `nis_derguesin()` është i
sigurt të rrijë i planifikuar edhe para se çelësi të vendoset: kthen një
shënim dhe nuk hedh gabim.

**Një kurth që duhet ditur.** Edge Function-i `derguesi` ka një mbrojtje
të dytën e vetën, që aktivizohet vetëm nëse vendoset sekreti
`DERGUESI_SEKRET`. Nëse e vendos, ai **duhet të jetë i njëjti varg** si
`derguesi_sekret` në Vault. Ndryshe çdo thirrje kthen 401, asnjë njoftim
nuk niset, dhe asgjë nuk e thotë: ora vazhdon të punojë, radha vazhdon të
mbushet, dhe telefonat rrinë të heshtur. Më e thjeshta është ta lësh fare
të pavendosur — "Verify JWT" i Supabase-s e mbron tashmë.

Për ta parë gjendjen:

```sql
select public.nis_derguesin();
```

`radha bosh` — s'ka çfarë të dërgojë. `çelësi nuk është vendosur ende` —
Vault-i është bosh. `u thirr` — gjithçka punon.

### 6. Fotot e problemeve

Kova `problemet` është **private**, me kufi 2 MB dhe vetëm JPEG/PNG/WebP.
Fotoja hapet vetëm me një lidhje të përkohshme të nënshkruar, që vdes pas
një ore. Rruga e dosjes nis me id-në e klientit, pra lejet mbështeten te e
njëjta gjë si gjithçka tjetër — cilat pika i sheh ky përdorues — në vend
të një liste të dytë që do të duhej mbajtur në hap me të parën.

Fotoja ngjishet **në telefon** para se të niset: 1280 piksel, cilësi 0.72,
rreth 200 KB nga 3–5 MB. Pa këtë, një agjente me sinjal të dobët do të
priste një minutë për çdo foto, dhe një mijë probleme me foto do ta
mbushnin planin falas.

### 7. Kopja rezervë

Plani falas nuk mban kopje automatike. Nëse baza humbet, nuk ka nga ku të
kthehet.

```bash
export DATABASE_URL='postgresql://...'   # Supabase → Connect → URI
bash scripts/kopja.sh
```

Nxjerr një dosje të ngjeshur (~600 KB) plus listën e përdoruesve pa
fjalëkalime, dhe mban 14 kopjet e fundit. Dy kufij, **të dy të provuar me
një kthim të vërtetë**:

- Kthimi kërkon një projekt Supabase, jo një Postgres të thatë. Kolona
  `clients.name_normalized` thërret `extensions.unaccent`, që ekziston
  vetëm atje; pa të **të gjithë klientët bien pa u vënë re** — baza
  kthehet me plane e terrene, dhe me zero pika.
- Llogaritë e hyrjes nuk janë në kopje, sepse rrinë në skemën `auth` të
  Supabase-s bashkë me fjalëkalimet e koduara. Të dhënat e punës kthehen
  të plota; kush hyn në sistem rikrijohet me dorë nga lista.

### 8. Fotot pastrohen vetë

Çdo të diel në 03:00, fotot e problemeve të mbyllura më shumë se tre muaj
më parë hiqen nga kova. Hiqet **vetëm fotoja** — raporti mbetet i plotë:
kush e shënoi, kur, pse, dhe çfarë u bë. Një problem që rri i hapur e mban
foton e vet sado kohë të rrijë; aty ajo është ende dëshmi.

### 9. Zhvillimi lokal

```bash
cp public/js/core/config.example.js public/js/core/config.js   # mbushe
cd public && python3 -m http.server 8099
```

---

## Si është ndarë kodi

```
public/
  index.html          kyçja
  app.html            guacka e paneleve
  js/
    core/sb.js        klienti i Supabase-s, emri i përdoruesit -> email
    core/auth.js      kyçja, profili, dalja
    core/ui.js        copëza ndërfaqeje, datat dhe njëjësi/shumësi në shqip
    core/pwa.js       regjistrimi i service worker-it
    core/tema.js      tema e ndritshme/e errët, ndjek telefonin
    core/radha.js     radha e veprimeve pa internet
    core/njoftimet.js leja e njoftimeve dhe abonimi i pajisjes
    core/kambana.js   kambana në kokë; lexon të njëjtën tabelë si push-i
    core/problemet.js problemet e terrenit, ngjeshja e fotos në telefon
    core/raportet.js  raportet, të përbashkëta mes admines dhe menaxheres
    core/pdf.js       PDF i ndërtuar vetë, pa bibliotekë
    core/xlsx.js      shkrues .xlsx pa varësi
    core/kalendar.js  zgjedhësi i datës në shqip
    core/instalo.js   shtimi në ekranin kryesor
    login.js          faqja e kyçjes
    app.js            ruteri sipas rolit dhe ndërrimi i fjalëkalimit
    agjent.js         plani i ditës, check-in/out, rirenditja, pikat e reja
    menaxher.js       gjendja e ditës, kërkimi global
    distributor.js    porositë: merr, dorëzo, shëno pa dorëzim
    admin.js          pulsi në kohë reale, përdoruesit, raportet, cilësia
  sw.js               service worker: guacka, push, njoftimet
supabase/
  migrations/         50 migrime, zbatohen me radhë
  seed/klientet.sql   të dhënat nga katër Excel-at
  tests/              shimi lokal dhe tetë grupe testesh
  functions/derguesi  dërgon njoftimet në telefona (Deno, Edge Function)
  functions/llogarite krijimi i llogarive nga paneli
scripts/
  test.sh             e gjithë suita me një komandë
  importet.mjs        kontrollon se çdo import ekziston vërtet
  import_excel.py     importi nga Excel
  build-config.js     krijon config.js gjatë build-it
docs/                 arkitektura dhe raporti i importit
```

---

## Siguria

- Autorizimi bëhet me **RLS në Supabase**, jo duke fshehur butona. Fshehja e
  elementeve është vetëm rehati; të dhënat i ndalon baza.
- Roli `anon` nuk ka asnjë privilegj mbi asnjë tabelë. Çelësi publik vetëm
  lejon kyçjen.
- Roli `authenticated` ka vetëm SELECT, INSERT, UPDATE, DELETE — pa TRUNCATE,
  pa REFERENCES, pa TRIGGER. Kush fshin vendoset nga politikat.
- Fjalëkalimet nuk shkruhen kurrë në kod, SQL, dokumentacion apo git.
- Përdoruesit me histori vizitash nuk fshihen; ka vetëm çaktivizim.
- Trigerat `guard_profile_privileges`, `guard_visit_actor` dhe
  `guard_order_fields` ndalojnë ngritjen e rolit, ndërrimin e autorit të
  vizitës dhe prekjen e shënimit të agjentit nga distributori.
  `guard_visit_actor` e detyron `profile_id` të jetë gjithmonë ai i
  thirrësit: askush nuk fut dot një vizitë në emër të tjetrit, as nga
  konsola e bazës.
- Një raport problemi nuk ndryshohet pas dorëzimit, as nga ai që e shkroi.
  RLS-ja nuk i jep agjentit të drejtë përditësimi mbi problemet — një
  raport që mund të ndryshohet pas dorëzimit nuk është raport.
- Mbyllja e një problemi kërkon emër dhe shënim, dhe bëhet vetëm një herë.
  Menaxheret i shohin problemet por nuk i mbyllin: mbyllja mbetet në
  histori me emrin e administratores.
- Çelësat e njoftimeve rrinë te Edge Function Secrets dhe te Vault, kurrë
  në kod apo në git. `.gitignore` përjashton `*.vapid-privat.txt`.

## Kufijtë e njohur

Gjëra që punojnë sot, por që dikush duhet t'i dijë:

- **Numrat javorë të agjentit** (`java_ime()`) e mbyllin filtrin brenda
  funksionit, me `profile_id = auth.uid()`. Kjo nuk është tepri: politika
  `visits_select` e lejon agjentin të shohë vizitat e **tjetrit** te pikat
  e terrenit të vet, pra një raport i mbështetur te RLS-ja do t'i përzinte
  numrat e tij me ata të një menaxhereje që punoi në të njëjtat pika.
  Prova `Z1` e dokumenton: agjenti i sheh ato vizita, dhe numrat prapë
  kthejnë vetëm të tijat.
- **Kambana filtron gjithmonë sipas vetes.** Politika e lejon
  administratoren të lexojë njoftimet e të gjithëve — e dobishme për
  raporte, e gabuar për një kambanë. Pa `eq('profile_id', ...)` ajo do të
  shihte çdo njoftim të çdo agjenti.

## Testet

Të gjitha me një komandë. Suita i zbaton migrimet nga e para mbi një bazë
lokale, pastaj çdo dosje testesh me radhë.

```bash
bash scripts/test.sh
```

**111 prova**, të ndara sipas temës:

| Dosja | Çfarë mbron |
| --- | --- |
| `01_rrjedha_e_vizites.sql` | check-in, check-out, mbyllja automatike |
| `02_rolet_dhe_rls.sql` | rolet dhe pamja e secilit |
| `03_siguria.sql` | lejet, komentet me gjurmë, rajoni dhe pamja |
| `04_*`, `05_njoftimet.sql` | radha, rregullat e dërgimit, ora |
| `06_skenaret.sql` | një ditë e plotë pune, të katër rolet |
| `07_problemet.sql` | problemet, radha pa internet, raporti |
| `08_java_ime.sql` | numrat javorë të agjentit |
| `09_derguesi.sql` | dërguesi nuk hedh gabim kurrë |

Suita kontrollon edhe **importet e moduleve**, me `scripts/importet.mjs`.
Kjo nuk është kujdes i tepërt: një import i emërtuar që nuk ekziston nuk e
kap as ESLint-i — `no-undef` sheh emra të papërcaktuar brenda një dosjeje,
ndërsa një import i gabuar *përcakton* një emër, thjesht një emër që nuk
mbërrin kurrë. Ndodhi vërtet: `raportet.js` kërkonte `iso` nga `ui.js`, ai
nuk ekzistonte, importi binte dhe **paneli i administratores nuk hapej fare**.
Asnjë provë SQL nuk e kapte dot, sepse asnjëra nuk hap faqe.

`00_shim_lokal.sql` krijon rolet dhe `auth.uid()` që ekzistojnë vetëm në
Supabase. Në Supabase reale nuk duhet zbatuar.

## Gatishmëria para nisjes

`scripts/gatishmeria.sql` — vetëm lexim, nuk ndryshon asgjë. Ngjitet te
Supabase → SQL Editor → Run, dhe kthen dhjetë rreshta me gjendjen: `OK`,
`KUJDES` ose `NDAL`.

`NDAL` do të thotë që dikush nuk do të punojë dot: një agjent pa rajon hap
aplikacionin dhe sheh listë bosh — asgjë nuk gaboi, thjesht nuk ka punë. Ky
është dështimi më i heshtur i sistemit, prandaj kontrollohet veçmas.

Kontrolli është provuar duke prishur qëllimisht bazën: agjent pa rajon, pikë
jashtë çdo plani, vizitë tetë-sekondëshe. I kapi të tria.

Nuk është ende buton në panel, sepse kjo do të kërkonte një migrim të ri në
prodhim. Kur të jetë radha, bëhet funksion `gatishmeria()` dhe një skedë te
administratorja.
