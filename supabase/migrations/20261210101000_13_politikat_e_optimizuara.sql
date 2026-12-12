-- =====================================================================
-- BIMER GROUP SYSTEM — 13: Rishkrim i politikave RLS
-- =====================================================================
-- Performance Advisor nxori dy klasa problemesh:
--
--   1. "Auth RLS Initialization Plan" — `auth.uid()` dhe funksionet e
--      skemes `app` therriteshin nje here per rresht. Te mbeshtjella ne
--      `(select ...)`, Postgres i llogarit nje here per query.
--
--   2. "Multiple Permissive Policies" — nje tabele me nje politike
--      `for all` dhe nje `for select` ka dy politika per lexim, dhe te
--      dyja ekzekutohen. Tani ka nje politike te vetme per tabele dhe
--      veprim.
--
-- Rregullat e autorizimit nuk ndryshojne. Vetem forma e tyre.

-- ---------------------------------------------------- heqja e te vjetrave
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public'
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- =====================================================================
-- Referencat e perbashketa: i lexojne te gjithe, i ndryshon admini
-- =====================================================================
create policy regions_select on public.regions for select to authenticated using (true);
create policy regions_insert on public.regions for insert to authenticated with check ((select app.is_super_admin()));
create policy regions_update on public.regions for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy regions_delete on public.regions for delete to authenticated using ((select app.is_super_admin()));

create policy client_types_select on public.client_types for select to authenticated using (true);
create policy client_types_insert on public.client_types for insert to authenticated with check ((select app.is_super_admin()));
create policy client_types_update on public.client_types for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy client_types_delete on public.client_types for delete to authenticated using ((select app.is_super_admin()));

-- =====================================================================
-- Terrenet dhe planet
-- Distributori i sheh te gjitha, sepse i duhen per te filtruar porosite.
-- =====================================================================
create policy territories_select on public.territories for select to authenticated
  using ((select app.is_distributor()) or id in (select app.accessible_territory_ids()));
create policy territories_insert on public.territories for insert to authenticated with check ((select app.is_super_admin()));
create policy territories_update on public.territories for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy territories_delete on public.territories for delete to authenticated using ((select app.is_super_admin()));

create policy route_plans_select on public.route_plans for select to authenticated
  using ((select app.is_distributor()) or territory_id in (select app.accessible_territory_ids()));
create policy route_plans_insert on public.route_plans for insert to authenticated with check ((select app.is_super_admin()));
create policy route_plans_update on public.route_plans for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy route_plans_delete on public.route_plans for delete to authenticated using ((select app.is_super_admin()));

-- =====================================================================
-- Klientet
-- `created_by` ne leximin: pika e sapokrijuar nuk eshte ende ne asnje
-- plan, dhe pa te `insert ... returning` i agjentit deshton.
-- =====================================================================
create policy clients_select on public.clients for select to authenticated
  using (
    (select app.is_super_admin())
    or id in (select app.accessible_client_ids())
    or created_by = (select auth.uid())
    or ((select app.is_distributor()) and exists (select 1 from public.orders o where o.client_id = clients.id))
  );
create policy clients_insert on public.clients for insert to authenticated
  with check ((select app.current_role()) in ('agjent','menaxher','super_admin'));
create policy clients_update on public.clients for update to authenticated
  using ((select app.is_super_admin()) or id in (select app.accessible_client_ids()) or created_by = (select auth.uid()))
  with check ((select app.is_super_admin()) or id in (select app.accessible_client_ids()) or created_by = (select auth.uid()));
-- Fshirja fizike nuk lejohet per askend: perdoret `deleted_at`.
create policy clients_delete on public.clients for delete to authenticated using (false);

create policy client_locations_select on public.client_locations for select to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor()) or client_id in (select app.accessible_client_ids()));
create policy client_locations_insert on public.client_locations for insert to authenticated
  with check ((select app.is_super_admin()) or client_id in (select app.accessible_client_ids()));
create policy client_locations_update on public.client_locations for update to authenticated
  using ((select app.is_super_admin()) or client_id in (select app.accessible_client_ids()))
  with check ((select app.is_super_admin()) or client_id in (select app.accessible_client_ids()));
create policy client_locations_delete on public.client_locations for delete to authenticated using (false);

create policy rpc_select on public.route_plan_clients for select to authenticated
  using ((select app.is_super_admin()) or route_plan_id in (select app.accessible_route_plan_ids()));
create policy rpc_insert on public.route_plan_clients for insert to authenticated
  with check ((select app.is_super_admin()) or route_plan_id in (select app.accessible_route_plan_ids()));
create policy rpc_update on public.route_plan_clients for update to authenticated
  using ((select app.is_super_admin()) or route_plan_id in (select app.accessible_route_plan_ids()))
  with check ((select app.is_super_admin()) or route_plan_id in (select app.accessible_route_plan_ids()));
