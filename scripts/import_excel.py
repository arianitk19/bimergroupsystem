"""Gjeneron seed-in SQL te BIMER GROUP nga kater Excel-at origjinale.

Perdorimi:
    python import_excel.py --out ../supabase  --xlsx-dir /rruga/te/excelat

Prodhon:
    supabase/migrations/..._10_seed_reference.sql   rajonet, terrenet, 57 planet, kodet
    supabase/seed/klientet.sql                      klientet, lokacionet, rreshtat e planeve
    docs/RAPORTI_IMPORTIT.md                        raporti i verifikimit

Skedaret Excel nuk preken. Çdo UUID eshte deterministik, prandaj
rishkrimi i seed-it nuk krijon dublikata.
"""
import argparse
import collections
import json
import os
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bimer_excel as B

XLSX = {
    "Tereni New": "Tereni New.xlsx",
    "Dukagjini": "DB Dukagjini.xlsx",
    "Anamorava": "Anamorava.xlsx",
    "Prishtina": "Data Baza Prishtina.xlsx",
}

COOP = {"1": "bashkepunuese", "x": "nderprere", "X": "nderprere"}


def q(value) -> str:
    """Vlere SQL e sigurt."""
    if value is None or value == "":
        return "null"
    return "'" + str(value).replace("'", "''") + "'"


def norm_type(raw: str):
    """Kodi i normalizuar. Variantet e te njejtit kod bashkohen."""
    if not raw:
        return None
    code = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode()
    code = code.strip().upper().replace(".", "")
    return {"FSH": "F", "SH": "S"}.get(code, code) or None


def build(xlsx_dir: str):
    paths = {region: os.path.join(xlsx_dir, name) for region, name in XLSX.items()}
    blocks, _ = B.read_all(paths)

    regions, territories, plans = {}, {}, []
    clients, locations, links, import_rows = [], [], [], []
    issues = collections.Counter()
    types = collections.Counter()

    for order, (region, source_file) in enumerate(B.REGIONS, start=1):
        regions[region] = {"id": B.det_uuid("region", region),
                           "name": region, "source_file": source_file,
                           "order": order}

    for block in blocks:
        key = (block["region"], block["territory"])
        if key not in territories:
            territories[key] = {
                "id": B.det_uuid("territory", *key),
                "region_id": regions[block["region"]]["id"],
                "name": block["territory"],
                "source_sheet": block["sheet"],
                "order": len(territories) + 1,
            }

        named = [r for r in block["rows"] if r["name"]]
        plans.append({
            "id": block["id"],
            "territory_id": territories[key]["id"],
            "title": block["title"],
            "slug": block["slug"],
            "workday": block["workday"],
            "sheet_order": block["sheet_order"],
            "source_file": block["source_file"],
            "source_sheet": block["sheet"],
            "source_row": block["source_row"],
            "count": len(named),
        })

        seen = collections.Counter(r["name"].lower() for r in named)

        for row in block["rows"]:
            raw = ('{"nr":%d,"emri":%s,"lloji":%s,"bashkepunimi":%s,"adresa":%s}'
                   % (row["nr"], _json(row["name"]), _json(row["type_raw"]),
                      _json(row["coop_raw"]), _json(row["address"])))

            if not row["name"]:
                issues["numer pa emer"] += 1
                import_rows.append({
                    "file": block["source_file"], "sheet": block["sheet"],
                    "row": row["row"], "title": block["title"], "raw": raw,
                    "status": "anashkaluar", "issue": "numer rendor pa emer",
                    "client_id": None, "link_id": None,
                })
                continue

            client_id = B.det_uuid("client", block["id"], row["row"], row["name"])
            link_id = B.det_uuid("link", block["id"], row["row"])
            code = norm_type(row["type_raw"])
            if code:
                types[code] += 1

            flags = []
            if seen[row["name"].lower()] > 1:
                flags.append("emer i perseritur ne plan")
                issues["emer i perseritur"] += 1
            if not row["address"]:
                flags.append("pa adrese")
                issues["pa adrese"] += 1
            if not code:
                flags.append("pa lloj")
                issues["pa lloj"] += 1
            if row["coop_raw"] not in ("", "1", "x", "X"):
                flags.append("bashkepunim i panjohur: %s" % row["coop_raw"])
                issues["bashkepunim i panjohur"] += 1

            clients.append({
                "id": client_id, "name": row["name"], "code": code,
                "code_raw": row["type_raw"],
                "coop": COOP.get(row["coop_raw"], "paplotesuar"),
            })
            locations.append({"client_id": client_id, "address": row["address"]})
            links.append({
                "id": link_id, "plan_id": block["id"], "client_id": client_id,
                "nr": row["nr"], "order": row["nr"],
                "dup": seen[row["name"].lower()] > 1,
            })
            import_rows.append({
                "file": block["source_file"], "sheet": block["sheet"],
                "row": row["row"], "title": block["title"], "raw": raw,
                "status": "shenuar" if flags else "importuar",
                "issue": "; ".join(flags) or None,
                "client_id": client_id, "link_id": link_id,
            })

    return dict(regions=regions, territories=territories, plans=plans,
                clients=clients, locations=locations, links=links,
                import_rows=import_rows, issues=issues, types=types)


