"""Independent check of the fair share table (/tables/asylum-support-share-by-council/).

Shares no code with src/lib/league-tables/fair-share.ts. It reads the routes marts with
the standard library: every council's count and population from local-route-latest.json
(Reg_02), the raw support column from local-route-releases.json (so a withheld "*" is
known), and the United Kingdom total row of Reg_01 from regional-support-history.json.
It recomputes each council's two shares (percent, 2 dp) and the ratio (2 dp), and
compares them with the built CSV, dist/data/tables/asylum-support-share-by-council.csv.

It also reports the UK row against the sum of the councils. Any mismatch exits 1.

    npm run build
    uv run --no-project python -I scripts/audit/verify-fair-share.py
"""

import csv
import json
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MARTS = ROOT / "data/marts/uk_routes"
CSV_PATH = ROOT / "dist/data/tables/asylum-support-share-by-council.csv"


def load(name):
    return json.loads((MARTS / name).read_text())


def round2(value):
    """Half up at 2 dp, on the decimal form of the float."""
    return Decimal(repr(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


local = load("local-route-latest.json")
held = load("local-route-releases.json")["releases"][0]
history = load("regional-support-history.json")
as_at = local["snapshotDate"]
edition = next(e for e in history["editions"] if e["snapshotDate"] == as_at)
uk = edition["areas"]["United Kingdom"]
uk_supported, uk_population = uk["supportedAsylum"], uk["population"]

if held["snapshotDate"] != as_at:
    sys.exit(f"held Reg_02 column is for {held['snapshotDate']}, table for {as_at}")

areas = local["areas"]
withheld = {code for code, a in held["areas"].items() if a["supportedAsylum"] is None}
sum_supported = sum(a["supportedAsylum"] for a in areas if a["areaCode"] not in withheld)
sum_population = sum(a["population"] for a in areas)

print(f"Edition as at {as_at}; {len(areas)} councils; {len(withheld)} withheld support cells")
print(f"  UK row, people on support: {uk_supported:,}; councils sum: {sum_supported:,}; gap {uk_supported - sum_supported:,}")
print(f"  UK row, population:        {uk_population:,}; councils sum: {sum_population:,}; gap {uk_population - sum_population:,}")

expected = {}
for a in areas:
    code = a["areaCode"]
    pop_share = a["population"] / uk_population * 100
    if code in withheld:
        expected[code] = (None, pop_share, None)
        continue
    raw = held["areas"][code]["supportedAsylum"]
    if raw != a["supportedAsylum"]:
        sys.exit(f"{code}: mart count {a['supportedAsylum']} differs from the raw column {raw}")
    sup_share = a["supportedAsylum"] / uk_supported * 100
    expected[code] = (sup_share, pop_share, sup_share / pop_share)

if not CSV_PATH.exists():
    sys.exit(f"{CSV_PATH} not found: run npm run build first")

with CSV_PATH.open(newline="") as handle:
    rows = list(csv.DictReader(handle))

columns = {
    "support": "Share of UK people on asylum support",
    "population": "Share of UK population",
    "ratio": "Support share ÷ population share",
}


def matches(site, exact):
    """The site's value equals the recomputed one at 2 dp. Where the exact value sits on a
    half (x.xx5 to 1e-9), either neighbour is accepted, since that is a rounding convention."""
    if exact is None:
        return site == ""
    if site == "":
        return False
    if Decimal(site) == round2(exact):
        return True
    on_half = abs((exact * 100) % 1 - 0.5) < 1e-9
    return on_half and abs(Decimal(site) - round2(exact)) == Decimal("0.01")


seen = set()
checked = 0
bad = []
for row in rows:
    code = row["area_code"]
    seen.add(code)
    want = expected.get(code)
    if want is None:
        bad.append(f"{code} is in the CSV but not the mart")
        continue
    for key, value in zip(("support", "population", "ratio"), want):
        checked += 1
        if not matches(row[columns[key]], value):
            bad.append(f"{code} {key}: site {row[columns[key]]!r}, recomputed {value}")
    for key, value in (("UK people on asylum support", uk_supported), ("UK population", uk_population)):
        if int(row[key]) != value:
            bad.append(f"{code} {key}: site {row[key]}, Reg_01 {value}")

missing = set(expected) - seen
if missing:
    bad.append(f"missing from the CSV: {sorted(missing)}")
duplicates = len(rows) - len(seen)
if duplicates:
    bad.append(f"{duplicates} duplicate rows in the CSV")

value_diffs = sum(1 for b in bad if any(f" {k}:" in b for k in ("support", "population", "ratio")))
print(f"  {checked - value_diffs} of {checked} displayed shares and ratios match across {len(rows)} rows")
for line in bad:
    print(f"  DIFF {line}")
sys.exit(1 if bad else 0)
