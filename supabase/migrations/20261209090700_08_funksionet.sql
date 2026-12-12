-- =====================================================================
-- BIMER GROUP SYSTEM — 08: Funksionet ndihmese, RPC dhe triggerat
-- =====================================================================

-- ----------------------------------------------- funksionet e autorizimit
-- `security definer` qe te mos hyjne ne cikel me RLS-in e tabeles profiles.
create or replace function app.current_role()
returns public.user_role
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

create or replace function app.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public, app, pg_temp
as $$ select coalesce(app.current_role() = 'super_admin', false) $$;

create or replace function app.is_distributor()
returns boolean
language sql stable security definer
set search_path = public, app, pg_temp
as $$ select coalesce(app.current_role() = 'distributor', false) $$;

-- Terrenet qe perdoruesi aktual ka te drejte t'i shohe.
-- Agjenti: te gjitha terrenet e rajonit te vet. Menaxheri: terrenet e caktuara.
create or replace function app.accessible_territory_ids()
returns setof uuid
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select t.id
  from public.territories t
  where app.is_super_admin()
     or exists (
          select 1 from public.user_assignments ua
          where ua.profile_id = auth.uid()
            and (ua.territory_id = t.id or ua.region_id = t.region_id)
        )
     or exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.is_active and p.region_id = t.region_id
        )
$$;

-- A e prek perdoruesi kete klient, permes ndonje plani te terreneve te veta?
create or replace function app.can_access_client(p_client_id uuid)
returns boolean
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select app.is_super_admin()
      or exists (
          select 1
          from public.route_plan_clients rpc
          join public.route_plans rp on rp.id = rpc.route_plan_id
          where rpc.client_id = p_client_id
            and rp.territory_id in (select app.accessible_territory_ids())
        )
$$;

-- Planet dhe klientet qe perdoruesi aktual i prek. Te dyja jane
-- `security definer`, prandaj nuk e rindezin RLS-in brenda vetes.
-- Politikat i therrasin si `in (select ...)`, qe Postgres i llogarit
-- nje here per query dhe jo nje here per rresht.
create or replace function app.accessible_route_plan_ids()
returns setof uuid
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select rp.id from public.route_plans rp
  where rp.territory_id in (select app.accessible_territory_ids())
$$;

create or replace function app.accessible_client_ids()
returns setof uuid
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select distinct rpc.client_id
  from public.route_plan_clients rpc
  where rpc.route_plan_id in (select app.accessible_route_plan_ids())
$$;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;

-- ------------------------------------------------------- updated_at
create or replace function app.touch_updated_at()
returns trigger language plpgsql
as $$ begin new.updated_at := now(); return new; end $$;

create trigger clients_touch before update on public.clients
  for each row execute function app.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();
create trigger orders_touch before update on public.orders
  for each row execute function app.touch_updated_at();
create trigger client_locations_touch before update on public.client_locations
  for each row execute function app.touch_updated_at();

-- ================================================================
-- Mbrojtja e privilegjeve
-- RLS vendos CILAT rreshta preken, por jo CILAT kolona. Pa keto
-- triggera nje agjent do ta ngrinte veten ne super_admin me nje
-- update te vetem mbi rreshtin e vet.
-- ================================================================
create or replace function app.guard_profile_privileges()
returns trigger
language plpgsql security definer
set search_path = public, app, pg_temp
as $$
begin
  -- auth.uid() bosh do te thote service role ose SQL direkt gjate
  -- konfigurimit. Anon nuk e prek dot kete tabele, prandaj eshte e sigurt.
  if auth.uid() is null or app.is_super_admin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.username is distinct from old.username
     or new.region_id is distinct from old.region_id then
    raise exception 'Rolin, statusin, username-in dhe rajonin i ndryshon vetem administratori.'
      using errcode = '42501';
  end if;

  -- Perdoruesi e mbyll vetem kerkesen per nderrim fjalekalimi; nuk e rihap dot.
  if old.must_change_password = false and new.must_change_password then
    new.must_change_password := false;
  end if;

  return new;
end;
$$;

create trigger profiles_guard_privileges
  before update on public.profiles
  for each row execute function app.guard_profile_privileges();

-- Vizita i perket gjithmone atij qe e krijon, me rolin e tij te vertete.
create or replace function app.guard_visit_actor()
returns trigger
language plpgsql security definer
set search_path = public, app, pg_temp
as $$
begin
  if auth.uid() is null then       -- service role / seed
    return new;
  end if;
  new.profile_id := auth.uid();
  new.actor_role := coalesce(app.current_role(), new.actor_role);
  return new;
end;
$$;

create trigger visits_guard_actor
  before insert on public.visits
  for each row execute function app.guard_visit_actor();

