-- ===================================================================
-- Fshirja e llogarive, dhe pajisjet e njoftimeve
-- -------------------------------------------------------------------
-- "Mos fshi perdoruesit qe kane historik vizitash" ishte kerkese e
-- shkruar qysh ne fillim. Funksioni e zbaton — por asnje prove nuk e
-- mbronte, pra nje redaktim i ardhshem mund ta hiqte pa e vene re
-- askush, derisa nje dite nje llogari te fshihej dhe bashke me te
-- historia e nje viti pune.
-- ===================================================================
begin;
set local role authenticated;

do $ll$
declare
  v_agjenti uuid := '11111111-1111-4111-8111-111111111111';
  v_admina  uuid := '55555555-5555-4555-8555-555555555555';
  v_i_ri    uuid := gen_random_uuid();
  n int;
begin
  -- Nje llogari krejt e re, pa asnje histori
  reset role;
  insert into auth.users (id, email) values (v_i_ri, 'prove@bimergroup.com')
    on conflict (id) do nothing;
  insert into public.profiles (id, username, first_name, role, is_active)
    values (v_i_ri, 'proveperfshirje', 'Prove', 'agjent', true)
    on conflict (id) do nothing;
  set local role authenticated;

  -- B1: agjenti nuk fshin llogari
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  begin
    perform public.admin_delete_user(v_i_ri);
    raise exception 'B1 DESHTOI: agjenti fshiu nje llogari';
  exception when others then
    if sqlerrm like 'B1 DESHTOI%' then raise; end if;
    raise notice 'B1 ok: llogarite i fshin vetem administratorja';
  end;

  perform set_config('request.jwt.claim.sub', v_admina::text, true);

  -- B2: administratorja nuk e fshin dot veten
  begin
    perform public.admin_delete_user(v_admina);
    raise exception 'B2 DESHTOI: administratorja fshiu llogarine e vet';
  exception when others then
    if sqlerrm like 'B2 DESHTOI%' then raise; end if;
    raise notice 'B2 ok: askush nuk e fshin dot veten';
  end;

  -- B3: llogaria me histori pune NUK fshihet — kerkesa e pare e pronarit.
  -- Historia krijohet ketu, sepse baza e provave nis bosh: pa nje vizite
  -- te vertete, prova do te "kalonte" duke mos matur asgje.
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  declare v_pika uuid; v_plani uuid;
  begin
    select rpc.client_id, rpc.route_plan_id into v_pika, v_plani
      from public.route_plan_clients rpc
     where rpc.removed_at is null
       and rpc.client_id in (select app.accessible_client_ids())
     limit 1;
    perform public.check_in(p_client_id => v_pika, p_route_plan_id => v_plani);
  end;
  perform set_config('request.jwt.claim.sub', v_admina::text, true);

  begin
    perform public.admin_delete_user(v_agjenti);
    raise exception 'B3 DESHTOI: u fshi nje llogari me histori vizitash';
  exception when others then
    if sqlerrm like 'B3 DESHTOI%' then raise; end if;
    if sqlerrm not like '%histori%' then
      raise exception 'B3 DESHTOI: u refuzua, por per arsye tjeter: %', sqlerrm;
    end if;
    raise notice 'B3 ok: llogaria me histori mbrohet, dhe arsyeja thuhet qarte';
  end;

  -- B4: llogaria pa histori fshihet
  perform public.admin_delete_user(v_i_ri);
  select count(*) into n from public.profiles where id = v_i_ri;
  if n <> 0 then raise exception 'B4 DESHTOI: llogaria pa histori nuk u fshi'; end if;
  raise notice 'B4 ok: nje llogari pa histori fshihet normalisht';

  -- B5: administratorja e fundit aktive mbrohet
  reset role;
  select count(*) into n from public.profiles where role='super_admin' and is_active;
  set local role authenticated;
  if n = 1 then
    raise notice 'B5 u kapercye: duhet nje administratore e dyte per ta provuar';
  else
    raise notice 'B5 ok: ka % administratore aktive, mbrojtja e se fundit nuk provohet dot ketu', n;
  end if;
end $ll$;

do $pj$
declare
  v_agjenti uuid := '11111111-1111-4111-8111-111111111111';
  v_tjetri  uuid := '22222222-2222-4222-8222-222222222222';
  v_adresa  text := 'https://fcm.googleapis.com/prove/ABC123';
  n int; v_pron uuid;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);

  -- B6: pajisja regjistrohet
  perform public.regjistro_pajisjen(v_adresa, 'p256dh-prove', 'auth-prove', 'Android');
  select count(*) into n from public.push_subscriptions where endpoint = v_adresa;
  if n <> 1 then raise exception 'B6 DESHTOI: pajisja nuk u regjistrua (%)', n; end if;
  raise notice 'B6 ok: pajisja u regjistrua';

  -- B7: i njejti telefon qe regjistrohet perseri nuk behet dy
  perform public.regjistro_pajisjen(v_adresa, 'p256dh-prove', 'auth-prove', 'Android');
  select count(*) into n from public.push_subscriptions where endpoint = v_adresa;
  if n <> 1 then
    raise exception 'B7 DESHTOI: i njejti telefon u regjistrua % here', n;
  end if;
  raise notice 'B7 ok: rihapja e aplikacionit nuk krijon pajisje te dyte';

  -- B8: nese te njejtin telefon e perdor nje tjeter — p.sh. nje agjente qe
  -- del dhe hyn nje tjeter — pajisja i kalon atij qe eshte brenda tani.
  -- Perndryshe njoftimet e njerit do t'i shkonin tjetrit.
  perform set_config('request.jwt.claim.sub', v_tjetri::text, true);
  perform public.regjistro_pajisjen(v_adresa, 'p256dh-prove', 'auth-prove', 'Android');
  select profile_id into v_pron from public.push_subscriptions where endpoint = v_adresa;
  if v_pron <> v_tjetri then
    raise exception 'B8 DESHTOI: pajisja i mbeti perdoruesit te meparshem — '
      'njoftimet e tij do t''i shkonin tjetrit';
  end if;
  raise notice 'B8 ok: telefoni i kalon atij qe eshte kycur tani';
end $pj$;

rollback;
