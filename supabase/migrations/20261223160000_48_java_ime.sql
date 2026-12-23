-- ===================================================================
-- 48. Java ime — numrat e vete agjentit
-- -------------------------------------------------------------------
-- Nje funksion i veçante, dhe jo report_by_person me RLS, per nje arsye
-- qe nuk duket pa e lexuar politiken: `visits_select` lejon te shihen
-- edhe vizitat e TJETERKUJT te pikat e terrenit tend. Pra nje agjent qe
-- do te thirrte raportin e pergjithshem do te merrte edhe rreshtin e nje
-- menaxheri qe punoi te te njejtat pika — dhe numrat e tij do te dukeshin
-- me te medhenj se puna qe beri.
--
-- Ketu filtri eshte i ngurte: profile_id = auth.uid(). Asnje parameter
-- nuk e ndryshon dot, pra as nje thirrje e ndryshuar nga shfletuesi nuk
-- nxjerr dot punen e dikujt tjeter.
-- ===================================================================

create or replace function public.java_ime(p_dite int default 7)
returns table (
  vizita        integer,
  pika_unike    integer,
  porosi        integer,
  dite_pune     integer,
  probleme      integer,
  minuta_mesatare integer
)
language sql
stable
security definer
set search_path = public, app
as $f$
  with kufiri as (
    select (now() at time zone 'Europe/Belgrade')::date - (greatest(p_dite,1) - 1) as nga,
           (now() at time zone 'Europe/Belgrade')::date as deri
  ),
  v as (
    select * from public.visits, kufiri
     where profile_id = auth.uid()
       and visit_date between kufiri.nga and kufiri.deri
  )
  select
    (select count(*) from v where status = 'perfunduar')::integer,
    (select count(distinct client_id) from v where status = 'perfunduar')::integer,
    (select count(*) from public.orders o where o.visit_id in (select id from v))::integer,
    (select count(distinct visit_date) from v)::integer,
    (select count(*) from public.problems p, kufiri
      where p.profile_id = auth.uid()
        and (p.created_at at time zone 'Europe/Belgrade')::date
            between kufiri.nga and kufiri.deri)::integer,
    -- Mesatarja llogaritet vetem mbi vizitat qe kane kohezgjatje: nje
    -- vizite e mbyllur vete nga sistemi nuk ka dale kurre, dhe po te
    -- numerohej si zero do ta uleshe mesataren e nje dite te mire.
    (select coalesce(round(avg(duration_seconds) / 60.0), 0)
       from v where duration_seconds is not null)::integer
$f$;

revoke all on function public.java_ime(int) from public, anon;
grant execute on function public.java_ime(int) to authenticated;

comment on function public.java_ime(int) is
  'Numrat e javes se fundit per vete thirresin. Filtri rri brenda, jo ne parametra.';

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname='public' and p.proname='java_ime';
  if n <> 1 then raise exception 'Migrimi 48: funksioni nuk u krijua'; end if;
end $v$;
