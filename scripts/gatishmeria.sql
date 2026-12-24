-- =====================================================================
-- GATISHMERIA PER NISJE
-- ---------------------------------------------------------------------
-- Vetem LEXIM. Nuk ndryshon asgje, nuk fshin asgje, nuk krijon asgje.
-- Mund te ekzekutohet sa here te duash, edhe gjate punes.
--
-- Pyetja qe i pergjigjet: te henen ne mengjes, a do ta shohe secili
-- punetor punen e vet? Nje sistem qe deshton ate mengjes nuk eshte nje
-- gabim teknik — eshte nje dite pune e humbur per kater agjente.
--
-- Perdorimi: Supabase -> SQL Editor -> ngjite -> Run.
-- Lexo kolonen "gjendja": OK nuk kerkon asgje, KUJDES duhet shikuar,
-- NDAL do te thote qe dikush nuk do te punoje dot.
-- =====================================================================

with

-- 1. Llogarite -------------------------------------------------------
llogarite as (
  select
    '01. Llogarite' as fusha,
    count(*)::text || ' llogari gjithsej' as gjetja,
    -- Pragu ishte 4 dhe thoshte OK me 5 llogari, ndersa duhen 11: kater
    -- agjente, dy menaxhere, kater distributore dhe administratorja. Nje
    -- prag qe shpall sukses para kohe eshte me keq se asnje prag.
    case when count(*) >= 11 then 'OK' else 'KUJDES' end as gjendja,
    'Duhen 11: 4 agjente, 2 menaxhere, 4 distributore, 1 administratore.' as shenim
  from public.profiles where is_active
),

-- 2. Agjentet pa rajon -----------------------------------------------
-- Nje agjent pa rajon hap aplikacionin dhe sheh nje liste bosh. Kjo eshte
-- deshtimi me i heshtur i sistemit: asgje nuk gabon, thjesht nuk ka pune.
agjentet_pa_rajon as (
  select
    '02. Agjentet pa rajon' as fusha,
    case when count(*) = 0 then 'asnje — mire'
         else string_agg(username, ', ') end as gjetja,
    case when count(*) = 0 then 'OK' else 'NDAL' end as gjendja,
    'Nje agjent pa rajon sheh liste bosh. Cakto rajonin te "Punetoret".' as shenim
  from public.profiles where is_active and role = 'agjent' and region_id is null
),

-- 3. A ka plane secili rajon ku ka agjent ----------------------------
rajonet_boshe as (
  select
    '03. Rajonet pa plane' as fusha,
    case when count(*) = 0 then 'asnje — mire'
         else string_agg(r.name, ', ') end as gjetja,
    case when count(*) = 0 then 'OK' else 'NDAL' end as gjendja,
    'Rajon me agjent por pa plane: agjenti nuk ka ku te shkoje.' as shenim
  from public.regions r
  where exists (select 1 from public.profiles p
                where p.region_id = r.id and p.role = 'agjent' and p.is_active)
    and not exists (select 1 from public.route_plans rp
                    join public.territories t on t.id = rp.territory_id
                    where t.region_id = r.id and rp.is_active)
),

-- 4. Plane te zbrazeta -----------------------------------------------
planet_boshe as (
  select
    '04. Planet pa pika' as fusha,
    case when count(*) = 0 then 'asnje — mire'
         else count(*)::text || ' plane' end as gjetja,
    case when count(*) = 0 then 'OK' else 'KUJDES' end as gjendja,
    'Nje plan pa asnje pike nuk i sherben askujt.' as shenim
  from public.route_plans rp
  where rp.is_active
    and not exists (select 1 from public.route_plan_clients c where c.route_plan_id = rp.id)
),

-- 5. Pikat ------------------------------------------------------------
pikat as (
  select
    '05. Pikat' as fusha,
    count(*) filter (where c.deleted_at is null)::text || ' pika, ' ||
    count(*) filter (where exists (select 1 from public.client_locations l
                                   where l.client_id = c.id))::text || ' me adrese' as gjetja,
    case when count(*) > 0 then 'OK' else 'NDAL' end as gjendja,
    'Pa pika nuk ka pune.' as shenim
  from public.clients c
),

