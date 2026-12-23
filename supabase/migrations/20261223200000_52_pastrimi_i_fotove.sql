-- ===================================================================
-- 52. Fotot e vjetra hiqen tre muaj pas mbylljes
-- -------------------------------------------------------------------
-- Kova mban 1 GB, dhe çdo foto rreth 200 KB pas ngjeshjes ne telefon —
-- pra rreth pese mije foto. Me dhjete probleme ne jave kjo zgjat vite,
-- por jo pergjithmone, dhe dita qe mbushet nuk lajmerohet: ngarkimi
-- thjesht nis te deshtoje, dhe agjentja mendon se eshte rrjeti.
--
-- Hiqet vetem fotoja, kurre problemi. Raporti mbetet i plote: kush e
-- shenoi, kur, pse, dhe çfare u be per ta mbyllur. Humbet vetem pamja e
-- nje dyqani te mbyllur tre muaj me pare — gje qe askush nuk e shikon
-- me, ndersa numrat e raportit mbeten te paprekur.
--
-- Tre muaj maten nga MBYLLJA, jo nga shenimi. Nje problem qe rri i hapur
-- nje vit e mban foton e vet nje vit: aty ajo eshte ende deshmia e nje
-- gjeje qe nuk eshte zgjidhur.
-- ===================================================================

create or replace function public.pastro_fotot_e_vjetra(p_muaj int default 3)
returns jsonb
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_sa int := 0;
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    return jsonb_build_object('gjendja', 'storage mungon');
  end if;

  with te_vjetrat as (
    select id, photo_path
      from public.problems
     where photo_path is not null
       and resolved_at is not null
       and resolved_at < now() - make_interval(months => greatest(p_muaj, 1))
     limit 500          -- me shume se kaq nuk duhen ne nje leshim te vetem
  ),
  fshire as (
    delete from storage.objects o
     using te_vjetrat t
     where o.bucket_id = 'problemet' and o.name = t.photo_path
    returning o.name
  ),
  shenuar as (
    -- Shenimi behet edhe nese dosja nuk ekzistonte me ne kove: perndryshe
    -- i njejti rresht do te rishikohej çdo jave pergjithmone.
    update public.problems p
       set photo_path = null
      from te_vjetrat t
     where p.id = t.id
    returning p.id
  )
  select count(*) into v_sa from shenuar;

  return jsonb_build_object('gjendja', 'u pastrua', 'foto', v_sa);
end $f$;

revoke all on function public.pastro_fotot_e_vjetra(int) from public, anon, authenticated;

comment on function public.pastro_fotot_e_vjetra(int) is
  'Heq foton e problemeve te mbyllura me shume se p_muaj me pare. Problemi mbetet i plote.';

do $c$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('bimer-pastro-fotot')
      where exists (select 1 from cron.job where jobname = 'bimer-pastro-fotot');
    -- Te dielen ne oren 3 te mengjesit: askush nuk punon, dhe nese diçka
    -- shkon keq ka nje jave te plote per ta vene re para se te perseritet.
    perform cron.schedule('bimer-pastro-fotot', '0 3 * * 0',
                          $q$select public.pastro_fotot_e_vjetra(3);$q$);
    raise notice 'pastrimi i fotove u planifikua, te dielen ne 03:00';
  end if;
exception when others then
  raise notice 'planifikimi nuk u be (%): funksioni rri gati', sqlerrm;
end $c$;

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname='public' and p.proname='pastro_fotot_e_vjetra';
  if n <> 1 then raise exception 'Migrimi 52: funksioni nuk u krijua'; end if;
end $v$;
