-- ===================================================================
-- Migrimi 56: adresa e dërguesit vjen VETËM nga Vault
-- -------------------------------------------------------------------
-- Migrimi 51 e lexon adresën nga Vault me një rezervë të shkruar në kod:
--     coalesce(v_url, 'https://<projekti i prodhimit>.supabase.co/...')
-- Në prodhim ajo rezervë është e saktë. Kudo tjetër — një Supabase lokale,
-- CI-ja, një projekt i dytë prove — Vault-i është bosh, rezerva hyn në punë
-- dhe një bazë prove i dërgon kërkesa Edge Function-it TË VËRTETË.
--
-- Sot kjo nuk ka ndodhur: funksioni ndalet më herët kur mungon
-- `derguesi_sekret`, dhe në bazat lokale mungojnë edhe pg_net edhe pg_cron.
-- Por mjafton që dikush ta vendosë atë sekret në një bazë prove, dhe
-- njoftimet e vërteta do t'u shkonin punëtorëve nga një provë. Një mbrojtje
-- që varet nga mungesa e një sekreti nuk është mbrojtje.
--
-- Prandaj: pa adresë në Vault nuk dërgohet asgjë, dhe gjendja thuhet qartë.
-- Migrimet 49 dhe 51 mbeten të paprekura.
--
-- KUJDES PËR PRODHIMIN
-- Ky migrim del në prodhim VETËM pasi të vërtetohet se Vault-i e ka
-- `derguesi_url`. Përndryshe dërguesi ndalet dhe njoftimet nuk shkojnë.
-- Kontrolli, pa e shfaqur vlerën:
--     select count(*) from vault.decrypted_secrets where name = 'derguesi_url';
-- Duhet të kthejë 1.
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
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    return jsonb_build_object('gjendja', 'pg_net mungon');
  end if;

  select count(*) into v_sa from public.notifications
   where sent_at is null and skipped_at is null;
  if v_sa = 0 then
    return jsonb_build_object('gjendja', 'radha bosh', 'sa', 0);
  end if;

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

  begin
    select decrypted_secret into v_url
      from vault.decrypted_secrets where name = 'derguesi_url' limit 1;
  exception when others then
    v_url := null;
  end;

  -- Ndryshimi i vetëm kundrejt migrimit 51: pa adresë nuk ka rezervë.
  -- Gjendja shkruhet edhe në regjistrin e serverit, që mos të kalojë e
  -- pavërejtur: një radhë që nuk niset dhe askush nuk e di është më keq se
  -- një gabim i zhurmshëm.
  if v_url is null or btrim(v_url) = '' then
    raise warning 'nis_derguesin: adresa e dërguesit nuk është vendosur në Vault (derguesi_url); % njoftime presin', v_sa;
    return jsonb_build_object('gjendja', 'adresa nuk është vendosur në Vault',
                              'sa_presin', v_sa);
  end if;

  select net.http_post(
           url     := v_url,
           headers := jsonb_build_object(
                        'Content-Type',      'application/json',
                        'Authorization',     'Bearer ' || v_celesi,
                        'x-dergues-sekret',  v_celesi),
           body    := jsonb_build_object('burimi', 'ora')
         ) into v_id;

  return jsonb_build_object('gjendja', 'u thirr', 'sa_presin', v_sa, 'kerkesa', v_id);
end $f$;

revoke all on function public.nis_derguesin() from public, anon, authenticated;

comment on function public.nis_derguesin() is
  'Thirret nga pg_cron çdo 5 minuta. Çelësi DHE adresa lexohen nga Vault, '
  'kurrë nga kodi. Pa adresë nuk dërgohet asgjë.';

do $k$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'nis_derguesin';
  if n <> 1 then raise exception 'Migrimi 56: funksioni nuk u krijua'; end if;
  if exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
              where s.nspname = 'public' and p.proname = 'nis_derguesin'
                and p.prosrc like '%supabase.co%') then
    raise exception 'Migrimi 56: adresa e ngurtësuar ende ndodhet në funksion';
  end if;
end $k$;
