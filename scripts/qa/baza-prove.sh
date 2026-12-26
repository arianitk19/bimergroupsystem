#!/usr/bin/env bash
# ===================================================================
# Ngre bazen e proves per provat mbi SQL-ne e vertete.
# -------------------------------------------------------------------
# Kjo u shkrua pas nje gabimi qe ia vlen te mbahet mend. Bazen e pare e
# ngrita me dore dhe, pa menduar, i dhashe anon-it `grant select on all
# tables`. Rezultati: anonimi merrte nje liste bosh, kurse ne prodhim merr
# 401 / 42501. Pra baza e proves ishte ME E LIRSHME se prodhimi, dhe çdo
# prove mbi te vlente me pak se sa dukej: nje e drejte e harruar ne prodhim
# nuk do te kapej kurre.
#
# Prandaj ketu nuk ka asnje GRANT te shkruar nga une. Krijohen vetem rolet
# qe Supabase i ka gati (anon, authenticated, authenticator) dhe auth.uid()
# siç e ka ai; çdo e drejte vendoset nga migrimet. Migrimet thone
# `revoke all on all tables in schema public from anon, authenticated` dhe
# pastaj japin pikerisht sa duhet — 0 te drejta per anon, 88 per
# authenticated. Nese nje dite ndryshojne, ndryshon edhe baza e proves,
# vetvetiu.
# ===================================================================
set -euo pipefail
cd "$(dirname "$0")/../.."

BAZA="${1:-prova2}"
export PGHOST="${PGHOST:-/tmp/pgsock}" PGUSER="${PGUSER:-pgtest}" PGPORT="${PGPORT:-5433}"
export PATH="/usr/lib/postgresql/16/bin:$PATH"

echo "Po ndertohet baza e proves: $BAZA"
psql -q -d postgres -c "drop database if exists $BAZA"
psql -q -d postgres -c "create database $BAZA"

psql -q -d "$BAZA" -f supabase/tests/00_shim_lokal.sql

# Vetem ato qe Supabase i jep gati. Asnje e drejte mbi tabela.
psql -q -d "$BAZA" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='authenticator')
  then create role authenticator login noinherit password 'prove'; end if;
end $$;
grant anon, authenticated to authenticator;
-- auth.uid() siç e ka Supabase: lexon request.jwt.claims. Shim-i perdorte
-- formen e vjeter claim-per-claim, qe PostgREST 12 nuk e vendos me — pa kete
-- RLS-ja do t'i shihte te gjithe si te panjohur dhe provat do te dilnin bosh
-- pa e thene pse.
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid $f$;
create or replace function auth.role() returns text language sql stable as $f$
  select coalesce(current_setting('request.jwt.claims', true)::json->>'role','anon') $f$;
SQL

for m in supabase/migrations/*.sql; do
  psql -q -d "$BAZA" -v ON_ERROR_STOP=1 -f "$m" || { echo "✗ ra migrimi: $(basename "$m")" >&2; exit 1; }
done
psql -q -d "$BAZA" -f supabase/seed/klientet.sql
psql -q -d "$BAZA" -f supabase/tests/00b_fiksaturat.sql

# Kontrolli qe e kap pikerisht gabimin e meparshem.
ANON=$(psql -d "$BAZA" -tAc "select count(*) from information_schema.role_table_grants where table_schema='public' and grantee='anon'")
AUTH=$(psql -d "$BAZA" -tAc "select count(*) from information_schema.role_table_grants where table_schema='public' and grantee='authenticated'")
echo "  klientë: $(psql -d "$BAZA" -tAc 'select count(*) from clients') · plane: $(psql -d "$BAZA" -tAc 'select count(*) from route_plans')"
echo "  të drejtat mbi tabela — anon: $ANON · authenticated: $AUTH"
if [ "$ANON" != "0" ]; then
  echo "✗ anon ka $ANON të drejta mbi tabela; prodhimi ka 0. Baza e provës s'është besnike." >&2
  exit 1
fi
echo "✓ gati"
