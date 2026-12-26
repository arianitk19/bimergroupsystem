-- =====================================================================
-- KRAHASIM PRODHIM ↔ BAZË PROVE — vetëm lexim
-- ---------------------------------------------------------------------
-- Nise te Supabase → SQL Editor dhe ma sill tabelën që del.
-- Nuk shkruan, nuk ndryshon, nuk fshin asgjë: vetëm numëron dhe merr
-- gjurmë. Mund ta nisësh sa herë të duash.
--
-- Kolona "pritet" mban vlerat e bazës së provës, të ndërtuar nga të 55
-- migrimet më 26.12.2026. Nëse një rresht del ✗, prodhimi ka devijuar nga
-- migrimet — ose migrimet nga prodhimi.
-- =====================================================================
with e_matur as (
  select 'politika' as cfare, count(*)::text as sa,
         md5(string_agg(t, chr(10) order by t)) as gjurma
    from (select tablename||'|'||policyname||'|'||cmd||'|'||
                 md5(coalesce(qual,'')||coalesce(with_check,'')) t
            from pg_policies where schemaname='public') x
  union all
  select 'grante_anon', count(*)::text, ''
    from information_schema.role_table_grants
   where table_schema='public' and grantee='anon'
  union all
  select 'grante_authenticated', count(*)::text, ''
    from information_schema.role_table_grants
   where table_schema='public' and grantee='authenticated'
  union all
  select 'funksione', count(*)::text, md5(string_agg(t, chr(10) order by t))
    from (select n.nspname||'.'||p.proname||'|'||md5(p.prosrc) t
            from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname in ('public','app')) y
  union all
  select 'tabela_me_rls', count(*)::text, md5(string_agg(t, chr(10) order by t))
    from (select c.relname||'|'||c.relrowsecurity::text t
            from pg_class c join pg_namespace n on n.oid=c.relnamespace
           where n.nspname='public' and c.relkind='r') z
),
pritet (cfare, sa, gjurma) as (values
  ('politika',             '71', 'f8ee3ff8ce6e1c0e4b94e6724e1d55ca'),
  ('grante_anon',           '0', ''),
  ('grante_authenticated', '88', ''),
  ('funksione',            '100', '7cf1c804a95aaae7f340a63c348196c4'),
  ('tabela_me_rls',         '21', '08c16468b73e0d819a534b4b9e6d0ecf')
)
select m.cfare,
       m.sa   as sa_prodhimi,
       p.sa   as sa_pritet,
       case when m.sa = p.sa then '✓' else '✗ ndryshon' end as numri,
       case when p.gjurma = '' then '—'
            when m.gjurma = p.gjurma then '✓'
            else '✗ ndryshon' end as gjurma,
       left(m.gjurma, 12) as gjurma_prodhimi
  from e_matur m join pritet p using (cfare)
 order by m.cfare;

-- ---------------------------------------------------------------------
-- Nëse ndonjë rresht del ✗, kjo e dyta tregon SAKTËSISHT cilat politika
-- ndryshojnë. Nise vetëm atëherë, dhe ma sill daljen.
-- ---------------------------------------------------------------------
-- select tablename, policyname, cmd, md5(coalesce(qual,'')||coalesce(with_check,''))
--   from pg_policies where schemaname='public' order by tablename, policyname;

-- Dhe kjo e treta, për funksionet:
-- select n.nspname, p.proname, md5(p.prosrc)
--   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
--  where n.nspname in ('public','app') order by 1,2;

-- =====================================================================
-- KONTROLLI PARA MIGRIMIT 56
-- ---------------------------------------------------------------------
-- Migrimi 56 e heq rezervën e shkruar në kod: pa adresë në Vault, dërguesi
-- nuk dërgon asgjë. Në prodhim ai del VETËM nëse Vault-i e ka tashmë atë
-- adresë — përndryshe njoftimet ndalen.
-- Kjo pyetje nuk e shfaq vlerën, vetëm thotë nëse ekziston.
-- =====================================================================
select 'derguesi_url'  as sekreti,
       case when exists (select 1 from vault.decrypted_secrets where name='derguesi_url')
            then '✓ i vendosur — migrimi 56 mund të dalë'
            else '✗ MUNGON — mos e nxirr migrimin 56 para se ta vendosësh' end as gjendja
union all
select 'derguesi_sekret',
       case when exists (select 1 from vault.decrypted_secrets where name='derguesi_sekret')
            then '✓ i vendosur'
            else '✗ mungon — dërguesi nuk dërgon ende (e njohur)' end;

-- Dhe sa kërkesa janë nisur ndonjëherë nga baza drejt një adrese të jashtme:
-- select count(*) as kerkesa_dalese from net._http_response;
