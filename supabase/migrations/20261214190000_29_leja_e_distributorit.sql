/* ===================================================================
   Ngushtimi i lejes se distributorit
   ------------------------------------------------------------------
   Gjate provave te 12.12.2026 doli se distributori lexon permbledhjen
   e te 26 terreneve permes day_overview(), edhe pse paneli i tij nuk e
   therret kurre. Nuk ishte rrezik — te dhena te grumbulluara, vetem per
   lexim — por eshte leje me e gjere se nevoja, dhe nje leje e tille rri
   aty derisa dikush e perdor.

   Distributori merr tani zero rreshta. Agjenti, menaxheri dhe admini
   mbeten si ishin: RLS-ja vazhdon te vendose se çfare sheh secili.
   =================================================================== */
create or replace function public.day_overview(
  p_date date default (now() at time zone 'Europe/Belgrade')::date
)
returns table (
  territory_id   uuid,
  territory_name text,
  region_name    text,
  plane          integer,
  pika           integer,
  vizituar_sot   integer,
  hapur_tani     integer,
  porosi_sot     integer
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    t.id,
    t.name,
    r.name,
    count(distinct rp.id)::integer,
    count(distinct rpc.client_id)::integer,
    count(distinct case when v.status = 'perfunduar' and v.visit_date = p_date
                        then v.client_id end)::integer,
    count(distinct case when v.status = 'ne_proces' then v.id end)::integer,
    count(distinct case when v.visit_date = p_date then o.id end)::integer
  from public.territories t
  join public.regions r      on r.id = t.region_id
  left join public.route_plans rp        on rp.territory_id = t.id
  left join public.route_plan_clients rpc on rpc.route_plan_id = rp.id
                                         and rpc.removed_at is null
  left join public.clients c  on c.id = rpc.client_id and c.deleted_at is null
  left join public.visits v   on v.client_id = c.id
                             and (v.visit_date = p_date or v.status = 'ne_proces')
  left join public.orders o   on o.visit_id = v.id
  where not app.is_distributor()        -- puna e tij jane porosite, jo terrenet
  group by t.id, t.name, r.name
  having count(distinct rp.id) > 0
  order by r.name, t.name;
$$;

comment on function public.day_overview(date) is
  'Gjendja e terreneve per diten. Distributori nuk merr rreshta.';
