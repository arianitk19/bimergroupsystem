-- ===================================================================
-- Migrimi 57: EXECUTE hiqet nga PUBLIC te funksionet security definer
-- -------------------------------------------------------------------
-- Postgres-i ia jep EXECUTE-in PUBLIC-ut sa herë krijohet një funksion, pa e
-- kërkuar njeri. Për një funksion `security definer` kjo do të thotë se ai
-- ekzekutohet me të drejtat e pronarit — pra çdo rol që arrin ta thërrasë,
-- e anashkalon RLS-në brenda tij.
--
-- Sot kjo nuk shfrytëzohet dot: PostgREST ekspozon vetëm skemën `public`,
-- anonimi nuk ka `USAGE` mbi skemën `app`, dhe funksionet e `public`-ut që e
-- kanë PUBLIC janë të gjitha funksione trigeri, që nuk thirren dot nga API-ja
-- (u provua: 404 PGRST202). Pra nuk ka vrimë të hapur sot. Por mbrojtja
-- mbështetet te tri rrethana që mund të ndryshojnë me një rresht konfigurimi;
-- një e drejtë që nuk i duhet askujt nuk ka pse të rrijë.
--
-- KUJDES: politikat e RLS-së i thërrasin tetë prej këtyre funksioneve
-- (accessible_*, is_*, my_region, current_role). Një funksion i thirrur
-- brenda një politike KËRKON EXECUTE për rolin që bën pyetjen. Prandaj kjo
-- nuk heq thjesht nga PUBLIC: së pari ruan shprehimisht çdo të drejtë që
-- `authenticated` e ka sot — qoftë edhe vetëm përmes PUBLIC — dhe vetëm
-- pastaj e heq PUBLIC-un. Asnjë rol që e përdor sot nuk e humb.
-- ===================================================================

do $m$
declare
  r record;
  n_ruajtur int := 0;
  n_hequr   int := 0;
begin
  for r in
    select p.oid, n.nspname, p.proname,
           p.oid::regprocedure::text as nenshkrimi,
           pg_get_function_result(p.oid) = 'trigger' as eshte_trigger,
           has_function_privilege('authenticated', p.oid, 'execute') as auth_e_ka,
           has_function_privilege('public', p.oid, 'execute') as public_e_ka
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'app') and p.prosecdef
     order by n.nspname, p.proname
  loop
    if not r.public_e_ka then continue; end if;

    -- 1) Ruaj shprehimisht atë që authenticated e ka sot. Funksionet e
    --    trigerit nuk kanë nevojë: trigeri nuk e rikontrollon EXECUTE-in e
    --    përdoruesit kur ndizet, vetëm kur krijohet.
    if r.auth_e_ka and not r.eshte_trigger then
      execute format('grant execute on function %s to authenticated', r.nenshkrimi);
      n_ruajtur := n_ruajtur + 1;
    end if;

    -- 2) Hiq PUBLIC-un.
    execute format('revoke execute on function %s from public', r.nenshkrimi);
    n_hequr := n_hequr + 1;
  end loop;

  raise notice 'Migrimi 57: PUBLIC u hoq nga % funksione; % të drejta u ruajtën shprehimisht', n_hequr, n_ruajtur;
end $m$;

-- Kontrolli: asnjë funksion security definer nuk guxon t'i rrijë më PUBLIC-ut.
do $k$
declare n int;
begin
  select count(*) into n
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname in ('public','app') and p.prosecdef
     and has_function_privilege('public', p.oid, 'execute');
  if n > 0 then
    raise exception 'Migrimi 57: % funksione security definer i rrinë ende PUBLIC-ut', n;
  end if;
end $k$;
