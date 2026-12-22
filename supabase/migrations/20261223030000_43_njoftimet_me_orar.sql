-- ===================================================================
-- 43. Njoftimet qe i nis ora, jo nje ngjarje
-- -------------------------------------------------------------------
-- Tri funksione, te therritura nga planifikuesi. Asnje prej tyre nuk
-- dergon gje: vetem shkruajne ne radhe, dhe rregullat e migrimit 41
-- vendosin nese dalin vertet. Keshtu nje njoftim i mengjesit qe nuk u
-- dergua dot deri ne mbremje vdes vete, pa pasur nevoje qe secili
-- funksion ta dije kete.
--
-- Nje gjetje nga te dhenat qe e formesoi tekstin: kolona `workday`
-- ekziston vetem per Prishtinen. Terrenet e tjera nuk e kane planin e
-- lidhur me diten e javes — agjenti e zgjedh vete. Prandaj njoftimi i
-- mengjesit nuk mund ta thote te njejten gje per te gjithe: aty ku dita
-- dihet, e thote; aty ku jo, nuk shpik nje plan qe nuk ekziston.
-- ===================================================================

-- ------------------------------------------- 07:30 — plani i mengjesit
create or replace function public.njofto_mengjesin()
returns integer
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  r record;
  v_dita text;
  n integer := 0;
begin
  v_dita := case extract(isodow from (now() at time zone 'Europe/Belgrade'))
              when 1 then 'hane' when 2 then 'marte' when 3 then 'merkure'
              when 4 then 'enjte' when 5 then 'premte' else null end;

  for r in
    select p.id, p.region_id,
           (select rp.original_title from public.route_plans rp
             join public.territories t on t.id = rp.territory_id
            where t.region_id = p.region_id and rp.is_active
              and v_dita is not null and rp.workday = v_dita
            limit 1) as plani,
           (select count(*) from public.route_plans rp
             join public.territories t on t.id = rp.territory_id
             join public.route_plan_clients rc on rc.route_plan_id = rp.id
            where t.region_id = p.region_id and rp.is_active
              and rc.removed_at is null
              and v_dita is not null and rp.workday = v_dita) as sa
    from public.profiles p
    where p.role = 'agjent' and p.is_active
  loop
    if r.plani is not null and r.sa > 0 then
      perform app.shto_njoftim(r.id, 'plani_i_dites', 'Plani i ditës',
        'Sot: ' || r.plani || ' — ' || r.sa || ' pika.', '/app.html');
    else
      -- Aty ku dita nuk eshte e lidhur me planin, nuk shpikim nje plan.
      perform app.shto_njoftim(r.id, 'plani_i_dites', 'Mirëmëngjes',
        'Hap aplikacionin për të zgjedhur planin e ditës.', '/app.html');
    end if;
    n := n + 1;
  end loop;
  return n;
end $f$;

-- ------------------------------- çdo 15 min — vizita e harruar e hapur
-- Kujtesa vjen nje here per vizite, jo çdo 15 minuta: nje agjent qe merr
-- te njejten kujtese katër herë në orë meson ta shperfille.
create or replace function public.njofto_vizitat_e_hapura(p_ore numeric default 1)
returns integer
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  r record;
  n integer := 0;
begin
  for r in
    select v.id, v.profile_id, c.name
    from public.visits v
    join public.clients c on c.id = v.client_id
    where v.status = 'ne_proces'
      and v.check_in_at < now() - make_interval(secs => (p_ore * 3600)::int)
      and not exists (
        select 1 from public.notifications nf
         where nf.profile_id = v.profile_id
           and nf.kind = 'vizite_e_hapur'
           and nf.link = '/app.html?vizita=' || v.id::text)
  loop
    perform app.shto_njoftim(r.profile_id, 'vizite_e_hapur', 'Vizitë e hapur',
      coalesce(r.name,'Një pikë') || ' — vizita është ende e hapur. Mbylle kur të dalësh.',
      '/app.html?vizita=' || r.id::text);
    n := n + 1;
  end loop;
  return n;
end $f$;

-- ------------------------------------------ 19:00 — permbledhja e dites
create or replace function public.njofto_mbremjen()
returns integer
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  r record;
  v_sot date := (now() at time zone 'Europe/Belgrade')::date;
  n integer := 0;
  v_pa text := '';
  v_kush uuid;
begin
  for r in
    select p.id, coalesce(p.first_name, p.username) as emri,
           (select count(*) from public.visits v
             where v.profile_id = p.id and v.visit_date = v_sot
               and v.status = 'perfunduar') as bere
    from public.profiles p
    where p.role = 'agjent' and p.is_active
  loop
    if r.bere = 0 then
      -- Agjenti qe s'ka dale fare sot nuk merr nje numer; e merr admini.
      v_pa := v_pa || case when v_pa = '' then '' else ', ' end || r.emri;
    else
      perform app.shto_njoftim(r.id, 'permbledhja', 'Dita jote',
        'Sot mbylle ' || r.bere || ' vizita. Faleminderit.', '/app.html');
      n := n + 1;
    end if;
  end loop;

  if v_pa <> '' then
    for v_kush in
      select id from public.profiles where role in ('super_admin','menaxher') and is_active
    loop
      perform app.shto_njoftim(v_kush, 'pa_dale', 'Pa vizita sot',
        'Sot nuk ka asnjë vizitë të mbyllur: ' || v_pa || '.', '/app.html');
      n := n + 1;
    end loop;
  end if;
  return n;
end $f$;

revoke all on function public.njofto_mengjesin()            from public, anon, authenticated;
revoke all on function public.njofto_vizitat_e_hapura(numeric) from public, anon, authenticated;
revoke all on function public.njofto_mbremjen()             from public, anon, authenticated;

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public'
     and p.proname in ('njofto_mengjesin','njofto_vizitat_e_hapura','njofto_mbremjen');
  if n <> 3 then raise exception 'Migrimi 43: funksionet mungojne (%)', n; end if;
end $v$;
