-- ===================================================================
-- 47. Rruget e problemit: shtimi dhe mbyllja
-- -------------------------------------------------------------------
-- Shtimi behet me RPC, jo me insert te drejtperdrejte, per nje arsye te
-- vetme: radha pa internet. Ajo ruan thirrje RPC, jo rreshta, dhe pa
-- kete funksion nje problem i shenuar ne nje zone pa sinjal do te
-- humbiste ne çastin qe mbyllet fleta — pikerisht aty ku dyqanet e
-- mbyllura jane me te shpeshta.
--
-- Id-ja vjen nga telefoni, si te vizitat. Keshtu risjellja e te njejtes
-- thirrje nga radha nuk krijon nje problem te dyte: serveri e njeh id-ne
-- dhe kthen ate qe ka.
-- ===================================================================

create or replace function public.shto_problem(
  p_id         uuid,
  p_client_id  uuid,
  p_category   text,
  p_note       text default null,
  p_visit_id   uuid default null,
  p_photo_path text default null)
returns public.problems
language plpgsql
security invoker          -- RLS vendos; funksioni nuk jep asnje leje shtese
set search_path = public, app
as $f$
declare v public.problems;
begin
  -- Risjellje nga radha: rreshti ekziston vetem nese thirrja e pare kaloi,
  -- pra me gjithçka qe mbante, fotoja brenda. Kthehet si eshte. Asnje
  -- update ketu: funksioni rri invoker, dhe RLS nuk i lejon agjentit te
  -- ndryshoje nje problem te shenuar — as te vetin. Kjo eshte me qellim:
  -- nje raport qe mund te ndryshohet pas dorezimit nuk eshte raport.
  select * into v from public.problems where id = p_id;
  if found then return v; end if;

  insert into public.problems (id, client_id, visit_id, profile_id,
                               category, note, photo_path)
  values (p_id, p_client_id, p_visit_id, auth.uid(),
          p_category, nullif(btrim(coalesce(p_note,'')), ''), p_photo_path)
  returning * into v;
  return v;
end $f$;

comment on function public.shto_problem(uuid,uuid,text,text,uuid,text) is
  'Shton nje problem. Id-ja vjen nga telefoni qe risjellja nga radha te mos krijoje dublikate.';

-- Mbyllja. Kufizimi ne tabele e kerkon shenimin; ketu kerkohet edhe qe
-- problemi te mos jete mbyllur njehere, perndryshe emri i mbyllesit te
-- pare zevendesohet pa lene gjurme.
create or replace function public.mbyll_problemin(p_id uuid, p_shenim text)
returns public.problems
language plpgsql
security invoker
set search_path = public, app
as $f$
declare v public.problems;
begin
  if btrim(coalesce(p_shenim,'')) = '' then
    raise exception 'Shkruaj çfarë u bë para se ta mbyllësh.';
  end if;
  update public.problems
     set resolved_at = now(), resolved_by = auth.uid(),
         resolution_note = btrim(p_shenim)
   where id = p_id and resolved_at is null
  returning * into v;
  if not found then
    raise exception 'Ky problem nuk ekziston ose është mbyllur tashmë.';
  end if;
  return v;
end $f$;

-- Lista per administratoren, me emrat e gatshem. Nje view i zakonshem do
-- te kthehej bosh per agjentin qe sheh vetem te vetat: RLS e tabeles
-- vlen edhe ketu, prandaj nuk duhet asnje kontroll i dyte.
create or replace view public.problems_view
with (security_invoker = true) as
select p.id, p.client_id, p.visit_id, p.category, p.note, p.photo_path,
       p.created_at, p.resolved_at, p.resolution_note,
       c.name           as client_name,
       cl.address_text  as client_address,
       coalesce(a.first_name, a.username) as agent_name,
       coalesce(z.first_name, z.username) as resolver_name,
       terr.name        as territory_name
  from public.problems p
  join public.clients  c on c.id = p.client_id
  left join public.client_locations cl on cl.client_id = c.id
  left join public.profiles a on a.id = p.profile_id
  left join public.profiles z on z.id = p.resolved_by
  -- Terreni vjen permes planit, sepse klienti nuk e mban vete. Nje pike
  -- rri normalisht ne nje plan te vetem; lateral-i merr njeren dhe nuk e
  -- shumefishon rreshtin nese dikur rri ne dy.
  left join lateral (
    select t.name
      from public.route_plan_clients rpc
      join public.route_plans rp on rp.id = rpc.route_plan_id
      join public.territories  t on t.id = rp.territory_id
     where rpc.client_id = c.id and rpc.removed_at is null
     order by rpc.created_at
     limit 1) terr on true;

do $v$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname='public' and p.proname in ('shto_problem','mbyll_problemin');
  if n <> 2 then raise exception 'Migrimi 47: funksionet nuk u krijuan (%)' , n; end if;
end $v$;
