-- ===================================================================
-- 38. Komenti ndryshohet brenda dites, por asgje nuk humbet
-- -------------------------------------------------------------------
-- Agjenti shkruan me nje dore ne telefon, shpesh ne kembe para dyqanit.
-- Gabimet ndodhin. Deri tani nje koment i ruajtur ishte i pandryshueshem,
-- pra e vetmja rruge ishte te shkruhej nje i dyte qe e kundershtonte te
-- parin — dhe distributori i lexonte te dy pa ditur cili vlen.
--
-- Por ky nuk eshte nje bllok shenimesh personal: komentet i shkojne
-- distributorit, i cili vepron mbi to. Nje tekst qe nderrohet pa gjurme
-- do te thote qe nje porosi e nisur sipas tij nuk do te shpjegohej dot
-- me vone. Prandaj teksti i vjeter ruhet, jo si mireqenie teknike por
-- sepse dikush ka punuar mbi te.
--
-- Gjurma merret me trigger, jo brenda funksionit qe ndryshon komentin.
-- Nje funksion mund te anashkalohet nga nje rruge tjeter kodi qe shkruan
-- drejt ne tabele; trigger-i jo. Ruajtja e historise eshte pikerisht
-- gjeja qe nuk duhet te varet nga mbajtja mend e programuesit.
-- ===================================================================

create table if not exists public.visit_comment_history (
  id          uuid primary key default gen_random_uuid(),
  comment_id  uuid not null references public.visit_comments(id) on delete cascade,
  body        text not null,
  replaced_at timestamptz not null default now(),
  replaced_by uuid references public.profiles(id)
);

create index if not exists visit_comment_history_comment_idx
  on public.visit_comment_history (comment_id, replaced_at desc);

alter table public.visit_comments
  add column if not exists edited_at timestamptz;

comment on column public.visit_comments.edited_at is
  'Ora e ndryshimit te fundit. Null do te thote qe teksti eshte ai i pari.';

-- ------------------------------------------------------- gjurma automatike
create or replace function public.ruaj_komentin_e_vjeter()
returns trigger
language plpgsql
security definer
set search_path = public
as $f$
begin
  if new.body is distinct from old.body then
    insert into public.visit_comment_history (comment_id, body, replaced_by)
    values (old.id, old.body, auth.uid());
    new.edited_at := now();
  end if;
  return new;
end $f$;

drop trigger if exists visit_comments_history on public.visit_comments;
create trigger visit_comments_history
  before update on public.visit_comments
  for each row execute function public.ruaj_komentin_e_vjeter();

-- ------------------------------------------------------- ndryshimi vete
-- Brenda dites, dhe vetem i yti. "Brenda dites" matet me created_at, jo me
-- visit_date: nje koment i shkruar ne 23:50 nuk duhet te behet i
-- pandryshueshem ne 00:01, dhe ora eshte ajo qe e thote kete sakte.
create or replace function public.ndrysho_komentin(p_id uuid, p_tekst text)
returns void
language plpgsql
security invoker
set search_path = public
as $f$
declare
  v_kur  timestamptz;
  v_imi  uuid;
begin
  if btrim(coalesce(p_tekst, '')) = '' then
    raise exception 'Komenti nuk mund te jete bosh.' using errcode = '22023';
  end if;

  select created_at, profile_id into v_kur, v_imi
    from public.visit_comments where id = p_id;

  if v_kur is null then
    raise exception 'Komenti nuk u gjet.' using errcode = '42704';
  end if;
  if v_imi <> auth.uid() then
    raise exception 'Mund te ndryshosh vetem komentet e tua.' using errcode = '42501';
  end if;
  if (v_kur at time zone 'Europe/Belgrade')::date
     <> (now() at time zone 'Europe/Belgrade')::date then
    raise exception 'Komentet e diteve te kaluara nuk ndryshohen. Shto nje te ri.'
      using errcode = '42501';
  end if;

  update public.visit_comments set body = btrim(p_tekst) where id = p_id;
end $f$;

grant execute on function public.ndrysho_komentin(uuid, text) to authenticated;

-- Historia lexohet nga ata qe veprojne mbi komentet: distributori, qe te
-- dije pse ndryshoi diçka mbi te cilen ka punuar, dhe drejtuesit.
alter table public.visit_comment_history enable row level security;

drop policy if exists vch_read on public.visit_comment_history;
create policy vch_read on public.visit_comment_history
  for select to authenticated
  using (exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.is_active
       and p.role in ('super_admin', 'menaxher', 'distributor')
  ));

do $v$
declare n int;
begin
  select count(*) into n from information_schema.tables
   where table_schema='public' and table_name='visit_comment_history';
  if n <> 1 then raise exception 'Migrimi 38: tabela e historise nuk u krijua'; end if;
end $v$;
