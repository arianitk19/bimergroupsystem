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
| 2 — Arkitektura, skema, migrimet | përfunduar, 21 migrime |
| 3 — Importimi dhe validimi | përfunduar në Supabase reale |
| 4 — Kyçja dhe guacka | përfunduar |
| 5 — Paneli i agjentit | përfunduar |
| 6 — Panelet e menaxherit dhe distributorit | përfunduar |
| 7 — Paneli i administratorit dhe raportet | përfunduar |
| 8 — Cilësia e të dhënave dhe raportet e mbulimit | përfunduar |

Të dhënat në Supabase: **2.572 klientë**, 2.326 lokacione, 57 plane,
26 terrene, 4 rajone, 2.857 rreshta importi.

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

Agjenti ose menaxheri pa rajon nuk sheh asnjë plan. Në panelin e
administratorit këta shfaqen me shënimin **pa rajon — nuk sheh asgjë**.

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

### 5. Zhvillimi lokal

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
    core/ui.js        copëza ndërfaqeje dhe datat në shqip
    core/pwa.js       regjistrimi i service worker-it
    core/xlsx.js      shkrues .xlsx pa varësi
    login.js          faqja e kyçjes
    app.js            ruteri sipas rolit dhe ndërrimi i fjalëkalimit
    agjent.js         plani i ditës, check-in/out, rirenditja, pikat e reja
    menaxher.js       gjendja e ditës, kërkimi global
    distributor.js    porositë: merr, dorëzo, shëno pa dorëzim
    admin.js          pulsi në kohë reale, përdoruesit, raportet, cilësia
supabase/
  migrations/         22 migrime, zbatohen me radhë
  seed/klientet.sql   të dhënat nga katër Excel-at
  tests/              shimi lokal dhe tri grupe testesh
scripts/              importi nga Excel dhe build-config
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

## Testet

```bash
psql "$DATABASE_URL" -f supabase/tests/00_shim_lokal.sql     # vetëm lokalisht
psql "$DATABASE_URL" -f supabase/tests/01_rrjedha_e_vizites.sql
psql "$DATABASE_URL" -f supabase/tests/02_rolet_dhe_rls.sql
psql "$DATABASE_URL" -f supabase/tests/03_siguria.sql
```

`00_shim_lokal.sql` krijon rolet dhe `auth.uid()` që ekzistojnë vetëm në
Supabase. Në Supabase reale nuk duhet zbatuar.
