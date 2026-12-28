"""Generates a small, fully invented demo data set for a 5-minute SpoolTrack demo (demo-data/).

Every name here is made up: no real yard, hull, yacht or company data.
Run:  python3 scripts/make_demo.py
Requires: openpyxl
"""
from pathlib import Path
import random

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "demo-data"
random.seed(42)  # same files every run

HEAD_FILL = PatternFill("solid", fgColor="1D5FD1")
HEAD_FONT = Font(bold=True, color="FFFFFF")

ISO_H = ["izometri_no", "revizyon", "sistem", "konum_turu", "konum_adi"]
SPOOL_H = ["spool_no", "izometri_no", "revizyon", "baslangic_durumu"]
MAT_H = ["malzeme_kodu", "malzeme_aciklamasi", "cap_olcu", "malzeme_kalitesi", "birim", "toplam_miktar", "depo_stogu"]
SM_H = ["spool_no", "izometri_no", "revizyon", "malzeme_kodu", "miktar"]


def write(name: str, sheet: str, header, rows):
    wb = Workbook()
    ws = wb.active
    ws.title = sheet
    ws.append(header)
    for r in rows:
        ws.append(r)
    for i, h in enumerate(header, start=1):
        c = ws.cell(row=1, column=i)
        c.fill, c.font = HEAD_FILL, HEAD_FONT
        ws.column_dimensions[c.column_letter].width = max(14, len(h) + 4)
    if "revizyon" in header:
        col = header.index("revizyon") + 1
        for r in range(2, len(rows) + 2):
            ws.cell(row=r, column=col).number_format = "@"
    ws.freeze_panes = "A2"
    OUT.mkdir(parents=True, exist_ok=True)
    wb.save(OUT / name)


# Systems: (name, prefix, material code of its pipe, elbow, flange)
SYSTEMS = [
    ("Fuel Oil", "FO", "PIPE-DN50-CS", "ELB-DN50-CS", "FLG-DN50-CS"),
    ("Sea Water", "SW", "PIPE-DN80-CUNI", "ELB-DN80-CUNI", "FLG-DN80-CUNI"),
    ("Fresh Water", "FW", "PIPE-DN25-SS", "ELB-DN25-SS", "FLG-DN25-SS"),
    ("Chilled Water", "CHW", "PIPE-DN40-SS", "ELB-DN40-SS", "FLG-DN40-SS"),
]
LOCS = [("Zone", "Z01"), ("Zone", "Z02"), ("Block", "B05")]

isos, spools, sm = [], [], []
n = 0
for lt, ln in LOCS:
    for sysname, pre, pipe, elb, flg in SYSTEMS:
        n += 1
        iso = f"{pre}-{200 + n}-001"
        isos.append([iso, "A", sysname, lt, ln])
        for s in range(1, 4):
            sp = f"{iso}-SP{s:02d}"
            spools.append([sp, iso, "A", "Başlamadı"])
            sm.append([sp, iso, "A", pipe, round(random.uniform(1.5, 4.5), 1)])
            sm.append([sp, iso, "A", elb, random.randint(1, 3)])
            sm.append([sp, iso, "A", flg, 2])

# A second revision of one isometric shows that revisions stay apart.
isos.append(["FO-201-001", "B", "Fuel Oil", "Zone", "Z01"])
# An isometric without spools yet → "Spool Tanımlanmamış"
isos.append(["FW-299-001", "A", "Fresh Water", "Block", "B05"])

# Some spools already in production so the screens are not empty
spools[0][3] = "Bitti"
spools[1][3] = "Devam Ediyor"
spools[4][3] = "Bitti"
spools[5][3] = "Bitti"
spools[6][3] = "Devam Ediyor"
# Two deliberate mistakes to show the preview validation in the demo
spools.append(["SW-202-001-SP09", "SW-202-001", "C", "Başlamadı"])  # revision C does not exist
spools.append(["FW-203-001-SP04", "FW-203-001", "A", "yarım"])       # unknown status

write("1_demo_izometri.xlsx", "Izometriler", ISO_H, isos)
write("2_demo_spool.xlsx", "Spoollar", SPOOL_H, spools)

# Total material list. Pipe lengths in m, sizes so the pipe-weight column fills in.
need = {}
for row in sm:
    need[row[3]] = need.get(row[3], 0) + row[4]
MATS = [
    ("PIPE-DN50-CS", "Boru dikişsiz", "Ø60.3x3.91", "Carbon Steel ST37", "m"),
    ("ELB-DN50-CS", "90 derece dirsek", "DN50", "Carbon Steel", "adet"),
    ("FLG-DN50-CS", "Kaynak boyunlu flanş PN16", "DN50", "Carbon Steel", "adet"),
    ("PIPE-DN80-CUNI", "Boru", "Ø88.9x2.0", "CuNi 90/10", "m"),
    ("ELB-DN80-CUNI", "90 derece dirsek", "DN80", "CuNi 90/10", "adet"),
    ("FLG-DN80-CUNI", "Flanş PN10", "DN80", "CuNi 90/10", "adet"),
    ("PIPE-DN25-SS", "Boru", "DN25", "AISI 316L SCH 10S", "m"),
    ("ELB-DN25-SS", "90 derece dirsek", "DN25", "AISI 316L", "adet"),
    ("FLG-DN25-SS", "Flanş PN16", "DN25", "AISI 316L", "adet"),
    ("PIPE-DN40-SS", "Boru", "Ø48.3x2.77", "AISI 316L", "m"),
    ("ELB-DN40-SS", "90 derece dirsek", "DN40", "AISI 316L", "adet"),
    ("FLG-DN40-SS", "Flanş PN16", "DN40", "AISI 316L", "adet"),
]
mats = []
for code, desc, size, grade, unit in MATS:
    total = round(need[code] * 1.1, 1) if unit == "m" else int(need[code] + 2)
    stock = round(total * random.choice([0.3, 0.5, 0.8, 1.2]), 1) if unit == "m" else int(total * random.choice([0.3, 0.5, 1.0]))
    mats.append([code, desc, size, grade, unit, total, stock])
write("3_demo_toplam_malzeme.xlsx", "Malzemeler", MAT_H, mats)
write("4_demo_spool_malzeme.xlsx", "SpoolMalzeme", SM_H, sm)

print("demo data:", sorted(p.name for p in OUT.glob("*.xlsx")),
      "isos", len(isos), "spools", len(spools), "materials", len(mats), "spool-material", len(sm))
