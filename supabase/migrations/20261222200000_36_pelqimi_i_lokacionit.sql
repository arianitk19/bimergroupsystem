-- ===================================================================
-- 36. Pelqimi i punetorit per regjistrimin e vendndodhjes
-- -------------------------------------------------------------------
-- Sistemi ruan koordinatat e punetorit ne kater raste: check-in,
-- check-out, shtim pike te re, dhe ruajtje me dore e lokacionit. Kjo
-- eshte e dhene personale e tij, jo e kompanise, dhe deri tani ai nuk
-- ishte pyetur kurre. Tani pyetet nje here, dhe pa pergjigje nuk hyn.
--
-- Ruhet ora, jo nje true/false: nese teksti ndryshon ndonje dite, ora
-- tregon se cilin tekst ka pranuar secili. Nje flamur i thjeshte nuk do
-- ta tregonte kete, dhe atehere pelqimi do te ishte i pavertetueshem.
-- ===================================================================

alter table public.profiles
  add column if not exists location_consent_at timestamptz;

comment on column public.profiles.location_consent_at is
  'Ora kur punetori pranoi njoftimin per regjistrimin e vendndodhjes. '
  'Null do te thote qe nuk e ka pranuar ende.';

-- Punetori e shenon vete pelqimin e vet, dhe askujt tjeter.
-- security invoker nuk mjafton: RLS-ja e profileve e ndalon punetorin te
-- shkruaje ne rreshtin e vet (migrimi 12 e mbyll pikerisht per te mos i
-- lejuar ngritjen e rolit). Prandaj definer, por me nje kusht te ngushte:
-- shkruan vetem rreshtin e vet, vetem kete kolone, dhe vetem nje here.
create or replace function public.prano_lokacionin()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $f$
declare
  v_kur timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Nuk ka llogari te kycur.' using errcode = '42501';
  end if;

  update public.profiles
     set location_consent_at = coalesce(location_consent_at, now())
   where id = auth.uid()
     and is_active
  returning location_consent_at into v_kur;

  if v_kur is null then
    raise exception 'Llogaria nuk eshte aktive.' using errcode = '42501';
  end if;

  return v_kur;
end $f$;

revoke all on function public.prano_lokacionin() from public, anon;
grant execute on function public.prano_lokacionin() to authenticated;

do $v$
declare n int;
begin
  select count(*) into n from information_schema.columns
   where table_schema='public' and table_name='profiles'
     and column_name='location_consent_at';
  if n <> 1 then raise exception 'Migrimi 36: kolona nuk u krijua'; end if;
end $v$;
