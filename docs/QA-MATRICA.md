# Matrica e QA-së

Nxjerrë nga kodi me `node scripts/inventari.mjs`, jo nga kujtesa: një listë e
shkruar me dorë harron pikërisht atë që s'e kemi në mend — dhe ajo që s'e kemi
në mend është ajo që s'e kemi provuar. Rigjenerohet kur shtohet një ekran.

## Inventari

| skedari | pamje | butona | fusha |
|---|---|---|---|
| `admin.js` | 9 | 19 | 2 |
| `agjent.js` | 5 | 18 | 6 |
| `app.js` | 2 | 9 | 2 |
| `core/kalendar.js` | 1 | 5 | 0 |
| `core/kambana.js` | 1 | 1 | 0 |
| `core/ndihma.js` | 0 | 2 | 0 |
| `core/problemet.js` | 0 | 3 | 2 |
| `core/raportet.js` | 1 | 9 | 2 |
| `distributor.js` | 0 | 7 | 1 |
| `menaxher.js` | 1 | 4 | 1 |
| **gjithsej** | **20** | **77** | **16** |

## Nivelet — dhe çfarë do të thotë "kaloi" në secilin

Asnjë rresht nuk thotë vetëm "kaloi". Niveli është pjesë e pohimit.

| Shënimi | Çfarë do të thotë vërtet |
|---|---|
| **provuar me Supabase të rremë** | Ekrani dhe logjika. Nuk prek SQL, nuk prek RLS. Një politikë e gabuar do të kalonte e pavërejtur. |
| **provuar me bazë të vërtetë prove** | Postgres me të 55 migrimet + PostgREST. SQL e vërtetë, RLS e vërtetë, JWT i vërtetë. Auth-i është portal prove, jo GoTrue. |
| **vetëm me dorë** | Parë me sy, pa provë që e mban. |
| **pa provuar** | Nuk është prekur. |

## Gjendja sot

| Shtresa | Mjeti | Sa | Niveli |
|---|---|---|---|
| Bazë, migrime, RLS | 13 skedarë SQL | 55 migrime nga e para | bazë e vërtetë |
| Importet, pajtimi | 2 skripte | 59 kontrolle | statike |
| Pamjet | `pamjet.mjs` | 90 | të rremë |
| Radha, fotoja, lokacioni | 3 skripte | 17 raste | të rremë |
| Hyrja, kërkimi, përditësimi | `rrjedhat.mjs` | 3 × 3 motorrë = 9 | të rremë |
| Hyrja, RLS e agjentit | `rrjedhat-baza.mjs` | 4 | **bazë e vërtetë prove** |
| Kufijtë e qasjes me numra | `qa/rls-numra.mjs` | 7 | **bazë e vërtetë prove** |

Hyrja është **provuar me portal prove**, jo me Auth të vërtetë. GoTrue,
Edge Functions dhe Realtime mbeten **pa provuar** deri te GitHub Actions me
Supabase lokal.

## Kufiri i vërtetë, i provuar

Docker-i nuk punon në mjedisin ku ekzekutoj (`/var/run/docker.sock` nuk
ekziston), pra **Supabase lokal nuk ngrihet dot**. Pa të mungojnë:

- Auth-i i vërtetë (GoTrue): hyrja, sesioni i skaduar, ndërrimi i detyruar i
  fjalëkalimit — të gjitha kalojnë përmes tij.
- Edge Functions: `derguesi` dhe `llogarite`.
- Realtime.

Pa zgjidhjen e kësaj, rrjedhat me hyrje të vërtetë nuk provohen dot ndryshe veç
me `sb.js` të zëvendësuar — që provon logjikën e ekranit, por jo integrimin.
Kjo do të shënohet ashtu siç është në çdo rresht, pa u quajtur e provuar.

Shfletuesit janë gati: Chromium, Firefox dhe WebKit të tre nisen.

## Mbrojtja

Çdo provë ndalet nëse adresa e bazës përmban `tszailnukiegljvefhzg`. Prodhimi
preket vetëm me lexim.

Etiketa e kthimit: `para-qa` → `315c7da`. Dega e punës: `qa-automatik`.

## Hollësitë e inventarit

### admin.js
- pamje: viewPulsi, viewTerreni, hapPlanin, viewPorosite, viewPerdoruesit, viewCilesia, viewHistoriku, viewProblemet, hapMbylljen
- butona: ← Të gjitha terrenet · ${escapeHtml(f.etiketa)} · Kthe në pritje · Krijo llogarinë · ${u.is_active ? 'Çaktivizo' : 'Aktivizo' · Rivendos fjalëkalimin · Fshi · ${veprimi === 'krijo' ? 'Krijo' : 'Riven · Anulo · ← Mbrapa · E ndryshme · 0 ? 'disabled title="Ka vizita të regji · Tjera → · Të hapura · Të gjitha · Shiko foton · Mbylle · Lëre hapur · Mbylle problemin
- fusha: Fjalëkalimi i parë, mb-${id}

### agjent.js
- pamje: viewPlanPicker, hapPlanin, viewDita, vizato, hapRenditjen
- butona: ${onBack ? 'Kthehu' : 'Ndrysho'} · × · ${ICON.plus} Shto pikë · ${ICON.sort} Rendit · Mbyll · ${escapeHtml(fjala)}${ vetemPaLo · Mbyll vizitën · Fillo vizitën · Jo · Po · Normale · Urgjente · Shëno problem · Anulo · Ruaj renditjen · Shto pikën · ${ koordinata ? 'Përditëso lokac · Provo përsëri
- fusha: q, cmt, ord, nEmri, nAdr, nLloj

### app.js
- pamje: viewPasswordChange, viewConsent
- butona: Ruaj dhe vazhdo · Pranoj dhe vazhdoj · ${escapeHtml(veprimi.etiketa)} · Jo tani · Mirë · Provo përsëri · Provo sërish · Kopjo për administratoren · Mbyll
- fusha: pw1, pw2

### core/kalendar.js
- pamje: vizato
- butona: ‹ · › · Anulo · Sot · ${d}

### core/kambana.js
- pamje: vizatoNumrin
- butona: Mbyll

### core/ndihma.js
- butona: ${escapeHtml(UDHEZIMET[r].emri)} · Mbyll

### core/problemet.js
- butona: Shto një foto · Anulo · Dërgo
- fusha: pTxt, pFile

### core/raportet.js
- pamje: viewRaportet
- butona: ${escapeHtml(r.skeda || r.etiketa)} · ${escapeHtml(dataShqip(iso(para7)))} · ${escapeHtml(dataShqip(iso(sot)))} · Shfaq · Sot · 7 ditë · 30 ditë · Shkarko Excel · Shkarko PDF
- fusha: nga, deri

### distributor.js
- butona: ${escapeHtml(p.etiketa)} · Merr · Nuk u dorëzua · Dorëzova · Kthe në dorë · Anulo · Ruaj
- fusha: ars

### menaxher.js
- pamje: hapPlanin
- butona: × · Sot · Raportet · ← Të gjitha terrenet
- fusha: q
