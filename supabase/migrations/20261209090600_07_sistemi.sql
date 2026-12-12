-- =====================================================================
-- BIMER GROUP SYSTEM — 07: Auditimi, njoftimet dhe gjurma e importit
-- =====================================================================

create table public.audit_logs (
  id            bigserial primary key,
  profile_id    uuid references public.profiles(id) on delete set null,
  action        text not null,            -- login, krijim_perdoruesi, ndryshim_roli...
  entity        text,                     -- emri i tabeles
  entity_id     text,
  before_data   jsonb,
  after_data    jsonb,
  ip_address    inet,
  user_agent    text,
  created_at    timestamptz not null default now()
);

comment on table public.audit_logs is
  'Hyrjet dhe veprimet administrative. Vetem super admini e lexon; askush nuk e fshin.';

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  title         text not null,
  body          text,
  link          text,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);

-- --------------------------------------------------------- import_batches
create table public.import_batches (
  id            uuid primary key default gen_random_uuid(),
  source_file   text not null,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  rows_total    integer not null default 0,
  rows_imported integer not null default 0,
  rows_skipped  integer not null default 0,
  rows_flagged  integer not null default 0,
  notes         text,
  created_by    uuid references public.profiles(id) on delete set null
);

-- ----------------------------------------------------------- import_rows
-- Gjurma e plote: cdo klient ne sistem kthehet deri te qeliza e Excel-it.
create table public.import_rows (
  id                   uuid primary key default gen_random_uuid(),
  batch_id             uuid not null references public.import_batches(id) on delete cascade,
  source_file          text not null,
  source_sheet         text not null,
  source_row           integer not null,
  source_block_title   text,
  raw                  jsonb not null,     -- rreshti origjinal, fjalperfjale
  status               public.import_row_status not null,
  issue                text,               -- "pa adrese", "emer i dyfishte", "numer pa emer"
  client_id            uuid references public.clients(id) on delete set null,
  route_plan_client_id uuid references public.route_plan_clients(id) on delete set null,
  created_at           timestamptz not null default now()
);

comment on column public.import_rows.raw is
  'Rreshti i Excel-it ashtu si u lexua. Burimi nuk ndryshohet dhe nuk humbet.';

create index on public.audit_logs (profile_id, created_at desc);
create index on public.audit_logs (entity, entity_id);
create index on public.audit_logs (created_at desc);
create index on public.notifications (profile_id, read_at) where read_at is null;
-- Nje rresht Excel-i regjistrohet nje here per batch. Keshtu rishkrimi i
-- seed-it nuk e dyfishon gjurmen e importit.
create unique index import_rows_source_uniq
  on public.import_rows (batch_id, source_sheet, source_row);

create index on public.import_rows (batch_id, status);
create index on public.import_rows (source_file, source_sheet, source_row);
create index on public.import_rows (client_id);
