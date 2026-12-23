do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb
);
create or replace function auth.uid() returns uuid
language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema public to anon, authenticated;

-- Ne Supabase reale rolet kane qasje ne skemen `auth` dhe mund te thirrin
-- auth.uid(). Pa kete rresht çdo politike qe e thrret drejtperdrejt deshton
-- me 42501 lokalisht — dhe testet duken sikur kalojne per arsyen e gabuar.
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select on auth.users to service_role;

-- ------------------------------------------------------------ storage
-- Supabase e ka kete skeme te saten. Ketu imitohet aq sa duhet qe
-- migrimet dhe provat e fotove te ekzekutohen vertet, ne vend qe te
-- kapercehen ne heshtje — nje prove qe kapercehet duket njesoj si nje
-- prove qe kalon.
create schema if not exists storage;

create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets(id),
  name       text not null,
  owner      uuid,
  created_at timestamptz not null default now()
);

-- Ne Supabase kjo e ndan rrugen ne pjese: 'uuid/foto.jpg' -> {uuid, foto.jpg}.
create or replace function storage.foldername(name text)
returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name,'/'),1)-1,0)]
$$;
