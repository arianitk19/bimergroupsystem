#!/usr/bin/env bash
# =====================================================================
# Prova e plote e sistemit, nga e para.
#
# Ndertohet nje baze e zbrazet, zbatohen te gjitha migrimet me rend,
# hidhet seed-i dhe fiksaturat, dhe ekzekutohen testet. Çdo gje brenda
# transaksioneve qe kthehen mbrapsht: nuk mbetet asnje rresht.
#
# Perdorimi:  PGHOST=... PGPORT=... PGUSER=... bash scripts/test.sh
# =====================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

export PGHOST="${PGHOST:-/tmp}" PGPORT="${PGPORT:-5433}"
export PGUSER="${PGUSER:-postgres}" PGDATABASE="${PGDATABASE:-postgres}"

q() { psql -v ON_ERROR_STOP=1 -q "$@"; }
gab=0

echo "── 1. Analiza statike e kodit ───────────────────────────────"
if command -v npx >/dev/null 2>&1 && [ -f eslint.config.mjs ]; then
  npx eslint public/js public/sw.js --no-config-lookup -c eslint.config.mjs || gab=1
else
  echo "   (eslint nuk u gjet — kalohet)"
fi
for f in $(find public -name '*.js' -not -path '*/vendor/*'); do
  node --check "$f" >/dev/null || { echo "   sintaksë e gabuar: $f"; gab=1; }
done
echo "   sintaksa: ok"

