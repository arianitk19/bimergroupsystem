"""Leximi i perbashket i kater Excel-ave te BIMER GROUP.

Nuk ndryshon asgje ne skedaret burimore. Kthen blloqet (planet) dhe
rreshtat e klienteve ashtu si jane, bashke me vendndodhjen e sakte
te qelizes nga erdhi secili rresht.
"""
import re
import unicodedata
import uuid
import openpyxl

NAMESPACE = uuid.UUID("b1e3a7c4-0000-4000-8000-000000000001")

REGIONS = [
    ("Tereni New", "Tereni New.xlsx"),
    ("Dukagjini", "DB Dukagjini.xlsx"),
    ("Anamorava", "Anamorava.xlsx"),
    ("Prishtina", "Data Baza Prishtina.xlsx"),
]

WORKDAYS = {"Hane": "hane", "Marte": "marte", "Merkure": "merkure",
            "Enjte": "enjte", "Premte": "premte"}


def det_uuid(*parts) -> str:
    return str(uuid.uuid5(NAMESPACE, "|".join(str(p) for p in parts)))


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return re.sub(r"-{2,}", "-", text) or "plan"


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", str(text)).strip()


def is_int(value) -> bool:
    if value is None:
        return False
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return float(value).is_integer()
    return str(value).strip().isdigit()


def cell(value) -> str:
    return "" if value is None else str(value).strip()


def territory_for(region: str, sheet: str, title: str) -> str:
    """Terreni i nje blloku.

    Per tre rajonet e para terreni eshte emri i fletes. Prishtina i ka
    fletet sipas ditёs, prandaj terreni merret nga permbajtja: planet e
    Podujeves jane terren me vete, pjesa tjeter eshte Prishtina.
    """
    if region != "Prishtina":
        return sheet
    return "Podujeve" if "podujev" in title.lower() else "Prishtina"


def read_workbook(path: str, region: str, source_file: str):
    """Kthen (blloqet, rreshtat) per nje skedar."""
    workbook = openpyxl.load_workbook(path, data_only=True)
    blocks, rows = [], []

    for sheet in workbook.worksheets:
        if sheet.title.strip() == "Sheet1":
            continue

        counts = {}
        for row in sheet.iter_rows():
            for c in row:
                if is_int(c.value):
                    counts[c.column] = counts.get(c.column, 0) + 1
        if not counts:
            continue

        nr_col = max(counts, key=lambda k: counts[k])
        name_col = nr_col + 1

        # Nje bllok nis te rreshti i titullit: kolona e numrit nuk mban
        # numer dhe diku ne te eshte titulli. Te disa fletё (Merkure,
        # Prizren) titulli rri pikerisht ne kolonen e numrit, jo ne ate
        # te emrit, prandaj shikohen te dyja.
        starts, titles = [], {}
        for r in range(1, sheet.max_row + 1):
            if is_int(sheet.cell(r, nr_col).value):
                continue
            left = squash(cell(sheet.cell(r, nr_col).value))
            right = squash(cell(sheet.cell(r, name_col).value))
            title = None
            if left and not left.isdigit() and left.lower().rstrip('.') != 'nr':
                title = left
            elif right and not right.isdigit():
                title = right
            if title:
                starts.append(r)
                titles[r] = title
        starts.append(sheet.max_row + 1)

        order = 0
        for i in range(len(starts) - 1):
            head, tail = starts[i], starts[i + 1]
            title = titles[head]
            body = []
            for r in range(head + 1, tail):
                if not is_int(sheet.cell(r, nr_col).value):
                    continue
                body.append({
                    "nr": int(float(sheet.cell(r, nr_col).value)),
                    "name": squash(cell(sheet.cell(r, name_col).value)),
                    "type_raw": cell(sheet.cell(r, name_col + 1).value),
                    "coop_raw": cell(sheet.cell(r, name_col + 2).value),
                    "address": squash(cell(sheet.cell(r, name_col + 3).value)),
                    "row": r,
                })
            if not body:
                continue

            order += 1
            territory = territory_for(region, sheet.title.strip(), title)
            block = {
                "id": det_uuid("plan", region, sheet.title.strip(), title),
                "region": region,
                "territory": territory,
                "sheet": sheet.title.strip(),
                "title": title,
                "slug": slugify(f"{region}-{title}"),
                "workday": WORKDAYS.get(sheet.title.strip()),
                "sheet_order": order,
                "source_file": source_file,
                "source_row": head,
                "rows": body,
            }
            blocks.append(block)
            for item in body:
                item["block"] = block
                rows.append(item)

    return blocks, rows


def read_all(paths: dict):
    """paths: {region_name: filesystem path}"""
    blocks, rows = [], []
    for region, source_file in REGIONS:
        b, r = read_workbook(paths[region], region, source_file)
        blocks.extend(b)
        rows.extend(r)
    return blocks, rows
