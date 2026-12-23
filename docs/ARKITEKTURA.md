# Arkitektura — BIMER GROUP SYSTEM

Faza 2. Skema e databazes, autorizimet dhe struktura e frontend-it.
Kodi i aplikacionit nuk eshte shkruar ende.

## Zinxhiri i te dhenave

```
region  ->  territory  ->  route_plan  ->  route_plan_client  ->  client
 (4)         (26)           (57)             (2,572)              (2,572)
```

Nje `route_plan` eshte nje bllok i vetem i Excel-it — p.sh. `GJAKOVA  II`.
Shumica e fleteve mbajne 2–3 blloqe, prandaj 31 fletё japin 57 plane.

Prishtina i ka fletet sipas ditёs, jo sipas qytetit. Prandaj dita ruhet te
`route_plans.workday` dhe terreni merret nga permbajtja: planet e Podujeves
jane terren me vete, pjesa tjeter eshte Prishtina.

## Tabelat

| Tabela | Roli |
| --- | --- |
| `regions`, `territories`, `route_plans` | struktura e terreneve, e nxjerre nga Excel-i |
| `client_types` | kodet e kolones Lloji; etiketat i mbush admini |
| `clients` | 2,572 pikat e shitjes, me soft delete |
| `client_locations` | adresa, GPS dhe gjendja e verifikimit |
| `route_plan_clients` | rreshti i Excel-it: klienti ne nje plan, ne nje pozicion |
| `profiles`, `user_assignments` | perdoruesit, rolet dhe terrenet e caktuara |
| `visits`, `visit_comments` | Check-in / Check-out dhe komentet |
| `orders`, `order_items`, `order_status_history` | porosite dhe distribuimi |
| `audit_logs`, `notifications` | gjurmimi dhe njoftimet |
| `push_subscriptions` | pajisjet e abonuara per njoftime, me numerues deshtimesh |
| `problems` | problemet e terrenit: arsyeja si kod, foto opsionale |
| `visit_comment_history` | versioni i vjeter i çdo komenti te ndryshuar |
| `import_batches`, `import_rows` | gjurma e plote e importit nga Excel |

## Dy fusha renditjeje

`route_plan_clients.original_nr` ruan numrin e Excel-it dhe nuk ndryshon kurre.
`display_order` eshte renditja e punes, qe agjenti e ndryshon. Eshte `numeric`,
prandaj nje klient i ri futet mes dy te tjereve pa rinumeruar listen.

## Autorizimet

RLS eshte i ndezur ne 18 tabela. Frontend-i nuk mbron asgje; ai vetem fsheh
ate qe databaza tashme e ka ndaluar.

| Roli | Çfare sheh |
| --- | --- |
| `agjent` | terrenet e rajonit te vet, klientet dhe vizitat e tyre |
| `menaxher` | terrenet e caktuara me `user_assignments` |
| `distributor` | te gjitha porosite dhe vetem klientet qe kane porosi |
| `super_admin` | gjithçka, plus `audit_logs` |

Funksionet ndihmese rrine ne skemen `app`, qe nuk ekspozohet nga API. Jane
`security definer`, prandaj nuk hyjne ne cikel me RLS-in e tabeles `profiles`.

### Mbrojtja e kolonave

RLS vendos CILAT rreshta preken, por jo CILAT kolona. Politika
`profiles_update_self` e lejon perdoruesin te ndryshoje rreshtin e vet — pa
mbrojtje shtese kjo do te thoshte qe nje agjent e ngre veten ne `super_admin`
me nje `update` te vetem. Prandaj tre triggera mbyllin boshllekun:

| Triggeri | Çfare ndalon |
| --- | --- |
| `profiles_guard_privileges` | perdoruesi nuk ndryshon dot rolin, statusin, username-in dhe rajonin e vet |
| `visits_guard_actor` | vizita lidhet gjithmone me ate qe e krijon, me rolin e tij te vertete |
| `orders_guard_fields` | distributori prek vetem gjendjen e distribuimit, jo shenimin e agjentit |

