-- Numrat javore te agjentit.
-- Prova e vetme qe ka rendesi ketu: puna e dikujt tjeter te te njejtat
-- pika nuk hyn dot ne numrat e tij. Politika `visits_select` i lejon
-- agjentit t'i SHOHE ato vizita — prandaj nje funksion qe mbeshtetet te
-- RLS-ja do te kalonte çdo prove tjeter dhe do te gabonte vetem ne
-- prodhim, ditën qe nje menaxher punon ne terrenin e tij.
begin;
set local role authenticated;

do $j$
declare
  v_pika uuid; v_r record; n int;
begin
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select client_id into v_pika from public.route_plan_clients
   where removed_at is null and client_id in (select app.accessible_client_ids()) limit 1;

  reset role;
  /* Pretendimi i JWT-se duhet hequr para mbjelljes. Kembeza
     `visits_guard_actor` e detyron profile_id = auth.uid() sa here qe ka
     nje perdorues te kycur — pra askush nuk fut dot nje vizite ne emer
     te tjetrit, as nga konsola. Pa kete rresht, te katerta vizitat do
     t'i shkruheshin agjentit dhe prova do te "kalonte" duke mos matur
     asgje. */
  perform set_config('request.jwt.claim.sub','',true);
  -- dy vizita te agjentit, dhe dy te menaxheres te E NJEJTA pike
  insert into public.visits (client_id, profile_id, actor_role, status,
                             check_in_at, check_out_at, visit_date)
  values (v_pika, '11111111-1111-4111-8111-111111111111', 'agjent', 'perfunduar',
          now() - interval '2 hours', now() - interval '1 hour', current_date),
         (v_pika, '11111111-1111-4111-8111-111111111111', 'agjent', 'perfunduar',
          now() - interval '26 hours', now() - interval '25 hours', current_date - 1),
         (v_pika, '44444444-4444-4444-8444-444444444444', 'menaxher', 'perfunduar',
          now() - interval '3 hours', now() - interval '2 hours', current_date),
         (v_pika, '44444444-4444-4444-8444-444444444444', 'menaxher', 'perfunduar',
          now() - interval '27 hours', now() - interval '26 hours', current_date - 1);
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  set local role authenticated;

  -- Z1: agjenti i sheh vizitat e menaxheres (pra RLS vetem nuk mjafton)
  select count(*) into n from public.visits
   where client_id = v_pika and profile_id = '44444444-4444-4444-8444-444444444444';
  if n <> 2 then
    raise exception 'Z1 DESHTOI: pritej qe agjenti t''i shihte 2 vizita te menaxheres, pa % ', n;
  end if;
  raise notice 'Z1 ok: agjenti i sheh vizitat e tjetrit te pikat e veta — prandaj duhet funksioni';

  -- Z2: por numrat e tij numerojne vetem te vetat
  select * into v_r from public.java_ime(7);
  if v_r.vizita <> 2 then
    raise exception 'Z2 DESHTOI: numri i vizitave ishte %, pritej 2 (puna e tjetrit hyri brenda)', v_r.vizita;
  end if;
  if v_r.dite_pune <> 2 then
    raise exception 'Z2 DESHTOI: ditet e punes ishin %, pritej 2', v_r.dite_pune;
  end if;
  if v_r.pika_unike <> 1 then
    raise exception 'Z2 DESHTOI: pikat unike ishin %, pritej 1', v_r.pika_unike;
  end if;
  raise notice 'Z2 ok: numrat mbajne vetem punen e vet (% vizita, % dite)', v_r.vizita, v_r.dite_pune;

  -- Z3: edhe menaxherja merr te vetat, jo te agjentit
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  select * into v_r from public.java_ime(7);
  if v_r.vizita <> 2 then
    raise exception 'Z3 DESHTOI: menaxherja mori % vizita, pritej 2', v_r.vizita;
  end if;
  raise notice 'Z3 ok: secili merr te vetat, mbi te njejten pike';

  -- Z4: nje dritare me e ngushte i lë jashte vizitat e djeshme
  select * into v_r from public.java_ime(1);
  if v_r.vizita <> 1 then
    raise exception 'Z4 DESHTOI: me nje dite u numeruan % vizita, pritej 1', v_r.vizita;
  end if;
  raise notice 'Z4 ok: dritarja e ditëve respektohet';

  -- Z5: mesatarja llogaritet mbi vizitat me kohezgjatje; 60 minuta secila
  select * into v_r from public.java_ime(7);
  if v_r.minuta_mesatare <> 60 then
    raise exception 'Z5 DESHTOI: mesatarja ishte % minuta, pritej 60', v_r.minuta_mesatare;
  end if;
  raise notice 'Z5 ok: mesatarja e kohezgjatjes eshte % minuta', v_r.minuta_mesatare;
end $j$;

rollback;
