-- ===================================================================
-- 34. Saktesia e lokacionit ruhet bashke me koordinaten
-- -------------------------------------------------------------------
-- Sistemi i refuzonte fikset e keqija — mbi ±200 m te ruajtja manuale,
-- mbi ±100 m te mbjellja automatike — por vete saktesine nuk e ruante
-- askund. Pas ruajtjes, nje pike me ±5 m dhe nje me ±95 m dukeshin
-- njesoj, dhe askush nuk kishte si ta dinte cilat nga 2.572 pikat kane
-- nevoje per rikontroll ne terren.
--
-- Nje kolone e vetme e zgjidh. E mbushin te dyja rruget: ruajtja manuale
-- dhe mbjellja gjate check-in-it.
-- ===================================================================

alter table public.client_locations
  add column if not exists accuracy_m double precision;

comment on column public.client_locations.accuracy_m is
  'Rrezja e saktesise se fiksit GPS ne metra, siç e raportoi pajisja. Null = e panjohur.';

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conname = 'client_locations_accuracy_positive') then
    alter table public.client_locations
      add constraint client_locations_accuracy_positive
      check (accuracy_m is null or accuracy_m >= 0);
  end if;
end $$;

-- -------------------------------------------------------------------
-- Te dy funksionet marrin nje parameter te ri, pra NUK mjafton
-- "create or replace": me nje numer tjeter parametrash Postgres krijon nje
-- mbingarkese te dyte dhe e le te vjetren ne vend. Thirrja pastaj del e
-- paqarte ("function is not unique") dhe check-in-i prishet papritur. Te
-- vjetrat hiqen shprehimisht, me nenshkrimin e tyre te sakte.
-- -------------------------------------------------------------------
drop function if exists public.set_client_location(uuid, double precision, double precision);
drop function if exists public.check_in(uuid, uuid, double precision, double precision, uuid, timestamptz);

-- ------------------------------------------- ruajtja manuale e agjentit
create or replace function public.set_client_location(
  p_client_id uuid,
  p_lat       double precision,
  p_lng       double precision,
  p_sakt      double precision default null
)
returns void
language plpgsql
security invoker                 -- RLS vendos nese kjo pike i takon atij
set search_path = public, app
as $$
declare
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Nuk u mor pozicioni. Kontrollo lejen e vendndodhjes.'
      using errcode = '22023';
  end if;

  insert into public.client_locations
         (client_id, latitude, longitude, accuracy_m,
          location_status, verified_by, verified_at, updated_at)
  values (p_client_id, p_lat, p_lng, p_sakt,
          'verifikuar', auth.uid(), now(), now())
  on conflict (client_id) do update
     set latitude        = excluded.latitude,
         longitude       = excluded.longitude,
         accuracy_m      = excluded.accuracy_m,
         location_status = 'verifikuar',
         verified_by     = auth.uid(),
         verified_at     = now(),
         -- Mungonte: rreshti ndryshonte, por koha e ndryshimit mbetej e vjeter.
         updated_at      = now();
end;
$$;

-- --------------------------------------- mbjellja gjate nje check-in-i
create or replace function public.check_in(
  p_client_id     uuid,
  p_route_plan_id uuid default null,
  p_lat           double precision default null,
  p_lng           double precision default null,
  p_visit_id      uuid default null,
  p_at            timestamptz default null,
  p_sakt          double precision default null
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

  -- Mbjellja nuk duhet te prishe kurre nje check-in: bllok me exception te vetin.
  if p_lat is not null and p_lng is not null then
    begin
      insert into public.client_locations (client_id, latitude, longitude, accuracy_m)
      values (p_client_id, p_lat, p_lng, p_sakt)
      on conflict (client_id) do update
         set latitude   = excluded.latitude,
             longitude  = excluded.longitude,
             accuracy_m = excluded.accuracy_m,
             updated_at = now()
       where client_locations.latitude is null
          or client_locations.longitude is null;
    exception when others then
      null;
    end;
  end if;

  return v_id;
end;
$$;
