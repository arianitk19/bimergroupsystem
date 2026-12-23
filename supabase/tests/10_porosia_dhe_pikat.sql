-- ===================================================================
-- Skenaret e paprovuara: porosia nga fundi ne fund, dhe pikat
-- -------------------------------------------------------------------
-- Keto pese funksione nuk i prekte asnje prove, dhe mes tyre rri e
-- gjithe puna e perditshme e distributorit. Paneli i tij nuk u provua
-- dot ne Supabase reale, sepse atje nuk ka asnje porosi — pra keto
-- prova jane e vetmja gje qe e mbron.
-- ===================================================================
begin;
set local role authenticated;

do $sk$
declare
  v_agjenti  uuid := '11111111-1111-4111-8111-111111111111';
  v_distri   uuid := '33333333-3333-4333-8333-333333333333';
  v_admina   uuid := '55555555-5555-4555-8555-555555555555';
  v_plani uuid; v_pika uuid; v_viz uuid; v_porosi uuid; v_e_re uuid;
  n int; r record; v_rend uuid[];
begin
  -- ---------------------------------------------------------- pergatitja
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  select rpc.route_plan_id, rpc.client_id into v_plani, v_pika
    from public.route_plan_clients rpc
   where rpc.removed_at is null
     and rpc.client_id in (select app.accessible_client_ids())
   limit 1;

  /* Me emra, jo me pozicion: check_in i ka shtate parametra dhe i pari
     eshte klienti, jo vizita. Nje thirrje me pozicion ketu do te dukej e
     sakte dhe do te shkruante id-ne e vizites ne vendin e klientit. */
  v_viz := gen_random_uuid();
  perform public.check_in(p_client_id => v_pika, p_route_plan_id => v_plani,
                          p_visit_id => v_viz);
  perform public.check_out(p_visit_id => v_viz, p_comment => 'Provë skenari',
                           p_has_order => true, p_order_note => '5 arka Serenata');
  select id into v_porosi from public.orders where visit_id = v_viz;
  if v_porosi is null then raise exception 'PERGATITJA DESHTOI: porosia nuk u krijua'; end if;

  -- ======================================================== porosia
  -- A1: distributori e sheh porosine e re ne listen e tij
  perform set_config('request.jwt.claim.sub', v_distri::text, true);
  select count(*) into n from public.distributor_orders('ne_pritje');
  if n < 1 then raise exception 'A1 DESHTOI: distributori nuk e sheh porosine e re'; end if;
  raise notice 'A1 ok: porosia e re duket te distributori (% ne pritje)', n;

  -- A2: agjenti nuk e ndryshon dot gjendjen e porosise
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  begin
    perform public.set_order_status(v_porosi, 'ne_distribuim');
    raise exception 'A2 DESHTOI: agjenti ndryshoi gjendjen e porosise';
  exception when others then
    if sqlerrm like 'A2 DESHTOI%' then raise; end if;
    raise notice 'A2 ok: agjenti nuk e prek gjendjen e porosise';
  end;

  -- A3: distributori e merr porosine
  perform set_config('request.jwt.claim.sub', v_distri::text, true);
  perform public.set_order_status(v_porosi, 'ne_distribuim');
  select * into r from public.orders where id = v_porosi;
  if r.status::text <> 'ne_distribuim' then
    raise exception 'A3 DESHTOI: gjendja mbeti %', r.status;
  end if;
  if r.picked_up_at is null then
    raise exception 'A3 DESHTOI: ora e marrjes nuk u shenua';
  end if;
  raise notice 'A3 ok: porosia u mor, dhe ora e marrjes u shenua';

  -- A4: "nuk u dorezua" kerkon arsye — perndryshe askush nuk e di pse
  begin
    perform public.set_order_status(v_porosi, 'e_paderguar');
    raise exception 'A4 DESHTOI: u shenua e padorezuar pa asnje arsye';
  exception when others then
    if sqlerrm like 'A4 DESHTOI%' then raise; end if;
    raise notice 'A4 ok: "nuk u dorëzua" kërkon arsye';
  end;

  -- A5: dorezimi shenon oren
  perform public.set_order_status(v_porosi, 'e_dorezuar');
  select * into r from public.orders where id = v_porosi;
  if r.delivered_at is null then
    raise exception 'A5 DESHTOI: ora e dorezimit nuk u shenua';
  end if;
  raise notice 'A5 ok: dorezimi u shenua me ore';

  -- A6: pas dorezimit nuk duket me ne "ne pritje"
  select count(*) into n from public.distributor_orders('ne_pritje');
  if n <> 0 then
    raise exception 'A6 DESHTOI: nje porosi e dorezuar rri ende ne pritje (%)', n;
  end if;
  raise notice 'A6 ok: e dorezuara del nga lista e pritjes';

  -- ========================================================= pikat
  -- A7: agjenti shton nje pike te re ne planin e vet
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  v_e_re := public.add_plan_client(v_plani, 'DYQAN I RI PROVË', 'B', 'Rr. e Provës 1');
  if v_e_re is null then raise exception 'A7 DESHTOI: pika e re nuk u krijua'; end if;
  select count(*) into n from public.route_plan_clients
   where route_plan_id = v_plani and client_id = v_e_re and removed_at is null;
  if n <> 1 then raise exception 'A7 DESHTOI: pika e re nuk hyri ne plan'; end if;
  raise notice 'A7 ok: agjenti shtoi nje pike dhe ajo hyri ne plan';

  -- A8: pika e re shenohet si e shtuar nga agjenti, jo si e ardhur nga Excel-i
  select count(*) into n from public.clients
   where id = v_e_re and added_by_agent;
  if n <> 1 then
    raise exception 'A8 DESHTOI: pika e re nuk u dallua nga ato te Excel-it';
  end if;
  raise notice 'A8 ok: pikat e shtuara ne terren dallohen nga ato te Excel-it';

  -- A9: distributori nuk shton dot pika
  perform set_config('request.jwt.claim.sub', v_distri::text, true);
  begin
    perform public.add_plan_client(v_plani, 'NUK DUHET', 'B', null);
    raise exception 'A9 DESHTOI: distributori shtoi nje pike';
  exception when others then
    if sqlerrm like 'A9 DESHTOI%' then raise; end if;
    raise notice 'A9 ok: pikat i shton vetem agjenti';
  end;

  -- A10: lista duhet te permbaje pikat e KETIJ plani, jo te tjera
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  /* Funksioni pret id-te e rreshtave te planit, jo te klienteve, dhe i
     kerkon TE GJITHA — edhe ato te hequra. Te dyja keto mbrojtje jane me
     vend: nje liste e cunguar do te linte pika pa rend, dhe nje id nga nje
     plan tjeter do te zhvendoste punen e dikujt tjeter. */
  select array_agg(id order by display_order) into v_rend
    from public.route_plan_clients where route_plan_id = v_plani;
  begin
    perform public.reorder_plan_clients(v_plani, v_rend[1:1]);
    raise exception 'A10 DESHTOI: u pranua nje liste e cunguar';
  exception when others then
    if sqlerrm like 'A10 DESHTOI%' then raise; end if;
    raise notice 'A10 ok: rirenditja i kerkon te gjitha pikat e planit';
  end;

  -- A11: shkembimi i dy te pareve ndryshon vertet rendin
  if array_length(v_rend, 1) >= 2 then
    perform public.reorder_plan_clients(v_plani,
      array[v_rend[2], v_rend[1]] || v_rend[3:]);
    select id into v_e_re from public.route_plan_clients
     where route_plan_id = v_plani order by display_order limit 1;
    if v_e_re <> v_rend[2] then
      raise exception 'A11 DESHTOI: rendi nuk ndryshoi';
    end if;
    raise notice 'A11 ok: agjenti e rendit planin e vet';
  end if;

  -- A12: kerkimi gjen piken e re, dhe vetem brenda asaj qe sheh
  select count(*) into n from public.search_points('DYQAN I RI');
  if n < 1 then raise exception 'A12 DESHTOI: kerkimi nuk e gjeti piken e re'; end if;
  raise notice 'A12 ok: kerkimi e gjen piken e sapokrijuar';

  -- A13: distributori nuk kerkon dot neper pikat e terrenit
  perform set_config('request.jwt.claim.sub', v_distri::text, true);
  select count(*) into n from public.search_points('DYQAN I RI');
  if n <> 0 then
    raise exception 'A13 DESHTOI: distributori pa % pika ne kerkim', n;
  end if;
  raise notice 'A13 ok: kerkimi ndjek te njejtat leje si lista';
end $sk$;

rollback;
