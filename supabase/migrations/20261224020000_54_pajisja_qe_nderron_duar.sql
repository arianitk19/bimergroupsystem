-- ===================================================================
-- 54. Nje telefon qe nderron duar
-- -------------------------------------------------------------------
-- `regjistro_pajisjen` e thoshte qarte synimin: `on conflict (endpoint)
-- do update set profile_id = excluded.profile_id` — telefoni i kalon
-- atij qe eshte kycur tani.
--
-- Por politika e mposhtte ate synim. `push_own` ka USING (profile_id =
-- auth.uid()), dhe ne nje UPDATE ajo matet mbi rreshtin QE EKZISTON —
-- pra mbi pronarin e vjeter. Perdoruesi i ri nuk e prek dot rreshtin,
-- dhe regjistrimi deshton me nje gabim qe ai e sheh ne ekran kur jep
-- lejen e njoftimeve.
--
-- Pasoja nuk eshte vetem nje gabim. Rreshti mbetet i lidhur me pronarin
-- e vjeter, pra njoftimet e TIJ vazhdojne te shkojne ne ate telefon —
-- qe tani e mban dikush tjeter. Nje agjente do te lexonte njoftimet e
-- nje kolegeje.
--
-- Zgjidhja nuk eshte te zbutet politika, sepse ajo mbron gjithçka tjeter.
-- Funksioni behet `security definer`: ai e shkruan vete profile_id nga
-- auth.uid() dhe nuk pranon parameter per te, pra askush nuk regjistron
-- dot nje pajisje ne emer te tjetrit. Garancia rri brenda funksionit, aty
-- ku mund te lexohet, ne vend qe te varet nga nje politike qe ketu
-- pengon pikerisht ate qe duhet te ndodhe.
-- ===================================================================

create or replace function public.regjistro_pajisjen(
  p_endpoint text,
  p_p256dh   text,
  p_auth     text,
  p_ua       text default null
)
returns void
language plpgsql
security definer
set search_path = public, app
as $f$
begin
  if auth.uid() is null then
    raise exception 'Duhet të jesh i kyçur.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_endpoint,'')) = '' or btrim(coalesce(p_p256dh,'')) = ''
     or btrim(coalesce(p_auth,'')) = '' then
    raise exception 'Të dhënat e pajisjes janë të paplota.' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set profile_id   = excluded.profile_id,
        p256dh       = excluded.p256dh,
        auth         = excluded.auth,
        user_agent   = excluded.user_agent,
        failed_count = 0,
        last_ok_at   = now();
end $f$;

revoke all on function public.regjistro_pajisjen(text,text,text,text) from public, anon;
grant execute on function public.regjistro_pajisjen(text,text,text,text) to authenticated;
