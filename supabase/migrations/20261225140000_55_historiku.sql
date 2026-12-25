-- =====================================================================
-- 55 — HISTORIKU: auditimi behet i lexueshem
-- ---------------------------------------------------------------------
-- audit_logs ekziston qe nga migrimi 07 dhe mbushet nga nje trigger mbi
-- profiles, user_assignments dhe route_plans. Deri tani askush nuk e
-- lexonte: nje gjurme qe nuk shihet eshte nje gjurme qe praktikisht nuk
-- ekziston.
--
-- Ky funksion e kthen ne fjale: kush, çfare beri, mbi ke, dhe kur. Pa
-- JSON te papernpunuar — administratorja nuk duhet te lexoje strukture
-- te dhenash per te ditur se kush i ndryshoi rolin nje punetori.
--
-- security invoker me qellim: RLS vendos kush e sheh, dhe politika
-- audit_read_admin e kufizon te administratorja. Nje definer ketu do ta
-- hapte historikun e gjithe kompanise per kedo qe e thërret.
-- =====================================================================

create or replace function public.historiku(p_limit int default 60)
returns table (
  kur      timestamptz,
  kush     text,
  veprimi  text,
  cfare    text,
  mbi      text,
  detaji   text
)
language sql
stable
security invoker
set search_path = public, app, pg_temp
as $h$
  select
    a.created_at as kur,

    coalesce(akt.username, 'sistemi') as kush,

    case a.action when 'insert' then 'shtoi'
                  when 'update' then 'ndryshoi'
                  when 'delete' then 'fshiu'
                  else a.action end as veprimi,

    case a.entity when 'profiles'         then 'llogari'
                  when 'route_plans'      then 'plan'
                  when 'user_assignments' then 'caktim'
                  else a.entity end as cfare,

    -- Emri i asaj qe u prek, marre nga gjendja pas ose, per nje fshirje,
    -- nga gjendja para.
    coalesce(
      a.after_data->>'username',  a.before_data->>'username',
      a.after_data->>'original_title', a.before_data->>'original_title',
      a.after_data->>'id',        a.before_data->>'id'
    ) as mbi,

    -- Per nje ndryshim: cilat fusha levizen. Fushat e zhurmes hiqen, pra
    -- nje rresht qe thote vetem 'updated_at' nuk del kurre.
    case when a.action = 'update' then (
      select string_agg(e.key, ', ' order by e.key)
        from jsonb_each_text(a.after_data) e
       where e.key not in ('updated_at','created_at','last_seen_at')
         and (a.before_data->>e.key) is distinct from e.value
    ) end as detaji

  from public.audit_logs a
  left join public.profiles akt on akt.id = a.profile_id
  order by a.created_at desc
  limit greatest(1, least(p_limit, 300));
$h$;

comment on function public.historiku(int) is
  'Auditimi i lexueshem per administratoren: kush, çfare, mbi ke, kur.';

revoke all on function public.historiku(int) from public;
grant execute on function public.historiku(int) to authenticated;
