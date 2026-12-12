/* ===================================================================
   Shtresa e lokacionit
   ------------------------------------------------------------------
   Gjendja para kesaj: 2.572 pika nga 2.572 pa asnje koordinate. Butoni
   "Hap ne harte" ekziston ne panelin e agjentit dhe te distributorit,
   por eshte i kushtezuar me latitude && longitude — pra nuk i del
   askujt, kurre. Navigim nuk ka.

   Gjeokodimi i 2.572 adresave do te jepte rezultate te dobeta: shume
   pika jane fshatra pa adrese te sakte. Zgjidhja e sakte eshte terreni,
   dhe tabela ishte ndertuar per te qe ne fillim — location_status,
   verified_by, verified_at rrine te paperdorura.

   Tri rruge, nga me e lira te me e sakta:

   1. check_in e mbush vete koordinaten kur pika s'ka ende nje, duke
      perdorur GPS-in qe tashme merret per viziten. Zero prekje shtese.
      Mbetet 'paverifikuar': eshte vendi ku qendroi agjenti, jo nje
      pohim i tij.
   2. add_plan_client e merr GPS-in kur agjenti shton pike te re — ai
      qendron para dyqanit pikerisht ne ate moment.
   3. set_client_location: agjenti shtyp "Ruaje lokacionin" duke qene
      te dera. Kjo kalon ne 'verifikuar', me emrin dhe daten.

   Rruga 1 nuk duhet te prishe kurre nje check-in. Prandaj eshte ne nje
   bllok me exception te vetin: nese shkruarja e lokacionit deshton per
   çfaredo arsye, vizita regjistrohet njesoj.
   =================================================================== */

/* ---- 1. Agjenti pohon lokacionin e pikes, duke qene aty ------------ */
create or replace function public.set_client_location(
  p_client_id uuid,
  p_lat       double precision,
  p_lng       double precision
)
returns void
language plpgsql
security invoker                 -- RLS vendos nese kjo pike i takon atij
set search_path = public, app
as $$
declare
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Nuk u mor pozicioni. Kontrollo lejen e vendndodhjes.'
      using errcode = '22023';
  end if;

  insert into public.client_locations
         (client_id, latitude, longitude, location_status, verified_by, verified_at)
  values (p_client_id, p_lat, p_lng, 'verifikuar', auth.uid(), now())
  on conflict (client_id) do update
     set latitude        = excluded.latitude,
         longitude       = excluded.longitude,
         location_status = 'verifikuar',
         verified_by     = auth.uid(),
         verified_at     = now();
end;
$$;

comment on function public.set_client_location(uuid, double precision, double precision) is
  'Agjenti pohon koordinaten e pikes duke qene ne terren. Kalon ne verifikuar.';

revoke all on function public.set_client_location(uuid, double precision, double precision)
  from public, anon;
grant execute on function public.set_client_location(uuid, double precision, double precision)
  to authenticated, service_role;


/* ---- 2. check_in e mbush koordinaten kur ajo mungon ---------------- */
/* I njejti trup si me pare, plus blloku i lokacionit ne fund. Ai bllok
   ka exception-in e vet: nje deshtim aty nuk e prish kurre viziten. */
create or replace function public.check_in(
  p_client_id     uuid,
  p_route_plan_id uuid default null,
  p_lat           double precision default null,
  p_lng           double precision default null
)
returns uuid
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_role public.user_role;
  v_id   uuid;
begin
  select role into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  if exists (select 1 from public.visits
             where client_id = p_client_id and profile_id = auth.uid()
               and status = 'ne_proces') then
    raise exception 'Kjo pike e ka nje vizite te hapur. Mbylle me Check-out.'
      using errcode = 'P0001';
  end if;

  insert into public.visits (client_id, route_plan_id, profile_id, actor_role,
                             check_in_lat, check_in_lng)
  values (p_client_id, p_route_plan_id, auth.uid(), v_role, p_lat, p_lng)
  returning id into v_id;

  /* Pika merr koordinaten e saj te pare falas, nga GPS-i i check-in-it.
     Vetem kur nuk ka ende nje: nje koordinate e pohuar nuk mbishkruhet
     kurre nga nje e automatizuar. */
  if p_lat is not null and p_lng is not null then
    begin
      insert into public.client_locations (client_id, latitude, longitude)
      values (p_client_id, p_lat, p_lng)
      on conflict (client_id) do update
         set latitude  = excluded.latitude,
             longitude = excluded.longitude
       where client_locations.latitude is null
          or client_locations.longitude is null;
    exception when others then
      null;   -- vizita eshte me e rendesishme se koordinata
    end;
  end if;

  return v_id;
end;
$$;

comment on function public.check_in(uuid, uuid, double precision, double precision) is
  'Hap viziten dhe, nese pika s''ka koordinate, ia vendos nga GPS-i i agjentit.';


/* ---- 3. Pika e re e krijuar ne terren merr GPS-in e atij çasti ----- */
/* Firma ndryshon, prandaj e vjetra hiqet: dy variante me te njejtin emer
   do ta benin PostgREST-in te paqarte kur thirrja vjen me kater emra. */
drop function if exists public.add_plan_client(uuid, text, text, text);

create or replace function public.add_plan_client(
  p_route_plan_id uuid,
  p_name          text,
  p_type_code     text default null,
  p_address       text default null,
  p_lat           double precision default null,
  p_lng           double precision default null
)
returns uuid
language plpgsql security invoker
set search_path = public, app
as $$
declare
  v_client uuid;
  v_order  numeric(12,4);
  v_name   text := nullif(btrim(p_name), '');
begin
  if v_name is null then
    raise exception 'Emri i pikës nuk mund të jetë bosh.' using errcode = '22023';
  end if;

  insert into public.clients (name, type_code, added_by_agent)
  values (v_name, nullif(btrim(p_type_code), ''), true)
  returning id into v_client;

  select coalesce(max(display_order), 0) + 1
    into v_order
    from public.route_plan_clients
   where route_plan_id = p_route_plan_id;

  insert into public.route_plan_clients (route_plan_id, client_id, display_order)
  values (p_route_plan_id, v_client, v_order);

  /* Me pare rreshti i lokacionit krijohej vetem nese jepej adresa, dhe
     pa koordinate. Tani krijohet sa here ka adrese ose pozicion — dhe
     momenti kur agjenti shton piken eshte momenti kur ai qendron para saj. */
  if nullif(btrim(p_address), '') is not null
     or (p_lat is not null and p_lng is not null) then
    insert into public.client_locations (client_id, address_text, latitude, longitude)
    values (v_client, nullif(btrim(p_address), ''), p_lat, p_lng);
  end if;

  return v_client;
end;
$$;

comment on function public.add_plan_client(uuid, text, text, text, double precision, double precision) is
  'Shton nje pike te re ne planin e dites, me koordinaten e çastit nese ka.';

revoke all on function
  public.add_plan_client(uuid, text, text, text, double precision, double precision)
  from public, anon;
grant execute on function
  public.add_plan_client(uuid, text, text, text, double precision, double precision)
  to authenticated, service_role;
