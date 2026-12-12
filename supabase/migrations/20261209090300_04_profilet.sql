-- =====================================================================
-- BIMER GROUP SYSTEM — 04: Profilet, rolet dhe caktimet
-- =====================================================================
-- Perdoruesi hyn me username (p.sh. nerxhivanekasumi). Supabase Auth
-- punon me email, prandaj username-i lidhet me nje email te brendshem
-- qe perdoruesi nuk e sheh kurre: <username>@bimergroup.local
-- Autentifikimi eshte real; frontend-i nuk simulon asgje.

create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  username             text not null unique,
  first_name           text not null,
  last_name            text,              -- distributoret hyjne vetem me emer
  role                 public.user_role not null,
  region_id            uuid references public.regions(id) on delete set null,
  photo_url            text,              -- Supabase Storage
  phone                text,
  is_active            boolean not null default true,
  must_change_password boolean not null default true,
  last_login_at        timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9._-]{3,40}$')
);

comment on column public.profiles.username is
  'Emri dhe mbiemri bashkuar, me shkronja te vogla, pa hapesire. e dhe c pa thek.';
comment on column public.profiles.must_change_password is
  'True per cdo llogari te re. Login-i e detyron nderrimin perpara se te hapet paneli.';
comment on column public.profiles.is_active is
  'False = llogaria nuk kycet dot. Historiku i vizitave mbetet i lidhur me kete profil.';

-- ----------------------------------------------------- user_assignments
-- Agjenti merr nje rajon te tere. Menaxheri merr terrene te veçanta.
-- Nje rresht mban ose rajonin ose terrenin, kurre te dyja.
create table public.user_assignments (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  region_id     uuid references public.regions(id) on delete cascade,
  territory_id  uuid references public.territories(id) on delete cascade,
  created_at    timestamptz not null default now(),
  constraint user_assignments_one_scope check (
    (region_id is not null)::int + (territory_id is not null)::int = 1
  )
);

create unique index user_assignments_region_uniq
  on public.user_assignments (profile_id, region_id) where region_id is not null;
create unique index user_assignments_territory_uniq
  on public.user_assignments (profile_id, territory_id) where territory_id is not null;
create index on public.user_assignments (profile_id);

-- FK-te e shtyra nga migrimi 03
alter table public.clients
  add constraint clients_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.client_locations
  add constraint client_locations_verified_by_fkey
  foreign key (verified_by) references public.profiles(id) on delete set null;

alter table public.route_plan_clients
  add constraint route_plan_clients_added_by_fkey
  foreign key (added_by) references public.profiles(id) on delete set null;

-- --------------------------------------------- krijimi i profilit automatik
-- Admini krijon perdoruesin me Admin API; metadata bart username dhe rolin.
create or replace function app.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if v_meta ? 'username' then
    insert into public.profiles (id, username, first_name, last_name, role, region_id)
    values (
      new.id,
      lower(v_meta->>'username'),
      coalesce(v_meta->>'first_name', v_meta->>'username'),
      nullif(v_meta->>'last_name', ''),
      coalesce((v_meta->>'role')::public.user_role, 'agjent'),
      nullif(v_meta->>'region_id', '')::uuid
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_auth_user();
