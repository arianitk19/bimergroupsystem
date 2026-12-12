/* ===================================================================
   Fshirja e nje llogarie nga paneli i administratorit
   ------------------------------------------------------------------
   Rregulli i pronarit: nje perdorues me histori vizitash nuk fshihet
   kurre. Baza e zbaton kete vete — visits.profile_id, visit_comments
   .profile_id dhe orders.created_by kane "on delete restrict" — por
   nje gabim i papritur ne nderfaqe eshte pervoje e keqe. Prandaj ky
   funksion e kontrollon paraprakisht dhe shpjegon shqip pse nuk behet.

   Fshirja ndodh te auth.users; profili bie vete me kaskade. Keshtu
   nuk mbetet nje llogari pa profil qe kycet e ngec ne bosh.
   =================================================================== */

create or replace function public.admin_delete_user(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, app, auth, pg_temp
as $$
declare
  v_rol  public.user_role;
  v_viz  integer;
  v_kom  integer;
  v_por  integer;
begin
  if not app.is_super_admin() then
    raise exception 'Vetem administratori i fshin llogarite.' using errcode = '42501';
  end if;

  if p_id = auth.uid() then
    raise exception 'Nuk e fshin dot llogarine tende.' using errcode = '42501';
  end if;

  select role into v_rol from public.profiles where id = p_id;
  if v_rol is null then
    raise exception 'Llogaria nuk u gjet.' using errcode = 'P0002';
  end if;

  if v_rol = 'super_admin' and not exists (
       select 1 from public.profiles
        where role = 'super_admin' and is_active and id <> p_id
     ) then
    raise exception 'Ky eshte administratori i fundit aktiv.' using errcode = 'P0001';
  end if;

  select count(*) into v_viz from public.visits        where profile_id = p_id;
  select count(*) into v_kom from public.visit_comments where profile_id = p_id;
  select count(*) into v_por from public.orders         where created_by = p_id;

  if v_viz > 0 or v_kom > 0 or v_por > 0 then
    raise exception
      'Kjo llogari ka histori pune (% vizita, % komente, % porosi) dhe nuk fshihet. Caktivizoje ne vend te saj.',
      v_viz, v_kom, v_por
      using errcode = 'P0001';
  end if;

  delete from auth.users where id = p_id;
end;
$$;

comment on function public.admin_delete_user(uuid) is
  'Fshin nje llogari pa histori pune. Me histori, kerkon caktivizim.';

revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
