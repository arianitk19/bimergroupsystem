-- =====================================================================
-- BIMER GROUP SYSTEM — 22: Cilësia e të dhënave dhe dy raporte
-- =====================================================================
-- Importi i kater Excel-ave la 183 pika te shenuara si dublikate: i njejti
-- emer dy here brenda te njejtit plan. Nuk u fshine, sepse mund te jene dy
-- dyqane te vertete me te njejtin emer. Vendimi eshte i administratorit,
-- prandaj i duhet nje ekran ku t'i shohe krah per krah.
--
-- Shtohen edhe dy raporte qe mungonin: mbulimi sipas terrenit, dhe lista e
-- pikave qe nuk jane vizituar fare ne interval — raporti me i vlefshem per
-- nje biznes shitjeje.

-- ---------------------------------------------------------------------
-- Numrat e cilesise.
-- ---------------------------------------------------------------------
create or replace function public.data_quality()
returns table (
  dublikate        integer,
  grupe_dublikate  integer,
  pa_adrese        integer,
  pa_lloj          integer,
  pa_koordinata    integer,
  pika_pa_plan     integer,
  gjithsej         integer
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    (select count(*) from public.route_plan_clients where flagged_duplicate
       and removed_at is null)::integer,
    (select count(*) from (
       select rpc.route_plan_id, c.name_normalized
       from public.route_plan_clients rpc
       join public.clients c on c.id = rpc.client_id
       where rpc.removed_at is null and c.deleted_at is null
         and coalesce(btrim(c.name_normalized), '') <> ''
       group by 1, 2 having count(*) > 1
     ) g)::integer,
    (select count(*) from public.clients c
      where c.deleted_at is null
        and not exists (select 1 from public.client_locations l
                        where l.client_id = c.id
                          and coalesce(btrim(l.address_text), '') <> ''))::integer,
    (select count(*) from public.clients
      where deleted_at is null and type_code is null)::integer,
    (select count(*) from public.clients c
      where c.deleted_at is null
        and not exists (select 1 from public.client_locations l
                        where l.client_id = c.id and l.latitude is not null))::integer,
    (select count(*) from public.clients c
      where c.deleted_at is null
        and not exists (select 1 from public.route_plan_clients r
                        where r.client_id = c.id and r.removed_at is null))::integer,
    (select count(*) from public.clients where deleted_at is null)::integer;
$$;

-- ---------------------------------------------------------------------
-- Grupet e dublikateve, nje rresht per pike, te renditura bashke.
-- ---------------------------------------------------------------------
create or replace function public.duplicate_groups(
  p_limit  integer default 20,
  p_offset integer default 0
)
returns table (
  grup                 text,
  plan_id              uuid,
  plan_title           text,
  territory_name       text,
  route_plan_client_id uuid,
  client_id            uuid,
  original_nr          integer,
  name                 text,
  address_text         text,
  type_code            text,
  cooperation_status   public.cooperation_status,
  vizita               integer,
  porosi               integer
)
language sql stable security invoker
set search_path = public, app
as $$
  with grupet as (
    select rpc.route_plan_id, c.name_normalized,
           row_number() over (order by min(c.name), rpc.route_plan_id) as rn
    from public.route_plan_clients rpc
    join public.clients c on c.id = rpc.client_id
    where rpc.removed_at is null and c.deleted_at is null
      and coalesce(btrim(c.name_normalized), '') <> ''
    group by 1, 2
    having count(*) > 1
  ),
  zgjedhur as (
    select * from grupet
    order by rn
    limit greatest(p_limit, 1) offset greatest(p_offset, 0)
  )
  select
    g.route_plan_id::text || '|' || g.name_normalized,
    rp.id, rp.original_title, t.name,
    rpc.id, c.id, rpc.original_nr, c.name, cl.address_text, c.type_code,
    c.cooperation_status,
    (select count(*) from public.visits v where v.client_id = c.id)::integer,
    (select count(*) from public.orders o where o.client_id = c.id)::integer
  from zgjedhur g
  join public.route_plan_clients rpc on rpc.route_plan_id = g.route_plan_id
                                    and rpc.removed_at is null
  join public.clients c  on c.id = rpc.client_id
                        and c.name_normalized = g.name_normalized
                        and c.deleted_at is null
  join public.route_plans rp on rp.id = g.route_plan_id
  left join public.territories t on t.id = rp.territory_id
  left join public.client_locations cl on cl.client_id = c.id
  order by g.rn, rpc.original_nr nulls last, c.name;
$$;

-- ---------------------------------------------------------------------
-- Vendimi i administratorit per nje dublikate.
--   'ndryshe'  -> jane dy pika te vertete; shenja hiqet
--   'hiq'      -> pika largohet nga plani (jo fshirje e klientit)
-- ---------------------------------------------------------------------
create or replace function public.resolve_duplicate(
  p_route_plan_client_id uuid,
  p_vendim               text
)
returns text
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_klient uuid;
  v_vizita integer;
begin
  if not app.is_super_admin() then
    raise exception 'Vetëm administratori i zgjidh dublikatat.' using errcode = '42501';
  end if;

  select client_id into v_klient
  from public.route_plan_clients where id = p_route_plan_client_id;
  if v_klient is null then
    raise exception 'Pika nuk u gjet.' using errcode = 'P0002';
  end if;

  if p_vendim = 'ndryshe' then
    update public.route_plan_clients set flagged_duplicate = false
    where id = p_route_plan_client_id;
    return 'u shenua si pike e ndryshme';

  elsif p_vendim = 'hiq' then
    -- Historiku nuk prishet: pika largohet nga plani, klienti dhe vizitat e
    -- tij mbeten. Nje pike e vizituar nuk largohet pa vetedije.
    select count(*) into v_vizita from public.visits v where v.client_id = v_klient;
    if v_vizita > 0 then
      raise exception 'Kjo pikë ka % vizita të regjistruara dhe nuk largohet.', v_vizita
        using errcode = '22023';
    end if;
    update public.route_plan_clients
      set removed_at = now(), flagged_duplicate = false
    where id = p_route_plan_client_id;
    return 'u largua nga plani';
  end if;

  raise exception 'Vendim i panjohur.' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------
-- Mbulimi sipas terrenit.
-- ---------------------------------------------------------------------
create or replace function public.report_by_territory(
  p_nga date,
  p_deri date
)
returns table (
  territory_name text,
  region_name    text,
  pika           integer,
  vizituara      integer,
  mbulimi        integer,
  vizita         integer,
  porosi         integer
)
language sql stable security invoker
set search_path = public, app
as $$
  with pika as (
    select t.id, t.name as tname, r.name as rname, rpc.client_id
    from public.territories t
    join public.regions r on r.id = t.region_id
    join public.route_plans rp on rp.territory_id = t.id
    join public.route_plan_clients rpc on rpc.route_plan_id = rp.id
                                      and rpc.removed_at is null
    join public.clients c on c.id = rpc.client_id and c.deleted_at is null
  ),
  v as (
    select distinct client_id from public.visits
    where visit_date between p_nga and p_deri and status = 'perfunduar'
  )
  select
    p.tname, p.rname,
    count(distinct p.client_id)::integer,
    count(distinct v.client_id)::integer,
    case when count(distinct p.client_id) = 0 then 0
         else round(count(distinct v.client_id) * 100.0
                    / count(distinct p.client_id))::integer end,
    (select count(*) from public.visits vv
      where vv.client_id in (select client_id from pika p2 where p2.id = p.id)
        and vv.visit_date between p_nga and p_deri and vv.status = 'perfunduar')::integer,
    (select count(*) from public.orders oo
      where oo.client_id in (select client_id from pika p3 where p3.id = p.id)
        and oo.order_date between p_nga and p_deri)::integer
  from pika p
  left join v on v.client_id = p.client_id
  group by p.id, p.tname, p.rname
  order by 5, p.rname, p.tname;
$$;

-- ---------------------------------------------------------------------
-- Pikat qe nuk u vizituan fare ne interval.
-- ---------------------------------------------------------------------
create or replace function public.report_uncovered(
  p_nga  date,
  p_deri date,
  p_limit integer default 500
)
returns table (
  client_name      text,
  address_text     text,
  type_code        text,
  cooperation      public.cooperation_status,
  plan_title       text,
  territory_name   text,
  original_nr      integer,
  vizita_e_fundit  date
)
language sql stable security invoker
set search_path = public, app
as $$
  select
    c.name, cl.address_text, c.type_code, c.cooperation_status,
    rp.original_title, t.name, rpc.original_nr,
    (select max(v.visit_date) from public.visits v
      where v.client_id = c.id and v.status = 'perfunduar')
  from public.route_plan_clients rpc
  join public.clients c      on c.id = rpc.client_id and c.deleted_at is null
  join public.route_plans rp on rp.id = rpc.route_plan_id
  left join public.territories t      on t.id = rp.territory_id
  left join public.client_locations cl on cl.client_id = c.id
  where rpc.removed_at is null
    and not exists (
      select 1 from public.visits v
      where v.client_id = c.id and v.status = 'perfunduar'
        and v.visit_date between p_nga and p_deri)
  order by t.name nulls last, rp.original_title, rpc.original_nr nulls last
  limit least(greatest(p_limit, 1), 5000);
$$;

revoke all on function public.data_quality() from public, anon;
revoke all on function public.duplicate_groups(integer, integer) from public, anon;
revoke all on function public.resolve_duplicate(uuid, text) from public, anon;
revoke all on function public.report_by_territory(date, date) from public, anon;
revoke all on function public.report_uncovered(date, date, integer) from public, anon;
grant execute on function public.data_quality() to authenticated, service_role;
grant execute on function public.duplicate_groups(integer, integer) to authenticated, service_role;
grant execute on function public.resolve_duplicate(uuid, text) to authenticated, service_role;
grant execute on function public.report_by_territory(date, date) to authenticated, service_role;
grant execute on function public.report_uncovered(date, date, integer) to authenticated, service_role;
