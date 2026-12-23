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
-- Dikur menaxherja shihte vetem 6 planet e rajonit te vet. Tani i sheh te
-- 57-at, si super admini: u kerkua qe te dyja menaxheret te mbulojne kater
-- terrenet. Numri duhet te perputhet me ate te S13 — nese ndahen, do te
-- thote qe nje nga te dy rolet ka humbur ose fituar qasje pa u vene re.
select case when count(*)=57 then 'S12 ok: menaxherja sheh te 57 planet, si super admini'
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

-- K1-K5: komentet me gjurme. Pika qe provohet me me kujdes eshte K4:
-- gjurma duhet te mbahet edhe kur dikush shkruan drejt ne tabele, jo
-- vetem kur perdoret funksioni. Nje histori qe varet nga mbajtja mend e
-- programuesit nuk eshte histori.
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

do $kom$
declare
  k_imi   uuid := gen_random_uuid();
  k_vjeter uuid := gen_random_uuid();
  v_klient uuid;
  n       int;
  teksti  text;
  ora     timestamptz;
begin
  select client_id into v_klient from public.route_plan_clients
   where removed_at is null limit 1;

  insert into public.visit_comments (id, client_id, profile_id, author_role, body)
  values (k_imi, v_klient, auth.uid(), 'agjent', 'teksti i pare'),
         (k_vjeter, v_klient, auth.uid(), 'agjent', 'i djeshem');
  update public.visit_comments set created_at = now() - interval '2 days'
   where id = k_vjeter;

  -- K1: ndryshimi i vet, brenda dites
  perform public.ndrysho_komentin(k_imi, 'teksti i dyte');
  select body, edited_at into teksti, ora from public.visit_comments where id = k_imi;
  if teksti <> 'teksti i dyte' or ora is null then
    raise exception 'K1 DESHTOI: teksti=%, edited_at=%', teksti, ora;
  end if;
  raise notice 'K1 ok: agjenti e ndryshoi komentin e vet te sotem';

  -- K2: teksti i vjeter u ruajt. Lexohet si super admin, sepse RLS-ja e
  -- historise nuk ia jep agjentit — dhe kjo eshte e drejte: agjenti nuk
  -- duhet te kontrolloje se çfare ruhet mbi ndryshimet e veta.
  --
  -- "is distinct from" ne vend te "<>" nuk eshte hollesi stili. Me "<>",
  -- nje select qe kthen NULL — pikerisht ajo qe ndodh kur RLS e bllokon —
  -- e ben krahasimin NULL, dega e deshtimit nuk hyn, dhe testi shkruan
  -- "ok" pa pare asgje. Kjo ndodhi vertet ketu heren e pare.
  perform set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
  select body into teksti from public.visit_comment_history where comment_id = k_imi;
  if teksti is distinct from 'teksti i pare' then
    raise exception 'K2 DESHTOI: historia mban "%" (NULL = nuk u lexua dot)', teksti;
  end if;
  raise notice 'K2 ok: teksti i pare u ruajt dhe lexohet nga drejtuesi';

  -- K6: agjenti NUK e lexon dot historine e vet
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select count(*) into n from public.visit_comment_history where comment_id = k_imi;
  if n <> 0 then
    raise exception 'K6 DESHTOI: agjenti pa % rreshta historie', n;
  end if;
  raise notice 'K6 ok: agjenti nuk e lexon historine e ndryshimeve te veta';

  -- K3: komenti i nje dite te kaluar nuk ndryshohet
  begin
    perform public.ndrysho_komentin(k_vjeter, 'provoj ta ndryshoj');
    raise exception 'K3 DESHTOI: u ndryshua nje koment i dites se kaluar';
  exception when insufficient_privilege then
    raise notice 'K3 ok: komenti i dites se kaluar nuk u ndryshua';
  end;

  -- K4: shkrimi i drejtperdrejte ne tabele e le gjithsesi gjurmen
  update public.visit_comments set body = 'teksti i trete' where id = k_imi;
  perform set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
  select count(*) into n from public.visit_comment_history where comment_id = k_imi;
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  if n <> 2 then
    raise exception 'K4 DESHTOI: historia ka % rreshta, prisja 2 — gjurma u anashkalua', n;
  end if;
  raise notice 'K4 ok: gjurma mbahet edhe kur shkruhet drejt ne tabele';

  -- K5: teksti bosh nuk pranohet
  begin
    perform public.ndrysho_komentin(k_imi, '   ');
    raise exception 'K5 DESHTOI: u pranua koment bosh';
  exception when others then
    if sqlstate = 'P0001' and sqlerrm like 'K5 DESHTOI%' then raise; end if;
    raise notice 'K5 ok: komenti bosh u refuzua';
  end;