Te treta e lejojne kalimin kur `auth.uid()` eshte bosh — service role ose SQL
direkt gjate konfigurimit. Anon nuk i prek dot keto tabela, prandaj eshte e sigurt.

### Performanca e politikave

Politikat nuk therrasin funksione per rresht. Ato perdorin
`in (select app.accessible_client_ids())`, qe Postgres e llogarit nje here per
query si hash. Varianti i pare, me nje funksion per rresht, e bente planifikuesin
te skanonte te 2,572 klientet: 124 ms per nje plan me 43 kliente. Me kete
forme, 14 ms.

Vizita mbyllet vetem nga ai qe e hapi. Vizitat e menaxherit ruhen ne te
njejten tabele por me `actor_role = menaxher`, keshtu qe nuk mbishkruajne
vizitat e agjentit per te njejtin klient.

## Autentifikimi

Perdoruesi hyn me username — `nerxhivanekasumi`, `ali`. Supabase Auth punon
me email, prandaj username-i lidhet me `<username>@bimergroup.local`, nje
adrese e brendshme qe perdoruesi nuk e sheh kurre. Autentifikimi eshte real;
frontend-i nuk simulon asgje.

`profiles.must_change_password` eshte `true` per çdo llogari te re. Login-i e
detyron nderrimin perpara se te hapet paneli.

### Krijimi i llogarive

Paneli i Supabase-s, kur shton nje perdorues, dergon vetem email dhe
fjalekalim — asnje metadata. Versioni i pare i trigerit e krijonte profilin
vetem nese metadata permbante `username`, prandaj çdo llogari e krijuar ne
menyren e zakonshme mbetej pa profil dhe perdoruesi nxirrej jashte.

Tani `app.handle_new_auth_user` e nxjerr emrin e perdoruesit nga pjesa para
`@` e email-it, e pastron sipas kufizimit te tabeles, dhe shton nje numer
nese emri eshte i zene. Roli, emri dhe rajoni merren nga `app.account_plan`,
nje tabele me te njejtit njembedhjete persona — pa fjalekalime. Metadata, kur
jepet, ka perparesi.

Pa `region_id` nje agjent ose menaxher sheh zero plane. Prandaj kater agjentet
e marrin rajonin vetvetiu, ndersa menaxheret shfaqen ne panelin e adminit me
shenimin **pa rajon — nuk sheh asgje** derisa t'u caktohet.

## RPC-te

Te gjitha jane SECURITY INVOKER, pervec atyre te shenuara. Kjo do te thote se
RLS vendos se çfare sheh secili: i njejti funksion i jep agjentit planet e veta
dhe administratorit gjithçka, pa asnje kontroll roli te shkruar me dore.

| Funksioni | Per çfare |
| --- | --- |
| `get_route_plan_day(plan, date)` | Lista ditore ne renditjen e punes, me kater vizitat e fundit |
| `check_in(client, plan, lat, lng)` | Hap nje vizite |
| `check_out(visit, koment, porosi, nota, urgjenca, lat, lng)` | Mbyll viziten dhe, nese ka, krijon porosine |
| `add_plan_client(plan, emri, lloji, adresa)` | Shton nje pike te re ne fund te planit |
| `reorder_plan_clients(plan, ids[])` | Rirendit planin; numrat e Excel-it nuk preken |
| `search_points(query, date, limit)` | Kerkim pikash kudo brenda fushes se perdoruesit |
| `day_overview(date)` | Gjendja e dites sipas terrenit |
| `distributor_orders(status, date)` | Puna e distributorit, urgjentet siper |
| `set_order_status(order, status, arsye)` | Kalimet e lejuara te statusit te porosise |
| `admin_pulse(date)` | Numrat e dites per gjithe kompanine |
| `open_visits_now()` | Kush eshte brenda nje vizite tani |
| `report_by_person(nga, deri)` | Raport per person ne nje interval datash |
| `report_by_territory(nga, deri)` | Mbulimi sipas terrenit: pika, te vizituara, perqindje |
| `report_uncovered(nga, deri, limit)` | Pikat qe nuk u vizituan fare ne interval |
| `data_quality()` | Numrat e cilesise: dublikate, pa adrese, pa lloj, pa koordinata |
| `duplicate_groups(limit, offset)` | Grupet e dublikateve, te renditura bashke, me faqezim |
| `resolve_duplicate(id, vendim)` | 'ndryshe' heq shenjen; 'hiq' largon piken nga plani |

