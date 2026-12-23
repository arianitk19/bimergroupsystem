-- ===================================================================
-- 51. Dy koka ne vend te njeres
-- -------------------------------------------------------------------
-- Derguesi ka dy mbrojtje, dhe ato presin dy koka te ndryshme:
--
--   1. "Verify JWT" i Supabase-s pret `Authorization: Bearer <jwt>`.
--      Eshte i ndezur, dhe çelesi service_role e kalon.
--   2. Kontrolli i vete funksionit pret `x-dergues-sekret`, por vetem
--      NESE eshte vendosur sekreti DERGUESI_SEKRET. Pa te, kalon.
--
-- Deri tani dergohej vetem e para. Pra gjithçka punon — derisa dikush
-- te vendose DERGUESI_SEKRET duke menduar se po shton siguri. Atehere
-- çdo thirrje kthen 401, asnje njoftim nuk niset, dhe asgje nuk e thote:
-- ora vazhdon te punoje, radha vazhdon te mbushet, dhe telefonat rrine
-- te heshtur. Nje kurth qe do te zbulohej pas ditesh.
--
-- Tani dergohen te dyja, nga i njejti çeles. Keshtu punon ne te dyja
-- rastet: me DERGUESI_SEKRET te vendosur ose jo. Kushti i vetem eshte
-- qe, nese vendoset, te jete i njejti varg si ai ne Vault — dhe kjo
-- eshte shkruar edhe te README.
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
  v_url := coalesce(nullif(btrim(coalesce(v_url, '')), ''),
                    'https://tszailnukiegljvefhzg.supabase.co/functions/v1/derguesi');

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
  'Thirret nga pg_cron çdo 5 minuta. Dergon te dyja kokat qe derguesi pret, '
  'nga i njejti çeles ne Vault.';
