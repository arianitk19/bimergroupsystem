-- ===================================================================
-- 45. Problemet ne terren
-- -------------------------------------------------------------------
-- Deri tani, kur agjenti gjente nje dyqan te mbyllur ose nje pronar qe
-- nuk pranonte, e vetmja gje qe mund te bente ishte nje koment. Komenti
-- shkon te distributori dhe humbet ne histori; askush nuk e numeron dot,
-- dhe asgje nuk thote nese u zgjidh.
--
-- Arsyeja ruhet si kod, jo si tekst i lire. Teksti i lire nuk numerohet:
-- "mbyllur", "ishte mbyllur", "s'e gjeta hapur" jane e njejta gje per
-- njeriun dhe tri gjera te ndryshme per nje raport. Kodi e ben te
-- numerueshme; fusha e tekstit rri bashke me te per ato qe kodi nuk i
-- mbulon.
--
-- Mbyllja e nje problemi nuk e prek piken. Nje klient qe "nuk pranon te
-- bashkepunoje" sot mund te pranoje muajin tjeter, dhe sistemi nuk duhet
-- ta vendose ate vete: administratorja e ndryshon bashkepunimin veçmas,
-- nese e sheh te arsyeshme.
-- ===================================================================

create table if not exists public.problems (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  visit_id        uuid references public.visits(id) on delete set null,
  profile_id      uuid not null references public.profiles(id),
  category        text not null,
  note            text,
  photo_path      text,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  resolved_by     uuid references public.profiles(id),
  resolution_note text,
  constraint problems_category_known check (category in
    ('mbyllur','pronari_mungon','nuk_pranon','mall_i_prishur','tjeter')),
  -- Nje problem i zgjidhur duhet te kete edhe kush e zgjidhi edhe çfare u
  -- be. Pa shenim, lista e mbyllur nuk i thote asgje atij qe e lexon vitin
  -- tjeter; pa emer, nuk dihet kujt t'i pyetet.
  constraint problems_resolution_complete check (
    (resolved_at is null and resolved_by is null and resolution_note is null)
    or (resolved_at is not null and resolved_by is not null
        and btrim(coalesce(resolution_note,'')) <> '')
  ),
  -- Kategoria "tjeter" ekziston pikerisht per rastet qe lista nuk i mbulon,
  -- prandaj aty teksti eshte i detyrueshem: nje problem "tjeter" pa fjale
  -- nuk i thote askujt asgje.
  constraint problems_tjeter_needs_note check (
    category <> 'tjeter' or btrim(coalesce(note,'')) <> ''
  )
);

create index if not exists problems_open_idx
  on public.problems (created_at desc) where resolved_at is null;
create index if not exists problems_client_idx
  on public.problems (client_id, created_at desc);

comment on table public.problems is
  'Problemet e shënuara ne terren. Arsyeja ruhet si kod qe te numerohet; '
  'teksti rri bashke me te per hollesite.';

-- ------------------------------------------------------------------ RLS
alter table public.problems enable row level security;

-- Agjenti shenon problem vetem te pikat e veta, dhe vetem ne emrin e vet.
drop policy if exists problems_insert on public.problems;
create policy problems_insert on public.problems for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and client_id in (select app.accessible_client_ids())
  );

-- E sheh kush e shkroi, plus drejtuesit. Distributori jo: nje dyqan i
-- mbyllur nuk e prek punen e tij, dhe nje liste me pak sy eshte nje liste
-- qe nuk rrjedh.
drop policy if exists problems_select on public.problems;
create policy problems_select on public.problems for select to authenticated
  using (
    profile_id = (select auth.uid())
    or (select app.current_role()) in ('super_admin','menaxher')
  );

-- Mbyllet vetem nga administratorja. Menaxherja i sheh por nuk i mbyll:
-- mbyllja eshte nje vendim qe mbetet ne histori me emrin e saj.
drop policy if exists problems_update on public.problems;
create policy problems_update on public.problems for update to authenticated
  using ((select app.is_super_admin()))
  with check ((select app.is_super_admin()));

-- ------------------------------------------------- njoftimi i menjehershem
create or replace function public.njofto_problemin()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_emri text; v_agjenti text; v_kush uuid;
  v_arsyeja text;
begin
  select c.name into v_emri from public.clients c where c.id = new.client_id;
  select coalesce(p.first_name, p.username) into v_agjenti
    from public.profiles p where p.id = new.profile_id;
  v_arsyeja := case new.category
    when 'mbyllur'        then 'dyqani ishte i mbyllur'
    when 'pronari_mungon' then 'pronari mungonte'
    when 'nuk_pranon'     then 'nuk pranon të bashkëpunojë'
    when 'mall_i_prishur' then 'mall i prishur ose problem cilësie'
    else 'problem' end;

  for v_kush in
    select id from public.profiles
     where role = 'super_admin' and is_active and id <> new.profile_id
  loop
    perform app.shto_njoftim(v_kush, 'problem', 'Problem në terren',
      coalesce(v_agjenti,'Agjenti') || ' — ' || coalesce(v_emri,'një pikë')
      || ': ' || v_arsyeja || '.', '/app.html');
  end loop;
  return new;
end $f$;

drop trigger if exists problems_njofto on public.problems;
create trigger problems_njofto
  after insert on public.problems
  for each row execute function public.njofto_problemin();

do $v$
declare n int;
begin
  select count(*) into n from information_schema.tables
   where table_schema='public' and table_name='problems';
  if n <> 1 then raise exception 'Migrimi 45: tabela nuk u krijua'; end if;
end $v$;
