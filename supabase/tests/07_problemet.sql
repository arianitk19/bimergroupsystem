-- Problemet ne terren.
-- Gjysma e ketyre provojne çfare NUK lejohet. Nje tabele e re eshte pikerisht
-- vendi ku nje politike e harruar nuk vihet re: gjithçka duket se punon,
-- sepse puna e lejuar punon.
begin;
set local role authenticated;

do $pr$
declare
  v_imi uuid; v_huaj uuid; v_prob uuid; n int;
begin
  -- Pika e agjentit, dhe nje pike qe ai nuk e sheh dot
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select client_id into v_imi from public.route_plan_clients
   where removed_at is null and client_id in (select app.accessible_client_ids()) limit 1;
  reset role;
  select id into v_huaj from public.clients
   where id not in (select id from public.clients where id = v_imi) limit 1;
  set local role authenticated;

  reset role; delete from public.notifications; set local role authenticated;

  -- X1: agjenti shenon problem te pika e vet
  insert into public.problems (client_id, profile_id, category, note)
  values (v_imi, auth.uid(), 'mbyllur', 'Ishte e mbyllur ne oren 10:00')
  returning id into v_prob;
  raise notice 'X1 ok: agjenti shenoi nje problem te pika e vet';

  -- X2: administratorja lajmerohet menjehere
  reset role;
  select count(*) into n from public.notifications
   where kind = 'problem' and profile_id = '55555555-5555-4555-8555-555555555555';
  set local role authenticated;
  if n <> 1 then raise exception 'X2 DESHTOI: admini mori % njoftime', n; end if;
  raise notice 'X2 ok: administratorja lajmerohet menjehere';

  -- X3: agjenti nuk shenon dot ne emrin e tjetrit
  begin
    insert into public.problems (client_id, profile_id, category)
    values (v_imi, '22222222-2222-4222-8222-222222222222', 'mbyllur');
    raise exception 'X3 DESHTOI: u shenua problem ne emrin e nje agjenti tjeter';
  exception when insufficient_privilege then
    raise notice 'X3 ok: problemi shenohet vetem ne emrin e vet';
  end;

  -- X4: "tjeter" pa fjale nuk pranohet
  begin
    insert into public.problems (client_id, profile_id, category)
    values (v_imi, auth.uid(), 'tjeter');
    raise exception 'X4 DESHTOI: u pranua nje problem "tjeter" pa asnje fjale';
  exception when check_violation then
    raise notice 'X4 ok: kategoria "tjeter" kerkon fjale';
  end;

  -- X5: nje kategori qe nuk ekziston nuk kalon
  begin
    insert into public.problems (client_id, profile_id, category)
    values (v_imi, auth.uid(), 'diçka tjeter');
    raise exception 'X5 DESHTOI: u pranua nje kategori e panjohur';
  exception when check_violation then
    raise notice 'X5 ok: kategorite jane te mbyllura ne nje liste';
  end;

  -- X6: mbyllja pa shenim nuk kalon — as me emrin e admines
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  begin
    update public.problems set resolved_at = now(), resolved_by = auth.uid()
     where id = v_prob;
    raise exception 'X6 DESHTOI: problemi u mbyll pa asnje shpjegim';
  exception when check_violation then
    raise notice 'X6 ok: mbyllja kerkon shenim se çfare u be';
  end;

  -- X7: mbyllja e plote kalon
  update public.problems
     set resolved_at = now(), resolved_by = auth.uid(),
         resolution_note = 'Folëm me pronarin, rihapet të hënën.'
   where id = v_prob;
  if not found then raise exception 'X7 DESHTOI: mbyllja e plote nuk kaloi'; end if;
  raise notice 'X7 ok: problemi mbyllet me emer dhe me shenim';

  -- X8: menaxherja i sheh, por nuk i mbyll
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  select count(*) into n from public.problems;
  if n < 1 then raise exception 'X8 DESHTOI: menaxherja nuk i sheh problemet'; end if;
  update public.problems set resolution_note = 'ndryshuar nga menaxherja' where id = v_prob;
  if found then raise exception 'X8 DESHTOI: menaxherja mbylli nje problem'; end if;
  raise notice 'X8 ok: menaxherja i sheh problemet por nuk i mbyll';

  -- X9: distributori nuk i sheh fare
  perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
  select count(*) into n from public.problems;
  if n <> 0 then raise exception 'X9 DESHTOI: distributori pa % probleme', n; end if;
  raise notice 'X9 ok: distributori nuk i sheh problemet e terrenit';
end $pr$;

