-- ===================================================================
-- 41. Rregullat e dergimit: oret e qeta, afati, dhe pajisjet e vdekura
-- -------------------------------------------------------------------
-- Nje njoftim i padërguar ka tri fate te mundshme, jo dy. Perveç
-- "u dergua" dhe "pret", ka edhe "nuk do te dergohet kurre" — dhe pa nje
-- vend ku shkruhet kjo e treta, derguesi do t'i rishikonte te njejtat
-- rreshta çdo pese minuta deri ne fund te botes.
--
-- Dy rregulla e prodhojne ate fat, dhe te dyja vijne nga e njejta ide:
-- nje njoftim qe nuk mund te dergohet kur vlen, nuk duhet derguar fare.
--
--   oret e qeta — asgje nga 20:00 deri 07:00. Nje kujtese "ke nje vizite
--   te hapur" qe lind ne 21:00 nuk ka kuptim te mberrije ne 07:00: deri
--   atehere vizita eshte mbyllur vete prej oresh, dhe njoftimi do te
--   fliste per nje gjendje qe nuk ekziston.
--
--   afati — deri ne fund te dites se vet. "Plani i dites" qe mberrin ne
--   14:00 sepse telefoni ishte i fikur nuk ndihmon; ai qe mberrin te
--   nesermen eshte genjeshter.
--
-- Ne te dyja rastet njoftimi NUK fshihet: mbetet i palexuar brenda
-- aplikacionit. Pra asgje nuk humbet — thjeshte nuk bie zilja per nje gje
-- qe ka kaluar.
-- ===================================================================

alter table public.notifications
  add column if not exists skipped_at  timestamptz,
  add column if not exists skip_reason text;

comment on column public.notifications.skipped_at is
  'Ora kur u vendos qe ky njoftim nuk do te dergohet me ne pajisje. '
  'Mbetet i lexueshem brenda aplikacionit.';

-- Derguesi kerkon te padërguarat dhe te pavendosurat njeheresh.
drop index if exists notifications_pending_idx;
create index if not exists notifications_pending_idx
  on public.notifications (created_at) where sent_at is null and skipped_at is null;

-- ------------------------------------------------- vendimi, ne nje vend
-- Rregulli rri ne baze, jo ne Edge Function: keshtu te njejtat fjale
-- vlejne edhe nese dergimi nje dite behet ndryshe, dhe mund te provohet
-- me teste pa pasur nevoje per rrjet.
create or replace function public.njoftime_per_dergim(p_sa int default 100)
returns table (
  id uuid, profile_id uuid, kind text, title text, body text, link text
)
language sql stable
security definer
set search_path = public
as $f$
  select n.id, n.profile_id, n.kind, n.title, n.body, n.link
  from public.notifications n
  where n.sent_at is null and n.skipped_at is null
    -- i lindur brenda oreve te punes
    and extract(hour from (n.created_at at time zone 'Europe/Belgrade')) >= 7
    and extract(hour from (n.created_at at time zone 'Europe/Belgrade')) < 20
    -- ende dita e vet
    and (n.created_at at time zone 'Europe/Belgrade')::date
        = (now() at time zone 'Europe/Belgrade')::date
    -- dhe ka te pakten nje pajisje te gjalle
    and exists (
      select 1 from public.push_subscriptions s
      where s.profile_id = n.profile_id and s.failed_count < 5
    )
  order by n.created_at
  limit greatest(1, least(p_sa, 500))
$f$;

-- Ato qe nuk kaluan filtrin dhe nuk do ta kalojne me kurre: shenohen nje
-- here, qe te mos rishikohen çdo pese minuta pergjithmone.
create or replace function public.shenoji_te_vonuarat()
returns integer
language plpgsql
security definer
set search_path = public
as $f$
declare n integer;
begin
  update public.notifications
     set skipped_at = now(),
         skip_reason = case
           when (created_at at time zone 'Europe/Belgrade')::date
                < (now() at time zone 'Europe/Belgrade')::date then 'kaloi dita'
           else 'oret e qeta' end
   where sent_at is null and skipped_at is null
     and (
       -- lindi naten
       extract(hour from (created_at at time zone 'Europe/Belgrade')) not between 7 and 19
       -- ose dita e tij mbaroi
       or (created_at at time zone 'Europe/Belgrade')::date
          < (now() at time zone 'Europe/Belgrade')::date
     );
  get diagnostics n = row_count;
  return n;
end $f$;

-- Rritja e numeruesit behet ne baze, jo me lexo-ndrysho-shkruaj nga
-- jashte: nje deshtim i perkohshem (rrjeti i sherbimit te push-it) nuk
-- duhet ta humbase numerimin nese dy thirrje bien mbi njera-tjetren.
create or replace function public.rrit_deshtimin(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $f$
  update public.push_subscriptions
     set failed_count = failed_count + 1
   where id = p_id;
$f$;

revoke all on function public.rrit_deshtimin(uuid)      from public, anon, authenticated;
revoke all on function public.njoftime_per_dergim(int)  from public, anon, authenticated;
revoke all on function public.shenoji_te_vonuarat()     from public, anon, authenticated;

do $v$
declare n int;
begin
  select count(*) into n from information_schema.columns
   where table_schema='public' and table_name='notifications'
     and column_name in ('skipped_at','skip_reason');
  if n <> 2 then raise exception 'Migrimi 41: kolonat mungojne (%)', n; end if;
end $v$;