-- Distributori prek vetem gjendjen e distribuimit, asgje tjeter te porosia.
create or replace function app.guard_order_fields()
returns trigger
language plpgsql security definer
set search_path = public, app, pg_temp
as $$
begin
  if app.is_distributor() and not app.is_super_admin() then
    new.client_id     := old.client_id;
    new.visit_id      := old.visit_id;
    new.route_plan_id := old.route_plan_id;
    new.territory_id  := old.territory_id;
    new.created_by    := old.created_by;
    new.note          := old.note;
    new.urgency       := old.urgency;
    new.order_date    := old.order_date;
  end if;
  return new;
end;
$$;

create trigger orders_guard_fields
  before update on public.orders
  for each row execute function app.guard_order_fields();

-- ----------------------------------------------------------- auditimi
create or replace function app.log_audit()
returns trigger
language plpgsql security definer
set search_path = public, app, pg_temp
as $$
begin
  insert into public.audit_logs (profile_id, action, entity, entity_id, before_data, after_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce((to_jsonb(new)->>'id'), (to_jsonb(old)->>'id')),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function app.log_audit();
create trigger user_assignments_audit after insert or update or delete on public.user_assignments
  for each row execute function app.log_audit();
create trigger route_plans_audit after insert or update or delete on public.route_plans
  for each row execute function app.log_audit();

-- =====================================================================
-- RPC: lista ditore e nje plani, me historikun e kater vizitave
-- Nje therrje e vetme e mbush ekranin e agjentit.
-- =====================================================================
create or replace function public.get_route_plan_day(
  p_route_plan_id uuid,
  p_date date default ((now() at time zone 'Europe/Belgrade')::date)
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
             v.duration_seconds, v.profile_id, v.actor_role
      from public.visits v
      where v.client_id = c.id and v.status = 'perfunduar'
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

comment on function public.get_route_plan_day is
  'Lista ditore ne renditjen e punes. last_four jane kater vizitat e fundit kronologjike, jo kater dite te supozuara.';

-- =====================================================================
-- RPC: Check-in / Check-out
-- =====================================================================
create or replace function public.check_in(
  p_client_id     uuid,
  p_route_plan_id uuid default null,
  p_lat           double precision default null,
  p_lng           double precision default null
)
returns uuid
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_role public.user_role;
  v_id   uuid;
begin
  select role into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  if exists (select 1 from public.visits
             where client_id = p_client_id and profile_id = auth.uid()
               and status = 'ne_proces') then
    raise exception 'Kjo pike e ka nje vizite te hapur. Mbylle me Check-out.'
      using errcode = 'P0001';
  end if;

  insert into public.visits (client_id, route_plan_id, profile_id, actor_role,
                             check_in_lat, check_in_lng)
  values (p_client_id, p_route_plan_id, auth.uid(), v_role, p_lat, p_lng)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.check_out(
  p_visit_id    uuid,
  p_comment     text    default null,
  p_has_order   boolean default false,
  p_order_note  text    default null,
  p_urgency     public.order_urgency default 'normale',
  p_lat         double precision default null,
  p_lng         double precision default null
)
returns jsonb
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_visit   public.visits;
  v_role    public.user_role;
  v_terr    uuid;
  v_order   uuid;
begin
  select * into v_visit from public.visits where id = p_visit_id;
  if not found then
    raise exception 'Vizita nuk u gjet.' using errcode = 'P0002';
  end if;
  if v_visit.profile_id <> auth.uid() then
    raise exception 'Vetem perdoruesi qe beri Check-in e mbyll viziten.' using errcode = '42501';
  end if;
  if v_visit.status <> 'ne_proces' then
    raise exception 'Nuk ka Check-in te hapur per kete pike.' using errcode = 'P0001';
  end if;

  update public.visits
     set check_out_at = now(), check_out_lat = p_lat, check_out_lng = p_lng,
         status = 'perfunduar'
   where id = p_visit_id
   returning * into v_visit;

  select role into v_role from public.profiles where id = auth.uid();

  if btrim(coalesce(p_comment,'')) <> '' then
    -- Kur ka porosi, komenti i agjentit i duhet edhe distributorit.
    insert into public.visit_comments (visit_id, client_id, profile_id, author_role,
                                       body, is_for_distribution)
    values (p_visit_id, v_visit.client_id, auth.uid(), v_role, p_comment, p_has_order);
  end if;

  if p_has_order then
    select rp.territory_id into v_terr
      from public.route_plans rp where rp.id = v_visit.route_plan_id;

    insert into public.orders (client_id, visit_id, route_plan_id, territory_id,
                               created_by, note, urgency)
    values (v_visit.client_id, p_visit_id, v_visit.route_plan_id, v_terr,
            auth.uid(), p_order_note, p_urgency)
    returning id into v_order;
  end if;

  return jsonb_build_object(
    'visit_id', v_visit.id,
    'duration_seconds', v_visit.duration_seconds,
    'order_id', v_order
  );
end;
$$;

comment on function public.check_out is
  'Mbyll viziten, ruan komentin dhe, nese agjenti e shenon, krijon porosine per distributorin.';