create policy rpc_delete on public.route_plan_clients for delete to authenticated using (false);

-- =====================================================================
-- Profilet
-- Nje politike e vetme per veprim: vetja OSE admini. Kolonat e
-- privilegjuara mbrohen nga triggeri `profiles_guard_privileges`.
-- =====================================================================
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select app.is_super_admin()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select app.is_super_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select app.is_super_admin()))
  with check (id = (select auth.uid()) or (select app.is_super_admin()));
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select app.is_super_admin()));

create policy assignments_select on public.user_assignments for select to authenticated
  using (profile_id = (select auth.uid()) or (select app.is_super_admin()));
create policy assignments_insert on public.user_assignments for insert to authenticated with check ((select app.is_super_admin()));
create policy assignments_update on public.user_assignments for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy assignments_delete on public.user_assignments for delete to authenticated using ((select app.is_super_admin()));

-- =====================================================================
-- Vizitat
-- Historiku i kater vizitave kerkon qe agjenti te shohe edhe vizitat e
-- kolegeve per te njejten pike brenda terreneve te veta.
-- =====================================================================
create policy visits_select on public.visits for select to authenticated
  using ((select app.is_super_admin()) or profile_id = (select auth.uid()) or client_id in (select app.accessible_client_ids()));
create policy visits_insert on public.visits for insert to authenticated
  with check (profile_id = (select auth.uid()) and (select app.current_role()) in ('agjent','menaxher','super_admin'));
-- Viziten e mbyll vetem ai qe e hapi.
create policy visits_update on public.visits for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy visits_delete on public.visits for delete to authenticated using (false);

create policy visit_comments_select on public.visit_comments for select to authenticated
  using (
    (select app.is_super_admin())
    or client_id in (select app.accessible_client_ids())
    or ((select app.is_distributor()) and is_for_distribution)
  );
create policy visit_comments_insert on public.visit_comments for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy visit_comments_update on public.visit_comments for update to authenticated
  using (profile_id = (select auth.uid()) or (select app.is_super_admin()))
  with check (profile_id = (select auth.uid()) or (select app.is_super_admin()));
create policy visit_comments_delete on public.visit_comments for delete to authenticated using (false);

-- =====================================================================
-- Porosite
-- Distributori e prek vetem gjendjen e distribuimit; kolonat e tjera
-- i mbron triggeri `orders_guard_fields`.
-- =====================================================================
create policy orders_select on public.orders for select to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor())
         or created_by = (select auth.uid()) or client_id in (select app.accessible_client_ids()));
create policy orders_insert on public.orders for insert to authenticated
  with check (created_by = (select auth.uid()) and (select app.current_role()) in ('agjent','menaxher','super_admin'));
create policy orders_update on public.orders for update to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor()) or created_by = (select auth.uid()))
  with check ((select app.is_super_admin()) or (select app.is_distributor()) or created_by = (select auth.uid()));
create policy orders_delete on public.orders for delete to authenticated using (false);

create policy order_items_select on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy order_items_insert on public.order_items for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_id));
create policy order_items_update on public.order_items for update to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id))
  with check (exists (select 1 from public.orders o where o.id = order_id));
create policy order_items_delete on public.order_items for delete to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy order_history_select on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- =====================================================================
-- Auditimi, njoftimet dhe importi
-- =====================================================================
create policy audit_select on public.audit_logs for select to authenticated using ((select app.is_super_admin()));

create policy notifications_select on public.notifications for select to authenticated
  using (profile_id = (select auth.uid()) or (select app.is_super_admin()));
create policy notifications_insert on public.notifications for insert to authenticated
  with check (profile_id = (select auth.uid()) or (select app.is_super_admin()));
create policy notifications_update on public.notifications for update to authenticated
  using (profile_id = (select auth.uid()) or (select app.is_super_admin()))
  with check (profile_id = (select auth.uid()) or (select app.is_super_admin()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (profile_id = (select auth.uid()) or (select app.is_super_admin()));

create policy import_batches_select on public.import_batches for select to authenticated using ((select app.is_super_admin()));
create policy import_batches_insert on public.import_batches for insert to authenticated with check ((select app.is_super_admin()));
create policy import_batches_update on public.import_batches for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy import_batches_delete on public.import_batches for delete to authenticated using ((select app.is_super_admin()));

create policy import_rows_select on public.import_rows for select to authenticated using ((select app.is_super_admin()));
create policy import_rows_insert on public.import_rows for insert to authenticated with check ((select app.is_super_admin()));
create policy import_rows_update on public.import_rows for update to authenticated using ((select app.is_super_admin())) with check ((select app.is_super_admin()));
create policy import_rows_delete on public.import_rows for delete to authenticated using ((select app.is_super_admin()));