-- Rruget e problemit, dhe mbi te gjitha risjellja: radha e derdh te njejten
-- thirrje perseri sa here qe rrjeti e nderpret nje here dhe e lejon heren
-- tjeter. Nese kjo krijon nje problem te dyte, administratorja sheh dy
-- dyqane te mbyllura aty ku ishte nje.
do $yr$
declare v_imi uuid; v_id uuid := gen_random_uuid(); r public.problems; n int;
begin
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select client_id into v_imi from public.route_plan_clients
   where removed_at is null and client_id in (select app.accessible_client_ids()) limit 1;

  -- Y1: shtimi
  r := public.shto_problem(v_id, v_imi, 'pronari_mungon', '  Ishte mbyllur  ');
  if r.note <> 'Ishte mbyllur' then
    raise exception 'Y1 DESHTOI: teksti nuk u pastrua: %', quote_literal(r.note);
  end if;
  raise notice 'Y1 ok: problemi u shtua dhe teksti u pastrua';

  -- Y2: e njejta thirrje perseri nuk krijon nje te dyte
  r := public.shto_problem(v_id, v_imi, 'pronari_mungon', '  Ishte mbyllur  ');
  select count(*) into n from public.problems where id = v_id;
  if n <> 1 then raise exception 'Y2 DESHTOI: risjellja krijoi % rreshta', n; end if;
  raise notice 'Y2 ok: risjellja nga radha nuk krijon dublikate';

  -- Y3: nje thirrje e mbajtur ne radhe e sjell foton me vete kur derdhet,
  -- dhe risjellja e saj nuk e prek rreshtin qe tashme ekziston
  declare v_me_foto uuid := gen_random_uuid();
  begin
    r := public.shto_problem(v_me_foto, v_imi, 'mbyllur', null, null, v_imi || '/x.jpg');
    if r.photo_path is null then
      raise exception 'Y3 DESHTOI: fotoja nuk kaloi me thirrjen nga radha';
    end if;
    r := public.shto_problem(v_me_foto, v_imi, 'mbyllur', 'tekst tjeter');
    if r.photo_path is null or r.note is not null then
      raise exception 'Y3 DESHTOI: risjellja e ndryshoi nje problem te shenuar';
    end if;
    raise notice 'Y3 ok: fotoja kalon me radhen, dhe risjellja nuk e ndryshon raportin';
  end;

  -- Y4: agjenti nuk e mbyll dot problemin e vet
  begin
    perform public.mbyll_problemin(v_id, 'e mbylla vete');
    raise exception 'Y4 DESHTOI: agjenti mbylli nje problem';
  exception when raise_exception then
    if sqlerrm like 'Y4 DESHTOI%' then raise; end if;
    raise notice 'Y4 ok: agjenti nuk i mbyll problemet';
  end;

  -- Y5: admina e mbyll, por vetem njehere
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  begin
    perform public.mbyll_problemin(v_id, '   ');
    raise exception 'Y5 DESHTOI: u mbyll pa shenim';
  exception when raise_exception then
    if sqlerrm like 'Y5 DESHTOI%' then raise; end if;
  end;
  r := public.mbyll_problemin(v_id, 'Folëm me pronarin.');
  if r.resolved_by is null then raise exception 'Y5 DESHTOI: mbyllja nuk u ruajt'; end if;
  begin
    perform public.mbyll_problemin(v_id, 'prap');
    raise exception 'Y5 DESHTOI: u mbyll dy here';
  exception when raise_exception then
    if sqlerrm like 'Y5 DESHTOI%' then raise; end if;
    raise notice 'Y5 ok: mbyllet njehere, me shenim, dhe emri i pare mbetet';
  end;

  -- Y6: lista e gatshme kthen emrat
  select count(*) into n from public.problems_view where id = v_id and client_name is not null;
  if n <> 1 then raise exception 'Y6 DESHTOI: lista nuk e ktheu problemin me emer'; end if;
  raise notice 'Y6 ok: lista kthen emrin e pikes dhe te agjentit';
end $yr$;

rollback;

-- Raporti i problemeve.
-- Prova qe ka rendesi: menaxherja dhe administratorja hapin te njejtin
-- ekran, dhe raporti duhet t'i kthejë secilës vetëm atë që i takon — pa
-- asnjë kontroll roli brenda funksionit.
begin;
set local role authenticated;

