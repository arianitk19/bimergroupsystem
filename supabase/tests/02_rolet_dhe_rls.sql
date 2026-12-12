begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
create temp table p as select id from route_plans where slug like 'prishtina-%' order by original_title limit 1;
create temp table cl as select client_id from get_route_plan_day((select id from p)) order by display_order limit 1;
create temp table v as select check_in((select client_id from cl),(select id from p)) as id;
select check_out((select id from v), null, true, '10 arka');

set local request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
with u as (update orders set status='ne_distribuim', distributor_id=auth.uid() where status='ne_pritje' returning 1)
select 'V) distributori ndryshoi statusin e porosive: '||count(*) from u;
select 'V2) historiku i statusit (pritet 2): '||count(*) from order_status_history;

set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select 'W) klienti i Prishtines i duket agjentit te Dukagjinit (pritet 0): '||count(*)
  from clients where id = (select client_id from cl);
select 'X) porosite qe sheh agjenti i Dukagjinit (pritet 0): '||count(*) from orders;
rollback;
