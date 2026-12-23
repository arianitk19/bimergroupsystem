-- ===================================================================
-- 46. Vendi ku rrine fotot e problemeve
-- -------------------------------------------------------------------
-- Kova eshte private. Nje foto e dyqanit te nje klienti nuk duhet te
-- hapet nga kushdo qe merr lidhjen: ajo tregon nje vend pune, shpesh me
-- njerez brenda, dhe i perket nje marredhenieje tregtare. Hapet vetem me
-- nje lidhje te perkohshme, te leshuar per nje person te kycur.
--
-- Rruga e dosjes nis me id-ne e klientit: <client_id>/<problem_id>.jpg.
-- Keshtu lejet mbeshteten te e njejta gje qe mbeshtetet gjithçka tjeter —
-- cilat pika i sheh ky perdorues — ne vend te nje liste te dyte qe do te
-- duhej mbajtur ne hap me te paren.
--
-- I gjithe migrimi rri brenda nje kushti: skema `storage` ekziston vetem
-- ne Supabase, jo ne bazen lokale te provave. Pa kete, suita e testeve do
-- te binte per nje gje qe nuk e prek fare logjiken e sistemit.
-- ===================================================================

do $st$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'skema storage mungon (baze lokale) — migrimi 46 u kapercye';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('problemet', 'problemet', false, 2097152,
          array['image/jpeg','image/png','image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = 2097152,
        allowed_mime_types = array['image/jpeg','image/png','image/webp'];

  -- Ngarkimi: vetem ne kovat e veta, dhe vetem per nje pike qe e sheh.
  execute $p$
    drop policy if exists problemet_upload on storage.objects;
    create policy problemet_upload on storage.objects for insert to authenticated
      with check (
        bucket_id = 'problemet'
        and (storage.foldername(name))[1]::uuid in (select app.accessible_client_ids())
      );
  $p$;

  -- Leximi: ai qe e ngarkoi, plus drejtuesit.
  execute $p$
    drop policy if exists problemet_lexo on storage.objects;
    create policy problemet_lexo on storage.objects for select to authenticated
      using (
        bucket_id = 'problemet'
        and (
          owner = auth.uid()
          or (select app.current_role()) in ('super_admin','menaxher')
        )
      );
  $p$;

  -- Fshirja: vetem administratorja. Nje agjent qe fshin foton e vet pas nje
  -- problemi te shenuar do te hiqte deshmine qe e beri vete raportin.
  execute $p$
    drop policy if exists problemet_fshi on storage.objects;
    create policy problemet_fshi on storage.objects for delete to authenticated
      using (bucket_id = 'problemet' and (select app.is_super_admin()));
  $p$;

  raise notice 'kova "problemet" u krijua, private, me kufi 2 MB';
end $st$;
