-- =====================================================================
-- BIMER GROUP SYSTEM — 17: Dy korrigjime
-- =====================================================================

-- 1) Gabim drejtshkrimor ne enum: 'e_padergaur' -> 'e_paderguar'.
--    Behet tani sepse tabela orders eshte ende bosh; me vone do te dukej
--    ne çdo raport dhe ne çdo ekran te distributorit.
do $$
begin
  if exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
             where t.typname = 'order_status' and e.enumlabel = 'e_padergaur') then
    alter type public.order_status rename value 'e_padergaur' to 'e_paderguar';
  end if;
end $$;

-- 2) Historiku i kater vizitave nuk dallonte dot sukses nga deshtim.
--    Versioni i vjeter i merrte vetem vizitat 'perfunduar', keshtu qe çdo
--    shenje dilte e njejte dhe shenja ✕ e kerkuar ne specifikim nuk shfaqej
--    kurre. Tani kthehen edhe vizitat e anuluara, plus nje fushe qe tregon
--    nese vizita la porosi — ajo eshte e dhena qe i duhet vertet agjentit.
create or replace function public.get_route_plan_day(
  p_route_plan_id uuid,
  p_date          date default (now() at time zone 'Europe/Belgrade')::date
)
returns table (
  route_plan_client_id uuid,
  client_id            uuid,
  original_nr          integer,
  display_order        numeric,
  name                 text,
  type_code            text,
  type_label           text,
  cooperation_status   public.cooperation_status,
  address_text         text,
  latitude             double precision,
  longitude            double precision,
  location_status      public.location_status,
  last_four            jsonb,
  open_visit_id        uuid,
  done_today           boolean
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    rpc.id,
    c.id,
    rpc.original_nr,
    rpc.display_order,
    c.name,
    c.type_code,
    ct.label,
    c.cooperation_status,
    cl.address_text,
    cl.latitude,
    cl.longitude,
    coalesce(cl.location_status, 'paverifikuar'::public.location_status),
    coalesce(lv.last_four, '[]'::jsonb),
    ov.id,
    (dt.id is not null)
  from public.route_plan_clients rpc
  join public.clients c        on c.id = rpc.client_id
  left join public.client_types ct     on ct.code = c.type_code
  left join public.client_locations cl on cl.client_id = c.id
  left join lateral (
    select jsonb_agg(to_jsonb(x)) as last_four
    from (
      select v.id, v.visit_date, v.check_in_at, v.check_out_at,
             v.duration_seconds, v.profile_id, v.actor_role, v.status,
             exists (select 1 from public.orders o where o.visit_id = v.id) as has_order
      from public.visits v
      where v.client_id = c.id and v.status in ('perfunduar', 'anuluar')
      order by v.check_in_at desc
      limit 4
    ) x
  ) lv on true
  left join lateral (
    select v.id from public.visits v
    where v.client_id = c.id and v.profile_id = auth.uid() and v.status = 'ne_proces'
    limit 1
  ) ov on true
  left join lateral (
    select v.id from public.visits v
    where v.client_id = c.id and v.profile_id = auth.uid()
      and v.visit_date = p_date and v.status = 'perfunduar'
    limit 1
  ) dt on true
  where rpc.route_plan_id = p_route_plan_id
    and rpc.removed_at is null
    and c.deleted_at is null
  order by rpc.display_order;
$$;

comment on function public.get_route_plan_day(uuid, date) is
  'Lista ditore ne renditjen e punes. last_four jane kater vizitat e fundit '
  'kronologjike (perfunduar ose anuluar), secila me status dhe has_order.';
