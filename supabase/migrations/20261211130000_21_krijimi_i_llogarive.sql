-- =====================================================================
-- BIMER GROUP SYSTEM — 21: Krijimi i llogarive pa gabime
-- =====================================================================
-- Dy probleme bllokuese qe dolen gjate provave:
--
-- 1) Paneli i Supabase-s, kur shton nje perdorues, dergon vetem email dhe
--    fjalekalim. Trigeri i vjeter e krijonte profilin VETEM nese metadata
--    permbante 'username'. Pra çdo llogari e krijuar ne menyren e zakonshme
--    hynte ne Auth por mbetej pa profil, dhe perdoruesi perzihej jashte me
--    "Llogaria nuk ka profil ne sistem".
--
-- 2) Edhe me profil, pa `region_id` agjenti sheh 0 plane dhe 0 kliente —
--    aplikacioni i dukej bosh.
--
-- Zgjidhja: emri i perdoruesit nxirret nga email-i, dhe roli, emri e rajoni
-- merren nga nje liste e njohur personash. Keshtu mjafton email + fjalekalim.

-- ---------------------------------------------------------------------
-- Lista e personave te planifikuar. Pa fjalekalime — vetem kush eshte kush.
-- ---------------------------------------------------------------------
create table if not exists app.account_plan (
  username    text primary key,
  first_name  text not null,
  last_name   text,
  role        public.user_role not null,
  region_name text
);

comment on table app.account_plan is
  'Kush eshte kush, perdoret kur krijohet llogaria. Nuk mban fjalekalime.';

-- Skema `app` nuk ekspozohet nga PostgREST, por RLS ndizet gjithsesi: tabela
-- lexohet vetem nga trigeri, i cili eshte SECURITY DEFINER dhe nuk preket.
alter table app.account_plan enable row level security;
revoke all on app.account_plan from anon, authenticated;

insert into app.account_plan (username, first_name, last_name, role, region_name) values
  ('njomzajusaj',      'Njomza',     'Jusaj',   'super_admin', null),
  ('nerxhivanekasumi', 'Nerxhivane', 'Kasumi',  'agjent',      'Prishtina'),
  ('endritpacolli',    'Endrit',     'Pacolli', 'agjent',      'Tereni New'),
  ('edonitzogjani',    'Edonit',     'Zogjani', 'agjent',      'Anamorava'),
  ('lorentmjekiqi',    'Lorent',     'Mjekiqi', 'agjent',      'Dukagjini'),
  ('lumnijepantina',   'Lumnije',    'Pantina', 'menaxher',    null),
  ('edonasylejmani',   'Edona',      'Sylejmani','menaxher',   null),
  ('ali',              'Ali',        null,      'distributor', null),
  ('egzon',            'Egzon',      null,      'distributor', null),
  ('qamil',            'Qamil',      null,      'distributor', null),
  ('diar',             'Diar',       null,      'distributor', null)
on conflict (username) do update set
  first_name  = excluded.first_name,
  last_name   = excluded.last_name,
  role        = excluded.role,
  region_name = excluded.region_name;

-- ---------------------------------------------------------------------
-- Trigeri i ri: profili krijohet gjithmone.
-- ---------------------------------------------------------------------
create or replace function app.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
declare
  v_meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_user  text;
  v_baza  text;
  v_plan  app.account_plan%rowtype;
  v_rajon uuid;
  i       integer := 1;
begin
  -- Emri i perdoruesit: nga metadata nese jepet, perndryshe nga email-i.
  v_user := lower(btrim(coalesce(
    nullif(v_meta->>'username', ''),
    split_part(new.email, '@', 1)
  )));
  -- Vetem shkronjat e lejuara nga kufizimi i tabeles.
  v_user := regexp_replace(v_user, '[^a-z0-9._-]', '', 'g');
  if length(v_user) < 3 then
    v_user := 'user' || left(replace(new.id::text, '-', ''), 8);
  end if;
  v_user := left(v_user, 40);

  -- Nese emri eshte i zene, shtohet nje numer.
  v_baza := v_user;
  while exists (select 1 from public.profiles p where p.username = v_user) loop
    i := i + 1;
    v_user := left(v_baza, 37) || i::text;
    exit when i > 99;
  end loop;

  select * into v_plan from app.account_plan where username = v_baza;

  if v_plan.region_name is not null then
    select r.id into v_rajon from public.regions r where r.name = v_plan.region_name;
  end if;
  if v_rajon is null and nullif(v_meta->>'region_id', '') is not null then
    v_rajon := (v_meta->>'region_id')::uuid;
  end if;

  insert into public.profiles (id, username, first_name, last_name, role, region_id)
  values (
    new.id,
    v_user,
    coalesce(nullif(v_meta->>'first_name', ''), v_plan.first_name, initcap(v_baza)),
    coalesce(nullif(v_meta->>'last_name', ''), v_plan.last_name),
    coalesce((nullif(v_meta->>'role', ''))::public.user_role, v_plan.role, 'agjent'),
    v_rajon
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

comment on function app.handle_new_auth_user() is
  'Krijon profilin per çdo llogari te re. Emri i perdoruesit nxirret nga '
  'email-i; roli, emri dhe rajoni merren nga app.account_plan nese gjenden.';
