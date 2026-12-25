-- ===================================================================
-- Kufiri i porosive: historia e nje porosie ndjek vete porosine
-- -------------------------------------------------------------------
-- Politika e order_status_history nuk e permend rolin fare:
--     exists (select 1 from orders o where o.id = order_id)
-- Ajo mbeshtetet ne nje supozim — qe RLS-ja e orders zbatohet edhe brenda
-- kushtit te nje politike tjeter. Nese supozimi eshte i gabuar, çdo
-- perdorues i kyçur lexon historine e çdo porosie: kush porositi, sa here
-- nderroi gjendja, kur. Supozimi nuk provohet me arsyetim, prandaj ketu
-- provohet me sy: dy agjente, nje porosi, dhe pyetja se kush e sheh.
-- ===================================================================
begin;
set local role authenticated;

do $rr$
declare
  v_agjenti1 uuid := '11111111-1111-4111-8111-111111111111'; -- nerxhivanekasumi
  v_agjenti2 uuid := '22222222-2222-4222-8222-222222222222'; -- lorentmjekiqi
  v_distrib  uuid := '33333333-3333-4333-8333-333333333333'; -- ali
  v_klienti  uuid;
  v_porosia  uuid;
  n int;
begin
  -- Klienti merret si pronar: me rolin 'authenticated' dhe pa identitet te
  -- vendosur ende, RLS-ja e clients nuk kthen asgje — dhe prova do te
  -- rrezohej per nje arsye qe s'ka lidhje me ate qe matet.
  reset role;
  select id into v_klienti from public.clients limit 1;
  set local role authenticated;

  -- Agjenti i pare krijon nje porosi. Trigeri i shton nje rresht historie.
  perform set_config('request.jwt.claim.sub', v_agjenti1::text, true);
  insert into public.orders (client_id, created_by, status)
       values (v_klienti, v_agjenti1, 'ne_pritje')
    returning id into v_porosia;

  -- P1: ai qe e krijoi e sheh porosine e vet
  select count(*) into n from public.orders where id = v_porosia;
  if n <> 1 then raise exception 'Q1 krijuesi nuk e sheh porosine e vet (%)', n; end if;
  raise notice 'Q1 ok: krijuesi e sheh porosine e vet';

  -- P2: agjenti tjeter nuk e sheh porosine
  perform set_config('request.jwt.claim.sub', v_agjenti2::text, true);
  select count(*) into n from public.orders where id = v_porosia;
  if n <> 0 then raise exception 'Q2 agjenti tjeter sheh % porosi qe nuk jane te tijat', n; end if;
  raise notice 'Q2 ok: agjenti tjeter nuk e sheh porosine';

  -- P3: dhe as historine e saj. Ky eshte supozimi qe provohet.
  select count(*) into n from public.order_status_history where order_id = v_porosia;
  if n <> 0 then
    raise exception 'Q3 RRJEDHJE: agjenti tjeter sheh % rreshta historie te nje porosie qe nuk e sheh dot', n;
  end if;
  raise notice 'Q3 ok: historia e porosise nuk rrjedh tek agjenti tjeter';

  -- P4: distributori i sheh te dyja — perndryshe puna e tij nuk behet dot
  perform set_config('request.jwt.claim.sub', v_distrib::text, true);
  select count(*) into n from public.orders where id = v_porosia;
  if n <> 1 then raise exception 'Q4 distributori nuk e sheh porosine (%)', n; end if;
  select count(*) into n from public.order_status_history where order_id = v_porosia;
  if n < 1 then raise exception 'Q4 distributori nuk e sheh historine (%)', n; end if;
  raise notice 'Q4 ok: distributori i sheh porosine dhe historine';
end $rr$;

rollback;
