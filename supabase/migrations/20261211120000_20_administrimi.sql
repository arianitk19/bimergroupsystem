-- =====================================================================
-- BIMER GROUP SYSTEM — 20: Mbikëqyrja e administratorit
-- =====================================================================
-- Njomza duhet te shohe gjithçka ne kohe reale. Realtime eshte i ndezur mbi
-- `visits` dhe `orders`, prandaj frontend-i degjon ndryshimet dhe i rifreskon
-- keto dy funksione — numrat e dites dhe kush eshte brenda nje vizite tani.

-- ---------------------------------------------------------------------
-- Numrat e dites per gjithe kompanine.
-- ---------------------------------------------------------------------
create or replace function public.admin_pulse(
  p_date date default (now() at time zone 'Europe/Belgrade')::date
)
returns table (
  vizita_sot        integer,
  pika_te_vizituara integer,
  vizita_te_hapura  integer,
  agjente_aktive    integer,
  porosi_sot        integer,
  ne_pritje         integer,
  ne_distribuim     integer,
  te_dorezuara      integer,
  te_padorezuara    integer,
  minuta_mesatare   integer
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    (select count(*) from public.visits
      where visit_date = p_date and status = 'perfunduar')::integer,
    (select count(distinct client_id) from public.visits
      where visit_date = p_date and status = 'perfunduar')::integer,
    (select count(*) from public.visits where status = 'ne_proces')::integer,
    (select count(distinct profile_id) from public.visits
      where visit_date = p_date)::integer,
    (select count(*) from public.orders where order_date = p_date)::integer,
    (select count(*) from public.orders where status = 'ne_pritje')::integer,
    (select count(*) from public.orders where status = 'ne_distribuim')::integer,
    (select count(*) from public.orders
      where status = 'e_dorezuar' and delivered_at::date = p_date)::integer,
    (select count(*) from public.orders where status = 'e_paderguar')::integer,
    (select coalesce(round(avg(duration_seconds) / 60.0), 0) from public.visits
      where visit_date = p_date and status = 'perfunduar'
        and duration_seconds is not null)::integer;
$$;

comment on function public.admin_pulse(date) is
  'Numrat e dites per gjithe kompanine. RLS vendos fushen e perdoruesit.';

-- ---------------------------------------------------------------------
-- Kush eshte brenda nje vizite tani.
-- ---------------------------------------------------------------------
create or replace function public.open_visits_now()
returns table (
  visit_id       uuid,
  client_name    text,
  address_text   text,
  territory_name text,
  region_name    text,
  plan_title     text,
  person_name    text,
  person_role    public.user_role,
  check_in_at    timestamptz,
  minuta         integer
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    v.id, c.name, cl.address_text, t.name, r.name, rp.original_title,
    nullif(btrim(coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,'')), ''),
    v.actor_role,
    v.check_in_at,
    (extract(epoch from (now() - v.check_in_at)) / 60)::integer
  from public.visits v
  join public.clients c               on c.id = v.client_id
  left join public.client_locations cl on cl.client_id = c.id
  left join public.route_plans rp     on rp.id = v.route_plan_id
  left join public.territories t      on t.id = rp.territory_id
  left join public.regions r          on r.id = t.region_id
  left join public.profiles p         on p.id = v.profile_id
  where v.status = 'ne_proces'
  order by v.check_in_at;
$$;

comment on function public.open_visits_now() is
  'Vizitat e hapura tani. Emri i personit shfaqet vetem nese RLS e lejon '
  'leximin e profilit — per administratorin po, per te tjeret jo.';

-- ---------------------------------------------------------------------
-- Raporti i perditshem: nje rresht per person, per nje interval datash.
-- ---------------------------------------------------------------------
create or replace function public.report_by_person(
  p_nga date,
  p_deri date
)
returns table (
  person_id     uuid,
  person_name   text,
  person_role   public.user_role,
  dite_pune     integer,
  vizita        integer,
  pika_unike    integer,
  te_anuluara   integer,
  porosi        integer,
  minuta_total  integer
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    v.profile_id,
    coalesce(nullif(btrim(coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,'')), ''),
             p.username, '(i panjohur)'),
    max(v.actor_role),
    count(distinct v.visit_date)::integer,
    count(*) filter (where v.status = 'perfunduar')::integer,
    count(distinct v.client_id) filter (where v.status = 'perfunduar')::integer,
    count(*) filter (where v.status = 'anuluar')::integer,
    count(distinct o.id)::integer,
    coalesce(round(sum(v.duration_seconds) / 60.0), 0)::integer
  from public.visits v
  left join public.profiles p on p.id = v.profile_id
  left join public.orders o   on o.visit_id = v.id
  where v.visit_date between p_nga and p_deri
  group by v.profile_id, p.first_name, p.last_name, p.username
  order by 5 desc;
$$;

comment on function public.report_by_person(date, date) is
  'Raport per person ne nje interval datash: dite pune, vizita, pika, porosi.';

revoke all on function public.admin_pulse(date) from public, anon;
revoke all on function public.open_visits_now() from public, anon;
revoke all on function public.report_by_person(date, date) from public, anon;
grant execute on function public.admin_pulse(date) to authenticated, service_role;
grant execute on function public.open_visits_now() to authenticated, service_role;
grant execute on function public.report_by_person(date, date) to authenticated, service_role;

-- Raportet filtrojne shpesh sipas dates dhe statusit.
create index if not exists visits_visit_date_status_idx
  on public.visits (visit_date, status);
create index if not exists orders_delivered_at_idx
  on public.orders (delivered_at) where delivered_at is not null;
