#!/usr/bin/env bash
# ===================================================================
# Kthimi i bazes nga nje kopje
# -------------------------------------------------------------------
# Kjo nuk u shkrua nga leximi i dokumentimit, po nga nje prove e vertete:
# kopja u kthye ne nje baze te paster dhe u pa se çfare bie. Rezultati i
# pare ishte ky — nga 2572 klientet u kthyen ZERO, ndersa planet dhe
# profilet u kthyen rregullisht. Pra ekrani do te hapej, do te dukej se
# gjithçka shkoi mire, dhe e gjithe lista e klienteve do te ishte zhdukur.
#
# Dy shtesa duhen PARA kthimit, jo pas:
#   - extensions.unaccent  — e therret clients.name_normalized. Pa te bien
#     te gjithe klientet, dhe me ta route_plan_clients, client_locations
#     dhe import_rows, sepse varen prej tyre.
#   - extensions.pg_trgm   — e therret indeksi i kerkimit. Kjo nuk ishte
#     e shenuar askund; doli vetem kur prova shkoi me tej se dokumentimi.
#
# Perdorimi:
#   export DATABASE_URL='postgresql://...'      # projekti I RI
#   bash scripts/rikthimi.sh kopjet/bimer-20261226-0012.sql.gz
# ===================================================================
set -euo pipefail

KOPJA="${1:-}"
[ -n "$KOPJA" ] || { echo "Perdorimi: bash scripts/rikthimi.sh <kopja.sql.gz>" >&2; exit 1; }
[ -f "$KOPJA" ] || { echo "Kopja nuk gjendet: $KOPJA" >&2; exit 1; }
[ -n "${DATABASE_URL:-}" ] || { echo "DATABASE_URL mungon (projekti I RI)." >&2; exit 1; }
command -v psql >/dev/null || { echo "psql mungon (postgresql-client)." >&2; exit 1; }

echo "Po pergatiten shtesat…"
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm  with schema extensions;
SQL
echo "✓ unaccent dhe pg_trgm gati"

echo "Po kthehet baza…"
GAB=$(mktemp)
gzip -dc "$KOPJA" | psql "$DATABASE_URL" 2>&1 | grep -E "^ERROR" > "$GAB" || true

# Vetem dy gabime jane te pritshme. Çdo tjeter duhet lexuar, jo kapercyer.
PRITEN='schema "public" already exists|profiles_id_fkey'
PAPRITUR=$(grep -vE "$PRITEN" "$GAB" || true)

# Trigeri qe krijon profilin per çdo llogari te re rri mbi auth.users, pra
# JASHTE kopjes (kopja merr vetem public dhe app). Funksioni qe e ushqen
# kthehet, trigeri jo. Pa kete rresht, çdo llogari e hapur pas kthimit do te
# ishte pa profil: punetori hyn, dhe sistemi nuk di as kush eshte as çfare
# roli ka. Kjo doli nga nje prove e vertete, ku hapi i llogarive krijoi zero
# profile dhe asgje nuk e tha.
echo "Po rikthehet trigeri i llogarive te reja…"
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_auth_user();
SQL
echo "✓ on_auth_user_created gati"

echo
echo "Po numerohet ajo qe u kthye:"
NUK_SHKOI=0
numero() {
  local tab="$1" pak="$2" sa
  sa=$(psql "$DATABASE_URL" -tAc "select count(*) from public.$tab" 2>/dev/null || echo 0)
  if [ "$sa" -lt "$pak" ]; then
    printf "  ✗ %-20s %s   (pritej te pakten %s)\n" "$tab" "$sa" "$pak"; NUK_SHKOI=1
  else
    printf "  ✓ %-20s %s\n" "$tab" "$sa"
  fi
}
# Kufijte jane te uleta me qellim: kjo prova pyet "a mungon nje tabele e
# tere", jo "a perputhet numri me diten e fundit". Nje kopje e vjeter eshte
# prape nje kopje e vlefshme.
numero clients 1
numero route_plans 1
numero route_plan_clients 1
numero client_locations 0
numero profiles 1

echo
if [ -n "$PAPRITUR" ]; then
  echo "Gabime qe nuk ishin te pritshme:"; echo "$PAPRITUR" | sed 's/^/  /'; NUK_SHKOI=1
fi
rm -f "$GAB"

if [ "$NUK_SHKOI" = "1" ]; then
  echo "✗ Kthimi NUK eshte i plote. Mos e nis sistemin mbi kete baze." >&2
  exit 1
fi

cat <<'MBETI'

✓ Te dhenat e punes u kthyen.

Mbetet nje pune me dore, dhe vetem nje: llogarite e hyrjes.
Ato rrine ne skemen `auth` te Supabase-s dhe nuk hyjne ne kopje — aty jane
fjalekalimet, dhe nuk duhet te jene ne nje dosje. Pra tani:

  1. Hap listen bimer-*.perdoruesit.txt qe shoqeron kopjen.
  2. Krijo llogarite nga paneli, me te njejtin perdorues dhe rol.
  3. Lidhi me profilet: id-te e reja ndryshojne nga te vjetrat, prandaj
     perdor scripts/rilidhja.sql — ai i çon vizitat, porosite, planet,
     caktimet dhe auditimin te id-ja e re. Mos i rilidh me dore: nje profil
     i vetem prek shtate tabela.
MBETI
