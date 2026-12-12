-- =====================================================================
-- BIMER GROUP SYSTEM — 23: Emri i përdoruesit, njësoj në të dyja anët
-- =====================================================================
-- Prova mbi Supabase-n e vërtetë nxori nje mospërputhje te vogel por reale:
-- nga email-i `provë.agjent@...` trigeri nxori `prov.agjent`, sepse `ë`-ja
-- thjesht hiqej. Ndërfaqja, kur perdoruesi shkruan emrin, e kthen `ë` ne `e`
-- dhe `ç` ne `c`. Me shkronja shqipe ne email, te dyja anet do te jepnin
-- emra te ndryshem. Tani perdorin te njejten rregull.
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
  v_user := lower(btrim(coalesce(
    nullif(v_meta->>'username', ''),
    split_part(new.email, '@', 1)
  )));

  -- E njejta rregull si ne frontend: shkronjat shqipe kthehen, nuk hiqen.
  v_user := translate(v_user, 'ëçËÇ', 'eceC');
  v_user := lower(v_user);
  v_user := regexp_replace(v_user, '[^a-z0-9._-]', '', 'g');

  if length(v_user) < 3 then
    v_user := 'user' || left(replace(new.id::text, '-', ''), 8);
  end if;
  v_user := left(v_user, 40);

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
