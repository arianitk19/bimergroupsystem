-- Rregullat e dergimit te njoftimeve.
-- Keto provohen plotesisht pa rrjet: vendimi "a dergohet" rri ne baze, jo
-- ne Edge Function, pikerisht qe te jete i provueshem.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

-- Pajisja e gjalle e agjentit. Pa te, asnje njoftim i tij nuk hyn ne radhe
-- — dhe kjo vete eshte nje rregull qe provohet me poshte.
insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
values ('11111111-1111-4111-8111-111111111111', 'https://shembull/1', 'p', 'a');

reset role;

do $nj$
declare
  sot_ora_10 timestamptz := (current_date + time '10:00') at time zone 'Europe/Belgrade';
  sot_ora_21 timestamptz := (current_date + time '21:00') at time zone 'Europe/Belgrade';
  dje_ora_10 timestamptz := (current_date - 1 + time '10:00') at time zone 'Europe/Belgrade';
  i_mire uuid := gen_random_uuid();
  i_nates uuid := gen_random_uuid();
  i_djeshem uuid := gen_random_uuid();
  i_huaji uuid := gen_random_uuid();
  n int;
  arsyeja text;
begin
  insert into public.notifications (id, profile_id, kind, title, body, created_at) values
    (i_mire,    '11111111-1111-4111-8111-111111111111', 'plani', 'Plani', 'sot', sot_ora_10),
    (i_nates,   '11111111-1111-4111-8111-111111111111', 'kujtese', 'Vizite', 'e hapur', sot_ora_21),
    (i_djeshem, '11111111-1111-4111-8111-111111111111', 'plani', 'Plani', 'dje', dje_ora_10),
    -- Ky i takon dikujt pa pajisje te regjistruar.
    (i_huaji,   '22222222-2222-4222-8222-222222222222', 'plani', 'Plani', 'sot', sot_ora_10);

  -- N1: ai i orës 10 hyn në radhë
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_mire;
  if n <> 1 then raise exception 'N1 DESHTOI: njoftimi i orës 10 nuk hyri (%)', n; end if;
  raise notice 'N1 ok: njoftimi i oreve te punes hyn ne radhe';

  -- N2: ai i orës 21 nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_nates;
  if n <> 0 then raise exception 'N2 DESHTOI: njoftimi i orës 21 hyri ne radhe'; end if;
  raise notice 'N2 ok: njoftimi i oreve te qeta nuk dergohet';

  -- N3: ai i djeshëm nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_djeshem;
  if n <> 0 then raise exception 'N3 DESHTOI: njoftimi i djeshem hyri ne radhe'; end if;
  raise notice 'N3 ok: njoftimi i dites se kaluar nuk dergohet';

  -- N4: pa pajisje te gjalle, nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_huaji;
  if n <> 0 then raise exception 'N4 DESHTOI: u provua dergimi pa pajisje'; end if;
  raise notice 'N4 ok: pa pajisje te regjistruar nuk provohet dergimi';

  -- N5: te vonuarat shenohen, me arsyen e sakte
  select public.shenoji_te_vonuarat() into n;
  if n < 2 then raise exception 'N5 DESHTOI: u shenuan vetem % njoftime', n; end if;
  select skip_reason into arsyeja from public.notifications where id = i_nates;
  if arsyeja is distinct from 'oret e qeta' then
    raise exception 'N5 DESHTOI: arsyeja e nates eshte "%"', arsyeja;
  end if;
  select skip_reason into arsyeja from public.notifications where id = i_djeshem;
  if arsyeja is distinct from 'kaloi dita' then
    raise exception 'N5 DESHTOI: arsyeja e djeshme eshte "%"', arsyeja;
  end if;
  raise notice 'N5 ok: te vonuarat u shenuan me arsyen e sakte';

  -- N6: ai i mire NUK u shenua bashke me to
  if (select skipped_at from public.notifications where id = i_mire) is not null then
    raise exception 'N6 DESHTOI: u shenua edhe njoftimi i vlefshem';
  end if;
  raise notice 'N6 ok: njoftimi i vlefshem nuk u prek';

  -- N7: thirrja e dyte nuk shenon asgje me
  select public.shenoji_te_vonuarat() into n;
  if n <> 0 then raise exception 'N7 DESHTOI: u rishenuan % njoftime', n; end if;
  raise notice 'N7 ok: shenimi nuk perseritet';

  -- N8: njoftimet e shenuara mbeten te lexueshme — asgje nuk fshihet
  select count(*) into n from public.notifications
   where id in (i_nates, i_djeshem) and read_at is null;
  if n <> 2 then raise exception 'N8 DESHTOI: njoftimet e anashkaluara humben (%)', n; end if;
  raise notice 'N8 ok: te anashkaluarat mbeten te palexuara ne aplikacion';
