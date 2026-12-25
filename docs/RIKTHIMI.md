# Kur baza humbet

Kjo faqe hapet në ditën më të keqe. Prandaj është e shkurtër, dhe çdo rresht
këtu është provuar vërtet — një kopje u kthye në një bazë krejt të pastër dhe
u pa se çfarë bie. Asgjë këtu nuk është shkruar nga leximi i dokumentimit.

## Tri hapat

```bash
export DATABASE_URL='<lidhja e projektit TË RI Supabase>'
bash scripts/rikthimi.sh kopjet/bimer-<data>.sql.gz
```

Skripti ndez shtesat, kthen bazën, rikthen trigerin dhe **numëron** çfarë erdhi.
Nëse një tabelë del bosh, ndalon me gabim. Kjo është me qëllim: dështimi i
vërtetë nuk bërtet, ai hesht.

Pastaj llogaritë e hyrjes, që nuk janë në kopje:

1. Në bazë: `select app.vjetersoji();` — lëshon emrat (`ali` → `ali.vjeter`).
2. Në panelin e Supabase: krijo llogaritë me emrat e vërtetë, sipas listës
   `bimer-<data>.perdoruesit.txt` që shoqëron kopjen.
3. Në bazë: `select * from app.rilidh();` — çon çdo lidhje te llogaria e re.

## Pse pikërisht kjo radhë

Procedura e mëparshme thoshte "krijo llogaritë, pastaj rilidh profilet".
Ajo **nuk funksionon**, dhe këtu është pse:

- `profiles.username` është unik, dhe trigeri krijon një profil sapo hapet
  llogaria. Pra krijimi i `ali` përplaset me profilin e vjetër `ali` dhe
  dështon në rreshtin e parë. Hapi 1 e zgjidh këtë.
- "Rilidh profilet" nuk është një rresht: një profil i vetëm preket nga
  **16 çelësa të huaj në 14 tabela** — vizitat, porositë, problemet, planet,
  caktimet, auditimi. `rilidhja.sql` i lexon nga katalogu, jo nga një listë e
  shkruar me dorë që nesër harron tabelën më të re.

## Tri gjërat që i nxori prova

| Çfarë mungonte | Çfarë ndodh pa të |
|---|---|
| `extensions.unaccent` i ndezur **para** kthimit | Bien **të 2572 klientët**, kurse planet dhe profilet kthehen. Duket sikur shkoi mirë. |
| `extensions.pg_trgm` | Indeksi i kërkimit nuk krijohet. |
| Trigeri `on_auth_user_created` | Rri mbi `auth.users`, jashtë kopjes. Pa të, çdo llogari e re mbetet **pa profil**: punëtori hyn dhe sistemi nuk di as kush është. |

Të treja i bën `rikthimi.sh`. Lista rri këtu që ta dish **pse** ekziston ai
skript, dhe që ta kuptosh dëmin nëse një ditë dikush e anashkalon.

## Çfarë nuk mbulohet

Fjalëkalimet nuk janë në kopje dhe nuk duhet të jenë — ato i vendos vetë
njeriu në panel. Fotot e problemeve rrinë në Storage, jo në bazë; ato kthehen
veçmas nëse nevojiten.
