-- ===================================================================
-- 49. Nisja e derguesit
-- -------------------------------------------------------------------
-- Ora i radhit njoftimet; derguesi i nxjerr nga radha dhe i çon ne
-- telefona. Deri tani asgje nuk e thirrte at\u00eb: njoftimet mblidheshin ne
-- tabele dhe nuk shkonte asnje.
--
-- Çelesi nuk rri ne kete dosje, as ne kod, as ne GitHub. Rri ne Vault —
-- nje depo e enkriptuar brenda vete bazes — dhe funksioni e lexon ne
-- çastin e thirrjes. Keshtu dosja qe lexoni ju tani mund te hapet nga
-- kushdo pa i dhene askujt asgje.
--
-- Funksioni eshte i sigurt te rrije i planifikuar edhe PARA se çelesi te
-- vendoset: pa te, ai nuk thirret fare dhe kthen nje shenim. Pra ora
-- punon qysh sot dhe nis te dergoje vete ditën qe çelesi mberrin, pa
-- pasur nevoje per asnje migrim te dyte.
-- ===================================================================

create or replace function public.nis_derguesin()
returns jsonb
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_celesi text;
  v_url    text;
  v_id     bigint;
  v_sa     int;
begin
  -- Pa pg_net nuk ka si te behet thirrja.
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    return jsonb_build_object('gjendja', 'pg_net mungon');
  end if;

  -- Asgje per te derguar: mos e zgjo funksionin kot çdo 5 minuta.
  select count(*) into v_sa from public.notifications
   where sent_at is null and skipped_at is null;
  if v_sa = 0 then
    return jsonb_build_object('gjendja', 'radha bosh', 'sa', 0);
  end if;

  -- Çelesi nga Vault. Nese nuk eshte vendosur ende, ndalet pa gabim.
  begin
    select decrypted_secret into v_celesi
      from vault.decrypted_secrets where name = 'derguesi_sekret' limit 1;
  exception when others then
    v_celesi := null;
  end;
  if v_celesi is null or btrim(v_celesi) = '' then
    return jsonb_build_object('gjendja', 'çelësi nuk është vendosur ende',
                              'sa_presin', v_sa);
  end if;

  -- Adresa nuk eshte sekret: e njejta rri ne config.js te shfletuesi.
  -- Prandaj rri ketu, dhe Vault-i i duhet vetem çelesit. Keshtu per te
  -- nisur punen mjafton nje gje e vetme per t'u vendosur, jo dy.
  begin
    select decrypted_secret into v_url
      from vault.decrypted_secrets where name = 'derguesi_url' limit 1;
  exception when others then
    v_url := null;
  end;
  v_url := coalesce(nullif(btrim(coalesce(v_url, '')), ''),
                    'https://tszailnukiegljvefhzg.supabase.co/functions/v1/derguesi');

  -- Thirrja niset dhe nuk pritet pergjigjja: pg_net e ben ne prapavije.
  -- Nje funksion i planifikuar qe pret nje rrjet te ngadalte do te mbante
  -- nje lidhje te bazes pa nevoje.
  select net.http_post(
           url     := v_url,
           headers := jsonb_build_object(
                        'Content-Type',  'application/json',
                        'Authorization', 'Bearer ' || v_celesi),
           body    := jsonb_build_object('burimi', 'ora')
         ) into v_id;

  return jsonb_build_object('gjendja', 'u thirr', 'sa_presin', v_sa, 'kerkesa', v_id);
end $f$;

revoke all on function public.nis_derguesin() from public, anon, authenticated;

comment on function public.nis_derguesin() is
  'Thirret nga pg_cron çdo 5 minuta. Çelesi lexohet nga Vault, kurre nga kodi.';

do $c$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('bimer-derguesi')
      where exists (select 1 from cron.job where jobname = 'bimer-derguesi');
    perform cron.schedule('bimer-derguesi', '*/5 * * * *',
                          $q$select public.nis_derguesin();$q$);
    raise notice 'derguesi u planifikua çdo 5 minuta';
  else
    raise notice 'pg_cron mungon — funksioni rri gati, pa planifikim';
  end if;
exception when others then
  raise notice 'planifikimi nuk u be (%): funksioni rri gati', sqlerrm;
end $c$;

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname='public' and p.proname='nis_derguesin';
  if n <> 1 then raise exception 'Migrimi 49: funksioni nuk u krijua'; end if;
end $v$;
