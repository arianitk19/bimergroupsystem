-- ===================================================================
-- Historiku: auditimi i lexueshem, dhe kufijte e tij
-- -------------------------------------------------------------------
-- audit_logs mbushej qysh nga dita e pare dhe nuk e lexonte askush. Tani
-- lexohet — por nje histori e gjithe kompanise eshte pikerisht gjeja qe
-- nuk guxon te rrjedhe: kush i ndryshoi rolin kujt, kush u fshi, kush i
-- krijoi planet. Prandaj provohet njelloj sa permbajtja edhe kufiri.
-- ===================================================================
begin;
set local role authenticated;

do $hi$
declare
  v_agjenti uuid := '11111111-1111-4111-8111-111111111111';
  v_admina  uuid := '55555555-5555-4555-8555-555555555555';
  v_viktima uuid := gen_random_uuid();
  n int;
  t text;
begin
  -- Nje gjurme e vertete: nje llogari e krijuar dhe pastaj e ndryshuar.
  -- Profili krijohet nga trigeri mbi auth.users, pra emri jepet atje; nje
  -- futje e dyte te profiles do te kapercehej dhe llogaria do te mbante nje
  -- emer tjeter nga ai qe pret prova.
  reset role;
  insert into auth.users (id, raw_user_meta_data) values (v_viktima,
    '{"username":"provehistori","first_name":"Prove","role":"agjent"}'::jsonb);
  update public.profiles set role = 'menaxher' where id = v_viktima;
  set local role authenticated;

  -- N1: administratorja e sheh historikun
  perform set_config('request.jwt.claim.sub', v_admina::text, true);
  select count(*) into n from public.historiku(50);
  if n = 0 then
    raise exception 'N1 deshtoi: administratorja nuk sheh asnje rresht historiku';
  end if;
  raise notice '     N1 administratorja e sheh historikun (% rreshta) ok', n;

  -- N2: veprimi dhe fusha e ndryshuar dalin me fjale, jo si JSON
  select detaji into t from public.historiku(50)
   where mbi = 'provehistori' and veprimi = 'ndryshoi' limit 1;
  if t is null or t not like '%role%' then
    raise exception 'N2 deshtoi: ndryshimi i rolit nuk u tregua (dolii: %)', coalesce(t, 'asgje');
  end if;
  if t like '%updated_at%' then
    raise exception 'N2 deshtoi: zhurma updated_at nuk u hoq (doli: %)', t;
  end if;
  raise notice '     N2 ndryshimi tregohet me fjale, pa zhurme (%) ok', t;

  -- N3: agjenti NUK e sheh historikun e kompanise
  perform set_config('request.jwt.claim.sub', v_agjenti::text, true);
  select count(*) into n from public.historiku(50);
  if n <> 0 then
    raise exception 'N3 deshtoi: agjenti sheh % rreshta historiku', n;
  end if;
  raise notice '     N3 agjenti nuk e sheh historikun e kompanise ok';

  -- N4: kufiri i rreshtave respektohet dhe nuk shperthen
  perform set_config('request.jwt.claim.sub', v_admina::text, true);
  select count(*) into n from public.historiku(3);
  if n > 3 then
    raise exception 'N4 deshtoi: u kerkuan 3 rreshta, u kthyen %', n;
  end if;
  raise notice '     N4 kufiri i rreshtave respektohet ok';
end $hi$;

rollback;
