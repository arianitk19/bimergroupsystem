-- =====================================================================
-- 32. Pika e shtuar nga agjenti duhet te shenohet edhe ne plan.
--
-- add_plan_client e vendoste added_by_agent = true te `clients`, por te
-- `route_plan_clients` e linte ne default-in false. Te dyja tabelat e
-- mbajne te njejtin fakt, dhe nuk pajtoheshin: ne gjithe bazen nuk kishte
-- asnje rresht plani te shenuar si i shtuar nga agjenti.
--
-- Nuk ishte humbje e plote — `added_by` e mban kush e shtoi dhe
-- `original_nr` mbetet bosh sepse pika nuk vjen nga Excel-i. Por çdo
-- raport apo filter mbi kete shenje do te dilte bosh, pa gabim dhe pa
-- paralajmerim. Pikerisht kjo klase nxjerr raporte te rreme ne heshtje.
-- =====================================================================

create or replace function public.add_plan_client(
  p_route_plan_id uuid,
  p_name          text,
  p_type_code     text default null,
  p_address       text default null,
  p_lat           double precision default null,
  p_lng           double precision default null
)
returns uuid
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_client uuid;
  v_order  numeric(12,4);
  v_name   text := nullif(btrim(p_name), '');
begin
  if v_name is null then
    raise exception 'Emri i pikës nuk mund të jetë bosh.' using errcode = '22023';
  end if;

  insert into public.clients (name, type_code, added_by_agent)
  values (v_name, nullif(btrim(p_type_code), ''), true)
  returning id into v_client;

  select coalesce(max(display_order), 0) + 1
    into v_order
    from public.route_plan_clients
   where route_plan_id = p_route_plan_id;

  -- added_by_agent shenohet edhe ketu: ishte pikerisht fusha qe mungonte.
  insert into public.route_plan_clients
    (route_plan_id, client_id, display_order, added_by_agent)
  values (p_route_plan_id, v_client, v_order, true);

  if nullif(btrim(p_address), '') is not null
     or (p_lat is not null and p_lng is not null) then
    insert into public.client_locations (client_id, address_text, latitude, longitude)
    values (v_client, nullif(btrim(p_address), ''), p_lat, p_lng);
  end if;

  return v_client;
end;
$$;

comment on function public.add_plan_client(uuid, text, text, text, double precision, double precision) is
  'Shton pike te re ne fund te planit, e shenuar si e shtuar nga agjenti.';

-- Rreshtat ekzistues vihen ne hap me klientin qe ata tregojne.
update public.route_plan_clients rpc
   set added_by_agent = true
  from public.clients c
 where c.id = rpc.client_id
   and c.added_by_agent
   and rpc.added_by_agent is distinct from true;
