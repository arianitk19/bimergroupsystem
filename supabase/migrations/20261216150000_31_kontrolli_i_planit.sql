-- =====================================================================
-- 31. Kontrolli i planit per funksionin Edge.
--
-- Funksioni `llogarite` e pyeste `app.account_plan` drejtpersedrejti permes
-- PostgREST. Por skema `app` nuk ekspozohet nga API-ja — me qellim, sepse
-- aty rrine ndihmesit e brendshem. Pyetja nuk kthente kurre asgje, dhe
-- perdoruesi shihte "Ky perdorues nuk eshte ne planin e llogarive" per nje
-- person qe ishte fare mire ne plan.
--
-- Zgjidhja nuk eshte hapja e skemes `app`, qe do ta zgjeronte siperfaqen e
-- API-se pa nevoje. Eshte kjo dritare e vogel ne `public`: kthen vetem po
-- ose jo, dhe e thërret vetem roli i sherbimit.
-- =====================================================================

create or replace function public.plani_ka_perdoruesin(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, app, pg_temp
as $$
  select exists (
    select 1 from app.account_plan
    where username = lower(btrim(p_username))
  );
$$;

comment on function public.plani_ka_perdoruesin(text) is
  'A eshte ky emer perdoruesi ne planin e llogarive. Vetem service_role.';

revoke all on function public.plani_ka_perdoruesin(text) from public;
revoke all on function public.plani_ka_perdoruesin(text) from anon, authenticated;
grant execute on function public.plani_ka_perdoruesin(text) to service_role;
