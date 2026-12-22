-- ===================================================================
-- 40. Njoftimet ne telefon: pajisjet, dhe radha e dergimit
-- -------------------------------------------------------------------
-- Tabela `notifications` ekziston qe nga migrimi 07 dhe eshte e lidhur me
-- Realtime qe nga 11. Prandaj nuk krijohet nje e dyte: do te kishim dy
-- sisteme njoftimesh, me Realtime-in e lidhur me te gabuarin dhe askend
-- qe ta vinte re derisa dikush te pyeste pse kambana nuk levizi. Ajo qe i
-- mungon jane dy kolona.
--
--   kind    — lloji i ngjarjes. Pa te, nje njoftim i derguar nuk dihet
--             pse u dergua, dhe rregullat e oreve te qeta nuk dallojne
--             dot nje perkujtues nga nje gje urgjente.
--   sent_at — ora kur doli vertet. Null do te thote qe pret ne radhe.
--
-- Njoftimet nuk dergohen ne çastin kur ndodh ngjarja: shkruhen ketu dhe
-- derguesi i merr. Kjo zgjidh tri gjera njeheresh. Oret e qeta — asgje
-- nga 20:00 deri 07:00 — rrine ne nje vend te vetem ne vend qe te
-- perseriten ne dhjete pika te kodit. Nje dergim qe deshton riprovohet pa
-- e humbur ngjarjen. Dhe perdoruesi i lexon brenda aplikacionit edhe nese
-- push-i nuk mberriti kurre — gje qe ndodh me shume sesa duket: telefoni
-- i fikur, lejet e hequra, iPhone pa aplikacionin ne Home Screen.
-- ===================================================================

alter table public.notifications
  add column if not exists kind    text,
  add column if not exists sent_at timestamptz;

comment on column public.notifications.kind is
  'Lloji i ngjarjes: plani_i_dites, vizite_e_hapur, porosi_e_re, etj.';
comment on column public.notifications.sent_at is
  'Ora kur njoftimi doli vertet ne pajisje. Null = pret ne radhe.';

-- Derguesi kerkon pikerisht keto: te padergaurat, me te vjetrat te parat.
create index if not exists notifications_pending_idx
  on public.notifications (created_at) where sent_at is null;

-- Kambana brenda aplikacionit kerkon te palexuarat e nje personi.
create index if not exists notifications_unread_idx
  on public.notifications (profile_id, created_at desc) where read_at is null;

-- ------------------------------------------------------- pajisjet
-- Nje person mund te kete disa: telefonin dhe shfletuesin e laptopit.
-- Endpoint-i eshte unik sepse ai e identifikon pajisjen te sherbimi i
-- push-it; i njejti endpoint qe vjen perseri eshte e njejta pajisje qe u
-- rilidh, jo nje e dyte.
create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_ok_at   timestamptz,
  failed_count integer not null default 0
);

-- failed_count nuk eshte zbukurim. Nje endpoint vdes kur perdoruesi e
-- çinstalon aplikacionin ose pastron te dhenat, dhe sherbimi i push-it
-- kthen 404 ose 410 pergjithmone. Pa nje numerues, derguesi do te provonte
-- te njejten pajisje te vdekur çdo mengjes deri ne fund te botes.
create index if not exists push_subscriptions_gjalle_idx
  on public.push_subscriptions (profile_id) where failed_count < 5;

alter table public.push_subscriptions enable row level security;

drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

create or replace function public.regjistro_pajisjen(
  p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void
language plpgsql
security invoker
set search_path = public
as $f$
begin
  if btrim(coalesce(p_endpoint,'')) = '' or btrim(coalesce(p_p256dh,'')) = ''
     or btrim(coalesce(p_auth,'')) = '' then
    raise exception 'Te dhenat e pajisjes jane te paplota.' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set profile_id   = excluded.profile_id,
        p256dh       = excluded.p256dh,
        auth         = excluded.auth,
        user_agent   = excluded.user_agent,
        -- Nese pajisja po flet perseri, nuk eshte me e vdekur.
        failed_count = 0,
        last_ok_at   = now();
end $f$;

grant execute on function public.regjistro_pajisjen(text,text,text,text) to authenticated;

do $v$
declare n int;
begin
  select count(*) into n from information_schema.columns
   where table_schema='public' and table_name='notifications'
     and column_name in ('kind','sent_at');
  if n <> 2 then raise exception 'Migrimi 40: kolonat e njoftimeve mungojne (%)', n; end if;
  select count(*) into n from information_schema.tables
   where table_schema='public' and table_name='push_subscriptions';
  if n <> 1 then raise exception 'Migrimi 40: tabela e pajisjeve nuk u krijua'; end if;
end $v$;
