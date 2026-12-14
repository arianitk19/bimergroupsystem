/* ===================================================================
   Puna pa internet — baza
   ------------------------------------------------------------------
   Dukagjini dhe Anamorava kane zona pa sinjal. Sot nje check-in aty
   deshton dhe agjenti duhet ta rifuse viziten me vone nga kujtesa.

   Per ta bere te mundur radhen ne telefon, baza duhet te pranoje dy
   gjera qe nuk i pranonte:

   1. ID-ne e vizites nga klienti. Telefoni e cakton vete UUID-in kur
      agjenti shtyp Check-in, edhe pa linje. Keshtu check-out-i e di
      menjehere se cilen vizite po mbyll, pa pritur pergjigjen e
      serverit — dhe risjellja e te njejtes kerkese nuk krijon vizite
      te dyte, sepse çelesi primar e ndalon. Idempotenca vjen falas.

   2. Oren e vertete. check_in_at kishte default now(): nje dite e tere
      e sinkronizuar ne mbremje do te shenohej e gjitha ne mbremje, dhe
      kohezgjatja e seciles vizite do te dilte e gabuar. Tani ora vjen
      nga telefoni, dhe serveri e pranon vetem nese eshte e arsyeshme.
   =================================================================== */

-- Ora qe vjen nga telefoni nuk besohet veresa: jo ne te ardhmen, dhe jo
-- me e vjeter se tri dite. Nje telefon me ore te prishur nuk i prish te
-- dhenat e muajit.
create or replace function app.ora_e_besueshme(p_at timestamptz)
returns timestamptz
language sql immutable
set search_path = pg_temp
as $$
  select case
           when p_at is null then now()
           when p_at > now() + interval '5 minutes' then now()
           when p_at < now() - interval '3 days'    then now()
           else p_at
         end;
$$;

/* ------------------------------------------------------------ check_in */
drop function if exists public.check_in(uuid, uuid, double precision, double precision);

create or replace function public.check_in(
  p_client_id     uuid,
  p_route_plan_id uuid default null,
  p_lat           double precision default null,
  p_lng           double precision default null,
  p_visit_id      uuid default null,
  p_at            timestamptz default null
)
returns uuid
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_role public.user_role;
  v_id   uuid;
  v_kur  timestamptz := app.ora_e_besueshme(p_at);
begin
  select role into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  -- Risjellje e te njejtes vizite: kthe ate qe ekziston, mos krijo tjeter.
  if p_visit_id is not null then
    select id into v_id from public.visits where id = p_visit_id;
    if v_id is not null then
      return v_id;
    end if;
  end if;

  if exists (select 1 from public.visits
             where client_id = p_client_id and profile_id = auth.uid()
               and status = 'ne_proces') then
    raise exception 'Kjo pike e ka nje vizite te hapur. Mbylle me Check-out.'
      using errcode = 'P0001';
  end if;

  insert into public.visits (id, client_id, route_plan_id, profile_id, actor_role,
                             check_in_at, visit_date, check_in_lat, check_in_lng)
  values (coalesce(p_visit_id, gen_random_uuid()),
          p_client_id, p_route_plan_id, auth.uid(), v_role,
          v_kur, (v_kur at time zone 'Europe/Belgrade')::date, p_lat, p_lng)
  returning id into v_id;

  if p_lat is not null and p_lng is not null then
    begin
      insert into public.client_locations (client_id, latitude, longitude)
      values (p_client_id, p_lat, p_lng)
      on conflict (client_id) do update
         set latitude  = excluded.latitude,
             longitude = excluded.longitude
       where client_locations.latitude is null
          or client_locations.longitude is null;
    exception when others then
      null;
    end;
  end if;

  return v_id;
end;
$$;

comment on function public.check_in(uuid, uuid, double precision, double precision, uuid, timestamptz) is
  'Hap viziten. ID-ja dhe ora mund te vijne nga telefoni, per punen pa internet.';

revoke all on function public.check_in(uuid, uuid, double precision, double precision, uuid, timestamptz)
  from public, anon;
