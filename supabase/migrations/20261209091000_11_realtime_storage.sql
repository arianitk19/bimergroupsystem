-- =====================================================================
-- BIMER GROUP SYSTEM — 11: Realtime dhe Storage
-- =====================================================================
-- Ne Supabase nje tabele nuk transmeton asgje derisa t'i shtohet
-- publikimit `supabase_realtime`. Pa kete, mbikeqyrja e super adminit
-- do te dukej e lidhur por nuk do te merrte asnje ngjarje.
--
-- Blloqet jane te kushtezuara, qe migrimi te kaloje edhe ne nje
-- PostgreSQL te thjeshte pa Supabase — p.sh. gjate testimit lokal.

-- `replica identity full` e ben payload-in e UPDATE te mbaje edhe
-- vlerat e vjetra; pa te, klienti merr vetem çelesin primar.
alter table public.visits  replica identity full;
alter table public.orders  replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    -- Vizitat dhe porosite: super admini i sheh nderkohe qe ndodhin.
    if not exists (select 1 from pg_publication_tables
                   where pubname='supabase_realtime' and schemaname='public' and tablename='visits') then
      alter publication supabase_realtime add table public.visits;
    end if;
    if not exists (select 1 from pg_publication_tables
                   where pubname='supabase_realtime' and schemaname='public' and tablename='orders') then
      alter publication supabase_realtime add table public.orders;
    end if;
    if not exists (select 1 from pg_publication_tables
                   where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  else
    raise notice 'Publikimi supabase_realtime nuk ekziston — po anashkalohet (Postgres i thjeshte).';
  end if;
end $$;

-- Realtime respekton RLS-in e tabeles, prandaj agjenti merr ngjarje
-- vetem per terrenet e veta. Nuk duhet politike e veçante.

-- --------------------------------------------------------------- Storage
-- Nje bucket privat per fotot e profileve. Secili ngarkon vetem te vetin;
-- administratori i prek te gjitha.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('profile-photos','profile-photos', false, 2097152,
            array['image/jpeg','image/png','image/webp'])
    on conflict (id) do nothing;

    if not exists (select 1 from pg_policies
                   where schemaname='storage' and tablename='objects'
                     and policyname='profile_photos_own') then
      execute $pol$
        create policy profile_photos_own on storage.objects
          for all to authenticated
          using (bucket_id = 'profile-photos'
                 and (owner = (select auth.uid()) or (select app.is_super_admin())))
          with check (bucket_id = 'profile-photos'
                 and (owner = (select auth.uid()) or (select app.is_super_admin())))
      $pol$;
    end if;
  else
    raise notice 'Skema storage nuk ekziston — po anashkalohet (Postgres i thjeshte).';
  end if;
end $$;
