-- Nisja e derguesit.
-- Ky funksion thirret çdo 5 minuta, perjete. Nje gabim brenda tij nuk e
-- sheh askush: pg_cron e shenon ne nje tabele qe askush nuk e hap, dhe
-- njoftimet thjesht nuk nisen. Prandaj prova e vetme qe ka rendesi eshte
-- qe ai te mos hedhe kurre gabim — pa pg_net, pa Vault, pa çeles, me
-- radhe bosh, me radhe plot.
begin;

do $d$
declare r jsonb; n int;
begin
  -- D1: pa pg_net dhe pa Vault (si baza lokale) nuk hedh gabim
  r := public.nis_derguesin();
  if r is null then raise exception 'G1 DESHTOI: nuk u kthye asgje'; end if;
  if not (r ? 'gjendja') then
    raise exception 'G1 DESHTOI: pergjigjja nuk ka gjendje: %', r;
  end if;
  raise notice 'G1 ok: pa shtesa nuk hedh gabim — gjendja: %', r->>'gjendja';

  -- D2: me radhe plot, prape nuk hedh gabim
  insert into public.notifications (profile_id, title, body, kind)
  values ('55555555-5555-4555-8555-555555555555', 'Provë', 'tekst', 'problem');
  select count(*) into n from public.notifications
   where sent_at is null and skipped_at is null;
  if n < 1 then raise exception 'G2 DESHTOI: radha nuk u mbush'; end if;
  r := public.nis_derguesin();
  if not (r ? 'gjendja') then
    raise exception 'G2 DESHTOI: me radhe plot, pergjigjja u prish: %', r;
  end if;
  raise notice 'G2 ok: me % njoftime ne radhe — gjendja: %', n, r->>'gjendja';

  -- D3: nje perdorues i zakonshem nuk e thirr dot
  set local role authenticated;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  begin
    perform public.nis_derguesin();
    raise exception 'G3 DESHTOI: nje agjent nisi derguesin';
  exception when insufficient_privilege then
    raise notice 'G3 ok: vetem ora e thirr derguesin, jo perdoruesit';
  end;
  reset role;
end $d$;

rollback;
