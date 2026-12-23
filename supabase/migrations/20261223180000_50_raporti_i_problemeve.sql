-- ===================================================================
-- 50. Raporti i problemeve
-- -------------------------------------------------------------------
-- Pronari pyet "sa dyqane te mbyllura dhe sa refuzime pati muaji" — pra
-- numra, jo nje liste prej pesedhjete rreshtash. Nje liste e detajuar
-- rri tashme ne ekran te skeda e Problemeve, ku administratorja i
-- mbyll nje nga nje; kjo ketu eshte per ate qe lexon muajin.
--
-- Ndarja behet edhe sipas terrenit, sepse "dhjete refuzime" do te thote
-- dy gjera krejt te ndryshme nese jane te shperndara ne tre terrene ose
-- te grumbulluara ne nje.
--
-- security invoker: menaxherja e hap te njejtin ekran dhe merr vetem
-- terrenet e saj, pa asnje kontroll te dyte ketu. Agjenti merr vetem te
-- vetat — por ai nuk ka fare ekran raportesh.
-- ===================================================================

create or replace function public.report_problems(p_nga date, p_deri date)
returns table (
  territory_name text,
  kategoria      text,
  sa             integer,
  te_hapura      integer,
  pika_te_ndryshme integer
)
language sql
stable
security invoker
set search_path = public, app
as $f$
  select
    coalesce(v.territory_name, '(pa terren)'),
    case v.category
      when 'mbyllur'        then 'Dyqani i mbyllur'
      when 'pronari_mungon' then 'Pronari mungonte'
      when 'nuk_pranon'     then 'Nuk pranon të bashkëpunojë'
      when 'mall_i_prishur' then 'Mall i prishur'
      else 'Tjetër' end,
    count(*)::integer,
    count(*) filter (where v.resolved_at is null)::integer,
    -- Sa pika te ndryshme e kane kete problem. Dhjete raporte nga nje
    -- pike e vetme jane nje dyqan kokeforte; dhjete nga dhjete pika jane
    -- nje model qe kerkon vendim.
    count(distinct v.client_id)::integer
  from public.problems_view v
  where (v.created_at at time zone 'Europe/Belgrade')::date between p_nga and p_deri
  group by 1, 2
  order by 3 desc, 1, 2
$f$;

comment on function public.report_problems(date, date) is
  'Problemet e nje intervali, te numeruara sipas terrenit dhe arsyes.';

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname='public' and p.proname='report_problems';
  if n <> 1 then raise exception 'Migrimi 50: funksioni nuk u krijua'; end if;
end $v$;
