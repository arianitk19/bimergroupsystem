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
rollback;
