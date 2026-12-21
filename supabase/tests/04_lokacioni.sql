-- =====================================================================
-- Shtresa e lokacionit.
--
-- Deri tani suita nuk e prekte fare, megjithese ajo eshte pjesa qe duhet
-- te mbushe 2.569 koordinatat qe sot jane bosh — dhe e vetmja ku nje
-- agjent shkruan mbi te dhena qe i sheh gjithe kompania.
--
-- Kontrollohen kater gjera: agjenti e ruan lokacionin e pikes se vet;
-- NUK e ruan dot te nje pike qe nuk i takon; ruajtja e shenon si te
-- verifikuar me emrin e tij; dhe check_in mbjell koordinate vetem kur
-- mungon, pa e mbishkruar nje te verifikuar.
-- =====================================================================
begin;
set local role authenticated;

-- Agjentja e Prishtines
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

create temp table p  as select id from route_plans where slug like 'prishtina-%'
  order by original_title limit 1;
create temp table c1 as select client_id from get_route_plan_day((select id from p))
  order by display_order limit 1;

-- L1) ruajtja e lokacionit te pika e vet
select set_client_location((select client_id from c1), 42.6629, 21.1655);
select 'L1) lokacioni u ruajt: '||count(*)::text
  from client_locations where client_id = (select client_id from c1)
    and latitude is not null;

-- L2) u shenua si i verifikuar, me agjenten qe e ruajti
select 'L2) statusi dhe verifikuesi: '||location_status::text
       ||' nga '||(select username from profiles where id = verified_by)
  from client_locations where client_id = (select client_id from c1);

-- L3) nje pike e nje territori tjeter nuk duhet te preket
create temp table c2 as
  select rpc.client_id from route_plan_clients rpc
    join route_plans rp on rp.id = rpc.route_plan_id
   where rp.slug not like 'prishtina-%' limit 1;

do $$
begin
  perform set_client_location((select client_id from c2), 41.0, 20.0);
  raise notice 'L3) GABIM: agjenti shkroi mbi nje pike qe nuk i takon';
exception when others then
  raise notice 'L3) ok: pika e huaj u bllokua (%)', sqlstate;
end $$;

-- L4) check_in nuk e mbishkruan nje lokacion te verifikuar
create temp table v as select check_in(
  (select client_id from c1), (select id from p), 10.0, 10.0) as id;
select 'L4) koordinata mbeti e agjentit (pritet 42.6629): '||latitude::text
  from client_locations where client_id = (select client_id from c1);

-- L5) por e mbjell aty ku koordinata mungon.
-- Rasti i vertete nuk eshte "pa rresht fare" (vetem 246 te tille), por
-- "rresht me adrese dhe pa koordinate" — 2.326 pika. Ne ate rast duhet te
-- hyje ne fuqi `on conflict ... where latitude is null`.
create temp table c3 as
  select d.client_id from get_route_plan_day((select id from p)) d
    join client_locations cl on cl.client_id = d.client_id
   where cl.latitude is null
   limit 1;
select check_in(p_client_id     => (select client_id from c3),
                p_route_plan_id => (select id from p),
                p_lat => 42.60, p_lng => 21.10, p_sakt => 23.4);
select 'L5) u mbollen koordinata te pika pa lokacion: '||count(*)::text
  from client_locations
 where client_id = (select client_id from c3) and latitude is not null;
select 'L6) statusi i saj (pritet paverifikuar): '||coalesce(location_status::text,'—')
  from client_locations where client_id = (select client_id from c3);

-- L7) Saktesia ruhet bashke me koordinaten gjate mbjelljes automatike.
--     Pa te, nje pike me ±5 m dhe nje me ±95 m duken njesoj pas ruajtjes,
--     dhe askush nuk e di cilat kane nevoje per rikontroll ne terren.
select 'L7) saktesia e mbjellur (pritet 23.4): '||coalesce(accuracy_m::text,'(bosh)')
  from client_locations where client_id = (select client_id from c3);

-- L8) Dhe e mbush edhe ruajtja e qarte e agjentit, duke e zevendesuar ate
--     te mbjellurën — bashke me statusin dhe kohen.
select set_client_location((select client_id from c3), 42.6630, 21.1656, 7.5);
select 'L8) pas ruajtjes se qarte — saktesia: '||coalesce(accuracy_m::text,'(bosh)')
       ||', statusi: '||location_status::text
       ||', updated_at u fresku: '||(updated_at > now() - interval '5 seconds')::text
  from client_locations where client_id = (select client_id from c3);

-- L9) Nenshkrimet e vjetra nuk rrine me ne baze: nje mbingarkese e dyte do
--     ta bente thirrjen e paqarte dhe check-in-i do te prishej papritur.
select 'L9) sa variante te check_in ekzistojne (pritet 1): '||count(*)::text
  from pg_proc where proname = 'check_in'
   and pronamespace = 'public'::regnamespace;

rollback;
