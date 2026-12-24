-- =====================================================================
-- PASTRIMI I TE DHENAVE TE TESTIMIT
-- ---------------------------------------------------------------------
-- Ekzekutohet NJE HERE, para nisjes. Fshin vetem gjurmet e testimit tone:
--
--   2 vizita prove  — RS Autolarje (8 sekonda), PHARMA (28 sekonda),
--                     te dyja nga nerxhivanekasumi, 22-23 dhjetor
--   1 problem prove — i shenuar gjate testimit
--   2 njoftime      — njeri i prodhuar vete nga ora ne 19:00
--   1 koordinate    — e ruajtur gabimisht te RS Autolarje; eshte 5.25 km
--                     larg adreses se vertete, pra nuk eshte e dyqanit
--
-- NUK preken: 2572 pikat, 2328 adresat, planet, terrenet, rajonet,
-- llogarite, fjalekalimet. Asnje prej tyre nuk shfaqet me poshte.
--
-- Gjithçka brenda nje transaksioni: ose kalon e tera, ose asgje.
-- Numrat shtypen para dhe pas, qe te mos besohet pa u pare.
-- =====================================================================

begin;

-- Para ---------------------------------------------------------------
select 'PARA' as kur,
       (select count(*) from public.visits)        as vizita,
       (select count(*) from public.problems)      as probleme,
       (select count(*) from public.notifications) as njoftime,
       (select count(*) from public.client_locations
         where latitude is not null)               as koordinata,
       (select count(*) from public.clients)       as pika;

-- Fshirja ------------------------------------------------------------
-- Radha ndjek varesite: njoftimet mund t'i referohen problemit, problemi
-- vizites. E kunderta do te ndalej nga çelesat e huaj.
delete from public.notifications;
delete from public.problems;
delete from public.visits;

-- Koordinata e gabuar. Adresa (address_text) mbetet — ajo vjen nga Excel-i
-- dhe eshte e sakte; e gabuar ishte vetem pika ne harte.
update public.client_locations
   set latitude = null, longitude = null
 where latitude is not null or longitude is not null;

-- Pas ------------------------------------------------------------------
-- Pikat duhet te mbeten 2572. Nese ndryshojne, mos bej commit.
select 'PAS' as kur,
       (select count(*) from public.visits)        as vizita,
       (select count(*) from public.problems)      as probleme,
       (select count(*) from public.notifications) as njoftime,
       (select count(*) from public.client_locations
         where latitude is not null)               as koordinata,
       (select count(*) from public.clients)       as pika;

commit;
