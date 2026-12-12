-- =====================================================================
-- BIMER GROUP SYSTEM — 06: Porosite dhe distribuimi
-- =====================================================================
-- Porosia lind te Check-out, por ruhet si entitet i veçante: vizita
-- mbyllet brenda dites, porosia jeton derisa distributori e dorezon.

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete restrict,
  visit_id        uuid references public.visits(id) on delete set null,
  route_plan_id   uuid references public.route_plans(id) on delete set null,
  territory_id    uuid references public.territories(id) on delete set null,
  created_by      uuid not null references public.profiles(id) on delete restrict,  -- agjenti
  distributor_id  uuid references public.profiles(id) on delete set null,

  status          public.order_status not null default 'ne_pritje',
  urgency         public.order_urgency not null default 'normale',
  note            text,                  -- shenimi i agjentit kur nuk ka katalog
  undelivered_reason text,

  order_date      date not null default ((now() at time zone 'Europe/Belgrade')::date),
  picked_up_at    timestamptz,
  delivered_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint orders_delivered_needs_timestamp check (
    status <> 'e_dorezuar' or delivered_at is not null
  ),
  constraint orders_undelivered_needs_reason check (
    status <> 'e_padergaur' or btrim(coalesce(undelivered_reason,'')) <> ''
  )
);

comment on table public.orders is
  'Nje porosi per Check-out. territory_id kopjohet ne krijim qe grupimi i distributorit te mos varet nga planet.';

-- ---------------------------------------------------------- order_items
-- Opsionale. Derisa te vije katalogu i produkteve, porosia punon me `note`.
create table public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_name  text not null,
  quantity      numeric(12,3) not null default 1,
  unit          text,
  note          text,
  created_at    timestamptz not null default now(),
  constraint order_items_quantity_positive check (quantity > 0)
);

-- ------------------------------------------------- order_status_history
-- Zevendeson nje tabele `deliveries` te veçante: statusi eshte i vetmi
-- gjurmim qe duhet, dhe keshtu nuk dyfishohet e njejta porosi ne dy tabela.
create table public.order_status_history (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  from_status   public.order_status,
  to_status     public.order_status not null,
  changed_by    uuid references public.profiles(id) on delete set null,
  reason        text,
  created_at    timestamptz not null default now()
);

create or replace function app.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = public, app, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, new.created_by);
  elsif new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, reason)
    values (new.id, old.status, new.status, auth.uid(), new.undelivered_reason);
  end if;
  return new;
end;
$$;

create trigger orders_status_history
  after insert or update of status on public.orders
  for each row execute function app.log_order_status();

create index on public.orders (status, order_date desc);
create index on public.orders (territory_id, status);
create index on public.orders (created_by, order_date desc);
create index on public.orders (distributor_id) where distributor_id is not null;
create index on public.orders (client_id);
create index on public.order_items (order_id);
create index on public.order_status_history (order_id, created_at);
