-- =====================================================================
-- BIMER GROUP SYSTEM — 12: Rregullime te raportuara nga Security Advisor
-- =====================================================================
-- Supabase Security Advisor nxori kater paralajmerime pas aplikimit te
-- migrimeve. Ky migrim i mbyll te katerta.

-- 1. Ekstensioni `unaccent` ishte instaluar ne skemen `public`, e cila
--    ekspozohet nga API. Kalon ne `extensions`, ku Supabase i mban.
-- Ne Supabase skema `extensions` ekziston qe ne fillim. Ne nje Postgres te
-- zakonshem (test lokal, kopje e dyte e projektit) nuk ekziston, prandaj
-- krijohet ketu: pa kete rresht migrimi nuk zbatohet dot nga e para.
create schema if not exists extensions;
grant usage on schema extensions to public;

do $$
begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'unaccent' and n.nspname = 'public') then
    alter extension unaccent set schema extensions;
  end if;
end $$;

-- Mbeshtjellesi duhet te tregoje nga skema e re. Mbetet IMMUTABLE, prandaj
-- kolona e gjeneruar `clients.name_normalized` vazhdon te punoje pa ndryshim.
create or replace function app.unaccent_immutable(text)
returns text
language sql immutable strict parallel safe
set search_path = pg_catalog, pg_temp
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- 2. `app.touch_updated_at` nuk kishte search_path te fiksuar. Pa te, nje
--    perdorues me te drejta mbi nje skeme tjeter mund te nderronte kuptimin
--    e `now()` brenda triggerit.
create or replace function app.touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$ begin new.updated_at := now(); return new; end $$;

-- 3. `public.rls_auto_enable()` e krijon vete Supabase kur ndizet
--    "Enable RLS on new tables automatically". Eshte SECURITY DEFINER dhe
--    vjen i therritshem nga anon dhe authenticated. Eshte funksion i nje
--    event trigger-i: triggeri punon pavaresisht ketyre privilegjeve.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'rls_auto_enable' and n.nspname = 'public') then
    revoke execute on function public.rls_auto_enable() from public;
    revoke execute on function public.rls_auto_enable() from anon;
    revoke execute on function public.rls_auto_enable() from authenticated;
  end if;
end $$;