def _json(value) -> str:
    """Vlere JSON e sigurt, perfshire thonjezat dhe karakteret e kontrollit."""
    return json.dumps("" if value is None else str(value), ensure_ascii=False)


# ------------------------------------------------------------------ SQL
def write_reference(data, path):
    out = ["-- =====================================================================",
           "-- BIMER GROUP SYSTEM — 10: Seed i te dhenave referuese",
           "-- Gjeneruar nga scripts/import_excel.py. Mos e redakto me dore.",
           "-- =====================================================================",
           ""]

    out.append("insert into public.regions (id, name, source_file, display_order) values")
    out.append(",\n".join(
        "  (%s, %s, %s, %d)" % (q(r["id"]), q(r["name"]), q(r["source_file"]), r["order"])
        for r in data["regions"].values()) + "\non conflict (id) do nothing;\n")

    out.append("insert into public.territories (id, region_id, name, source_sheet, display_order) values")
    out.append(",\n".join(
        "  (%s, %s, %s, %s, %d)" % (q(t["id"]), q(t["region_id"]), q(t["name"]),
                                    q(t["source_sheet"]), t["order"])
        for t in data["territories"].values()) + "\non conflict (id) do nothing;\n")

    out.append("insert into public.route_plans (id, territory_id, original_title, slug, workday,"
               " sheet_order, source_file, source_sheet, source_row, client_count) values")
    out.append(",\n".join(
        "  (%s, %s, %s, %s, %s, %d, %s, %s, %d, %d)" % (
            q(p["id"]), q(p["territory_id"]), q(p["title"]), q(p["slug"]), q(p["workday"]),
            p["sheet_order"], q(p["source_file"]), q(p["source_sheet"]),
            p["source_row"], p["count"])
        for p in data["plans"]) + "\non conflict (id) do nothing;\n")

    out.append("-- Kodet e kolones Lloji. Etiketat i mbush admini; importi nuk pret per to.")
    out.append("insert into public.client_types (code, display_order) values")
    out.append(",\n".join("  (%s, %d)" % (q(code), i)
                          for i, (code, _) in enumerate(data["types"].most_common(), start=1))
               + "\non conflict (code) do nothing;\n")

    open(path, "w", encoding="utf-8").write("\n".join(out))


def chunked(rows, size=400):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]


def write_clients(data, path):
    out = ["-- =====================================================================",
           "-- BIMER GROUP SYSTEM — Seed i klienteve",
           "-- Gjeneruar nga scripts/import_excel.py. %d kliente nga 57 plane." % len(data["clients"]),
           "-- Renditja origjinale e Excel-it ruhet ne original_nr dhe display_order.",
           "-- =====================================================================",
           "", "begin;", ""]

    batch_ids = {}
    out.append("insert into public.import_batches (id, source_file, rows_total, rows_imported,"
               " rows_skipped, rows_flagged, finished_at) values")
    per_file = collections.Counter(r["file"] for r in data["import_rows"])
    ok = collections.Counter(r["file"] for r in data["import_rows"] if r["status"] == "importuar")
    skip = collections.Counter(r["file"] for r in data["import_rows"] if r["status"] == "anashkaluar")
    flag = collections.Counter(r["file"] for r in data["import_rows"] if r["status"] == "shenuar")
    lines = []
    for source_file in per_file:
        batch_ids[source_file] = B.det_uuid("batch", source_file)
        lines.append("  (%s, %s, %d, %d, %d, %d, now())" % (
            q(batch_ids[source_file]), q(source_file), per_file[source_file],
            ok[source_file], skip[source_file], flag[source_file]))
    out.append(",\n".join(lines) + "\non conflict (id) do nothing;\n")

    for part in chunked(data["clients"]):
        out.append("insert into public.clients (id, name, type_code, type_code_raw, cooperation_status) values")
        out.append(",\n".join(
            "  (%s, %s, %s, %s, %s)" % (q(c["id"]), q(c["name"]), q(c["code"]),
                                        q(c["code_raw"]), q(c["coop"]))
            for c in part) + "\non conflict (id) do nothing;\n")

    for part in chunked([l for l in data["locations"] if l["address"]]):
        out.append("insert into public.client_locations (client_id, address_text) values")
        out.append(",\n".join("  (%s, %s)" % (q(l["client_id"]), q(l["address"]))
                              for l in part) + "\non conflict (client_id) do nothing;\n")

    for part in chunked(data["links"]):
        out.append("insert into public.route_plan_clients (id, route_plan_id, client_id,"
                   " original_nr, display_order, flagged_duplicate) values")
        out.append(",\n".join(
            "  (%s, %s, %s, %d, %d, %s)" % (q(l["id"]), q(l["plan_id"]), q(l["client_id"]),
                                            l["nr"], l["order"], str(l["dup"]).lower())
            for l in part) + "\non conflict (id) do nothing;\n")

    for part in chunked(data["import_rows"], 300):
        out.append("insert into public.import_rows (batch_id, source_file, source_sheet,"
                   " source_row, source_block_title, raw, status, issue, client_id,"
                   " route_plan_client_id) values")
        out.append(",\n".join(
            "  (%s, %s, %s, %d, %s, %s::jsonb, %s, %s, %s, %s)" % (
                q(batch_ids[r["file"]]), q(r["file"]), q(r["sheet"]), r["row"],
                q(r["title"]), q(r["raw"]), q(r["status"]), q(r["issue"]),
                q(r["client_id"]), q(r["link_id"]))
            for r in part)
            + "\non conflict (batch_id, source_sheet, source_row) do nothing;\n")

    out.append("commit;")
    open(path, "w", encoding="utf-8").write("\n".join(out))


