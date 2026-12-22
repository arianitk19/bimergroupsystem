-- =====================================================================
-- Testet e sigurise. Çdo rresht duhet te dale "ok".
-- Para tyre: 00_shim_lokal.sql, migrimet, seed-i.
-- =====================================================================
begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

do $$ begin
  update public.profiles set role='super_admin' where id = auth.uid();
  raise warning 'S1 DESHTOI: agjenti u be super_admin';
exception when insufficient_privilege then raise notice 'S1 ok: ngritja e rolit u bllokua';
end $$;

do $$ begin
  update public.profiles set is_active=false where id = auth.uid();
  raise warning 'S2 DESHTOI: agjenti ndryshoi is_active';
exception when insufficient_privilege then raise notice 'S2 ok: ndryshimi i statusit u bllokua';
end $$;

do $$ begin
  update public.profiles set username='administrator' where id = auth.uid();
  raise warning 'S3 DESHTOI: agjenti ndryshoi username-in';
exception when insufficient_privilege then raise notice 'S3 ok: ndryshimi i username-it u bllokua';
end $$;

do $$ begin
  update public.profiles set region_id=(select id from regions where name='Dukagjini') where id=auth.uid();
  raise warning 'S4 DESHTOI: agjenti ndryshoi rajonin e vet';
exception when insufficient_privilege then raise notice 'S4 ok: ndryshimi i rajonit u bllokua';
end $$;

do $$ begin
  update public.profiles set photo_url='https://x/y.jpg' where id = auth.uid();
  raise notice 'S5 ok: perdoruesi ndryshon foton e vet';
exception when others then raise warning 'S5 DESHTOI: %', sqlerrm;
end $$;

do $$ declare v uuid; begin
  insert into public.clients (name, type_code, added_by_agent)
  values ('Pika e Re Test','M',true) returning id into v;
  raise notice 'S6 ok: agjenti e lexon mbrapsht piken e sapokrijuar';
exception when others then raise warning 'S6 DESHTOI: %', sqlerrm;
end $$;

do $$ declare v uuid; begin
  insert into public.visits (client_id, profile_id, actor_role)
  values ((select id from clients limit 1), '55555555-5555-4555-8555-555555555555', 'super_admin')
  returning id into v;
  if (select profile_id from visits where id=v) = auth.uid()
     and (select actor_role from visits where id=v) = 'agjent' then
    raise notice 'S7 ok: vizita u lidh me agjentin e vertete, roli i rremë u shperfill';
  else
    raise warning 'S7 DESHTOI: vizita mbajti profilin ose rolin e rremë';
  end if;
exception when others then raise notice 'S7 ok: vizita me profil te huaj u bllokua: %', sqlerrm;
end $$;
rollback;

-- Distributori nuk prek permbajtjen e porosise
begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
create temp table pp as select id from route_plans where slug like 'prishtina-%' order by original_title limit 1;
create temp table cc as select client_id from get_route_plan_day((select id from pp)) order by display_order limit 1;
select check_out(check_in((select client_id from cc),(select id from pp)), 'Koment i agjentit', true, '10 arka');

set local request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
update orders set note='NDRYSHUAR NGA DISTRIBUTORI', status='ne_distribuim' where status='ne_pritje';
do $$ begin
  if (select note from orders limit 1) = '10 arka' then
    raise notice 'S8 ok: distributori nuk e ndryshoi dot shenimin e agjentit';
  else raise warning 'S8 DESHTOI: shenimi u ndryshua'; end if;
  if (select status from orders limit 1) = 'ne_distribuim' then
    raise notice 'S9 ok: distributori e ndryshoi statusin e distribuimit';
  else raise warning 'S9 DESHTOI'; end if;
end $$;
select case when count(*)=1 then 'S10 ok: komenti i agjentit i shkon distributorit'
            else 'S10 DESHTOI: komenti nuk duket' end
  from visit_comments where is_for_distribution;
rollback;

-- Izolimi mes rajoneve dhe roleve
begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select case when count(*)=12 then 'S11 ok: agjenti i Prishtines sheh 12 plane'
            else 'S11 DESHTOI: '||count(*) end from route_plans;
set local request.jwt.claim.sub = '44444444-4444-4444-8444-444444444444';
select case when count(*)=6 then 'S12 ok: menaxherja sheh 6 plane te caktuara'
            else 'S12 DESHTOI: '||count(*) end from route_plans;
set local request.jwt.claim.sub = '55555555-5555-4555-8555-555555555555';
select case when count(*)=57 then 'S13 ok: super admini sheh 57 plane'
            else 'S13 DESHTOI: '||count(*) end from route_plans;
select case when count(*)>0 then 'S14 ok: super admini lexon audit_logs'
            else 'S14 DESHTOI: audit_logs bosh' end from audit_logs;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select case when count(*)=0 then 'S15 ok: agjenti nuk lexon audit_logs'
            else 'S15 DESHTOI' end from audit_logs;

-- S16-S18: pelqimi i lokacionit. Punetori e shenon vetem te vetin, nje here,
-- dhe nuk e prek dot te tjetrit — perndryshe "pelqimi" nuk do te thoshte asgje.
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select case when (select location_consent_at from profiles where id = auth.uid()) is null
            then 'S16 ok: agjenti nis pa pelqim'
            else 'S16 DESHTOI: nis me pelqim te dhene' end;

select case when public.prano_lokacionin() is not null
            then 'S17 ok: agjenti e dha pelqimin e vet'
            else 'S17 DESHTOI' end;

-- Thirrja e dyte nuk e zhvendos oren: coalesce e ruan te paren, pra
-- dita e pelqimit mbetet ajo qe ishte vertet.
do $s18$
declare a timestamptz; b timestamptz;
begin
  select location_consent_at into a from profiles where id = auth.uid();
  perform pg_sleep(0.01);
  perform public.prano_lokacionin();
  select location_consent_at into b from profiles where id = auth.uid();
  if a = b then raise notice 'S18 ok: ora e pelqimit nuk zhvendoset';
  else raise exception 'S18 DESHTOI: ora u ndryshua nga % ne %', a, b;
  end if;
end $s18$;

-- Agjenti i dyte nuk duhet te kete marre pelqim nga thirrja e te parit.
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select case when (select location_consent_at from profiles where id = auth.uid()) is null
            then 'S19 ok: pelqimi mbeti vetem i atij qe e dha'
            else 'S19 DESHTOI: u shenua edhe te tjetri' end;

rollback;