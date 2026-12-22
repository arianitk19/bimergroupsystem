-- Rregullat e dergimit te njoftimeve.
-- Keto provohen plotesisht pa rrjet: vendimi "a dergohet" rri ne baze, jo
-- ne Edge Function, pikerisht qe te jete i provueshem.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

-- Pajisja e gjalle e agjentit. Pa te, asnje njoftim i tij nuk hyn ne radhe
-- — dhe kjo vete eshte nje rregull qe provohet me poshte.
insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
values ('11111111-1111-4111-8111-111111111111', 'https://shembull/1', 'p', 'a');

reset role;

do $nj$
declare
  sot_ora_10 timestamptz := (current_date + time '10:00') at time zone 'Europe/Belgrade';
  sot_ora_21 timestamptz := (current_date + time '21:00') at time zone 'Europe/Belgrade';
  dje_ora_10 timestamptz := (current_date - 1 + time '10:00') at time zone 'Europe/Belgrade';
  i_mire uuid := gen_random_uuid();
  i_nates uuid := gen_random_uuid();
  i_djeshem uuid := gen_random_uuid();
  i_huaji uuid := gen_random_uuid();
  n int;
  arsyeja text;
begin
  insert into public.notifications (id, profile_id, kind, title, body, created_at) values
    (i_mire,    '11111111-1111-4111-8111-111111111111', 'plani', 'Plani', 'sot', sot_ora_10),
    (i_nates,   '11111111-1111-4111-8111-111111111111', 'kujtese', 'Vizite', 'e hapur', sot_ora_21),
    (i_djeshem, '11111111-1111-4111-8111-111111111111', 'plani', 'Plani', 'dje', dje_ora_10),
    -- Ky i takon dikujt pa pajisje te regjistruar.
    (i_huaji,   '22222222-2222-4222-8222-222222222222', 'plani', 'Plani', 'sot', sot_ora_10);

  -- N1: ai i orës 10 hyn në radhë
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_mire;
  if n <> 1 then raise exception 'N1 DESHTOI: njoftimi i orës 10 nuk hyri (%)', n; end if;
  raise notice 'N1 ok: njoftimi i oreve te punes hyn ne radhe';

  -- N2: ai i orës 21 nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_nates;
  if n <> 0 then raise exception 'N2 DESHTOI: njoftimi i orës 21 hyri ne radhe'; end if;
  raise notice 'N2 ok: njoftimi i oreve te qeta nuk dergohet';

  -- N3: ai i djeshëm nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_djeshem;
  if n <> 0 then raise exception 'N3 DESHTOI: njoftimi i djeshem hyri ne radhe'; end if;
  raise notice 'N3 ok: njoftimi i dites se kaluar nuk dergohet';

  -- N4: pa pajisje te gjalle, nuk hyn
  select count(*) into n from public.njoftime_per_dergim(100) where id = i_huaji;
  if n <> 0 then raise exception 'N4 DESHTOI: u provua dergimi pa pajisje'; end if;
  raise notice 'N4 ok: pa pajisje te regjistruar nuk provohet dergimi';

  -- N5: te vonuarat shenohen, me arsyen e sakte
  select public.shenoji_te_vonuarat() into n;
  if n < 2 then raise exception 'N5 DESHTOI: u shenuan vetem % njoftime', n; end if;
  select skip_reason into arsyeja from public.notifications where id = i_nates;
  if arsyeja is distinct from 'oret e qeta' then
    raise exception 'N5 DESHTOI: arsyeja e nates eshte "%"', arsyeja;
  end if;
  select skip_reason into arsyeja from public.notifications where id = i_djeshem;
  if arsyeja is distinct from 'kaloi dita' then
    raise exception 'N5 DESHTOI: arsyeja e djeshme eshte "%"', arsyeja;
  end if;
  raise notice 'N5 ok: te vonuarat u shenuan me arsyen e sakte';

  -- N6: ai i mire NUK u shenua bashke me to
  if (select skipped_at from public.notifications where id = i_mire) is not null then
    raise exception 'N6 DESHTOI: u shenua edhe njoftimi i vlefshem';
  end if;
  raise notice 'N6 ok: njoftimi i vlefshem nuk u prek';

  -- N7: thirrja e dyte nuk shenon asgje me
  select public.shenoji_te_vonuarat() into n;
  if n <> 0 then raise exception 'N7 DESHTOI: u rishenuan % njoftime', n; end if;
  raise notice 'N7 ok: shenimi nuk perseritet';

  -- N8: njoftimet e shenuara mbeten te lexueshme — asgje nuk fshihet
  select count(*) into n from public.notifications
   where id in (i_nates, i_djeshem) and read_at is null;
  if n <> 2 then raise exception 'N8 DESHTOI: njoftimet e anashkaluara humben (%)', n; end if;
  raise notice 'N8 ok: te anashkaluarat mbeten te palexuara ne aplikacion';
end $nj$;

rollback;