def write_report(data, path):
    plans = data["plans"]
    lines = [
        "# Raporti i importit — BIMER GROUP",
        "",
        "Gjeneruar nga `scripts/import_excel.py`. Burimi: kater Excel-at origjinale, te paprekur.",
        "",
        "## Totalet",
        "",
        "| Treguesi | Vlera |",
        "| --- | --- |",
        "| Rajone | %d |" % len(data["regions"]),
        "| Terrene | %d |" % len(data["territories"]),
        "| Plane terreni | %d |" % len(plans),
        "| Rreshta te lexuar | %d |" % len(data["import_rows"]),
        "| Kliente te importuar | %d |" % len(data["clients"]),
        "| Rreshta te anashkaluar | %d |" % sum(1 for r in data["import_rows"] if r["status"] == "anashkaluar"),
        "| Rreshta te shenuar per rishikim | %d |" % sum(1 for r in data["import_rows"] if r["status"] == "shenuar"),
        "| Adresa te importuara | %d |" % sum(1 for l in data["locations"] if l["address"]),
        "",
        "## Problemet e gjetura",
        "",
        "| Problemi | Rreshta |",
        "| --- | --- |",
    ]
    for issue, count in data["issues"].most_common():
        lines.append("| %s | %d |" % (issue, count))

    lines += ["", "## Kodet e llojit", "",
              "| Kodi | Kliente |", "| --- | --- |"]
    for code, count in data["types"].most_common():
        lines.append("| `%s` | %d |" % (code, count))

    lines += ["", "## Planet", "",
              "| Rajoni | Terreni | Titulli origjinal | Dita | Kliente |",
              "| --- | --- | --- | --- | --- |"]
    terr = {t["id"]: t for t in data["territories"].values()}
    reg = {r["id"]: r for r in data["regions"].values()}
    for p in plans:
        t = terr[p["territory_id"]]
        lines.append("| %s | %s | %s | %s | %d |" % (
            reg[t["region_id"]]["name"], t["name"], p["title"], p["workday"] or "—", p["count"]))

    open(path, "w", encoding="utf-8").write("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx-dir", required=True)
    ap.add_argument("--out", default="..")
    args = ap.parse_args()

    data = build(args.xlsx_dir)

    mig = os.path.join(args.out, "supabase", "migrations",
                       "20261209090900_10_seed_reference.sql")
    seed = os.path.join(args.out, "supabase", "seed", "klientet.sql")
    rep = os.path.join(args.out, "docs", "RAPORTI_IMPORTIT.md")
    for p in (mig, seed, rep):
        os.makedirs(os.path.dirname(p), exist_ok=True)

    write_reference(data, mig)
    write_clients(data, seed)
    write_report(data, rep)

    print("Plane: %d | Kliente: %d | Anashkaluar: %d | Shenuar: %d" % (
        len(data["plans"]), len(data["clients"]),
        sum(1 for r in data["import_rows"] if r["status"] == "anashkaluar"),
        sum(1 for r in data["import_rows"] if r["status"] == "shenuar")))


if __name__ == "__main__":
    main()