end $nj$;

-- ============================================ ngjarjet qe mbushin radhen
-- Agjenti: 1111…  distributori: 3333…  menaxherja: 4444…  admini: 5555…
do $ng$
declare
  v_klient uuid;
  v_plan   uuid;
  v_vizite uuid := gen_random_uuid();
  v_kom    uuid := gen_random_uuid();
  n int;
begin
  select rpc.client_id, rpc.route_plan_id into v_klient, v_plan
    from public.route_plan_clients rpc where rpc.removed_at is null limit 1;

  delete from public.notifications;

  -- E1: porosi e re lajmeron distributorin, jo ate qe e shkroi
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at, check_out_at)
  values (v_vizite, v_klient, v_plan, '11111111-1111-4111-8111-111111111111',
          'agjent', 'perfunduar', now() - interval '20 minutes', now());

  insert into public.orders (visit_id, client_id, created_by)
  values (v_vizite, v_klient, '11111111-1111-4111-8111-111111111111');

  select count(*) into n from public.notifications
   where kind = 'porosi_e_re' and profile_id = '33333333-3333-4333-8333-333333333333';
  if n <> 1 then raise exception 'E1 DESHTOI: distributori mori % njoftime', n; end if;
  raise notice 'E1 ok: porosia e re i shkon distributorit';

  select count(*) into n from public.notifications
   where kind = 'porosi_e_re' and profile_id = '11111111-1111-4111-8111-111111111111';
  if n <> 0 then raise exception 'E2 DESHTOI: agjenti u lajmerua per punen e vet'; end if;
  raise notice 'E2 ok: askush nuk lajmerohet per veprimin e vet';

  -- E3: komenti per shperndarje, i ndryshuar, lajmeron distributorin
  delete from public.notifications;
  insert into public.visit_comments (id, client_id, profile_id, author_role, body,
                                     is_for_distribution)
  values (v_kom, v_klient, '11111111-1111-4111-8111-111111111111', 'agjent',
          'teksti i pare', true);
  update public.visit_comments set body = 'teksti i dyte' where id = v_kom;

  select count(*) into n from public.notifications
   where kind = 'koment_i_ndryshuar' and profile_id = '33333333-3333-4333-8333-333333333333';
  if n <> 1 then raise exception 'E3 DESHTOI: distributori mori % njoftime', n; end if;
  raise notice 'E3 ok: shenimi i ndryshuar per shperndarje e lajmeron distributorin';

  -- E4: nje koment i brendshem, jo per shperndarje, nuk e lajmeron
  delete from public.notifications;
  update public.visit_comments set is_for_distribution = false where id = v_kom;
  delete from public.notifications;
  update public.visit_comments set body = 'teksti i trete' where id = v_kom;
  select count(*) into n from public.notifications where kind = 'koment_i_ndryshuar';
  if n <> 0 then
    raise exception 'E4 DESHTOI: u lajmerua per nje shenim te brendshem (%)', n;
  end if;
  raise notice 'E4 ok: ndreqjet e shenimeve te brendshme nuk e shqetesojne askend';
end $ng$;

-- ===================================== njoftimet qe i nis ora
do $or$
declare
  v_klient uuid; v_plan uuid; v_viz uuid := gen_random_uuid();
  n int; teksti text;