Rendi i veprimeve te `add_plan_client` ka rendesi: klienti i ri nuk eshte "i
arritshem" per RLS derisa te lidhet me nje plan, prandaj lokacioni shkruhet i
fundit. Me tri kerkesa te ndara nga frontend-i, nje deshtim ne mes do te linte
kliente jetime.

`resolve_duplicate` e pranon vetem administratorin, dhe refuzon te largoje nje
pike qe ka vizita te regjistruara: historiku nuk prishet per nje pastrim te
dhenash. Klienti nuk fshihet kurre — largohet vetem lidhja me planin.

`set_order_status` nuk e beson frontend-in: dorezimi pa marrje refuzohet,
"nuk u dorezua" pa arsye refuzohet, dhe porosine e mbyll vetem distributori qe
e mori ose administratori.

## Porosia

Porosia lind te Check-out por ruhet si entitet i veçante: vizita mbyllet
brenda dites, porosia jeton derisa distributori e dorezon. `territory_id`
kopjohet ne krijim, qe grupimi i distributorit — `Gjilan I – agjenti – 10
porosi` — te dale drejtperdrejt nga databaza.

`order_items` ekziston por eshte opsionale. Derisa te vije katalogu i
produkteve, porosia punon me shenim teksti.

## Lokacionet

Asnje nga kater Excel-at nuk mban koordinata. Çdo klient nis me
`location_status = 'paverifikuar'`. Nje constraint ndalon shenimin e nje
lokacioni si te verifikuar pa koordinata: adresa tekstuale nuk eshte GPS.

Koordinatat mblidhen nga terreni, ne tri rruge (migrimi 26):

| Rruga | Statusi qe le | Kur ndodh |
|---|---|---|
| `check_in` | `paverifikuar` | Vete GPS-i i vizites, kur pika s'ka ende koordinate. Zero prekje shtese. |
| `add_plan_client` | `paverifikuar` | Agjenti shton pike te re duke qendruar para saj. |
| `set_client_location` | `verifikuar` | Agjenti shtyp "Ruaje lokacionin" te detajet e pikes, me emrin dhe daten. |

Nje koordinate e pohuar nuk mbishkruhet kurre nga nje e automatizuar:
`check_in` shkruan vetem kur `latitude` ose `longitude` jane NULL.

Shkrimi i lokacionit brenda `check_in` eshte ne nje bllok me exception te
vetin. Nje deshtim aty nuk e prish viziten — vizita eshte me e rendesishme
se koordinata.

Autorizimi nuk eshte ne funksion por ne RLS: `set_client_location` eshte
`security invoker`, prandaj agjenti e ndryshon vetem lokacionin e nje pike
qe ndodhet ne planet e tij.

Gjendja me 12.12.2026: 0 nga 2.326 lokacione kane koordinata. Butoni
"Hap ne harte" ekziston por nuk i shfaqet askujt derisa terreni t'i mbushe.

## Struktura e frontend-it

Kater panele, nje guacke. `app.js` eshte ruteri: lexon rolin nga profili dhe
hap panelin perkates. Ruteri eshte edhe roje — nje rol nuk hyn dot ne panelin
e nje tjetri duke shkruar hash-in me dore, dhe askush nuk e kalon ekranin e
fjalekalimit. Kjo eshte rehati; mbrojtja e vertete mbetet RLS.