echo "── 2. Migrimet nga e para ───────────────────────────────────"
# Baza duhet te jete e zbrazet. Pa kete, nje ekzekutim i dyte radhazi
# deshtonte te migrimi i pare me "type already exists" dhe prova raportonte
# nje deshtim te rreme — gje qe te meson ta shperfillesh raportin.
# Pastrohet vetem nje baze lokale prove; kurre nje e larget.
case "${PGHOST}" in
  /*|localhost|127.0.0.1)
    q -c "drop schema if exists public cascade; create schema public;
          drop schema if exists app cascade;
          drop schema if exists auth cascade;
          drop schema if exists extensions cascade;" >/dev/null ;;
  *)
    echo "   (PGHOST nuk duket lokal — baza nuk pastrohet)" ;;
esac
q -f supabase/tests/00_shim_lokal.sql
for m in supabase/migrations/*.sql; do
  q -f "$m" || { echo "   DËSHTOI: $m"; gab=1; break; }
done
echo "   $(ls supabase/migrations/*.sql | wc -l) migrime: ok"

echo "── 3. Të dhënat dhe fiksaturat ──────────────────────────────"
q -f supabase/seed/klientet.sql
q -f supabase/tests/00b_fiksaturat.sql
psql -tc "select '   kliente: '||count(*)||', profile: '||(select count(*) from profiles) from clients;"

echo "── 4. Testet ────────────────────────────────────────────────"
# Çdo dosje provash, pa tavan ne numer.
# Me pare ishte 0[1-9]*.sql, pra dosja e dhjete e tutje kapercehej ne
# heshtje dhe suita thoshte "Gjithçka kaloi" — nje prove e kapercyer duket
# saktesisht si nje prove qe kalon. Ky eshte i treti gabim i kesaj familjeje
# ne kete projekt: edhe shfaqja e emrave kishte nje tavan ([0-9]? fshihte
# S10 e tutje), edhe shimi lokal e kapercente heshturazi migrimin e koves.
for t in $(ls supabase/tests/[0-9][0-9]*.sql | grep -v '/00' | sort); do
  echo "   $(basename "$t")"
  dalja=$(psql -q -f "$t" 2>&1)
  # Dy te meta qe e benin kete raport te pabesueshem, te dyja te provuara:
  #
  # 1) Kerkoheshin vetem GABIM dhe ERROR. Por nenteembedhjete teste ne
  #    03_siguria.sql e shenojne deshtimin duke kthyer nje varg qe nis me
  #    "DESHTOI", jo duke ngritur perjashtim. Pra ato kalonin pa u pare:
  #    u provua me nje deshtim te qellimshem dhe suita raportoi
  #    "Gjithçka kaloi". Nje suite qe e fsheh deshtimin eshte me keq se
  #    asnje suite, sepse mbi te ndertohet besimi.
  #
  # Konventa e emrave: shkronje plus shifra, asgje tjeter — S16, K6, M3.
  # Nje emer si "K2b" ekzekutohet por nuk shfaqet, sepse shkronja pas numrit
  # nuk perputhet me shabllonin, dhe atehere testi humbet ne heshtje
  # pikerisht si me poshte. Kjo u has duke shkruar testet e komenteve.
  #
  # 2) [0-9]? lejonte vetem nje shifer pas shkronjes, pra çdo test nga
  #    numri 10 e tutje nuk shfaqej fare ne dalje. S10 deri S19 ekzistonin
  #    dhe ekzekutoheshin, por askush nuk i shihte.
  echo "$dalja" | grep -E "GABIM|ERROR|DESHTOI|DËSHTOI" && gab=1 || true
  echo "$dalja" | grep -oE "^ [A-Z][0-9]{0,2}\)?[^|]*" | sed 's/^/     /' || true
  echo "$dalja" | grep -oE "NOTICE:  [A-Z][0-9]{0,2}\)? ok:.*" | sed 's/NOTICE:  /     /' || true
done

# ------------------------------------------------------------------
# Importet e moduleve.
# Nje import i emertuar qe nuk ekziston nuk e kap as ESLint-i: `no-undef`
# sheh vetem emra te papercaktuar brenda nje dosjeje, dhe nje import i
# gabuar PERCAKTON nje emer — thjesht nje emer qe nuk mberrin kurre.
# Shfletuesi e kap, por vetem kur hapet faqja, dhe atehere bie i gjithe
# moduli: paneli nuk hapet fare. Kjo ndodhi me `iso` te raportet, dhe
# paneli i administratores qendroi i prishur ne prodhim pa e vene re
# askush — sepse asnje prove nuk e hapte faqen.
echo "─────────────────────────────────────────────────────────────"
if command -v node >/dev/null 2>&1; then
  node scripts/importet.mjs || gab=1

# ------------------------------------------------------------------
# Playwright: ne laptop mungesa e tij lejohet, ne CI jo.
#
# Kater hapat e fundit hapin nje shfletues. Kur Playwright mungon, ata
# kapercehen me nje rresht — e drejte per nje laptop pa te, por ne nje
# ekzekutim automatik do te thote qe suita del JESHILE duke mos provuar
# gjysmen e vet. Pikerisht lloji i heshtjes qe kjo suite ekziston per ta
# ndaluar. Prandaj ne CI mungesa eshte deshtim, jo kapercim.
# ------------------------------------------------------------------
if [ -n "${CI:-}" ] && ! node -e "require('playwright')" 2>/dev/null; then
  echo "✗ Playwright mungon ne CI: hapat 6-9 do te kaperceheshin pa u vene re." >&2
  echo "  Ne workflow duhen te dyja:  npm install --no-save playwright  dhe  npx playwright install --with-deps chromium" >&2
  exit 1
fi

echo "── 5. Dy burime qe duhet te pajtohen ────────────────────────"
# E njejta njohuri ne dy vende largohet me kohen. Ky hap e kap kur ndodh.
node scripts/pajtimi.mjs

echo "── 6. Pamjet: 5 gjeresi x 2 tema ────────────────────────────"
# Vizatimi dhe dalja jashte ekranit: dy gjera qe makina i kap me mire se syri.
node scripts/pamjet.mjs || gab=1

echo "── 7. Radha e punes ─────────────────────────────────────────"
# Rrjeta e sigurise: deshtim, shenim, prove e dyte, ruajtje.
node scripts/radha.mjs || gab=1

echo "── 8. Fotoja e problemit ────────────────────────────────────"
# Mes kameres dhe koves rri vetem ngjeshja: 12 megapiksel ne 2 MB.
node scripts/fotoja.mjs || gab=1

echo "── 9. Lokacioni gjate vizites ───────────────────────────────"
# GPS-i eshte ndihmese, jo kusht: asnje gjendje e tij nuk e ndal viziten.
node scripts/lokacioni.mjs || gab=1

echo "── 10. Rrjedhat ne shfletues ────────────────────────────────"
# Hapat e tjere masin pjese; ky hyn si punetor dhe e kalon diten, ne
# Chromium, Firefox dhe WebKit. Supabase zevendesohet me nje dyshe, pra
# asnje baze nuk preket.
node scripts/rrjedhat.mjs || gab=1

echo "── 11. Rrjedhat mbi bazen e vertete ─────────────────────────"
# Dyshja provon ekranin; kjo provon SQL-ne dhe RLS-ne. Kapercehet vetvetiu
# nese PostgREST nuk po punon, sepse jo çdo makine e ka — por kur punon,
# aplikacioni i vertete flet me 55 migrimet dhe 2572 klientet.
node scripts/rrjedhat-baza.mjs || gab=1
node scripts/qa/rls-numra.mjs || gab=1
node scripts/qa/tabela-lejeve.mjs > /dev/null || gab=1
node scripts/qa/funksionet.mjs || gab=1
else
  echo "node mungon — importet nuk u kontrolluan"
fi

echo "─────────────────────────────────────────────────────────────"
[ $gab -eq 0 ] && echo "✓ Gjithçka kaloi" || { echo "✗ Ka dështime"; exit 1; }
