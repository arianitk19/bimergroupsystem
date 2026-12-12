-- =====================================================================
-- BIMER GROUP SYSTEM — 16: Shtimi i pikave dhe rirenditja e planit
-- =====================================================================
-- Te dyja behen me funksione sepse ndryshojne disa tabela njeheresh dhe
-- duhet te ndodhin ose plotesisht, ose aspak. Jane SECURITY INVOKER:
-- RLS vlen njesoj sikur agjenti te shkruante vete INSERT-in.

-- ---------------------------------------------------------------------
-- Shton nje pike te re ne plan.
-- Rendi i veprimeve ka rendesi: klienti i ri nuk eshte "i arritshem" derisa
-- te lidhet me nje plan, prandaj lokacioni shkruhet i fundit.
-- ---------------------------------------------------------------------
create or replace function public.add_plan_client(
  p_route_plan_id uuid,
  p_name          text,
  p_type_code     text default null,
  p_address       text default null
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

  insert into public.route_plan_clients (route_plan_id, client_id, display_order)
  values (p_route_plan_id, v_client, v_order);

  if nullif(btrim(p_address), '') is not null then
    insert into public.client_locations (client_id, address_text)
    values (v_client, btrim(p_address));
  end if;

  return v_client;
end;
$$;

-- ---------------------------------------------------------------------
-- Rirendit planin. Agjenti dergon listen e plote te renditur; display_order
-- behet pozicioni ne liste. Numrat origjinale te Excel-it nuk preken kurre.
-- ---------------------------------------------------------------------
create or replace function public.reorder_plan_clients(
  p_route_plan_id uuid,
  p_ids           uuid[]
)
returns integer
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_n integer;
  v_gjithsej integer;
begin
  select count(*) into v_gjithsej
    from public.route_plan_clients where route_plan_id = p_route_plan_id;

  -- Mbrojtje: asnje id nga nje plan tjeter nuk kalon.
  if exists (
    select 1 from unnest(p_ids) as t(id)
    left join public.route_plan_clients r
      on r.id = t.id and r.route_plan_id = p_route_plan_id
    where r.id is null
  ) then
    raise exception 'Lista përmban pika që nuk i përkasin këtij plani.' using errcode = '22023';
  end if;

  if array_length(p_ids, 1) is distinct from v_gjithsej then
    raise exception 'Lista e rirenditjes duhet të përmbajë të gjitha pikat e planit.'
      using errcode = '22023';
  end if;

  update public.route_plan_clients r
     set display_order = t.pos
    from (select id, ordinality::numeric as pos
            from unnest(p_ids) with ordinality as u(id, ordinality)) t
   where r.id = t.id and r.route_plan_id = p_route_plan_id;

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.add_plan_client(uuid, text, text, text) from public, anon;
revoke all on function public.reorder_plan_clients(uuid, uuid[]) from public, anon;
grant execute on function public.add_plan_client(uuid, text, text, text) to authenticated, service_role;
grant execute on function public.reorder_plan_clients(uuid, uuid[]) to authenticated, service_role;
