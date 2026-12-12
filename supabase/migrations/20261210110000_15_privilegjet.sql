-- =====================================================================
-- BIMER GROUP SYSTEM — 15: Privilegjet e roleve, te barazuara me politikat
-- =====================================================================
-- Supabase ia jep automatikisht ALL mbi çdo tabele te re roleve `anon` dhe
-- `authenticated`. Migrimi 09 shtoi select/insert/update siper tyre, por nuk
-- i hoqi te tjerat. Si pasoje `authenticated` kishte edhe TRUNCATE, REFERENCES
-- dhe TRIGGER — privilegje qe nje klient nuk i perdor kurre dhe qe, ne rastin
-- e TRUNCATE, e anashkalojne plotesisht RLS-ne.
--
-- Ky migrim e ben gjendjen e vertete te barabarte me ate qe pershkruajne
-- politikat: 16 politika DELETE ekzistojne, prandaj DELETE jepet shprehimisht
-- (kush fshin vendoset nga politika, jo nga privilegji), ndersa TRUNCATE,
-- REFERENCES dhe TRIGGER hiqen.

-- 1. Pastrim i plote, qe te mos mbetet asgje e trasheguar nga parazgjedhjet.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2. `anon` nuk prek asgje: kyçja eshte e detyrueshme.
--    (Asnje grant per te — qellimisht.)

-- 3. `authenticated` merr vetem kater veprimet qe i kontrollon RLS.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4. `service_role` mbetet i plote: e perdor vetem backend-i, kurre shfletuesi.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- 5. Tabelat e ardhshme te mos i marrin perseri privilegjet e tepërta.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