| Skedari | Paneli |
| --- | --- |
| `agjent.js` | Plani i dites, check-in/out, rirenditja me terheqje, pikat e reja |
| `menaxher.js` | Gjendja e dites sipas terrenit, kerkim global, hyrje ne çdo plan |
| `distributor.js` | Porosite ne tri gjendje: te reja, tek une, sot |
| `admin.js` | Pulsi ne kohe reale, perdoruesit, tri raporte me eksport, cilesia e te dhenave |

Lista e pikave perdoret nga dy panele. `renderAgjent(node, prof, opts)` pranon
`planId`, `filtro` dhe `onBack`, keshtu qe menaxheri hap te njejten liste pa
asnje kopje te dyte te logjikes se check-in-it.

### Mbrojtja nga prekja e dyfishte

Pas çdo veprimi lista rivizatohet. Nje prekje e dyte e se njejtes levizje do
te binte mbi nje buton tjeter — p.sh. Check-out mbi nje vizite qe sapo u hap.
Prandaj veprimet shperfillen per 400 ms pas çdo rivizatimi, dhe nje flamur
nuk lejon dy veprime njekohesisht.

### Garat ne kerkim

Kerkimi i menaxherit numeron kerkesat. Nje pergjigje e vonuar nuk e
mbishkruan dot nje me te re — pa kete, ne sinjal te dobet ekrani tregon
rezultatet e gjysmes se fjales.

### Datat

Nuk perdoret `Intl` me 'sq-AL': shumica e shfletuesve nuk e kane ate locale
dhe bien ne anglisht. Emrat e muajve dhe te diteve jane te shkruar ne
`core/ui.js`, dhe ora eshte gjithmone 24-oreshe.

### Eksporti

`core/xlsx.js` shkruan nje `.xlsx` te vertete pa asnje biblioteke: nje skedar
Excel eshte nje ZIP me pak XML brenda, dhe hyrjet shkruhen te pangjeshura.
Numrat dalin si numra, jo si tekst, keshtu qe Excel i mbledh. PDF-ja behet me
`window.print()` dhe nje fletestil qe heq menyne dhe butonat.

## Puna pa internet

Dukagjini dhe Anamorava kane zona pa sinjal. Pa radhe, nje check-in aty
deshton dhe agjenti duhet ta rifuse viziten me vone nga kujtesa — pra ora,
kohezgjatja dhe shpesh edhe vete vizita humbasin.

- Telefoni e cakton **vete** id-ne e vizites dhe oren e sakte. Prandaj
  check-out-i e di cilen vizite po mbyll edhe pa pare kurre serverin.
- Veprimi provohet menjehere. Nese deshton per shkak te rrjetit, hyn ne
  radhe dhe ekrani vazhdon sikur te kishte kaluar.
- Nje deshtim rrjeti e ndal derdhjen dhe e ruan radhen; nje **gabim i
  vertete i serverit** e nxjerr veprimin nga radha dhe e shenon si te
  deshtuar. Shiriti nen koke i tregon te dyja gjendjet veç e veç: "po
  dergohen" nuk eshte e njejta gje me "nuk u ruajten".
- Risjellja eshte e sigurt: serveri e njeh te njejten id dhe kthen rreshtin
  ekzistues ne vend qe te krijoje nje te dyte. E njejta gje vlen per
  problemet, permes `shto_problem(p_id, ...)`.

Ruhet ne `localStorage`: veprimet jane te vogla dhe te pakta, dhe nje agjent
qe mbetet jashte linje disa ore nuk e mbush dot.

## Njoftimet

Tre pjese, dhe secila punon edhe pa tjetren:

