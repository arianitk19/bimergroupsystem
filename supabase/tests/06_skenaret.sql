-- ===================================================================
-- Nje dite pune e plote, e pare nga te kater rolet.
-- -------------------------------------------------------------------
-- Testet e meparshme provojne pjese: nje funksion, nje politike, nje
-- trigger. Ky provon rrjedhen — agjenti del ne terren, shkruan nje
-- porosi, distributori e merr, menaxherja e sheh, administratorja e
-- raporton. Shumica e gabimeve reale nuk rrine brenda nje funksioni;
-- rrine ne kalimin nga njeri rol te tjetri.
-- ===================================================================
begin;
set local role authenticated;

-- 1111 agjent Prishtina · 2222 agjent Dukagjini · 3333 distributor
-- 4444 menaxhere · 5555 administratore
do $dita$
declare
  v_plan uuid; v_k1 uuid; v_k2 uuid; v_i_huaj uuid;
  v_viz uuid := gen_random_uuid();
  v_porosi uuid; v_kom uuid := gen_random_uuid(); v_gjithsej int;
  n int; t text;
begin
  -- ---------------------------------------------------- 07:30 agjenti hyn
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);

  select rpc.route_plan_id, rpc.client_id into v_plan, v_k1
    from public.route_plan_clients rpc
    join public.route_plans rp on rp.id = rpc.route_plan_id
    join public.territories t on t.id = rp.territory_id
    join public.regions r on r.id = t.region_id
   where r.name = 'Prishtina' and rpc.removed_at is null limit 1;
  if v_plan is null then raise exception 'D1 DESHTOI: agjenti nuk sheh asnje plan'; end if;
  raise notice 'D1 ok: agjenti i Prishtines sheh planin e vet';

  -- Sa kliente sheh agjenti, kundrejt sa ka vertet. Kjo nuk matet dot duke
  -- kerkuar "klientet qe nuk i sheh": tabela eshte nen RLS, pra ajo kerkese
  -- filtrohet perpara krahasimit dhe kthen gjithmone bosh. Krahasimi duhet
  -- bere me numrin e vertete, te marre si administratore.
  select count(*) into n from public.clients;
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  select count(*) into v_gjithsej from public.clients;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  if n >= v_gjithsej then
    raise exception 'D2 DESHTOI: agjenti sheh % nga % kliente — RLS nuk filtron', n, v_gjithsej;
  end if;
  raise notice 'D2 ok: agjenti sheh % nga % kliente, jo gjithçka', n, v_gjithsej;

  -- ------------------------------------------------ 09:15 vizita e pare
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at)
  values (v_viz, v_k1, v_plan, auth.uid(), 'agjent', 'ne_proces', now() - interval '12 minutes');
  raise notice 'D3 ok: check-in u ruajt';

  -- Vizite e dyte te e njejta pike duhet te bllokohet
  begin
    insert into public.visits (client_id, route_plan_id, profile_id, actor_role,
                               status, check_in_at)
    values (v_k1, v_plan, auth.uid(), 'agjent', 'ne_proces', now());
    raise exception 'D4 DESHTOI: u lejuan dy vizita te hapura te e njejta pike';
  exception when unique_violation then
    raise notice 'D4 ok: check-in i dyfishte u bllokua';
  end;

  -- ------------------------------------------- 09:27 porosi dhe shenim
  insert into public.orders (visit_id, client_id, created_by)
  values (v_viz, v_k1, auth.uid()) returning id into v_porosi;

  insert into public.visit_comments (id, visit_id, client_id, profile_id, author_role,
                                     body, is_for_distribution)
  values (v_kom, v_viz, v_k1, auth.uid(), 'agjent', 'Kerkon tri kuti, dergese te enjten', true);
  raise notice 'D5 ok: porosia dhe shenimi u shkruan';

  -- Check-out
  update public.visits set status='perfunduar', check_out_at = now() where id = v_viz;
  if (select duration_seconds from public.visits where id = v_viz) is null then
    raise exception 'D6 DESHTOI: kohezgjatja nuk u llogarit';
  end if;
  raise notice 'D6 ok: check-out u mbyll dhe kohezgjatja u llogarit';

  -- -------------------------------------------- 09:30 distributori sheh
  perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);

  select count(*) into n from public.orders where id = v_porosi;
  if n <> 1 then raise exception 'D7 DESHTOI: distributori nuk e sheh porosine'; end if;
  raise notice 'D7 ok: porosia i mberriti distributorit';

  select count(*) into n from public.notifications
   where kind='porosi_e_re' and profile_id = auth.uid();
  if n < 1 then raise exception 'D8 DESHTOI: distributori nuk u lajmerua'; end if;
  raise notice 'D8 ok: distributori u lajmerua per porosine';

  -- Distributori nuk e prek dot shenimin e agjentit
  update public.visit_comments set body = 'ndryshuar nga distributori' where id = v_kom;
  if found then raise exception 'D9 DESHTOI: distributori e ndryshoi shenimin e agjentit'; end if;
  raise notice 'D9 ok: distributori nuk e ndryshon dot shenimin e agjentit';

  -- ----------------------------------------------- 17:00 menaxherja sheh
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);

  select count(*) into n from public.visits where id = v_viz;
  if n <> 1 then raise exception 'D10 DESHTOI: menaxherja nuk e sheh viziten'; end if;
  raise notice 'D10 ok: menaxherja e sheh viziten e agjentit';

  -- Por nuk e prek dot klientin
  update public.clients set name = name || ' x' where id = v_k1;
  if found then raise exception 'D11 DESHTOI: menaxherja ndryshoi nje klient'; end if;
  raise notice 'D11 ok: menaxherja nuk i prek dot klientet';

  -- ------------------------------------------ 19:00 administratorja raporton
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);

  select count(*) into n from public.admin_pulse();
  if n <> 1 then raise exception 'D12 DESHTOI: pulsi nuk kthen rresht'; end if;
  raise notice 'D12 ok: pulsi i administratores punon';

  select count(*) into n from public.day_overview();
  if n < 1 then raise exception 'D13 DESHTOI: pamja e dites eshte bosh'; end if;
  raise notice 'D13 ok: pamja e dites sipas terreneve punon';

  select count(*) into n from public.report_by_person(current_date - 7, current_date);
  if n < 1 then raise exception 'D14 DESHTOI: raporti sipas personit eshte bosh'; end if;
  raise notice 'D14 ok: raporti javor sipas personit kthen te dhena';
