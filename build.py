"""Build public/phases.json from the Tahoe Cedars phase spreadsheet.

Usage:  python build.py Cedars_address_phase_status_only.xlsx public/phases.json

Columns: Property_Street_Number, Property_Street_Name, Relocation, Phase
Relocation: Yes = required, No = not required, anything else (Maybe, blank,
<Null>, N/A) = status not confirmed. Phase: "Phase 1".."Phase 4"; blank,
<Null>, or 0 = phase not confirmed. Rows with no street number are skipped.
Same rules as the earlier build.py, plus a McKinney spelling fix.
Needs openpyxl (pip install openpyxl).
"""
import csv, json, re, sys, os
SUFFIXES = {"avenue": "ave", "av": "ave", "boulevard": "blvd", "bl": "blvd", "street": "st", "drive": "dr",
    "road": "rd", "lane": "ln", "court": "ct", "circle": "cir", "place": "pl", "way": "wy",
    "highway": "hwy", "west": "w", "east": "e", "north": "n", "south": "s"}
NULLS = {"", "<null>", "null", "none", "0", "n/a", "na"}
def normalize(addr): return " ".join(SUFFIXES.get(w, w) for w in re.sub(r"[^a-z0-9 ]", " ", addr.lower()).split())
def clean(v):
    s = re.sub(r"\s+", " ", str(v if v is not None else "")).strip()
    return "" if s.lower() in NULLS else s
def nice_case(s): return " ".join(w.lower() if re.match(r"^\d", w) else w[:1].upper() + w[1:].lower() for w in s.split(" "))
FIXES = {"Mckinney": "McKinney"}  # names title case gets wrong
_nice = nice_case
def nice_case(s): return " ".join(FIXES.get(w, w) for w in _nice(s).split(" "))
def relocation(v):
    v = v.lower()
    if v in ("yes", "y", "required", "true"): return "y"
    if v in ("no", "n", "not required", "false"): return "n"
    return "u"
def phase(v):
    m = re.search(r"\d+", v); return m.group(0) if m and m.group(0) != "0" else ""
def read_rows(path):
    import openpyxl
    ws = openpyxl.load_workbook(path, data_only=True, read_only=True).active
    it = ws.iter_rows(values_only=True); header = [clean(h).lower() for h in next(it)]
    for r in it: yield dict(zip(header, r))
def main(path, out_path):
    out, skipped, seen, conflicts, dups = [], [], {}, [], []
    for line, r in enumerate(read_rows(path), start=2):
        if not any(clean(v) for v in r.values()): continue
        num, street = clean(r.get("property_street_number")), clean(r.get("property_street_name"))
        if not num or not street: skipped.append(f"row {line}: '{num} {street}'"); continue
        addr = nice_case(f"{num} {street}")
        rec = {"a": addr, "k": normalize(addr), "p": phase(clean(r.get("phase"))), "r": relocation(clean(r.get("relocation")))}
        prev = seen.get(rec["k"])
        if prev:
            if (prev["p"], prev["r"]) != (rec["p"], rec["r"]): conflicts.append((line, addr, prev, rec))
            else: dups.append((line, addr))
            continue
        seen[rec["k"]] = rec; out.append(rec)
    out.sort(key=lambda r: r["k"])
    with open(out_path, "w", encoding="utf-8") as f: json.dump(out, f, separators=(",", ":"))
    return out, skipped, conflicts, dups
if __name__ == "__main__":
    out, skipped, conflicts, dups = main(sys.argv[1], sys.argv[2])
    print("addresses", len(out)); print("skipped", skipped); print("conflicts", conflicts); print("dups", dups)
