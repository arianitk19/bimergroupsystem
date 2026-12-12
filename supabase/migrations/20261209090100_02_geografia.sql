-- =====================================================================
-- BIMER GROUP SYSTEM — 02: Rajonet, terrenet, planet dhe llojet e klientit
-- =====================================================================
-- Zinxhiri: region -> territory -> route_plan -> route_plan_client -> client
-- Nje "route_plan" eshte nje bllok i vetem i Excel-it, p.sh. "GJAKOVA  II".

-- ------------------------------------------------------------- regions
create table public.regions (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  source_file     text,                    -- skedari origjinal Excel
  display_order   smallint not null default 0,
  created_at      timestamptz not null default now()
);

comment on table public.regions is 'Kater rajonet: Prishtina, Tereni New, Dukagjini, Anamorava.';

-- ---------------------------------------------------------- territories
create table public.territories (
  id              uuid primary key default gen_random_uuid(),
  region_id       uuid not null references public.regions(id) on delete restrict,
  name            text not null,           -- emri i fletes: Gjakova, Peja, Hane...
  source_sheet    text,                    -- emri i sakte i fletes ne Excel
  display_order   smallint not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (region_id, name)
);

comment on table public.territories is '29 terrenet. Emri ruhet ashtu si ne Excel.';

-- ---------------------------------------------------------- route_plans
create table public.route_plans (
  id              uuid primary key default gen_random_uuid(),
  territory_id    uuid not null references public.territories(id) on delete restrict,
  original_title  text not null,           -- NUK ndryshohet kurre: "Hane  Kalabri/Kurriz"
  slug            text not null unique,    -- per kerkim te shpejte
  workday         text,                    -- vetem Prishtina: hane, marte, merkure, enjte, premte
  sheet_order     smallint not null,       -- pozicioni i bllokut brenda fletes
  source_file     text,
  source_sheet    text,
  source_row      integer,                 -- rreshti ku nis blloku ne Excel
  client_count    integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (territory_id, original_title)
);

comment on column public.route_plans.original_title is
  'Titulli fjalperfjale nga Excel. Rregulla: nuk perkthehet, nuk pastrohet, nuk renditet.';
comment on column public.route_plans.sheet_order is
  'Ruan rastin Gjilan II -> Gjilan I -> Gjilan III, ku renditja nuk perputhet me numerimin.';

-- --------------------------------------------------------- client_types
-- Kodet e kolones "Lloji". Etiketat i mbush admini; importi nuk pret per to.
create table public.client_types (
  code            text primary key,        -- M, B, P, F, K, S, A, GJ, Q...
  label           text,                    -- "Market", "Barnatore"... null = e pakonfirmuar
  color           text,                    -- hex per shenjen vizuale
  icon            text,                    -- emri i ikones Lucide
  display_order   smallint not null default 0,
  is_confirmed    boolean not null default false,
  created_at      timestamptz not null default now()
);

comment on table public.client_types is
  'Kodet ruhen gjithmone. Nje kod pa etikete shfaqet si kod i zhveshur, pa e bllokuar importin.';

create index on public.territories (region_id);
create index on public.route_plans (territory_id);
create index on public.route_plans (workday) where workday is not null;