end $dita$;

-- =================================================== rajoni i menaxheres
-- Njomza mund t'i caktoje nje menaxhereje nje rajon "shtepie" per raportet.
-- Ai caktim NUK duhet t'ia ngushtoje qasjen: rregulli i rolit duhet te
-- mbetet mbi te. Kjo provohet sepse pa te, nje veprim krejt i zakonshem i
-- administratores — caktimi i nje rajoni — do ta kthente menaxheren nga
-- mbuluese e kater terreneve ne mbuluese e njerit, pa asnje shenje.
do $rm$
declare para int; pas int; v_rajon uuid;
begin
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  select count(*) into para from public.route_plans;

  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  select id into v_rajon from public.regions where name = 'Prishtina';
  update public.profiles set region_id = v_rajon
   where id = '44444444-4444-4444-8444-444444444444';

  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  select count(*) into pas from public.route_plans;

  if pas <> para then
    raise exception 'R1 DESHTOI: pas caktimit te rajonit menaxherja sheh % plane nga % qe shihte', pas, para;
  end if;
  raise notice 'R1 ok: caktimi i rajonit nuk ia ngushton qasjen (% plane para dhe pas)', para;

  -- Dhe agjenti, qe e merr qasjen PIKERISHT nga rajoni, duhet te mbetet i kufizuar.
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select count(*) into pas from public.route_plans;
  if pas >= para then
    raise exception 'R2 DESHTOI: agjenti sheh % plane, sa menaxherja', pas;
  end if;
  raise notice 'R2 ok: agjenti mbetet brenda rajonit te vet (% plane)', pas;
end $rm$;

