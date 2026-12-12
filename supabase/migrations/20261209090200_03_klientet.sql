-- =====================================================================
-- BIMER GROUP SYSTEM — 03: Klientet, lokacionet dhe lidhja me planet
-- =====================================================================

-- ------------------------------------------------------------- clients
-- unaccent(text) eshte STABLE, prandaj nuk perdoret dot ne nje kolone te
-- gjeneruar. Varianti me dy argumente eshte IMMUTABLE; ky mbeshtjelles e
-- ben te perdorshem per indeksim dhe krahasim emrash.
create or replace function app.unaccent_immutable(text)
returns text
language sql immutable strict parallel safe
set search_path = public, pg_temp
as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;

create table public.clients (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  name_normalized     text generated always as (lower(app.unaccent_immutable(btrim(name)))) stored,
  type_code           text references public.client_types(code) on update cascade,
  type_code_raw       text,                -- vlera fjalperfjale e Excel-it: "m", "F.SH", "X"
  cooperation_status  public.cooperation_status not null default 'paplotesuar',
  phone               text,
  contact_person      text,
  notes               text,
  is_active           boolean not null default true,
  added_by_agent      boolean not null default false,
  created_by          uuid default auth.uid(),  -- profiles.id; FK shtohet ne migrimin 04
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,         -- soft delete: historiku nuk humbet kurre
  constraint clients_name_not_blank check (btrim(name) <> '')
);

comment on column public.clients.type_code_raw is
  'Vlera e paprekur e Excel-it. type_code eshte versioni i normalizuar me shkronja te medha.';
comment on column public.clients.deleted_at is
  'Klienti nuk fshihet kurre fizikisht. Historiku i vizitave mbetet i lidhur.';

-- ---------------------------------------------------- client_locations
-- Nje rresht per klient. Ndahet nga `clients` sepse mban gjendjen e
-- verifikimit te GPS-it, qe ndryshon ne terren pa prekur te dhenat e klientit.
create table public.client_locations (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null unique references public.clients(id) on delete cascade,
  address_text        text,                -- kolona "Adresa" e Excel-it, e paprekur
  latitude            double precision,
  longitude           double precision,
  google_maps_url     text,
  location_status     public.location_status not null default 'paverifikuar',
  verified_by         uuid,                -- profiles.id
  verified_at         timestamptz,
  updated_at          timestamptz not null default now(),
  constraint client_locations_lat_range check (latitude is null or latitude between -90 and 90),
  constraint client_locations_lng_range check (longitude is null or longitude between -180 and 180),
  -- Nje lokacion i verifikuar duhet te kete patjeter koordinata.
  constraint client_locations_verified_needs_coords check (
    location_status <> 'verifikuar' or (latitude is not null and longitude is not null)
  )
);

comment on constraint client_locations_verified_needs_coords on public.client_locations is
  'Adresa tekstuale nuk e ben nje lokacion te verifikuar. GPS duhet te ekzistoje.';

-- ------------------------------------------------- route_plan_clients
-- Rreshti i Excel-it: lidh nje klient me nje plan, ne nje pozicion te caktuar.
-- Nuk ka unique (route_plan_id, client_id): i njejti emer mund te shfaqet
-- me shume se nje here ne te njejtin plan — 86 raste reale ne Excel.
create table public.route_plan_clients (
  id                  uuid primary key default gen_random_uuid(),
  route_plan_id       uuid not null references public.route_plans(id) on delete cascade,
  client_id           uuid not null references public.clients(id) on delete restrict,
  original_nr         integer,             -- numri rendor i Excel-it. NUK ndryshohet kurre.
  display_order       numeric(12,4) not null, -- renditja e punes, qe agjenti e ndryshon
  added_by_agent      boolean not null default false,
  added_by            uuid default auth.uid(),  -- profiles.id
  flagged_duplicate   boolean not null default false,
  removed_at          timestamptz,         -- hequr nga plani, por jo nga databaza
  created_at          timestamptz not null default now()
);

comment on column public.route_plan_clients.original_nr is
  'Numri i Excel-it. Ruhet i paprekur edhe kur agjenti e ndryshon renditjen.';
comment on column public.route_plan_clients.display_order is
  'Numerik me presje dhjetore qe nje klient i ri te futet mes dy te tjereve pa rinumeruar listen.';
comment on column public.route_plan_clients.flagged_duplicate is
  'E vendos importi per emrat e perseritur brenda te njejtit plan. Admini vendos me vone.';

create index on public.clients (name_normalized);
create index on public.clients (type_code);
create index on public.clients (cooperation_status);
create index on public.clients (deleted_at) where deleted_at is null;
create index on public.route_plan_clients (route_plan_id, display_order) where removed_at is null;
create index on public.route_plan_clients (client_id);
create index on public.client_locations (location_status);
