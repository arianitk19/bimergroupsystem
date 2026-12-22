-- ===================================================================
-- 42. Ngjarjet qe e mbushin radhen e njoftimeve
-- -------------------------------------------------------------------
-- Dy lloje, me arsye te ndryshme teknike:
--
--   Te menjehershmet rrine ne trigger — porosi e re, koment i ndryshuar,
--   problem i shenuar. Nje trigger nuk anashkalohet nga nje rruge tjeter
--   kodi qe shkruan drejt ne tabele, dhe pikerisht keto jane ngjarjet ku
--   nje njoftim i humbur do te thote dikush pret pa e ditur se po pret.
--
--   Te orarshmet rrine ne funksione qe i therret planifikuesi — plani i
--   mengjesit, permbledhja e mbremjes, kujtesa per vizite te hapur. Keto
--   nuk kane ngjarje qe t'i nise: i nis ora.
--
-- Rregull i perbashket: askush nuk lajmerohet per veprimin e vet. Nje
-- agjent qe shkruan nje porosi nuk ka nevoje t'i thuhet qe e shkroi.
-- ===================================================================

-- ------------------------------------------------------ ndihmes i vogel
create or replace function app.shto_njoftim(
  p_profile uuid, p_kind text, p_title text, p_body text, p_link text default null)
returns void
language sql
security definer
set search_path = public, app
as $f$
  insert into public.notifications (profile_id, kind, title, body, link)
  select p_profile, p_kind, p_title, p_body, p_link
  where p_profile is not null
    and exists (select 1 from public.profiles p where p.id = p_profile and p.is_active);
$f$;

-- ===================================================== te menjehershmet

-- 1) Porosi e re -> distributoret
create or replace function public.njofto_porosine_e_re()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_emri text;
  v_kush uuid;
begin
  select c.name into v_emri from public.clients c where c.id = new.client_id;
  for v_kush in
    select id from public.profiles where role = 'distributor' and is_active
  loop
    -- Askush nuk lajmerohet per veprimin e vet.
    if v_kush <> coalesce(new.created_by, '00000000-0000-0000-0000-000000000000'::uuid) then
      perform app.shto_njoftim(v_kush, 'porosi_e_re', 'Porosi e re',
        coalesce(v_emri, 'Një pikë') || ' — porosi e re për shpërndarje.', '/app.html');
    end if;
  end loop;
  return new;
end $f$;

drop trigger if exists orders_njofto on public.orders;
create trigger orders_njofto
  after insert on public.orders
  for each row execute function public.njofto_porosine_e_re();

-- 2) Koment i ndryshuar -> distributoret
-- Vetem ata qe kane pasur arsye ta lexojne: nje koment i shenuar per
-- shperndarje. Perndryshe distributori do te merrte njoftim per çdo
-- ndreqje shkronje ne shenimet e brendshme te agjentit.
create or replace function public.njofto_komentin_e_ndryshuar()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_emri text;
  v_kush uuid;
begin
  if new.body is not distinct from old.body or not new.is_for_distribution then
    return new;
  end if;
  select c.name into v_emri from public.clients c where c.id = new.client_id;
  for v_kush in
    select id from public.profiles where role = 'distributor' and is_active
  loop
    if v_kush <> new.profile_id then
      perform app.shto_njoftim(v_kush, 'koment_i_ndryshuar', 'Shënimi u ndryshua',
        coalesce(v_emri, 'Një pikë') || ' — agjenti e ndryshoi shënimin: ' ||
        left(btrim(new.body), 90), '/app.html');
    end if;
  end loop;
  return new;
end $f$;

drop trigger if exists visit_comments_njofto on public.visit_comments;
create trigger visit_comments_njofto
  after update on public.visit_comments
  for each row execute function public.njofto_komentin_e_ndryshuar();

-- 3) Plani i dites u mbyll -> administratoret dhe menaxheret
-- Kontrollohet pas çdo vizite te perfunduar: nese nuk mbetet asnje pike
-- pa u vizituar sot ne ate plan, dita mbaroi.
create or replace function public.njofto_planin_e_mbyllur()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_mbeten int;
  v_plani  text;
  v_agjenti text;
  v_kush   uuid;
begin
  -- old.status eshte enum: coalesce(old.status, '') provon ta ktheje
  -- tekstin bosh ne ate enum dhe e rrezon çdo perditesim vizite. Perdoret
  -- "is not distinct from", qe e mban null-in pa e kthyer ne tekst.
  if new.status <> 'perfunduar' or old.status is not distinct from 'perfunduar' then
    return new;
  end if;
  if new.route_plan_id is null then return new; end if;

  select count(*) into v_mbeten
    from public.route_plan_clients rpc
   where rpc.route_plan_id = new.route_plan_id
     and rpc.removed_at is null
     and not exists (
       select 1 from public.visits v
        where v.client_id = rpc.client_id
          and v.route_plan_id = rpc.route_plan_id
          and v.visit_date = new.visit_date
          and v.status = 'perfunduar');

  if v_mbeten > 0 then return new; end if;

  -- original_title, jo name: tabela route_plans nuk ka kolone `name`, dhe
  -- nje gabim ketu nuk do te dukej ne asnje test qe nuk e mbaron nje plan
  -- te tere — do te dilte ne terren, duke i bllokuar agjentit check-out-in
  -- e vizites se fundit te dites.
  select rp.original_title into v_plani
    from public.route_plans rp where rp.id = new.route_plan_id;
  select coalesce(p.first_name, p.username) into v_agjenti
    from public.profiles p where p.id = new.profile_id;

  for v_kush in
    select id from public.profiles
     where role in ('super_admin','menaxher') and is_active and id <> new.profile_id
  loop
    perform app.shto_njoftim(v_kush, 'plani_u_mbyll', 'Plani u mbyll',
      coalesce(v_agjenti,'Agjenti') || ' e mbaroi ' || coalesce(v_plani,'planin') || '.',
      '/app.html');
  end loop;
  return new;
end $f$;

drop trigger if exists visits_njofto_plan on public.visits;
create trigger visits_njofto_plan
  after update on public.visits
  for each row execute function public.njofto_planin_e_mbyllur();

do $v$
declare n int;
begin
  select count(*) into n from pg_trigger
   where tgname in ('orders_njofto','visit_comments_njofto','visits_njofto_plan');
  if n <> 3 then raise exception 'Migrimi 42: triggerat mungojne (%)', n; end if;
end $v$;
