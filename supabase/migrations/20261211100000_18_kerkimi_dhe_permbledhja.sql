-- =====================================================================
-- BIMER GROUP SYSTEM — 18: Kërkimi global dhe përmbledhja e ditës
-- =====================================================================
-- Menaxheri nuk punon me nje plan te vetem: brenda dites leviz neper disa
-- terrene dhe viziton pika te zgjedhura. Prandaj i duhen dy gjera qe agjenti
-- nuk i ka — te gjeje nje pike kudo ne rajonin e vet, dhe te shohe si po
-- ecen dita ne te gjitha terrenet.
--
-- Te dy funksionet jane SECURITY INVOKER, prandaj i sherbejne çdo roli me
-- fushen e tij: agjenti sheh planet e veta, menaxheri rajonin, administratori
-- gjithçka. Nuk ka asnje kontroll roli te shkruar me dore.

-- Kerkimi me nenvarg ka nevoje per trigram; pa te do te ishte skanim i plote.
-- Vendoset ne skemen `extensions`, jo ne `public`, qe Security Advisor te
-- mbetet i paster.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create index if not exists clients_name_trgm_idx
  on public.clients using gin (name_normalized extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------
-- Kerko nje pike kudo brenda fushes se perdoruesit.
-- ---------------------------------------------------------------------
create or replace function public.search_points(
  p_query text,
  p_date  date default (now() at time zone 'Europe/Belgrade')::date,
  p_limit integer default 40
)
returns table (
  route_plan_client_id uuid,
  client_id            uuid,
  original_nr          integer,
  name                 text,
  type_code            text,
  type_label           text,
  cooperation_status   public.cooperation_status,
  address_text         text,
  latitude             double precision,
  longitude            double precision,
  plan_id              uuid,
  plan_title           text,
  territory_name       text,
  region_name          text,
  last_four            jsonb,
  open_visit_id        uuid,
  done_today           boolean
)
language sql stable security invoker
set search_path = public, app
as $$
  with q as (
    select lower(app.unaccent_immutable(btrim(p_query))) as t
  )
  select
    rpc.id, c.id, rpc.original_nr, c.name, c.type_code, ct.label,
    c.cooperation_status, cl.address_text, cl.latitude, cl.longitude,
    rp.id, rp.original_title, t.name, r.name,
    coalesce(lv.last_four, '[]'::jsonb),
    ov.id,
    (dt.id is not null)
  from public.route_plan_clients rpc
  join public.clients c      on c.id = rpc.client_id
  join public.route_plans rp on rp.id = rpc.route_plan_id
  join public.territories t  on t.id = rp.territory_id
  join public.regions r      on r.id = t.region_id
  cross join q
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
  where q.t <> ''
    and c.name_normalized like '%' || q.t || '%'
    and rpc.removed_at is null
    and c.deleted_at is null
  order by
    -- Perputhjet qe fillojne me kerkimin dalin te parat.
    (c.name_normalized like q.t || '%') desc,
    c.name
  limit least(greatest(p_limit, 1), 100);
$$;

comment on function public.search_points(text, date, integer) is
  'Kerkim pikash brenda fushes se perdoruesit (RLS). Perdoret nga menaxheri '
  'per te gjetur nje pike pa e ditur se ne cilin plan eshte.';

-- ---------------------------------------------------------------------
-- Si po ecen dita, terren per terren.
-- ---------------------------------------------------------------------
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
  group by t.id, t.name, r.name
  having count(distinct rp.id) > 0
  order by r.name, t.name;
$$;

comment on function public.day_overview(date) is
  'Gjendja e dites sipas terrenit: plane, pika, te vizituara, vizita te hapura, porosi.';

revoke all on function public.search_points(text, date, integer) from public, anon;
revoke all on function public.day_overview(date) from public, anon;
grant execute on function public.search_points(text, date, integer) to authenticated, service_role;
grant execute on function public.day_overview(date) to authenticated, service_role;
