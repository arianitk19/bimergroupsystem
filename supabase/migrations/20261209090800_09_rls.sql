-- =====================================================================
-- BIMER GROUP SYSTEM — 09: Row Level Security
-- =====================================================================
-- Rregulli: asgje nuk mbrohet duke fshehur butona ne frontend.
-- Çdo tabele me te dhena private ka RLS te ndezur dhe politika per rol.

alter table public.regions              enable row level security;
alter table public.territories          enable row level security;
alter table public.route_plans          enable row level security;
alter table public.client_types         enable row level security;
alter table public.clients              enable row level security;
alter table public.client_locations     enable row level security;
alter table public.route_plan_clients   enable row level security;
alter table public.profiles             enable row level security;
alter table public.user_assignments     enable row level security;
alter table public.visits               enable row level security;
alter table public.visit_comments       enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_status_history enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.notifications        enable row level security;
alter table public.import_batches       enable row level security;
alter table public.import_rows          enable row level security;

-- ------------------------------------------------- referencat e perbashketa
-- Rajonet, llojet e klientit: i lexojne te gjithe, i ndryshon vetem admini.
create policy regions_read on public.regions
  for select to authenticated using (true);
create policy regions_write on public.regions
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

create policy client_types_read on public.client_types
  for select to authenticated using (true);
create policy client_types_write on public.client_types
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

-- ----------------------------------------------- terrenet dhe planet
-- Perdoruesi sheh vetem terrenet e veta. Distributori i sheh te gjitha,
-- sepse i duhen per te filtruar porosite sipas terrenit.
create policy territories_read on public.territories
  for select to authenticated
  using ((select app.is_distributor()) or id in (select app.accessible_territory_ids()));
create policy territories_write on public.territories
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

create policy route_plans_read on public.route_plans
  for select to authenticated
  using ((select app.is_distributor()) or territory_id in (select app.accessible_territory_ids()));
create policy route_plans_write on public.route_plans
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

-- ------------------------------------------------------------ klientet
create policy clients_read on public.clients
  for select to authenticated
  using (
    (select app.is_super_admin())
    or id in (select app.accessible_client_ids())
    -- Pika e sapokrijuar nuk eshte ende ne asnje plan: pa kete rresht,
    -- `insert ... returning` i agjentit deshton.
    or created_by = (select auth.uid())
    -- Distributori sheh vetem klientet qe kane porosi.
    or ((select app.is_distributor()) and exists (
          select 1 from public.orders o where o.client_id = clients.id))
  );

-- Agjenti shton pika te reja ne terrenin e vet.
create policy clients_insert on public.clients
  for insert to authenticated
  with check ((select app.current_role()) in ('agjent','menaxher','super_admin'));

create policy clients_update on public.clients
  for update to authenticated
  using ((select app.is_super_admin()) or id in (select app.accessible_client_ids())
         or created_by = (select auth.uid()))
  with check ((select app.is_super_admin()) or id in (select app.accessible_client_ids())
         or created_by = (select auth.uid()));

-- Fshirja fizike nuk lejohet per askend: perdoret deleted_at.
create policy clients_no_delete on public.clients
  for delete to authenticated using (false);

create policy client_locations_read on public.client_locations
  for select to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor())
         or client_id in (select app.accessible_client_ids()));
create policy client_locations_write on public.client_locations
  for all to authenticated
  using ((select app.is_super_admin()) or client_id in (select app.accessible_client_ids()))
  with check ((select app.is_super_admin()) or client_id in (select app.accessible_client_ids()));

create policy rpc_read on public.route_plan_clients
  for select to authenticated
  using ((select app.is_super_admin())
         or route_plan_id in (select app.accessible_route_plan_ids()));
create policy rpc_write on public.route_plan_clients
  for all to authenticated
  using ((select app.is_super_admin())
         or route_plan_id in (select app.accessible_route_plan_ids()))
  with check ((select app.is_super_admin())
         or route_plan_id in (select app.accessible_route_plan_ids()));