begin
  select rpc.client_id, rpc.route_plan_id into v_klient, v_plan
    from public.route_plan_clients rpc where rpc.removed_at is null limit 1;
  delete from public.notifications;

  -- O1: mengjesi i shkruan çdo agjenti aktiv, nje here
  select public.njofto_mengjesin() into n;
  if n < 2 then raise exception 'O1 DESHTOI: u shkruan vetem % njoftime mengjesi', n; end if;
  select count(*) into n from public.notifications where kind = 'plani_i_dites';
  if n < 2 then raise exception 'O1 DESHTOI: ne radhe ka % njoftime', n; end if;
  raise notice 'O1 ok: plani i mengjesit i shkon çdo agjenti aktiv';

  -- O2: vizita e hapur prej dy oresh merr kujtese
  delete from public.notifications;
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at)
  values (v_viz, v_klient, v_plan, '11111111-1111-4111-8111-111111111111',
          'agjent', 'ne_proces', now() - interval '2 hours');
  select public.njofto_vizitat_e_hapura(1) into n;
  if n <> 1 then raise exception 'O2 DESHTOI: u shkruan % kujtesa', n; end if;
  raise notice 'O2 ok: vizita e hapur prej dy oresh merr kujtese';

  -- O3: kujtesa nuk perseritet. Nje agjent qe merr te njejten kujtese
  -- kater here ne ore meson ta shperfille — dhe atehere ajo nuk vlen me.
  select public.njofto_vizitat_e_hapura(1) into n;
  if n <> 0 then raise exception 'O3 DESHTOI: kujtesa u perserit % here', n; end if;
  raise notice 'O3 ok: kujtesa vjen nje here per vizite, jo çdo 15 minuta';

  -- O4: mbremja — agjenti pa asnje vizite nuk merr numer; e merr admini
  delete from public.notifications;
  perform public.njofto_mbremjen();
  select count(*) into n from public.notifications
   where kind = 'pa_dale' and profile_id = '55555555-5555-4555-8555-555555555555';
  if n <> 1 then raise exception 'O4 DESHTOI: admini mori % njoftime', n; end if;
  -- Nerxhivanja ka nje vizite te mbyllur me siper, Lorenti jo. Teksti duhet
  -- te emeroje vetem te dytin: nje liste qe fut edhe ata qe kane punuar e
  -- ben lajmerimin te pabesueshem qe diten e pare.
  select body into teksti from public.notifications where kind = 'pa_dale' limit 1;
  if teksti like '%Nerxhivane%' then
    raise exception 'O4 DESHTOI: u emerua edhe agjentja qe punoi: %', teksti;
  end if;
  if teksti not like '%Lorent%' then
    raise exception 'O4 DESHTOI: nuk u emerua agjenti qe s''doli: %', teksti;
  end if;
  raise notice 'O4 ok: admini merr vetem emrat e atyre qe s''kane dale';

  -- O5: ai qe punoi merr permbledhjen e vet; ai qe s'doli nuk merr nje
  -- permbledhje qe thote zero.
  select count(*) into n from public.notifications
   where kind = 'permbledhja' and profile_id = '11111111-1111-4111-8111-111111111111';
  if n <> 1 then raise exception 'O5 DESHTOI: agjentja qe punoi mori % permbledhje', n; end if;
  select count(*) into n from public.notifications
   where kind = 'permbledhja' and profile_id = '22222222-2222-4222-8222-222222222222';
  if n <> 0 then raise exception 'O5 DESHTOI: agjenti pa pune mori permbledhje me zero'; end if;
  raise notice 'O5 ok: permbledhja shkon te ai qe punoi, jo te ai qe s''doli';
end $or$;

-- ============================== plani i mbyllur: rruga qe asnje test nuk e prekte
-- Trigger-i i planit te mbyllur ndizet vetem kur mbyllet vizita e FUNDIT e
-- nje plani. Asnje test nuk e mbaronte nje plan te tere, prandaj nje emer
-- kolone i gabuar brenda tij (rp.name, qe nuk ekziston) do te kishte dale
-- vetem ne terren — duke i bllokuar agjentit check-out-in e dites. Ky test
-- e ndez ate rruge me qellim.
do $pl$
declare
  v_terr uuid; v_plan uuid; v_k1 uuid; v_k2 uuid;
  v_v1 uuid := gen_random_uuid(); v_v2 uuid := gen_random_uuid();
  n int;
