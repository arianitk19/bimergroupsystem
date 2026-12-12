-- =====================================================================
-- BIMER GROUP SYSTEM — 05: Vizitat dhe komentet
-- =====================================================================

create table public.visits (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clients(id) on delete restrict,
  route_plan_id     uuid references public.route_plans(id) on delete set null,
  profile_id        uuid not null references public.profiles(id) on delete restrict,
  actor_role        public.user_role not null,   -- agjent ose menaxher
  status            public.visit_status not null default 'ne_proces',

  check_in_at       timestamptz not null default now(),
  check_in_lat      double precision,
  check_in_lng      double precision,

  check_out_at      timestamptz,
  check_out_lat     double precision,
  check_out_lng     double precision,

  visit_date        date not null default ((now() at time zone 'Europe/Belgrade')::date),
  duration_seconds  integer generated always as (
                      case when check_out_at is not null
                           then (extract(epoch from (check_out_at - check_in_at)))::integer
                      end
                    ) stored,
  created_at        timestamptz not null default now(),

  -- Check-out nuk mund te jete para Check-in
  constraint visits_checkout_after_checkin check (
    check_out_at is null or check_out_at >= check_in_at
  ),
  -- Nje vizite e perfunduar duhet te kete patjeter Check-out
  constraint visits_finished_needs_checkout check (
    status <> 'perfunduar' or check_out_at is not null
  ),
  -- Vizita ne proces nuk mund te kete Check-out
  constraint visits_open_has_no_checkout check (
    status <> 'ne_proces' or check_out_at is null
  )
);

comment on table public.visits is
  'Nje rresht per Check-in. Check-out e mbyll te njejtin rresht; nuk krijohet rresht i dyte.';
comment on column public.visits.route_plan_id is
  'Null kur menaxheri viziton nje pike jashte nje plani ditor.';
comment on column public.visits.actor_role is
  'Ndan vizitat e menaxherit nga ato te agjentit per te njejtin klient. Nuk mbishkruhen.';

-- Nje perdorues nuk mund te kete dy Check-in te hapura te i njejti klient.
create unique index visits_one_open_per_client_profile
  on public.visits (client_id, profile_id)
  where check_out_at is null and status = 'ne_proces';

-- ------------------------------------------------------- visit_comments
create table public.visit_comments (
  id            uuid primary key default gen_random_uuid(),
  visit_id      uuid references public.visits(id) on delete cascade,
  client_id     uuid not null references public.clients(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete restrict,
  author_role   public.user_role not null,
  body          text not null,
  is_for_distribution boolean not null default false,
  created_at    timestamptz not null default now(),
  constraint visit_comments_body_not_blank check (btrim(body) <> '')
);

comment on column public.visit_comments.author_role is
  'Dallon komentin e agjentit, te menaxherit dhe te distributorit. Autori nuk humbet kurre.';
comment on column public.visit_comments.is_for_distribution is
  'True = komenti shfaqet edhe ne panelin e distributorit.';

create index on public.visits (client_id, check_in_at desc);
create index on public.visits (route_plan_id, visit_date);
create index on public.visits (profile_id, visit_date desc);
create index on public.visits (visit_date desc);
create index on public.visits (status) where status = 'ne_proces';
create index on public.visit_comments (client_id, created_at desc);
create index on public.visit_comments (visit_id);
