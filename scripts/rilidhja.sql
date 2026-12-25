-- ===================================================================
-- Rilidhja e profileve te kthyer me llogarite e reja
-- -------------------------------------------------------------------
-- Pas nje kthimi nga kopja, te dhenat e punes jane te plota por llogarite
-- e hyrjes jo: ato rrine ne `auth` dhe nuk futen ne kopje. Dokumentimi
-- thoshte "rilidh profilet" sikur te ishte nje rresht. Nuk eshte:
--
--   1) profiles.username eshte UNIK, dhe trigeri on_auth_user_created
--      krijon nje profil sapo hapet llogaria. Pra po e krijove 'ali' nga
--      paneli ndersa profili i vjeter 'ali' rri aty, krijimi DESHTON me
--      perplasje emri. Procedura e vjeter ndalej pikerisht ketu.
--   2) nje profil i vetem preket nga 16 çeleste huaj ne 14 tabela:
--      vizitat, porosite, problemet, planet, caktimet, auditimi...
--
-- Prandaj radha eshte kjo, dhe vetem kjo:
--   A. perkohesisht  : select app.vjetersoji();          -- 'ali' -> 'ali.vjeter'
--   B. nga paneli    : krijo llogarite me emrat e verteta
--   C. rilidhja      : select * from app.rilidh();
--
-- Hapi C i gjen çelesat nga katalogu, jo nga nje liste e shkruar me dore:
-- nese neser shtohet nje tabele e re qe tregon te profiles, ajo hyn vetvetiu.
-- Nje liste e ngurte do te harronte pikerisht tabelen me te re.
-- ===================================================================

create or replace function app.vjetersoji(p_prapashtesa text default '.vjeter')
returns int language plpgsql security definer set search_path = public, app, pg_temp as $v$
declare n int; v_gjate text;
begin
  -- Emri lejon vetem [a-z0-9._-] dhe 40 shenja. Pika kalon; '~' jo — kjo u
  -- mesua duke e provuar, jo duke e lexuar. Dhe nje emer qe e kalon kufirin
  -- ndalohet me emrin e vet ne mesazh, qe te vendose njeriu, jo heshtja.
  select string_agg(username, ', ') into v_gjate from public.profiles
   where length(username || p_prapashtesa) > 40 and username not like '%' || p_prapashtesa;
  if v_gjate is not null then
    raise exception 'Keta emra e kalojne kufirin prej 40 shenjash me prapashtesen "%": %', p_prapashtesa, v_gjate;
  end if;
  update public.profiles set username = username || p_prapashtesa
   where username not like '%' || p_prapashtesa;
  get diagnostics n = row_count;
  return n;
end $v$;

comment on function app.vjetersoji(text) is
  'Hapi A i rikthimit: liron emrat qe llogarite e reja te krijohen pa perplasje.';

create or replace function app.rilidh(p_prapashtesa text default '.vjeter')
returns table(perdoruesi text, tabela text, kolona text, rreshta bigint)
language plpgsql security definer set search_path = public, app, pg_temp as $r$
declare
  v_vjeter uuid; v_ri uuid; v_emri text;
  v_lidhja record; v_sa bigint;
begin
  for v_emri, v_vjeter in
    select replace(p.username, p_prapashtesa, ''), p.id
      from public.profiles p
     where p.username like '%' || p_prapashtesa
  loop
    select id into v_ri from public.profiles where username = v_emri;
    if v_ri is null then
      -- Pa llogarine e re nuk ka ku te çohen lidhjet. Nje kapercim i heshtur
      -- do te linte vizitat e atij punetori te varura te nje profil qe pastaj
      -- fshihet: me mire nje rresht qe e thote, se nje humbje qe nuk duket.
      perdoruesi := v_emri; tabela := '(llogaria e re mungon)';
      kolona := ''; rreshta := 0; return next; continue;
    end if;

    for v_lidhja in
      select c.conrelid::regclass::text as tab, a.attname::text as kol
        from pg_constraint c
        join unnest(c.conkey) k(att) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.att
       where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass
       order by 1, 2
    loop
      execute format('update %s set %I = $1 where %I = $2', v_lidhja.tab, v_lidhja.kol, v_lidhja.kol)
        using v_ri, v_vjeter;
      get diagnostics v_sa = row_count;
      if v_sa > 0 then
        perdoruesi := v_emri; tabela := v_lidhja.tab;
        kolona := v_lidhja.kol; rreshta := v_sa; return next;
      end if;
    end loop;

    delete from public.profiles where id = v_vjeter;
  end loop;
end $r$;

comment on function app.rilidh(text) is
  'Hapi C i rikthimit: çon çdo lidhje nga profili i vjeter te llogaria e re dhe e heq te vjetrin.';

revoke all on function app.vjetersoji(text), app.rilidh(text) from public;
