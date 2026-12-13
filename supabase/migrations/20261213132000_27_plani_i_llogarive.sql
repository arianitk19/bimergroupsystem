/* ===================================================================
   Pamja e plote e llogarive per administratoren
   ------------------------------------------------------------------
   Skeda "Perdoruesit" listonte vetem profilet, dhe profili lind vetem
   kur llogaria krijohet. Pra dhjete personat e planifikuar ishin te
   padukshem: Njomza nuk kishte nga t'ia niste.

   Ky funksion i bashkon te dyja: planin (app.account_plan, qe nuk
   ekspozohet nga PostgREST) dhe gjendjen reale te llogarise.
   =================================================================== */

create or replace function public.account_plan_status()
returns table (
  username    text,
  first_name  text,
  last_name   text,
  role        public.user_role,
  region_name text,
  ka_llogari  boolean
)
language sql
stable
security definer
set search_path = public, app, pg_temp
as $$
  select ap.username,
         ap.first_name,
         ap.last_name,
         ap.role,
         ap.region_name,
         exists (select 1 from public.profiles p where p.username = ap.username)
  from app.account_plan ap
  where app.is_super_admin()          -- askush tjeter nuk merr asgje
  order by case ap.role
             when 'super_admin' then 1 when 'menaxher' then 2
             when 'agjent' then 3 else 4 end,
           ap.username;
$$;

comment on function public.account_plan_status() is
  'Plani i llogarive bashke me gjendjen reale. Vetem super admini.';

revoke all on function public.account_plan_status() from public, anon;
grant execute on function public.account_plan_status() to authenticated;