| Pjesa | Si | Sa shpesh |
| --- | --- | --- |
| `puna_e_orarit()` | `pg_cron` | çdo 10 minuta |
| `nis_derguesin()` -> Edge Function `derguesi` | `pg_cron` + `pg_net` | çdo 5 minuta |
| Kambana ne koke | lexon vete tabelen | kur hapet aplikacioni |

`puna_e_orarit()` lexon oren **lokale** dhe vendos vete çfare duhet bere.
Ora nuk ngulitet ne cron me qellim: `pg_cron` punon ne UTC, pra "06:30 UTC"
do te ishte 07:30 dimrit dhe 08:30 veres. Mbrojtja nga perseritja eshte
vete radha e njoftimeve — nese per sot ekziston nje njoftim i atij lloji,
puna nuk perseritet. Pra as rinisja e bazes, as nje cron qe fiket e ndizet,
nuk prodhojne dy njoftime.

Kambana lexon **te njejten tabele** qe ushqen push-in. Nje njoftim i humbur
ne telefon — leje e mohuar, telefon pa internet, sistem qe e hoqi —
gjendet gjithsesi ketu. Filtrimi sipas vetes eshte i detyrueshem: politika
e lejon administratoren te lexoje njoftimet e te gjitheve.

## Realtime dhe Storage

Ne Supabase nje tabele nuk transmeton asgje derisa t'i shtohet publikimit
`supabase_realtime`. Migrimi 11 i shton `visits`, `orders` dhe `notifications`,
dhe u vendos `replica identity full` qe payload-i i UPDATE te mbaje edhe vlerat
e vjetra. Realtime respekton RLS-in, prandaj agjenti merr ngjarje vetem per
terrenet e veta dhe super admini per te gjitha.

Bucket-i `profile-photos` eshte privat, me kufi 2 MB dhe vetem JPEG/PNG/WebP.

## Rezultatet e Supabase Advisor

Pas aplikimit ne Supabase reale, analizuesi i Supabase nxori 19 probleme.
Te gjitha u mbyllen me migrimet 12, 13 dhe 14.

| Problemi | Sasia | Zgjidhja |
| --- | --- | --- |
| Ekstensioni `unaccent` ne skemen publike | 1 | kaloi ne `extensions` |
| Funksion pa `search_path` te fiksuar | 1 | `app.touch_updated_at` |
| `rls_auto_enable()` i therritshem nga anon dhe authenticated | 2 | privilegjet u hoqen |
| `auth.uid()` i rillogaritur per rresht | 6 | i mbeshtjelle ne `(select ...)` |
| Politika te shumefishta per te njejtin veprim | 9 | nje politike per tabele dhe veprim |
| Celesa te huaj pa indeks | 12 | 12 indekse te rinj |

Gjendja perfundimtare: **0 gabime dhe 0 paralajmerime** ne te dy analizuesit.

Ndryshimi i politikave nuk preku asnje rregull autorizimi — vetem formen e
tyre. Te 15 testet e sigurise kaluan para dhe pas. Lista ditore ra nga
14 ms ne 10.4 ms.

## Çfare nuk eshte verifikuar ende

