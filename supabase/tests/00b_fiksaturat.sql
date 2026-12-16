-- =====================================================================
-- Fiksaturat e perbashketa te testeve.
-- Ishin brenda 03_siguria.sql, prandaj 01 dhe 02 nuk kalonin kurre kur
-- suita ekzekutohej me radhe: profilet nuk ekzistonin ende.
-- Rendi i sakte: 00_shim -> migrimet -> seed -> 00b_fiksaturat -> 01,02,03
-- =====================================================================
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111111','nerxhivanekasumi@bimergroup.local',
  '{"username":"nerxhivanekasumi","first_name":"Nerxhivane","last_name":"Kasumi","role":"agjent"}'),
 ('22222222-2222-4222-8222-222222222222','lorentmjekiqi@bimergroup.local',
  '{"username":"lorentmjekiqi","first_name":"Lorent","last_name":"Mjekiqi","role":"agjent"}'),
 ('33333333-3333-4333-8333-333333333333','ali@bimergroup.local',
  '{"username":"ali","first_name":"Ali","role":"distributor"}'),
 ('44444444-4444-4444-8444-444444444444','lumnijepantina@bimergroup.local',
  '{"username":"lumnijepantina","first_name":"Lumnije","last_name":"Pantina","role":"menaxher"}'),
 ('55555555-5555-4555-8555-555555555555','njomzajusaj@bimergroup.local',
  '{"username":"njomzajusaj","first_name":"Njomza","last_name":"Jusaj","role":"super_admin"}')
on conflict (id) do nothing;

update public.profiles set region_id=(select id from regions where name='Prishtina') where username='nerxhivanekasumi';
update public.profiles set region_id=(select id from regions where name='Dukagjini') where username='lorentmjekiqi';
insert into user_assignments (profile_id, territory_id)
  select '44444444-4444-4444-8444-444444444444', id from territories where name in ('Gjilan','Ferizaji')
  on conflict do nothing;
