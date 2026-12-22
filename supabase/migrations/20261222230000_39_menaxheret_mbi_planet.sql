-- ===================================================================
-- 39. Menaxheret: te gjitha terrenet, por vetem mbi planet
-- -------------------------------------------------------------------
-- Dy menaxhere, kater terrene, dhe asnje dosje e kompanise nuk thote se
-- kush i mbulon. U kerkua qe te dyja te shohin dhe te menaxhojne
-- gjithçka — pra ndarja nuk behet fare.
--
-- Qasja nuk jepet me rreshta ne user_assignments, edhe pse do te
-- funksiononte sot: ato jane te dhena, dhe nje menaxhere e re e punesuar
-- vitin tjeter do te hynte pa to, pa qe askush ta vinte re pse. Jepet si
-- rregull te app.accessible_territory_ids(): roli menaxher i sheh te
-- gjitha terrenet, njesoj si super admini. Keshtu rregulli eshte aty ku
-- lexohet, jo i fshehur ne nje tabele qe duhet mbajtur mend.
--
-- Por "shohin gjithçka" nuk do te thote "mund te bejne gjithçka". Lista e
-- klienteve mbetet e administratores: menaxherja organizon planet,
-- rendit, cakton dite dhe sheh ecurine, ndersa shtimi dhe ndryshimi i
-- vete pikave nuk eshte puna e saj. Pa kete kufi, "qasje e plote ne kater
-- terrene" do te thoshte qe dy veta mund te prekin 2,572 klientet e
-- kompanise pa qe kjo te jete kerkuar kurre.
--
-- Agjenti NUK preket: ai vazhdon te shtoje pika te reja ne terren, sepse
-- pikerisht ai i gjen.
-- ===================================================================

create or replace function app.accessible_territory_ids()
returns setof uuid
language sql stable security definer
set search_path = public, app, pg_temp
as $$
  select t.id
  from public.territories t
  where app.is_super_admin()
     -- Menaxherja i sheh te gjitha terrenet, si super admini.
     or exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.is_active and p.role = 'menaxher'
        )
     or exists (
          select 1 from public.user_assignments ua
          where ua.profile_id = auth.uid()
            and (ua.territory_id = t.id or ua.region_id = t.region_id)
        )
     or exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.is_active and p.region_id = t.region_id
        )
$$;

-- ------------------------------------------------- klientet: jo menaxherja
drop policy if exists clients_insert on public.clients;
create policy clients_insert on public.clients for insert to authenticated
  with check ((select app.current_role()) in ('agjent','super_admin'));

drop policy if exists clients_update on public.clients;
create policy clients_update on public.clients for update to authenticated
  using (
    (select app.is_super_admin())
    or ((select app.current_role()) <> 'menaxher'
        and (id in (select app.accessible_client_ids())
             or created_by = (select auth.uid())))
  )
  with check (
    (select app.is_super_admin())
    or ((select app.current_role()) <> 'menaxher'
        and (id in (select app.accessible_client_ids())
             or created_by = (select auth.uid())))
  );

do $v$
declare n int;
begin
  select count(*) into n from pg_policies
   where schemaname='public' and tablename='clients'
     and policyname in ('clients_insert','clients_update');
  if n <> 2 then raise exception 'Migrimi 39: politikat e klienteve nuk u rikrijuan (%)', n; end if;
end $v$;
