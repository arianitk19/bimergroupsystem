-- ===================================================================
-- 37. Vizitat e harruara mbyllen vete pas dy oresh
-- -------------------------------------------------------------------
-- Nje vizite numerohet e kryer vetem pasi behet check-out. Kjo eshte e
-- qellimshme, por ka nje kosto: agjenti qe ben check-in ne 49 pika dhe
-- harron te mbylle, e sheh diten e vet si 0/49 dhe raporti e numeron
-- ate dite si bosh. Puna u be; vetem shenimi mbeti hapur.
--
-- Pse nuk vendoset check_out_at:
--   duration_seconds eshte kolone e gjeneruar nga (check_out_at -
--   check_in_at). Po t'i vendosnim nje ore mbylljeje, çdo vizite e
--   harruar do te hynte ne mesatare si dy ore. Nje vizite reale ne
--   dyqan zgjat disa minuta, pra nje e vetme e harruar do t'i ngrinte
--   statistikat e gjithe dites. Duke e lene bosh, kolona e gjeneruar
--   del vete null dhe raporti i mesatares — qe tashme filtron
--   "duration_seconds is not null" — e perjashton pa asnje ndryshim.
--   Pra: vizita numerohet e kryer, por koha nuk shpiket.
--
-- auto_closed_at mban oren, jo nje flamur true/false. Ora tregon sa
-- vone u mbyll, dhe kjo e dallon nje harrese te njehershme nga nje
-- zakon: nje agjent qe e ka gjithe javen me mbyllje automatike nuk ka
-- harruar, por nuk e ka kuptuar hapin.
-- ===================================================================

alter table public.visits
  add column if not exists auto_closed_at timestamptz;

comment on column public.visits.auto_closed_at is
  'Ora kur sistemi e mbylli vete viziten sepse agjenti e la hapur. '
  'Null do te thote qe agjenti e mbylli vete.';

-- Kufizimi visits_finished_needs_checkout kerkonte qe çdo vizite e
-- perfunduar te kishte check_out_at. Ai mbron diçka te vertete: nje vizite
-- e mbyllur duhet te kete nje fund te regjistruar, perndryshe tabela mbush
-- me vizita qe nuk dihet si mbaruan. Prandaj nuk hiqet, por zgjerohet:
-- fundi mund te jete ora e check-out-it, ose ora kur sistemi e mbylli vete.
-- Te dyja jane fund i njohur; ajo qe mbetet e ndaluar — vizite e
-- perfunduar pa asnje fund — mbetet e ndaluar.
alter table public.visits drop constraint if exists visits_finished_needs_checkout;
alter table public.visits add constraint visits_finished_needs_checkout check (
  status <> 'perfunduar' or check_out_at is not null or auto_closed_at is not null
);

create or replace function public.mbyll_vizitat_e_harruara(p_ore numeric default 2)
returns integer
language plpgsql
security definer
set search_path = public
as $f$
declare
  n integer;
begin
  if p_ore <= 0 then
    raise exception 'Kufiri i oreve duhet te jete pozitiv.' using errcode = '22023';
  end if;

  update public.visits
     set status = 'perfunduar',
         auto_closed_at = now()
   where status = 'ne_proces'
     and check_in_at < now() - make_interval(secs => (p_ore * 3600)::int);

  get diagnostics n = row_count;
  return n;
end $f$;

revoke all on function public.mbyll_vizitat_e_harruara(numeric) from public, anon, authenticated;

-- Planifikimi behet vetem nese pg_cron ekziston. Pa te, migrimi nuk
-- deshton: funksioni rri gati dhe thirret nga nje Edge Function ose me
-- dore. Nje migrim qe bie sepse nje shtese mungon, e bllokon gjithe
-- rendin e migrimeve per nje gje dytesore.
do $c$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'mbyll-vizitat-e-harruara',
      '*/15 * * * *',
      $q$select public.mbyll_vizitat_e_harruara(2);$q$);
    raise notice 'pg_cron: mbyllja u planifikua çdo 15 minuta';
  else
    raise notice 'pg_cron nuk eshte i instaluar — funksioni rri gati, pa planifikim';
  end if;
exception when others then
  raise notice 'planifikimi nuk u be (%): funksioni rri gati', sqlerrm;
end $c$;

do $v$
declare n int;
begin
  select count(*) into n from information_schema.columns
   where table_schema='public' and table_name='visits' and column_name='auto_closed_at';
  if n <> 1 then raise exception 'Migrimi 37: kolona auto_closed_at nuk u krijua'; end if;
end $v$;
