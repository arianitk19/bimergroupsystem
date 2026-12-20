-- ===================================================================
-- 33. Etiketat e llojeve, sipas pergjigjes se pronarit
-- -------------------------------------------------------------------
-- Deri tani te dymbedhjete kodet ishin pa etikete: aplikacioni shkruante
-- "Lloji: B" dhe kjo nuk i thoshte asgje kujt nuk i dinte kodet pergjithmend.
-- Tabela ishte ndertuar pikerisht per kete çast — label rrinte null, dhe
-- importi nuk priste per te.
--
-- Nje gjetje qe nuk ishte pyetje etiketash: V dhe X nuk jane fare lloje
-- biznesi. Jane gjendje bashkepunimi, te shkruara ne kolonen e gabuar te
-- Excel-it. Sistemi e ka kolonen e vet per to (cooperation_status), dhe
-- derisa ato rrine te "Lloji", nje pike me bashkepunim te nderprere i
-- shfaqet agjentit si nje klient krejt i zakonshem.
-- ===================================================================

-- ------------------------------------------------- etiketat e konfirmuara
update public.client_types set label = 'Market',          is_confirmed = true where code = 'M';
update public.client_types set label = 'Barnatore',       is_confirmed = true where code = 'B';
update public.client_types set label = 'Pikë karburanti', is_confirmed = true where code = 'P';
update public.client_types set label = 'Free shop',       is_confirmed = true where code = 'F';
update public.client_types set label = 'Kozmetikë',       is_confirmed = true where code = 'K';
update public.client_types set label = 'Auto',            is_confirmed = true where code = 'A';
update public.client_types set label = 'Gjithçka 1 €',    is_confirmed = true where code = 'GJ';

-- S mban dy gjera qe pronari i vendosi bashke: dyqanet me artikuj shtepiak
-- e kozmetike (tipi "Store"), dhe sallonet e ondulimit.
update public.client_types set label = 'Artikuj shtëpiakë, kozmetikë dhe sallone',
       is_confirmed = true where code = 'S';

-- Q dhe AD mbeten pa pergjigje; kodi shfaqet i zhveshur, siç e parashikon tabela.

-- ------------------------------------- dyqanet "gjithçka 1 €" kalojne te GJ
-- Vetem ato qe e thone vete ne emer. "Euro Store", "Euro Corner", "Action
-- Home" dhe "2 Yjet" NUK preken: pronari e dha "Store" si shembull te S-se,
-- pra ato jane aty ku duhet.
update public.clients
   set type_code = 'GJ'
 where type_code = 'S'
   and (lower(name) like '%gjithcka%' or lower(name) like '%gjithëcka%'
     or lower(name) like '%gjitheçka%' or lower(name) like '%gjithçka%'
     or lower(name) like '%shumecka%'  or lower(name) like '%shumëçka%'
     or lower(name) like '%shumeçka%');

-- -------------------------------- X dhe V dalin nga "Lloji" te bashkepunimi
-- X: bashkepunimi i nderprere. Agjentet e dine qe te mos e vizitojne — por
-- sistemi nuk e dinte, sepse shenja rrinte ne kolonen e gabuar.
update public.clients
   set cooperation_status = 'nderprere',
       type_code = null
 where upper(type_code) = 'X';

-- V nuk preket ketu me qellim: per te vetmin klient me V, kolona
-- "Bashkepunimi" e Excel-it thote X (i nderprere), kurse kodi v do te thote
-- bashkepunues. Dy burimet e kundershtojne njeri-tjetrin, dhe gabimi ketu
-- ose e çon agjenten ne nje dyqan te vdekur, ose e ndal vizitën te nje
-- klient i gjalle. Pret pergjigjen e pronarit.

-- V dhe X MBETEN ne client_types, edhe pse nuk jane lloje. Provova t'i fshija
-- dhe prova e kapi: seed-i i importit i mban ato kode ashtu siç ishin ne Excel,
-- dhe fshirja thyen çelesin e huaj clients_type_code_fkey. Burimi nuk ndryshohet
-- — ai mbetet kopje besnike e dosjeve origjinale — pra kodet duhet te vazhdojne
-- te ekzistojne. Vetem shenohen qe te mos i zgjedhe kush si lloj.
update public.client_types
   set label = 'Shënim bashkëpunimi, jo lloj', is_confirmed = false, display_order = 90
 where code in ('X', 'V');

-- SHENIM: ndreqjet e mesiperme te te dhenave vlejne per çfare eshte importuar
-- tashme. Nje baze e rindertuar nga e para e hedh seed-in PAS migrimeve, pra aty
-- kodet X dhe V rikthehen te kolona e llojit; ky migrim duhet rilexuar pas seed-it.
-- Deklaratat jane te perseritshme pa demtim.