| Pika | Gjendja |
| --- | --- |
| Ekzekutimi ne nje projekt real Supabase | **i perfunduar** — projekti `tszailnukiegljvefhzg`, PostgreSQL 17 |
| Triggeri `on_auth_user_created` mbi `auth.users` | **u aplikua pa probleme** |
| Struktura e Supabase-s vs ajo lokale | **identike** — te 11 gjurmet md5 perputhen |
| Testet e sigurise | pjese e 111 provave qe kalojne; ne Supabase kerkojne llogari reale |
| Rrjedha e plote mbi Supabase reale | **e provuar** — 17 hapa, llogari prove e krijuar dhe e fshire |
| `check_in` / `check_out` mbi Supabase reale | **punojne** — vizite, porosi, koment, kohezgjatje |
| Ngritja e rolit nga agjenti mbi Supabase reale | **e bllokuar** nga trigeri |
| Izolimi i rajoneve mbi Supabase reale | **i verifikuar** — 0 plane te rajoneve te tjera |
| Kyçja nga shfletuesi me fjalekalim te vertete | **e bere** — 23.12, si administratore dhe si agjente |
| Paneli i administratores mbi Supabase reale | **i provuar** — te shtate skedat, ne gjeresi telefoni |
| Rrjedha e agjentit mbi Supabase reale | **e provuar** — problem me verifikim, check-in, check-out, 0/44 -> 1/44 |
| Njoftimi i administratores per nje problem | **i provuar** — mberriti sakte nje here |
| Eksporti PDF dhe Excel i raporteve | **i provuar** — te dy formatet, shkronjat shqip te paprishura |
| Realtime i pulsit mbi Supabase reale | pjeserisht — treguesi "drejtperdrejt" u pa; perditesimi i gjalle jo ende |
| Paneli i distributorit mbi Supabase reale | jo ende — kerkon nje porosi te vertete, dhe nuk ka asnje |
| Paneli i menaxheres mbi Supabase reale | jo ende — kodi ndahet me pamjen "Terreni" qe u provua |
| Njoftimet ne telefon (push) | jo ende — presin dy çelesa |
| Krijimi i perdoruesve nga vete paneli i adminit | **punon** — fjalekalimin e vendos administratorja, nuk kalon kurre neper bazen e te dhenave |
| Kufizimi i tentimeve te hyrjes | konfigurohet ne panelin e Supabase, jo ne SQL |
| Backup-i dhe procedura e rikthimit | e papercaktuar |
| Kuptimi i kodeve S, GJ, Q, AD, V | **i sqaruar nga pronari**: GJ = dyqane "Gjithçka 1€", S = dyqane me gjera shtepiake e kozmetike dhe sallone ondulimi, Q = Qepesi, AD = Art Dekor, V = pika bashkepunuese, X = bashkepunim i nderprere (agjentet nuk shkojne) |
| Koordinatat GPS te pikave | nuk ekzistojne ne Excel |
| Katalogu i produkteve per `order_items` | pret te dhena nga klienti |

## Supabase Free

Asgje ne kete skeme nuk kerkon planin Pro. Realtime, RLS, Auth dhe Storage
jane te gjitha ne Free. Kufizimet qe duhen mbajtur parasysh:

| Burimi | Free | Perdorimi i pritur |
| --- | --- | --- |
| Databaza | 500 MB | 2,572 kliente + vizitat e nje viti rrine lirshem brenda |
| Storage | 1 GB | fotot e problemeve, ~200 KB secila pas ngjeshjes ne telefon |
| Realtime | 200 lidhje te njekohshme | 11 perdorues |
| Pauza pas 7 ditesh pa aktivitet | po | nuk ndodh ne perdorim te perditshem |

Kalimi ne Pro nuk kerkon ndryshim te logjikes.

## Testimi

```
psql -f supabase/tests/00_shim_lokal.sql       # imitim i Supabase per Postgres lokal
psql -f supabase/tests/01_rrjedha_e_vizites.sql
psql -f supabase/tests/02_rolet_dhe_rls.sql
```

```
psql -f supabase/tests/03_siguria.sql           # 15 teste sigurie
```

Te verifikuara ne PostgreSQL 16:

| Testi | Rezultati |
| --- | --- |
| 2,572 rreshta krahasuar rresht per rresht me Excel-in | 0 ndryshime |
| Numri i klienteve per secilin nga 57 planet | 0 gabime |
| Rishkrimi i seed-it nuk dyfishon asgje | ok |
| 15 teste sigurie (ngritje roli, izolim rajonesh, distributor, anon) | 15/15 |
| Check-in i dyfishte, Check-out pa Check-in | te bllokuara |
| Lista ditore, 43 kliente / 81 kliente | 14 ms / 15 ms |