-- ============================================ kater distributore, jo nje
-- Plani i llogarive permban kater distributore: Ali, Diar, Egzon, Qamil.
-- Nje porosi e re duhet t'u shkoje te gjitheve — kush eshte i lire e merr
-- persiper. Kjo provohet sepse nje trigger i shkruar per nje distributor
-- te vetem do te dukej i sakte derisa te punesohej i dyti, dhe atehere
-- gjysma e porosive do te mbeteshin pa u pare nga askush.
do $dist$
declare
  v_k uuid; v_plan uuid; v_viz uuid := gen_random_uuid();
  n int; sa_dist int;
begin
  -- Tre distributore te tjere, si ne plan. Futja behet si pronar sepse RLS
  -- nuk i lejon perdoruesit te krijojne profile — dhe ajo eshte e drejte:
  -- llogarite i krijon vetem administratorja permes Edge Function-it.
  -- Krijohen si perdorues te vertete, jo si rreshta profili: profiles.id
  -- varet nga auth.users, dhe trigeri e ndertoje vete profilin. Nje test qe
  -- e anashkalon ate rruge nuk provon ate qe ndodh vertet.
  reset role;
  insert into auth.users (id, email, raw_user_meta_data) values
    (gen_random_uuid(), 'diar@bimergroup.local',
     '{"username":"diar","first_name":"Diar","role":"distributor"}'),
    (gen_random_uuid(), 'egzon@bimergroup.local',
     '{"username":"egzon","first_name":"Egzon","role":"distributor"}'),
    (gen_random_uuid(), 'qamil@bimergroup.local',
     '{"username":"qamil","first_name":"Qamil","role":"distributor"}');
  select count(*) into sa_dist from public.profiles
   where role = 'distributor' and is_active;
  if sa_dist <> 4 then raise exception 'T1 DESHTOI: ka % distributore, prisja 4', sa_dist; end if;
  raise notice 'T1 ok: sistemi mban % distributore', sa_dist;
  set local role authenticated;

  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select rpc.client_id, rpc.route_plan_id into v_k, v_plan
    from public.route_plan_clients rpc where rpc.removed_at is null limit 1;

  reset role; delete from public.notifications; set local role authenticated;
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at, check_out_at)
  values (v_viz, v_k, v_plan, auth.uid(), 'agjent', 'perfunduar',
          now() - interval '15 minutes', now());
  insert into public.orders (visit_id, client_id, created_by)
  values (v_viz, v_k, auth.uid());

  -- Numerimi behet si pronar: njoftimet u perkasin distributoreve, dhe
  -- agjenti nuk i sheh. Nje numerim nga identiteti i gabuar kthen zero dhe
  -- e ben testin te deshtoje duke provuar se RLS-ja punon.
  reset role;
  select count(*) into n from public.notifications where kind = 'porosi_e_re';
  set local role authenticated;
  if n <> 4 then
    raise exception 'T2 DESHTOI: u shkruan % njoftime, jo 4 — nje distributor mbetet pa e pare porosine', n;
  end if;
  raise notice 'T2 ok: porosia u shkon te kater distributoreve';

  -- Dhe asnje prej tyre nuk shkon te agjenti qe e shkroi
  reset role;
  select count(*) into n from public.notifications
   where kind = 'porosi_e_re' and profile_id = '11111111-1111-4111-8111-111111111111';
  set local role authenticated;
  if n <> 0 then raise exception 'T3 DESHTOI: agjenti u lajmerua per porosine e vet'; end if;
  raise notice 'T3 ok: agjenti nuk lajmerohet per porosine e vet';

  -- Nje distributor i çaktivizuar nuk merr me
  -- Çaktivizimi behet si administratore: nje trigger e ndalon kedo tjeter
  -- ta prekë statusin, dhe ajo mbrojtje duhet te mbetet e ndezur edhe ne test.
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
  update public.profiles set is_active = false where username = 'qamil';
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  reset role; delete from public.notifications; set local role authenticated;
  insert into public.orders (visit_id, client_id, created_by)
  values (v_viz, v_k, auth.uid());
  reset role;
  select count(*) into n from public.notifications where kind = 'porosi_e_re';
  set local role authenticated;
  if n <> 3 then raise exception 'T4 DESHTOI: u shkruan % njoftime pas çaktivizimit', n; end if;
  raise notice 'T4 ok: distributori i çaktivizuar nuk merr me njoftime';
end $dist$;

rollback;