grant execute on function public.check_in(uuid, uuid, double precision, double precision, uuid, timestamptz)
  to authenticated, service_role;


/* ----------------------------------------------------------- check_out */
/* Dy ndryshime: ora vjen nga telefoni, dhe risjellja e nje check-out-i
   tashme te kryer nuk ngre me gabim por kthen rezultatin e meparshem.
   Pa kete, nje pergjigje e humbur ne rruge do t'i jepte agjentit nje
   gabim per nje pune qe kishte kaluar. */
drop function if exists public.check_out(uuid, text, boolean, text, public.order_urgency,
                                         double precision, double precision);

create or replace function public.check_out(
  p_visit_id    uuid,
  p_comment     text    default null,
  p_has_order   boolean default false,
  p_order_note  text    default null,
  p_urgency     public.order_urgency default 'normale',
  p_lat         double precision default null,
  p_lng         double precision default null,
  p_at          timestamptz default null
)
returns jsonb
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_visit public.visits;
  v_role  public.user_role;
  v_terr  uuid;
  v_order uuid;
  v_kur   timestamptz := app.ora_e_besueshme(p_at);
begin
  select * into v_visit from public.visits where id = p_visit_id;
  if not found then
    raise exception 'Vizita nuk u gjet.' using errcode = 'P0002';
  end if;
  if v_visit.profile_id <> auth.uid() then
    raise exception 'Vetem perdoruesi qe beri Check-in e mbyll viziten.' using errcode = '42501';
  end if;

  -- Tashme e mbyllur: kjo eshte risjellje, jo gabim.
  if v_visit.status = 'perfunduar' then
    select id into v_order from public.orders where visit_id = p_visit_id limit 1;
    return jsonb_build_object(
      'visit_id', v_visit.id,
      'duration_seconds', v_visit.duration_seconds,
      'order_id', v_order,
      'perseritje', true
    );
  end if;

  if v_visit.status <> 'ne_proces' then
    raise exception 'Nuk ka Check-in te hapur per kete pike.' using errcode = 'P0001';
  end if;

  -- Check-out nuk mund te jete para check-in-it.
  if v_kur < v_visit.check_in_at then
    v_kur := v_visit.check_in_at;
  end if;

  update public.visits
     set check_out_at = v_kur, check_out_lat = p_lat, check_out_lng = p_lng,
         status = 'perfunduar'
   where id = p_visit_id
   returning * into v_visit;

  select role into v_role from public.profiles where id = auth.uid();

  if btrim(coalesce(p_comment,'')) <> '' then
    insert into public.visit_comments (visit_id, client_id, profile_id, author_role,
                                       body, is_for_distribution)
    values (p_visit_id, v_visit.client_id, auth.uid(), v_role, p_comment, p_has_order);
  end if;

  if p_has_order then
    select rp.territory_id into v_terr
      from public.route_plans rp where rp.id = v_visit.route_plan_id;

    insert into public.orders (client_id, visit_id, route_plan_id, territory_id,
                               created_by, note, urgency, order_date)
    values (v_visit.client_id, p_visit_id, v_visit.route_plan_id, v_terr,
            auth.uid(), p_order_note, p_urgency,
            (v_kur at time zone 'Europe/Belgrade')::date)
    returning id into v_order;
  end if;

  return jsonb_build_object(
    'visit_id', v_visit.id,
    'duration_seconds', v_visit.duration_seconds,
    'order_id', v_order
  );
end;
$$;

comment on function public.check_out(uuid, text, boolean, text, public.order_urgency,
                                     double precision, double precision, timestamptz) is
  'Mbyll viziten. Ora vjen nga telefoni; risjellja kthen rezultatin, nuk ngre gabim.';

revoke all on function public.check_out(uuid, text, boolean, text, public.order_urgency,
                                        double precision, double precision, timestamptz)
  from public, anon;
grant execute on function public.check_out(uuid, text, boolean, text, public.order_urgency,
                                           double precision, double precision, timestamptz)
  to authenticated, service_role;