end $kom$;

-- S20-S22: menaxherja organizon planet, por lista e klienteve mbetet e
-- administratores. Pa kete kufi, "qasje ne kater terrene" do te thoshte qe
-- dy veta mund te prekin 2,572 klientet pa qe kjo te jete kerkuar kurre.
set local request.jwt.claim.sub = '44444444-4444-4444-8444-444444444444';

do $mkl$
declare v_klient uuid;
begin
  select id into v_klient from public.clients limit 1;

  begin
    insert into public.clients (name, type_code) values ('Pike e menaxheres', 'M');
    raise exception 'S20 DESHTOI: menaxherja shtoi nje klient';
  exception when insufficient_privilege then
    raise notice 'S20 ok: menaxherja nuk shton dot kliente';
  end;

  update public.clients set name = name || ' x' where id = v_klient;
  if found then
    raise exception 'S21 DESHTOI: menaxherja ndryshoi nje klient';
  end if;
  raise notice 'S21 ok: menaxherja nuk ndryshon dot kliente';
end $mkl$;

-- Agjenti nuk u prek: ai i gjen pikat e reja ne terren, pra duhet t'i shtoje.
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $akl$
begin
  insert into public.clients (name, type_code, created_by)
  values ('Pike e agjentit', 'M', auth.uid());
  raise notice 'S22 ok: agjenti ende shton pika te reja ne terren';
exception when insufficient_privilege then
  raise exception 'S22 DESHTOI: agjentit iu hoq e drejta e shtimit';
end $akl$;

rollback;
-- Rajoni dhe çfare sheh secili.
-- Paneli i administratores shfaq "pa rajon — nuk sheh asgje" dhe duhet ta
-- shfaqe VETEM aty ku eshte e vertete. Dikur ai shfaqej edhe per
-- menaxheret, sepse ishte shkruar para se ato te merrnin pamje te plote,
-- dhe mbeti pas: i thoshte administratores se menaxherja nuk sheh asgje,
-- ndersa ajo i shihte te gjitha. Keto dy prova e mbajne te vertete.
begin;

do $rj$
declare n int;
begin
  -- U1: agjenti pa rajon nuk sheh asgje
  update public.profiles set region_id = null
   where id = '11111111-1111-4111-8111-111111111111';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  select count(*) into n from public.route_plans;
  if n <> 0 then
    raise exception 'U1 DESHTOI: agjenti pa rajon pa % plane, pritej 0', n;
  end if;
  raise notice 'U1 ok: agjenti pa rajon nuk sheh asnje plan';
  reset role;

  -- U2: menaxherja pa rajon i sheh te gjitha
  update public.profiles set region_id = null
   where id = '44444444-4444-4444-8444-444444444444';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
  select count(*) into n from public.route_plans;
  if n < 1 then
    raise exception 'U2 DESHTOI: menaxherja pa rajon nuk pa asnje plan — '
      'nese kjo ndryshon me qellim, paralajmerimi te admin.js duhet rikthyer';
  end if;
  raise notice 'U2 ok: menaxherja pa rajon i sheh te gjitha (% plane)', n;
  reset role;
end $rj$;

rollback;