-- 6. Pikat qe nuk jane ne asnje plan ----------------------------------
-- Keto ekzistojne ne databaze por nuk i sheh askush: as agjenti, as
-- menaxherja. Jane te padukshme deri sa dikush t'i vere ne nje plan.
jashte_planit as (
  select
    '06. Pika jashte çdo plani' as fusha,
    case when count(*) = 0 then 'asnje — mire'
         else count(*)::text || ' pika (' ||
              coalesce(string_agg(c.name, ', ' order by c.name), '') || ')' end as gjetja,
    case when count(*) = 0 then 'OK' else 'KUJDES' end as gjendja,
    'Ekzistojne, por nuk i sheh askush. Vendosi ne nje plan ose fshiji.' as shenim
  from public.clients c
  where c.deleted_at is null
    -- `removed_at` eshte arsyeja qe ky kontroll dikur genjente: nje pike e
    -- hequr nga plani e ka rreshtin ende aty, pra "ekziston ne nje plan" —
    -- por askush nuk e sheh. Paneli i menaxheres e perjashton, dhe kishte
    -- te drejte; kontrolli im jo. Gjetur duke krahasuar numrin e panelit
    -- (2570) me ate te bazes (2572).
    and not exists (select 1 from public.route_plan_clients rc
                     where rc.client_id = c.id and rc.removed_at is null)
),

-- 7. Ora e punes ------------------------------------------------------
-- cron dhe vault ekzistojne ne Supabase, por jo ne nje Postgres te thjeshte.
-- Pyetja e drejtperdrejte do ta rrezonte gjithe skriptin aty ku ato mungojne,
-- pra lexohen permes query_to_xml: ekzekutohet vetem nese tabela ekziston.
oret as (
  select
    '07. Ora automatike' as fusha,
    case
      when to_regclass('cron.job') is null then 'pg_cron nuk eshte i instaluar'
      else coalesce((xpath('/row/c/text()', query_to_xml(
             'select count(*) as c from cron.job where active', false, true, '')))[1]::text, '0')
           || ' pune te caktuara'
    end as gjetja,
    case
      when to_regclass('cron.job') is null then 'KUJDES'
      when coalesce((xpath('/row/c/text()', query_to_xml(
             'select count(*) as c from cron.job where active', false, true, '')))[1]::text, '0')::int >= 2
        then 'OK' else 'KUJDES'
    end as gjendja,
    'Pa oren, njoftimet e mengjesit dhe te mbremjes nuk nisen.' as shenim
),

-- 8. Çelesi i derguesit ------------------------------------------------
celesi as (
  select
    '08. Çelesi i njoftimeve' as fusha,
    case
      when to_regclass('vault.secrets') is null then 'vault nuk ekziston ketu'
      when coalesce((xpath('/row/c/text()', query_to_xml(
             'select count(*) as c from vault.secrets where name = ''derguesi_sekret''',
             false, true, '')))[1]::text, '0')::int > 0 then 'i vendosur'
      else 'mungon'
    end as gjetja,
    case
      when to_regclass('vault.secrets') is null then 'KUJDES'
      when coalesce((xpath('/row/c/text()', query_to_xml(
             'select count(*) as c from vault.secrets where name = ''derguesi_sekret''',
             false, true, '')))[1]::text, '0')::int > 0 then 'OK'
      else 'KUJDES'
    end as gjendja,
    'Pa te, aplikacioni punon, por njoftimet ne telefon nuk dalin.' as shenim
),

-- 9. Te dhena prove te mbetura ----------------------------------------
proves as (
  select
    '09. Te dhena prove' as fusha,
    (select count(*) from public.visits
     where check_out_at - check_in_at < interval '30 seconds')::text || ' vizita nen 30 sekonda' as gjetja,
    case when (select count(*) from public.visits
               where check_out_at - check_in_at < interval '30 seconds') = 0
         then 'OK' else 'KUJDES' end as gjendja,
    'Vizita shume te shkurtra jane zakonisht prova, jo pune e vertete.' as shenim
),

-- 10. Fjalekalimet e para ---------------------------------------------
fjalekalimet as (
  select
    '10. Fjalekalimi i pare' as fusha,
    count(*) filter (where must_change_password)::text || ' nga ' ||
    count(*)::text || ' duhet ta nderrojne' as gjetja,
    'OK' as gjendja,
    'Kjo eshte normale para nisjes. Secili e nderron vete heren e pare.' as shenim
  from public.profiles where is_active
)

select * from llogarite
union all select * from agjentet_pa_rajon
union all select * from rajonet_boshe
union all select * from planet_boshe
union all select * from pikat
union all select * from jashte_planit
union all select * from oret
union all select * from celesi
union all select * from proves
union all select * from fjalekalimet
order by fusha;
