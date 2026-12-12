"""Seed kompakt: te dhenat e papershkruara + transformimi ne SQL.

Ne vend te 1.5 MB me INSERT te gjeneruar, dergohen vetem rreshtat e
Excel-it dhe nje bllok SQL qe nxjerr prej tyre klientet, lokacionet,
rreshtat e planeve dhe gjurmen e importit.
"""
import os, sys, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bimer_excel as B

XLSX = {"Tereni New":"Tereni New.xlsx","Dukagjini":"DB Dukagjini.xlsx",
        "Anamorava":"Anamorava.xlsx","Prishtina":"Data Baza Prishtina.xlsx"}

def q(v):
    """Tekst gjithmone si varg. Vargu bosh mbetet bosh, jo NULL:
    ndryshe rreshtat pa emer nuk dallohen dot ne SQL."""
    return "'" + str(v or "").replace("'", "''") + "'"

def qn(v):
    """Null kur mungon — vetem per kodin e llojit."""
    if v is None or v == "": return "null"
    return "'" + str(v).replace("'", "''") + "'"

def norm_type(raw):
    if not raw: return None
    c = unicodedata.normalize("NFKD", raw).encode("ascii","ignore").decode()
    c = c.strip().upper().replace(".","")
    return {"FSH":"F","SH":"S"}.get(c, c) or None

def build(xlsx_dir):
    paths = {r: os.path.join(xlsx_dir, n) for r, n in XLSX.items()}
    blocks, _ = B.read_all(paths)
    parts = ["create table if not exists public._stg_import (",
             "  slug text, nr int, name text, typ text, coop text, addr text, srow int);",
             "truncate public._stg_import;"]
    for bl in blocks:
        vals = []
        for r in bl["rows"]:
            vals.append("(%d,%s,%s,%s,%s,%d)" % (
                r["nr"], q(r["name"]), qn(norm_type(r["type_raw"])),
                q(r["coop_raw"]), q(r["address"]), r["row"]))
        parts.append(
            "insert into public._stg_import(slug,nr,name,typ,coop,addr,srow) select %s,* from (values\n%s) t;"
            % (q(bl["slug"]), ",\n".join(vals)))
    return "\n".join(parts), len(blocks)

DERIVE = r"""
-- Nxjerrja e te dhenave nga tabela e perkohshme. Idempotente: çdo id
-- eshte md5 i burimit, prandaj rishkrimi nuk krijon dublikata.
with s as (
  select st.*, rp.id as plan_id, rp.source_file, rp.source_sheet,
         md5('c|'||st.slug||'|'||st.srow||'|'||st.name)::uuid as cid,
         md5('l|'||st.slug||'|'||st.srow)::uuid as lid,
         count(*) filter (where st.name <> '') over (partition by st.slug, lower(st.name)) as same_name
  from public._stg_import st
  join public.route_plans rp on rp.slug = st.slug
),
b as (
  insert into public.import_batches (id, source_file, rows_total, rows_imported, rows_skipped, rows_flagged, finished_at)
  select md5('b|'||source_file)::uuid, source_file, count(*),
         count(*) filter (where name <> '' and addr <> '' and typ is not null and same_name = 1 and coop in ('','1','x','X')),
         count(*) filter (where name = ''),
         count(*) filter (where name <> '' and (addr = '' or typ is null or same_name > 1 or coop not in ('','1','x','X')))
       , now()
  from s group by source_file
  on conflict (id) do nothing
  returning 1
),
c as (
  insert into public.clients (id, name, type_code, type_code_raw, cooperation_status)
  select cid, name, typ, typ,
         case coop when '1' then 'bashkepunuese' when 'x' then 'nderprere'
                   when 'X' then 'nderprere' else 'paplotesuar' end::public.cooperation_status
  from s where name <> ''
  on conflict (id) do nothing
  returning 1
),
cl as (
  insert into public.client_locations (client_id, address_text)
  select cid, addr from s where name <> '' and addr <> ''
  on conflict (client_id) do nothing
  returning 1
),
rpc as (
  insert into public.route_plan_clients (id, route_plan_id, client_id, original_nr, display_order, flagged_duplicate)
  select lid, plan_id, cid, nr, nr, same_name > 1
  from s where name <> ''
  on conflict (id) do nothing
  returning 1
)
insert into public.import_rows (batch_id, source_file, source_sheet, source_row,
                                source_block_title, raw, status, issue, client_id, route_plan_client_id)
select md5('b|'||s.source_file)::uuid, s.source_file, s.source_sheet, s.srow,
       rp2.original_title,
       jsonb_build_object('nr',s.nr,'emri',s.name,'lloji',s.typ,'bashkepunimi',s.coop,'adresa',s.addr),
       case when s.name = '' then 'anashkaluar'
            when s.addr = '' or s.typ is null or s.same_name > 1 or s.coop not in ('','1','x','X') then 'shenuar'
            else 'importuar' end::public.import_row_status,
       nullif(concat_ws('; ',
         case when s.name = '' then 'numer rendor pa emer' end,
         case when s.name <> '' and s.same_name > 1 then 'emer i perseritur ne plan' end,
         case when s.name <> '' and s.addr = '' then 'pa adrese' end,
         case when s.name <> '' and s.typ is null then 'pa lloj' end,
         case when s.name <> '' and s.coop not in ('','1','x','X') then 'bashkepunim i panjohur: '||s.coop end
       ), ''),
       case when s.name <> '' then s.cid end,
       case when s.name <> '' then s.lid end
from s join public.route_plans rp2 on rp2.id = s.plan_id
on conflict (batch_id, source_sheet, source_row) do nothing;

drop table public._stg_import;
"""

if __name__ == "__main__":
    xdir = sys.argv[1]
    out = sys.argv[2]
    stg, n = build(xdir)
    sql = stg + "\n" + DERIVE
    open(out, "w", encoding="utf-8").write(sql)
    print("plane:", n, " bytes:", len(sql))
