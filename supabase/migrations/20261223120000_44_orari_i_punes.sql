-- ===================================================================
-- 44. Ora qe i nis punet e planifikuara
-- -------------------------------------------------------------------
-- pg_cron punon ne UTC. Kosova eshte UTC+1 dimrit dhe UTC+2 veres, pra
-- nje orar i ngulitur si "06:30 UTC" do te thote 07:30 dimrit dhe 08:30
-- veres. Njoftimi i mengjesit do te zhvendosej me nje ore ne fundjaven e
-- fundit te marsit, dhe askush nuk do ta kuptonte pse — as atehere, as
-- ne tetor kur te kthehej.
--
-- Prandaj ora nuk vendoset ne cron. Cron-i punon shpesh dhe me te
-- njejtin hap gjate gjithe vitit; funksioni me poshte e lexon oren
-- LOKALE dhe vendos vete nese ka ardhur çasti. Keshtu ndryshimi i ores
-- nuk e prek fare planifikimin.
--
-- Mbrojtja nga perseritja nuk eshte nje flamur: eshte vete radha. Nese
-- per sot tashme ekziston nje njoftim i atij lloji, puna nuk perseritet.
-- Keshtu edhe nje rinisje e bazes ose nje cron qe fiket e ndizet nuk
-- prodhon dy njoftime per te njejten gje.
-- ===================================================================

-- p_tani ekziston vetem qe kjo te jete e provueshme. Pa te, degët e
-- mengjesit dhe te mbremjes do te mund te provoheshin vetem duke pritur
-- oren e sakte — pra kurre ne nje suite testesh, dhe atehere do te
-- mesoheshin ne prodhim. Funksioni eshte i ndaluar per çdo perdorues,
-- prandaj askush nuk e perdor dot per te shtyre oren.
create or replace function public.puna_e_orarit(p_tani timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, app
as $f$
declare
  v_tani  timestamptz := coalesce(p_tani, now());
  v_ora   int  := extract(hour   from (v_tani at time zone 'Europe/Belgrade'));
  v_min   int  := extract(minute from (v_tani at time zone 'Europe/Belgrade'));
  v_sot   date := (v_tani at time zone 'Europe/Belgrade')::date;
  v_mengjes int := 0; v_mbremje int := 0; v_hapura int := 0;
  v_mbyllur int := 0; v_vonuar  int := 0;
begin
  -- Gjithmone: vizitat e harruara mbyllen, dhe njoftimet e vjetruara
  -- shenohen. Keto nuk kane ore te vetin — sa me shpejt, aq me mire.
  v_mbyllur := public.mbyll_vizitat_e_harruara(2);
  v_vonuar  := public.shenoji_te_vonuarat();
  v_hapura  := public.njofto_vizitat_e_hapura(1);

  -- 07:30 lokale, me nje dritare qe mbulon hapin e cron-it.
  if v_ora = 7 and v_min >= 30 then
    if not exists (
      select 1 from public.notifications
       where kind = 'plani_i_dites'
         and (created_at at time zone 'Europe/Belgrade')::date = v_sot)
    then
      v_mengjes := public.njofto_mengjesin();
    end if;
  end if;

  -- 19:00 lokale.
  if v_ora = 19 then
    if not exists (
      select 1 from public.notifications
       where kind in ('permbledhja','pa_dale')
         and (created_at at time zone 'Europe/Belgrade')::date = v_sot)
    then
      v_mbremje := public.njofto_mbremjen();
    end if;
  end if;

  return jsonb_build_object(
    'ora_lokale', v_ora || ':' || lpad(v_min::text, 2, '0'),
    'mengjes', v_mengjes, 'mbremje', v_mbremje,
    'kujtesa', v_hapura, 'vizita_te_mbyllura', v_mbyllur,
    'njoftime_te_vonuara', v_vonuar);
end $f$;

revoke all on function public.puna_e_orarit(timestamptz) from public, anon, authenticated;

comment on function public.puna_e_orarit(timestamptz) is
  'Thirret shpesh nga pg_cron. Lexon oren lokale dhe vendos vete çfare '
  'duhet bere, qe ndryshimi i ores veres/dimrit te mos e zhvendose asgje.';

-- Planifikimi behet vetem nese pg_cron ekziston. Pa te funksioni rri gati.
do $c$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('bimer-puna-e-orarit')
      where exists (select 1 from cron.job where jobname = 'bimer-puna-e-orarit');
    -- Çdo 10 minuta: mjafton per nje dritare 07:30-07:59 dhe 19:00-19:59,
    -- dhe i mban kujtesat e vizitave te hapura te freskëta pa e ngarkuar.
    perform cron.schedule('bimer-puna-e-orarit', '*/10 * * * *',
      $q$select public.puna_e_orarit();$q$);
    raise notice 'pg_cron: puna e orarit u planifikua çdo 10 minuta';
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
   where ns.nspname = 'public' and p.proname = 'puna_e_orarit';
  if n <> 1 then raise exception 'Migrimi 44: funksioni nuk u krijua'; end if;
end $v$;