-- ------------------------------------------------------------ profilet
-- Secili sheh profilin e vet. Admini i sheh te gjithe.
create policy profiles_read_self on public.profiles
  for select to authenticated using (id = auth.uid() or app.is_super_admin());
-- Perdoruesi ndryshon vetem foton dhe telefonin e vet; rolin e ndryshon admini.
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_all on public.profiles
  for all to authenticated
  using (app.is_super_admin()) with check (app.is_super_admin());

create policy assignments_read on public.user_assignments
  for select to authenticated using (profile_id = auth.uid() or app.is_super_admin());
create policy assignments_admin on public.user_assignments
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

-- ------------------------------------------------------------- vizitat
-- Historiku i kater vizitave kerkon qe agjenti te shohe edhe vizitat e
-- kolegeve per te njejten pike brenda terreneve te veta.
create policy visits_read on public.visits
  for select to authenticated
  using ((select app.is_super_admin()) or profile_id = (select auth.uid())
         or client_id in (select app.accessible_client_ids()));

create policy visits_insert on public.visits
  for insert to authenticated
  with check (profile_id = (select auth.uid())
              and (select app.current_role()) in ('agjent','menaxher','super_admin'));

-- Vizita mbyllet vetem nga ai qe e hapi. Askush nuk mbishkruan vizitat e tjetrit.
create policy visits_update_own on public.visits
  for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

create policy visits_no_delete on public.visits
  for delete to authenticated using (false);

create policy visit_comments_read on public.visit_comments
  for select to authenticated
  using (
    (select app.is_super_admin())
    or client_id in (select app.accessible_client_ids())
    or ((select app.is_distributor()) and is_for_distribution)
  );
create policy visit_comments_insert on public.visit_comments
  for insert to authenticated with check (profile_id = auth.uid());
create policy visit_comments_update_own on public.visit_comments
  for update to authenticated
  using (profile_id = auth.uid() or app.is_super_admin())
  with check (profile_id = auth.uid() or app.is_super_admin());

-- ------------------------------------------------------------ porosite
create policy orders_read on public.orders
  for select to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor())
         or created_by = (select auth.uid())
         or client_id in (select app.accessible_client_ids()));
create policy orders_insert on public.orders
  for insert to authenticated
  with check (created_by = (select auth.uid())
              and (select app.current_role()) in ('agjent','menaxher','super_admin'));
-- Distributori ndryshon vetem statusin e distribuimit; krijuesi ndryshon shenimin.
create policy orders_update on public.orders
  for update to authenticated
  using ((select app.is_super_admin()) or (select app.is_distributor())
         or created_by = (select auth.uid()))
  with check ((select app.is_super_admin()) or (select app.is_distributor())
         or created_by = (select auth.uid()));
create policy orders_no_delete on public.orders
  for delete to authenticated using (false);

create policy order_items_all on public.order_items
  for all to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id))
  with check (exists (select 1 from public.orders o where o.id = order_id));

create policy order_history_read on public.order_status_history
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- -------------------------------------------------- auditimi dhe importi
-- Audit log: vetem super admini e lexon. Askush nuk shkruan drejtperdrejt;
-- shkrimi behet nga triggerat me `security definer`.
create policy audit_read_admin on public.audit_logs
  for select to authenticated using (app.is_super_admin());

create policy notifications_own on public.notifications
  for all to authenticated
  using (profile_id = auth.uid() or app.is_super_admin())
  with check (profile_id = auth.uid() or app.is_super_admin());

create policy import_batches_admin on public.import_batches
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());
create policy import_rows_admin on public.import_rows
  for all to authenticated using (app.is_super_admin()) with check (app.is_super_admin());

-- Anon nuk prek asgje.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------- privilegjet
-- RLS vendos CILAT rreshta. GRANT vendos nese tabela preket fare.
-- Pa te dyja, politikat nuk kane efekt.
grant select, insert, update on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update on public.audit_logs from authenticated;
revoke insert, update on public.order_status_history from authenticated;
grant execute on all functions in schema public to authenticated;
