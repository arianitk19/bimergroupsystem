#!/usr/bin/env bash
# ===================================================================
# Kopja rezerve e bazes
# -------------------------------------------------------------------
# Plani falas i Supabase-s nuk mban kopje automatike. Nese baza humbet —
# nje fshirje e gabuar, nje problem i sherbimit, nje llogari e mbyllur —
# nuk ka nga ku te kthehet: dy mije e peseqind pika, planet, vizitat dhe
# historiku i tyre.
#
#   export DATABASE_URL='postgresql://...'   # Supabase -> Connect -> URI
#   bash scripts/kopja.sh
#
# Asnje fjalekalim nuk rri ne kete dosje: lidhja merret nga mjedisi.
# ===================================================================
set -euo pipefail

DEST="${1:-kopjet}"
MBAJ="${MBAJ:-14}"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL mungon." >&2
  echo "  export DATABASE_URL='postgresql://...'   # Supabase -> Connect -> URI" >&2
  exit 1
fi
command -v pg_dump >/dev/null || { echo "pg_dump mungon (postgresql-client)." >&2; exit 1; }

mkdir -p "$DEST"
EMRI="$DEST/bimer-$(date +%Y%m%d-%H%M).sql.gz"

echo "Po nxirret baza…"
# --no-owner dhe --no-privileges: kopja duhet te kthehet edhe ne nje projekt
# tjeter, ku rolet kane emra te tjere. Pa to, kthimi bie ne rreshtin e pare
# me "role does not exist".
pg_dump "$DATABASE_URL" --no-owner --no-privileges \
        --schema=public --schema=app | gzip -9 > "$EMRI"

# Nje dosje bosh eshte me e keqe se asnje dosje: te le te besosh se ke kopje.
SA=$(gzip -dc "$EMRI" | grep -c "^COPY public.clients" || true)
BAJT=$(wc -c < "$EMRI")
if [ "$SA" -lt 1 ] || [ "$BAJT" -lt 10000 ]; then
  echo "✗ Kopja duket bosh ose e cunguar ($BAJT bajt). Nuk u ruajt." >&2
  mv "$EMRI" "$EMRI.i-dyshimte"; exit 1
fi
echo "✓ $EMRI  ($(numfmt --to=iec "$BAJT" 2>/dev/null || echo "$BAJT bajt"))"

# Lista e perdoruesve, pa asnje fjalekalim.
# Llogarite e hyrjes i mban Supabase ne skemen `auth`, qe nuk hyn ketu — dhe
# nuk duhet te hyje: aty rrine fjalekalimet e koduara. Pra pas nje kthimi,
# `profiles` nuk lidhet dot me asnje llogari. Keto rikrijohen me dore nga
# paneli, nje pune dhjeteminutëshe — por vetem nese dikush e di se cilet ishin.
PERD="${EMRI%.sql.gz}.perdoruesit.txt"
if psql "$DATABASE_URL" -At -F '	' -c \
     "select p.username, p.role::text, coalesce(r.name, '-')
        from public.profiles p
        left join public.regions r on r.id = p.region_id
       order by p.role::text, p.username;" > "$PERD" 2>/dev/null; then
  echo "✓ $PERD  ($(wc -l < "$PERD") perdorues, pa fjalekalime)"
else
  rm -f "$PERD"; echo "  (lista e perdoruesve nuk u nxor)"
fi

# Mbahen vetem kopjet e fundit. Pa kete, dosja rritet pa fund dhe nje dite
# dikush i fshin te gjitha bashke per te liruar vend.
ls -1t "$DEST"/bimer-*.sql.gz 2>/dev/null | tail -n +$((MBAJ + 1)) | while read -r v; do
  rm -f "$v" "${v%.sql.gz}.perdoruesit.txt" && echo "  u hoq e vjetra: $(basename "$v")"
done

cat <<FUND

Per ta kthyer, ne nje projekt TE RI Supabase:
  export DATABASE_URL='<lidhja e projektit te ri>'
  bash scripts/rikthimi.sh $EMRI

Mos e bej me dore. Procedura u provua vertet — nje kopje u kthye ne nje baze
te paster — dhe nxori tri gjera qe dokumentimi i meparshem nuk i dinte:

  - Pa extensions.unaccent te ndezur PARA kthimit, bien te 2572 klientet,
    ndersa planet dhe profilet kthehen. Pra ekrani hapet, duket sikur shkoi
    mire, dhe lista e klienteve eshte zbrazur.
  - Duhet edhe extensions.pg_trgm, per indeksin e kerkimit.
  - Trigeri on_auth_user_created rri mbi auth.users, jashte kopjes. Pa te,
    çdo llogari e hapur pas kthimit mbetet pa profil: punetori hyn dhe
    sistemi nuk di as kush eshte.

rikthimi.sh i ben te treja dhe numeron çfare u kthye; nese nje tabele del
bosh, ndalon me gabim ne vend qe te te lere te besosh se u krye.

Llogarite e hyrjes rikrijohen me dore sipas $PERD — aty jane fjalekalimet dhe
nuk duhet te jene ne nje dosje — pastaj scripts/rilidhja.sql i lidh me
profilet e kthyera: nje profil i vetem preket nga 16 çelesa te huaj ne 14
tabela, prandaj rilidhja nuk behet me dore.
FUND