do $rp$
declare v_imi uuid; n int; v_sa int;
begin
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select client_id into v_imi from public.route_plan_clients
   where removed_at is null and client_id in (select app.accessible_client_ids()) limit 1;

  perform public.shto_problem(gen_random_uuid(), v_imi, 'mbyllur');
  perform public.shto_problem(gen_random_uuid(), v_imi, 'mbyllur');
  perform public.shto_problem(gen_random_uuid(), v_imi, 'nuk_pranon');

  -- R1: administratorja i sheh te numeruara sipas arsyes
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  select sa into v_sa from public.report_problems(current_date - 7, current_date)
   where kategoria = 'Dyqani i mbyllur';
  if v_sa is distinct from 2 then
    raise exception 'F1 DESHTOI: u numeruan % dyqane te mbyllura, pritej 2', v_sa;
  end if;
  raise notice 'F1 ok: raporti numeron sipas arsyes (% te mbyllura)', v_sa;

  -- R2: tri raporte nga nje pike e vetme numerohen si nje pike
  select pika_te_ndryshme into n from public.report_problems(current_date - 7, current_date)
   where kategoria = 'Dyqani i mbyllur';
  if n <> 1 then
    raise exception 'F2 DESHTOI: pikat e ndryshme ishin %, pritej 1', n;
  end if;
  raise notice 'F2 ok: dy raporte nga e njejta pike numerohen si nje pike';

  -- R3: intervali respektohet
  select count(*) into n from public.report_problems(current_date - 30, current_date - 20);
  if n <> 0 then
    raise exception 'F3 DESHTOI: nje interval i vjeter ktheu % rreshta', n;
  end if;
  raise notice 'F3 ok: intervali i datave respektohet';

  -- R4: distributori nuk merr asgje, sepse nuk i sheh problemet fare
  perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
  select count(*) into n from public.report_problems(current_date - 7, current_date);
  if n <> 0 then
    raise exception 'F4 DESHTOI: distributori mori % rreshta raporti', n;
  end if;
  raise notice 'F4 ok: raporti ndjek te njejtat leje si lista';
end $rp$;

rollback;

-- Pastrimi i fotove.
-- Kjo prove mbron dy gjera qe nuk duken: qe hiqet VETEM fotoja, dhe qe
-- nje problem ende i hapur nuk e humb foten e vet sado kohe te rrije.
begin;
set local role authenticated;

do $pf$
declare v_imi uuid; v_hapur uuid; v_mbyllur uuid; r jsonb; n int;
begin
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select client_id into v_imi from public.route_plan_clients
   where removed_at is null and client_id in (select app.accessible_client_ids()) limit 1;

  v_hapur   := gen_random_uuid();
  v_mbyllur := gen_random_uuid();
  perform public.shto_problem(v_hapur,   v_imi, 'mbyllur', null, null, v_imi || '/a.jpg');
  perform public.shto_problem(v_mbyllur, v_imi, 'mbyllur', null, null, v_imi || '/b.jpg');

  -- mbylle te dytin, dhe vendose mbylljen nje vit me pare
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  perform public.mbyll_problemin(v_mbyllur, 'U zgjidh.');
  reset role;
  update public.problems set resolved_at = now() - interval '12 months'
   where id = v_mbyllur;
  set local role authenticated;

  -- H0: nje perdorues i zakonshem nuk e pastron dot koven
  begin
    perform public.pastro_fotot_e_vjetra(3);
    raise exception 'H0 DESHTOI: nje agjent fshiu fotot e sistemit';
  exception when insufficient_privilege then
    raise notice 'H0 ok: pastrimin e ben vetem ora, jo perdoruesit';
  end;

  reset role;
  r := public.pastro_fotot_e_vjetra(3);
  set local role authenticated;

  -- H1: fotoja e problemit te mbyllur prej kohesh u hoq
  select count(*) into n from public.problems
   where id = v_mbyllur and photo_path is null;
  if n <> 1 then
    raise exception 'H1 DESHTOI: fotoja e vjeter nuk u hoq (%)', r;
  end if;
  raise notice 'H1 ok: fotoja e nje problemi te mbyllur prej nje viti u hoq';

  -- H2: por vete problemi mbeti i plote, me shenimin e mbylljes
  select count(*) into n from public.problems
   where id = v_mbyllur and resolved_at is not null
     and btrim(coalesce(resolution_note,'')) <> '';
  if n <> 1 then
    raise exception 'H2 DESHTOI: u prek vete problemi, jo vetem fotoja';
  end if;
  raise notice 'H2 ok: raporti mbeti i plote — hiqet vetem pamja';

  -- H3: problemi ende i hapur e mban foten e vet
  select count(*) into n from public.problems
   where id = v_hapur and photo_path is not null;
  if n <> 1 then
    raise exception 'H3 DESHTOI: u hoq fotoja e nje problemi qe rri i hapur';
  end if;
  raise notice 'H3 ok: nje problem i hapur e mban foten sado kohe te rrije';
end $pf$;

rollback;