begin
  select id into v_terr from public.territories limit 1;
  insert into public.route_plans (territory_id, original_title, slug, sheet_order)
  values (v_terr, 'Plan prove i mbylljes', 'plan-prove-mbylljes-' || gen_random_uuid()::text, 99)
  returning id into v_plan;

  select id into v_k1 from public.clients limit 1;
  select id into v_k2 from public.clients offset 1 limit 1;
  insert into public.route_plan_clients (route_plan_id, client_id, display_order)
  values (v_plan, v_k1, 1), (v_plan, v_k2, 2);

  delete from public.notifications;

  -- Vizita e pare: plani ende nuk ka mbaruar
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at)
  values (v_v1, v_k1, v_plan, '11111111-1111-4111-8111-111111111111', 'agjent',
          'ne_proces', now() - interval '10 minutes');
  update public.visits set status='perfunduar', check_out_at=now() where id = v_v1;

  select count(*) into n from public.notifications where kind = 'plani_u_mbyll';
  if n <> 0 then raise exception 'P1 DESHTOI: plani u quajt i mbyllur me nje pike pa vizituar'; end if;
  raise notice 'P1 ok: plani nuk quhet i mbyllur derisa te mbarojne te gjitha pikat';

  -- Vizita e dyte: tani plani mbaroi
  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             status, check_in_at)
  values (v_v2, v_k2, v_plan, '11111111-1111-4111-8111-111111111111', 'agjent',
          'ne_proces', now() - interval '5 minutes');
  update public.visits set status='perfunduar', check_out_at=now() where id = v_v2;

  select count(*) into n from public.notifications where kind = 'plani_u_mbyll';
  if n < 1 then raise exception 'P2 DESHTOI: plani mbaroi por askush nuk u lajmerua'; end if;
  raise notice 'P2 ok: mbyllja e pikes se fundit lajmeron drejtuesit';

  -- Teksti duhet te permbaje emrin e vertete te planit, jo nje gabim kolone.
  select count(*) into n from public.notifications
   where kind = 'plani_u_mbyll' and body like '%Plan prove i mbylljes%';
  if n < 1 then raise exception 'P3 DESHTOI: teksti nuk e mban emrin e planit'; end if;
  raise notice 'P3 ok: njoftimi e emeron planin me emrin e tij te vertete';
end $pl$;

rollback;
-- ======================================== ora qe i nis punet, e provuar
-- Deget e mengjesit dhe te mbremjes varen nga ora lokale. Pa nje menyre
-- per t'ia thene funksionit se "sa eshte ora", ato do te provoheshin
-- vetem duke pritur — pra kurre ketu, dhe do te mesoheshin ne prodhim.
begin;
do $ora$
declare
  r jsonb; n int;
  sot date := (now() at time zone 'Europe/Belgrade')::date;
  ora_730 timestamptz := (sot + time '07:35') at time zone 'Europe/Belgrade';
  ora_1900 timestamptz := (sot + time '19:05') at time zone 'Europe/Belgrade';
  ora_1200 timestamptz := (sot + time '12:00') at time zone 'Europe/Belgrade';
begin
  delete from public.notifications;

  -- W1: ne mesdite nuk shkruhet asnje njoftim mengjesi a mbremjeje
  r := public.puna_e_orarit(ora_1200);
  if (r->>'mengjes')::int <> 0 or (r->>'mbremje')::int <> 0 then
    raise exception 'W1 DESHTOI: ne mesdite u shkruan %', r;
  end if;
  raise notice 'W1 ok: ne mesdite nuk niset as mengjesi as mbremja';

  -- W2: ne 07:35 niset mengjesi
  r := public.puna_e_orarit(ora_730);
  if (r->>'mengjes')::int < 1 then
    raise exception 'W2 DESHTOI: ne 07:35 nuk u nis mengjesi (%)', r;
  end if;
  raise notice 'W2 ok: ne 07:35 niset plani i mengjesit';

  -- W3: thirrja e dyte ne te njejten dite nuk e perserit
  r := public.puna_e_orarit(ora_730);
  if (r->>'mengjes')::int <> 0 then
    raise exception 'W3 DESHTOI: mengjesi u perserit (%)', r;
  end if;
  raise notice 'W3 ok: mengjesi nuk perseritet brenda dites';

  -- W4: ne 19:05 niset mbremja, pavaresisht se mengjesi ka ikur
  r := public.puna_e_orarit(ora_1900);
  if (r->>'mbremje')::int < 1 then
    raise exception 'W4 DESHTOI: ne 19:05 nuk u nis mbremja (%)', r;
  end if;
  raise notice 'W4 ok: ne 19:05 niset permbledhja e mbremjes';

  -- W5: as mbremja nuk perseritet
  r := public.puna_e_orarit(ora_1900);
  if (r->>'mbremje')::int <> 0 then
    raise exception 'W5 DESHTOI: mbremja u perserit (%)', r;
  end if;
  raise notice 'W5 ok: mbremja nuk perseritet brenda dites';

  -- W6: ora lokale raportohet sakte, jo UTC
  r := public.puna_e_orarit(ora_730);
  if r->>'ora_lokale' <> '7:35' then
    raise exception 'W6 DESHTOI: ora u raportua "%", prisja 7:35', r->>'ora_lokale';
  end if;
  raise notice 'W6 ok: ora raportohet lokale, jo UTC';
end $ora$;
rollback;
