-- ===================================================================
-- 53. Mbrojtja e fushave behet e dyanshme
-- -------------------------------------------------------------------
-- `guard_order_fields` mbronte fushat e agjentit nga distributori: ai nuk
-- e ndryshon dot shenimin, urgjencen apo daten. Mire.
--
-- Por mbrojtja e kundert mungonte. Politika `orders_update` e lejon edhe
-- ate qe e krijoi porosine ta perditesoje ate — dhe asgje nuk e ndalonte
-- agjentin te shenonte porosine e vet si te dorezuar, me veten si
-- distributor. Rezultati do te ishte nje porosi qe del nga lista e
-- pritjes pa e prekur kurre nje distributor: shperndarja do te dukej e
-- kryer, malli do te rrinte ne magazine, dhe dyqani do te priste.
--
-- Kjo nuk eshte ngritje e te drejtave — agjenti prek vetem porosite e
-- veta. Eshte dicka tjeter: regjistri i shperndarjes pushon se qeni
-- deshmi e asaj qe ndodhi vertet.
--
-- U gjet nga prova A2, e shkruar pikerisht per te pyetur "a mundet?".
-- Asnje panel nuk e perdorte kete te drejte: set_order_status thirret
-- vetem nga paneli i distributorit dhe i administratores. Pra mbyllja e
-- saj nuk heq asnje mundesi qe dikush e kishte ne pune.
--
-- Agjenti e ruan te drejten mbi fushat e veta — shenimin, urgjencen —
-- sepse ato jane te tijat dhe mund t'i duhet t'i ndreqe.
-- ===================================================================

create or replace function app.guard_order_fields()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $f$
begin
  if app.is_super_admin() then
    return new;                      -- administratorja mund gjithmone
  end if;

  if app.is_distributor() then
    -- Distributori nuk i prek fushat e agjentit.
    new.client_id     := old.client_id;
    new.visit_id      := old.visit_id;
    new.route_plan_id := old.route_plan_id;
    new.territory_id  := old.territory_id;
    new.created_by    := old.created_by;
    new.note          := old.note;
    new.urgency       := old.urgency;
    new.order_date    := old.order_date;
  else
    -- Kushdo tjeter — agjenti, menaxherja — nuk i prek fushat e
    -- shperndarjes. Ato i shkruan vetem ai qe e ben punen.
    new.status             := old.status;
    new.distributor_id     := old.distributor_id;
    new.picked_up_at       := old.picked_up_at;
    new.delivered_at       := old.delivered_at;
    new.undelivered_reason := old.undelivered_reason;
  end if;

  return new;
end $f$;

do $v$
declare n int;
begin
  select count(*) into n from pg_trigger
   where tgname = 'orders_guard_fields' and not tgisinternal;
  if n <> 1 then raise exception 'Migrimi 53: kembeza mungon (%)', n; end if;
end $v$;

-- ------------------------------------------------- refuzimi te dera
-- Kembeza siper e ben ndryshimin te pamundur, por ne heshtje: thirresi
-- merr sukses dhe asgje nuk ndodh. Nje "po" i rreme eshte me keq se nje
-- "jo". Prandaj funksioni refuzon vete, me fjale; kembeza mbetet mbrojtja
-- e dyte, per ate qe shkruan drejt e ne tabele pa kaluar ketej.
CREATE OR REPLACE FUNCTION public.set_order_status(p_order_id uuid, p_status order_status, p_reason text DEFAULT NULL::text)
 RETURNS order_status
 LANGUAGE plpgsql
 SET search_path TO 'public', 'app'
AS $function$
declare
  o      public.orders%rowtype;
  v_une  uuid := auth.uid();
  v_adm  boolean := app.is_super_admin();
begin
  -- Gjendjen e porosise e ndryshon ai qe e ben punen: distributori, ose
  -- administratorja. Pa kete rresht, edhe agjenti qe e krijoi porosine
  -- mund ta shenonte si te dorezuar — dhe ajo do te dilte nga lista e
  -- pritjes pa e prekur kurre nje distributor.
  if not (app.is_distributor() or app.is_super_admin()) then
    raise exception 'Gjendjen e porosisë e ndryshon distributori.'
      using errcode = '42501';
  end if;

  select * into o from public.orders where id = p_order_id;
  if not found then
    raise exception 'Porosia nuk u gjet.' using errcode = 'P0002';
  end if;

  if p_status = o.status then
    return o.status;                     -- asgje per te bere
  end if;

  -- Kush e mori porosine, ai e mbyll. Administratori mund gjithmone.
  if o.status <> 'ne_pritje' and o.distributor_id is distinct from v_une and not v_adm then
    raise exception 'Këtë porosi e ka marrë një distributor tjetër.' using errcode = '42501';
  end if;

  if p_status = 'ne_distribuim' then
    if o.status not in ('ne_pritje', 'e_dorezuar', 'e_paderguar') then
      raise exception 'Porosia është tashmë në distribuim.' using errcode = '22023';
    end if;
    update public.orders set
      status             = 'ne_distribuim',
      distributor_id     = coalesce(o.distributor_id, v_une),
      picked_up_at       = coalesce(o.picked_up_at, now()),
      delivered_at       = null,
      undelivered_reason = null
    where id = p_order_id;

  elsif p_status = 'e_dorezuar' then
    if o.status <> 'ne_distribuim' then
      raise exception 'Porosia duhet marrë në distribuim para se të dorëzohet.'
        using errcode = '22023';
    end if;
    update public.orders set
      status = 'e_dorezuar', delivered_at = now(), undelivered_reason = null
    where id = p_order_id;

  elsif p_status = 'e_paderguar' then
    if o.status <> 'ne_distribuim' then
      raise exception 'Porosia duhet marrë në distribuim para se të shënohet e padërguar.'
        using errcode = '22023';
    end if;
    if nullif(btrim(coalesce(p_reason, '')), '') is null then
      raise exception 'Shkruaj arsyen pse nuk u dorëzua.' using errcode = '22023';
    end if;
    update public.orders set
      status = 'e_paderguar', delivered_at = null, undelivered_reason = btrim(p_reason)
    where id = p_order_id;

  elsif p_status = 'ne_pritje' then
    if not v_adm then
      raise exception 'Vetëm administratori e kthen porosinë në pritje.' using errcode = '42501';
    end if;
    update public.orders set
      status = 'ne_pritje', distributor_id = null, picked_up_at = null,
      delivered_at = null, undelivered_reason = null
    where id = p_order_id;
  end if;

  return p_status;
end;
$function$;
