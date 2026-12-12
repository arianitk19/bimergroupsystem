-- =====================================================================
-- BIMER GROUP SYSTEM — 14: Indekse per celesat e huaj pa mbulim
-- =====================================================================
-- Nje celes i huaj pa indeks e detyron Postgres te skanoje tabelen e
-- femijes sa here nje rresht prind fshihet ose celesi i tij ndryshon,
-- dhe i ngadaleson bashkimet nga prindi te femija.
--
-- Dymbedhjete te tille mbeten pas migrimeve te meparshme.

create index if not exists profiles_region_id_idx            on public.profiles (region_id);
create index if not exists user_assignments_region_id_idx    on public.user_assignments (region_id);
create index if not exists user_assignments_territory_id_idx on public.user_assignments (territory_id);
create index if not exists clients_created_by_idx            on public.clients (created_by);
create index if not exists client_locations_verified_by_idx  on public.client_locations (verified_by);
create index if not exists route_plan_clients_added_by_idx   on public.route_plan_clients (added_by);
create index if not exists visit_comments_profile_id_idx     on public.visit_comments (profile_id);
create index if not exists orders_visit_id_idx               on public.orders (visit_id);
create index if not exists orders_route_plan_id_idx          on public.orders (route_plan_id);
create index if not exists order_status_history_changed_by_idx on public.order_status_history (changed_by);
create index if not exists import_batches_created_by_idx     on public.import_batches (created_by);
create index if not exists import_rows_rpc_id_idx            on public.import_rows (route_plan_client_id);
