/* ===================================================================
   Menaxheri sheh njerezit e rajonit te vet
   ------------------------------------------------------------------
   profiles_select lejonte vetem veten dhe super adminin. Pra nje
   menaxhere qe mbikeqyr agjentet e rajonit nuk i lexonte dot emrat e
   tyre: kudo ku duhej te dukej "kush e vizitoi kete pike", do te mbetej
   bosh. Boshllek i fjetur — nuk shihej sot sepse menaxheret ende s'kane
   rajon — por do te dilte diten e pare qe ato nisin punen.

   Zgjerimi eshte i ngushte me qellim: vetem menaxheri, vetem profilet e
   rajonit te vet. Agjenti vazhdon te shohe veten dhe askend tjeter —
   emrat e kolegeve nuk i duhen dhe nuk i takojne.

   Ndihmesi eshte security definer sepse nje politike mbi profiles qe
   pyet vete profiles do te hynte ne cikel te pafund.
   =================================================================== */

create or replace function app.is_menaxher()
returns boolean
language sql stable security definer
set search_path = public, app, pg_temp
as $$ select coalesce(app.current_role() = 'menaxher', false) $$;

create or replace function app.my_region()
returns uuid
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select p.region_id from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

comment on function app.my_region() is
  'Rajoni i perdoruesit aktual. Definer: perdoret brenda politikave te profiles.';

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select app.is_super_admin())
    or (
      (select app.is_menaxher())
      and region_id is not null
      and region_id = (select app.my_region())
    )
  );

revoke all on function app.is_menaxher() from public, anon;
revoke all on function app.my_region()  from public, anon;
grant execute on function app.is_menaxher() to authenticated, service_role;
grant execute on function app.my_region()   to authenticated, service_role;
