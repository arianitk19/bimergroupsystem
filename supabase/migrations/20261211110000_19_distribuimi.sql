-- =====================================================================
-- BIMER GROUP SYSTEM — 19: Distribuimi
-- =====================================================================
-- Distributori merr porosite, i dorezon dhe shenon ato qe nuk u dorezuan.
-- Kalimet e statusit nuk i lihen frontend-it: nje update i lire do te lejonte
-- nje porosi te shkonte nga 'ne_pritje' drejt e ne 'e_dorezuar' pa u marre
-- kurre, ose te dorezohej nga dikush qe nuk e mori.

-- ---------------------------------------------------------------------
-- Lista e punes se distributorit.
-- ---------------------------------------------------------------------
create or replace function public.distributor_orders(
  p_status public.order_status default null,
  p_date   date default null
)
returns table (
  order_id           uuid,
  client_id          uuid,
  client_name        text,
  address_text       text,
  latitude           double precision,
  longitude          double precision,
  territory_name     text,
  region_name        text,
  plan_title         text,
  note               text,
  urgency            public.order_urgency,
  status             public.order_status,
  order_date         date,
  picked_up_at       timestamptz,
  delivered_at       timestamptz,
  undelivered_reason text,
  imja               boolean
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    o.id, c.id, c.name, cl.address_text, cl.latitude, cl.longitude,
    t.name, r.name, rp.original_title,
    o.note, o.urgency, o.status, o.order_date,
    o.picked_up_at, o.delivered_at, o.undelivered_reason,
    coalesce(o.distributor_id = auth.uid(), false)
  from public.orders o
  join public.clients c              on c.id = o.client_id
  left join public.client_locations cl on cl.client_id = c.id
  left join public.route_plans rp    on rp.id = o.route_plan_id
  left join public.territories t     on t.id = coalesce(o.territory_id, rp.territory_id)
  left join public.regions r         on r.id = t.region_id
  where c.deleted_at is null
    and (p_status is null or o.status = p_status)
    and (p_date   is null or o.order_date = p_date)
  order by
    (o.urgency = 'urgjente') desc,     -- urgjentet gjithmone siper
    o.order_date,
    t.name nulls last,
    c.name;
$$;

comment on function public.distributor_orders(public.order_status, date) is
  'Porosite qe sheh perdoruesi, te renditura me urgjentet siper. RLS vendos fushen.';

-- ---------------------------------------------------------------------
-- Ndryshimi i statusit, me kalimet e lejuara te kontrolluara.
-- ---------------------------------------------------------------------
create or replace function public.set_order_status(
  p_order_id uuid,
  p_status   public.order_status,
  p_reason   text default null
)
returns public.order_status
language plpgsql security invoker
set search_path = public, app
as $$
declare
  o      public.orders%rowtype;
  v_une  uuid := auth.uid();
  v_adm  boolean := app.is_super_admin();
begin
  select * into o from public.orders where id = p_order_id;
  if not found then
    raise exception 'Porosia nuk u gjet.' using errcode = 'P0002';
  end if;

  if p_status = o.status then
    return o.status;                     -- asgje per te bere
  end if;

  -- Kush e mori porosine, ai e mbyll. Administratori mund gjithmone.
  if o.status <> 'ne_pritje' and o.distributor_id is distinct from v_une and not v_adm then
    raise exception 'Këtë porosi e ka marrë një distributor tjetër.' using errcode = '42501';
  end if;

  if p_status = 'ne_distribuim' then
    if o.status not in ('ne_pritje', 'e_dorezuar', 'e_paderguar') then
      raise exception 'Porosia është tashmë në distribuim.' using errcode = '22023';
    end if;
    update public.orders set
      status             = 'ne_distribuim',
      distributor_id     = coalesce(o.distributor_id, v_une),
      picked_up_at       = coalesce(o.picked_up_at, now()),
      delivered_at       = null,
      undelivered_reason = null
    where id = p_order_id;

  elsif p_status = 'e_dorezuar' then
    if o.status <> 'ne_distribuim' then
      raise exception 'Porosia duhet marrë në distribuim para se të dorëzohet.'
        using errcode = '22023';
    end if;
    update public.orders set
      status = 'e_dorezuar', delivered_at = now(), undelivered_reason = null
    where id = p_order_id;

  elsif p_status = 'e_paderguar' then
    if o.status <> 'ne_distribuim' then
      raise exception 'Porosia duhet marrë në distribuim para se të shënohet e padërguar.'
        using errcode = '22023';
    end if;
    if nullif(btrim(coalesce(p_reason, '')), '') is null then
      raise exception 'Shkruaj arsyen pse nuk u dorëzua.' using errcode = '22023';
    end if;
    update public.orders set
      status = 'e_paderguar', delivered_at = null, undelivered_reason = btrim(p_reason)
    where id = p_order_id;

  elsif p_status = 'ne_pritje' then
    if not v_adm then
      raise exception 'Vetëm administratori e kthen porosinë në pritje.' using errcode = '42501';
    end if;
    update public.orders set
      status = 'ne_pritje', distributor_id = null, picked_up_at = null,
      delivered_at = null, undelivered_reason = null
    where id = p_order_id;
  end if;

  return p_status;
end;
$$;

comment on function public.set_order_status(uuid, public.order_status, text) is
  'Kalimet e lejuara: pritje -> distribuim -> dorezuar/padergaur. Kthimi ne '
  'distribuim lejohet per korrigjim; kthimi ne pritje vetem nga administratori.';

revoke all on function public.distributor_orders(public.order_status, date) from public, anon;
revoke all on function public.set_order_status(uuid, public.order_status, text) from public, anon;
grant execute on function public.distributor_orders(public.order_status, date) to authenticated, service_role;
grant execute on function public.set_order_status(uuid, public.order_status, text) to authenticated, service_role;

-- Indeks per listen e distributorit: statusi plus data.
create index if not exists orders_status_order_date_idx
  on public.orders (status, order_date);
