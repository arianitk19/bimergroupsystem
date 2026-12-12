/* ===================================================================
   Mbrojtja e administratorit te fundit
   ------------------------------------------------------------------
   Nje super_admin mund ta heqe rolin e vet ose ta çaktivizoje veten.
   Nese eshte i vetmi, sistemi mbetet pa asnje administrator dhe asnje
   nga panelet nuk e kthen dot rolin — rikuperimi kerkon SQL direkt ne
   baze. Kjo ndodhi realisht me 12.12.2026: roli i super adminit u
   ndryshua nga sesioni i tij dhe paneli i administrimit u mbyll.

   Ky trigger e ndalon ndryshimin vetem kur nuk mbetet asnje
   administrator tjeter aktiv. Me dy administratore, njeri e ndryshon
   tjetrin lirshem — kufizimi prek vetem te fundit.
   =================================================================== */

create or replace function app.guard_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
begin
  if old.role = 'super_admin'
     and (new.role is distinct from old.role or new.is_active = false) then

    if not exists (
      select 1 from public.profiles
       where role = 'super_admin' and is_active and id <> old.id
    ) then
      raise exception
        'Ky eshte administratori i fundit aktiv. Cakto nje administrator tjeter perpara se ta ndryshosh kete.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

comment on function app.guard_last_super_admin() is
  'Nuk lejon qe sistemi te mbetet pa asnje super_admin aktiv.';

drop trigger if exists guard_last_super_admin on public.profiles;
create trigger guard_last_super_admin
  before update on public.profiles
  for each row execute function app.guard_last_super_admin();

revoke all on function app.guard_last_super_admin() from public, anon, authenticated;
