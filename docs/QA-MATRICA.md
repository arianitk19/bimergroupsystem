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

## Çfarë mbulohet sot, me numra

| Shtresa | Mjeti | Sa | Gjendja |
|---|---|---|---|
| Baza, migrimet, RLS | 13 skedarë SQL | 55 migrime nga e para | ✅ kalojnë |
| Importet e moduleve | `importet.mjs` | 22 module | ✅ |
| Dy burime që pajtohen | `pajtimi.mjs` | 37 shtigje + 22 module | ✅ |
| Pamjet | `pamjet.mjs` | 9 × 5 gjerësi × 2 tema = 90 | ✅ |
| Radha offline | `radha.mjs` | 5 raste | ✅ |
| Fotoja e problemit | `fotoja.mjs` | 4 raste | ✅ |
| Lokacioni | `lokacioni.mjs` | 8 raste | ✅ |
| **Rrjedhat e vërteta në shfletues** | — | **0** | ❌ **mungon** |

Rreshti i fundit është arsyeja pse kjo matricë ekziston. Gjithçka sipër provon
pjesë; asnjë provë nuk hyn si punëtor dhe nuk e kalon ditën nga fillimi në fund.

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
