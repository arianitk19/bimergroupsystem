-- ===================================================================
-- 35. Etiketat e dy kodeve te fundit: Q dhe AD
-- -------------------------------------------------------------------
-- Migrimi 33 i la keto dy te vetmet pa etikete, me nje rresht qe thoshte
-- "mbeten pa pergjigje". Tani kane pergjigje, dhe vlen te shenohet qysh
-- erdhi, sepse te dy burimet nuk jane i njejti lloj prove.
--
-- Çfare e provojne vete te dhenat:
--   Q  — shtate klientë. Gjashte ne Rahovec (Dukagjini), nje ne Viti.
--        Kater prej tyre ne te njejten rruge, Rr. Xhelal Hajda, dhe nje
--        "Te Pazari": Hana Tex 1, Hana Tex 3, Albi Tex, Shehu Tex,
--        En Sharku, Gjiganti. Pra dyqane tekstili te grumbulluara te
--        pazari i Rahovecit. Kjo eshte e provuar.
--   AD — nje klient i vetem: "Skenda Décor", Rr. Fadil Elshani, Suhareke.
--
-- Çfare NUK e provojne: se per çfare qendrojne vete shkronjat. Asnje
-- nga kater dosjet nuk mban legjende — as ne komentet XML, as ne fletet
-- e fshehura, as ne emrat e percaktuar. Keto dy etiketa vijne nga
-- pronari i sistemit, jo nga te dhenat, dhe shenohen keshtu me qellim:
-- nese ndonje dite dalin te gabuara, rreshti i meposhtem tregon se ku
-- te kerkohet pergjigjja — te njeriu, jo te Excel-i.
-- ===================================================================

update public.client_types set label = 'Qepësi',    is_confirmed = true where code = 'Q';
update public.client_types set label = 'Art Dekor', is_confirmed = true where code = 'AD';

do $v$
declare n int;
begin
  select count(*) into n from public.client_types
   where code in ('Q','AD') and label is not null and is_confirmed;
  if n <> 2 then
    raise exception 'Migrimi 35: prisja 2 etiketa te vendosura, gjeta %', n;
  end if;
end $v$;
