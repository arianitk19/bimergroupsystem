begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

-- Plani i pare i Prishtines
create temp table p as select id, original_title from route_plans
  where slug like 'prishtina-%' order by original_title limit 1;
select 'G) plani: '||original_title from p;

-- Lista ditore permes RPC-se
select 'H) rreshta ne liste: '||count(*) from get_route_plan_day((select id from p));
select 'I) renditja ruan numrat e Excel-it: '||
  (select string_agg(original_nr::text,',') from
    (select original_nr from get_route_plan_day((select id from p)) order by display_order limit 6) z);

-- Check-in
create temp table v as select check_in(
  (select client_id from get_route_plan_day((select id from p)) order by display_order limit 1),
  (select id from p), 42.6629, 21.1655) as id;
select 'J) check_in u krye: '||(id is not null)::text from v;

-- Check-in i dyfishte duhet te refuzohet
do $$
begin
  perform check_in((select client_id from get_route_plan_day((select id from p)) order by display_order limit 1),
                   (select id from p));
  raise notice 'K) GABIM: check-in i dyfishte u lejua';
exception when others then
  raise notice 'K) check-in i dyfishte u bllokua: %', sqlerrm;
end $$;

-- Check-out me porosi
select 'L) check_out: '||check_out((select id from v), 'Klienti kerkoi rifurnizim', true,
       '20 arka', 'urgjente', 42.6629, 21.1655)::text;

select 'M) porosi te krijuara: '||count(*) from orders;
select 'N) historik statusi: '||count(*) from order_status_history;
select 'O) komente: '||count(*) from visit_comments;
select 'P) kohezgjatja u llogarit: '||(duration_seconds is not null)::text from visits limit 1;

-- Check-out i dyte: qe nga migrimi 28 nuk ngre me gabim por kthen
-- rezultatin e meparshem. Kjo eshte e domosdoshme per punen pa internet:
-- nje pergjigje e humbur ne rruge risjell te njejten kerkese, dhe agjenti
-- nuk duhet te shohe gabim per nje pune qe kishte kaluar.
-- Ajo qe ka rendesi eshte te mos dyfishohet asgje.
select 'Q) check-out i dyte kthen perseritje: '||
  coalesce((check_out((select id from v)) ->> 'perseritje'),'JO') ;

select 'Q2) porosi pas risjelljes (pritet 1): '||count(*) from orders;
select 'Q3) komente pas risjelljes (pritet 1): '||count(*) from visit_comments;

-- Historiku i kater vizitave
select 'R) last_four pas vizites: '||jsonb_array_length(last_four)
  from get_route_plan_day((select id from p)) order by display_order limit 1;
-- ---------------------------------------------------------------- mbyllja
-- automatike. Provohet qe mbyll vetem te vjetrat, qe koha nuk shpiket, dhe
-- qe nje vizite e sapohapur nuk preket — perndryshe agjenti do ta gjente
-- viziten e mbyllur ndersa eshte ende brenda dyqanit.
-- M0: mbyllja masive nuk eshte per perdoruesit. Nje agjent qe mund ta
-- therriste do t'i mbyllte vizitat e hapura te te gjitheve njeheresh.
do $m0$
begin
  perform public.mbyll_vizitat_e_harruara(2);
  raise exception 'M0 DESHTOI: agjenti e therriti dot mbylljen masive';
exception
  when insufficient_privilege then
    raise notice 'M0 ok: agjenti nuk e therret dot mbylljen masive';
end $m0$;

-- Pjesa tjeter provohet si pronar, sepse keshtu e therret pg_cron.
reset role;

do $mb$
declare
  v_vjeter uuid := gen_random_uuid();
  v_e_re   uuid := gen_random_uuid();
  v_klient uuid;   -- dy kliente te ndryshem: kufizimi
  v_klient2 uuid;  -- visits_one_open_per_client_profile lejon vetem nje
  v_plan   uuid;   -- vizite te hapur per (klient, punetor), dhe ka te drejte
  n        integer;
  koha     integer;
  shenja   timestamptz;
  st_e_re  text;
begin
  select rpc.client_id, rpc.route_plan_id into v_klient, v_plan
    from public.route_plan_clients rpc
    join public.route_plans rp on rp.id = rpc.route_plan_id
   where rpc.removed_at is null limit 1;

  select rpc.client_id into v_klient2
    from public.route_plan_clients rpc
   where rpc.removed_at is null and rpc.client_id <> v_klient
     and rpc.route_plan_id = v_plan limit 1;

  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at)
  values (v_vjeter, v_klient, v_plan, '11111111-1111-4111-8111-111111111111',
          'agjent', 'ne_proces', now() - interval '3 hours'),
         (v_e_re,   v_klient2, v_plan, '11111111-1111-4111-8111-111111111111',
          'agjent', 'ne_proces', now() - interval '30 minutes');

  select public.mbyll_vizitat_e_harruara(2) into n;
  if n <> 1 then raise exception 'M1 DESHTOI: u mbyllen % vizita, prisja 1', n; end if;
  raise notice 'M1 ok: u mbyll vetem vizita e vjeter';

  select duration_seconds, auto_closed_at into koha, shenja
    from public.visits where id = v_vjeter;
  if koha is not null then
    raise exception 'M2 DESHTOI: u shenua kohezgjatje % sek — mesatarja prishet', koha;
  end if;
  raise notice 'M2 ok: kohezgjatja mbeti bosh, mesatarja nuk preket';

  if shenja is null then raise exception 'M3 DESHTOI: mungon shenja e mbylljes vete'; end if;
  raise notice 'M3 ok: vizita mban shenjen qe u mbyll vete';

  select status into st_e_re from public.visits where id = v_e_re;
  if st_e_re <> 'ne_proces' then
    raise exception 'M4 DESHTOI: vizita 30-minutëshe u mbyll (%)', st_e_re;
  end if;
  raise notice 'M4 ok: vizita e sapohapur nuk u prek';

  -- Nje vizite e mbyllur nga vete agjenti nuk duhet te marre shenjen.
  update public.visits set status = 'perfunduar', check_out_at = now()
   where id = v_e_re;
  if (select auto_closed_at from public.visits where id = v_e_re) is not null then
    raise exception 'M5 DESHTOI: mbyllja me dore u shenua si automatike';
  end if;
  raise notice 'M5 ok: mbyllja me dore mbetet e dalluar nga automatikja';

  -- M6: kufizimi u zgjerua, jo u zbut. Nje vizite e perfunduar pa asnje
  -- fund — as check-out, as shenje mbylljeje — duhet te mbetet e ndaluar.
  -- Pa kete prove, "e zgjerova" dhe "e hoqa" duken njesoj.
  begin
    insert into public.visits (client_id, route_plan_id, profile_id, actor_role,
                               status, check_in_at)
    values (v_klient, v_plan, '11111111-1111-4111-8111-111111111111',
            'agjent', 'perfunduar', now() - interval '1 hour');
    raise exception 'M6 DESHTOI: u pranua vizite e perfunduar pa asnje fund';
  exception
    when check_violation then
      raise notice 'M6 ok: vizite e perfunduar pa fund mbetet e ndaluar';
  end;
end $mb$;

rollback;