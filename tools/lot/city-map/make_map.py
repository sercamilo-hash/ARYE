#!/usr/bin/env python3
"""Turns the download into the map files of the Lot to Revit page.

Usage: python3 make_map.py DOWNLOAD_FOLDER OUTPUT_FOLDER
Writes index.json (outline, main streets, search), lots-X-Y.json and buildings-X-Y.json, one pair per square of 8000 ft.
Outlines are text: feet x 10, each point minus the one before, 5 bits per letter (see `pack`; the page reads it in src/lib/citymap.js).
"""
import collections
import gzip
import json
import math
import multiprocessing
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "nyc-lot"))
from fetch_lot import area, clean, width_of  # noqa: E402

SIDE, X0, Y0 = 8000, 904000, 112000  # New York State Plane, feet
LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
RECORD = ["ZoneDist1", "ZoneDist2", "Overlay1", "SPDist1", "SPDist2", "LtdHeight", "SplitZone", "ZoneMap", "CD", "EDesigNum", "PFIRM15_FLAG", "MIH", "TrnstZone", "ResidFAR", "AffResFAR", "CommFAR", "FacilFAR", "ManuFAR", "LotType", "Historic"]


def pack(points, origin):
    out, px, py = [], origin[0] * 10, origin[1] * 10
    for x, y in points:
        x, y = round(x * 10), round(y * 10)
        for d in (x - px, y - py):
            d = d * 2 if d >= 0 else -d * 2 - 1
            while d > 31:
                out.append(LETTERS[32 | (d & 31)])
                d >>= 5
            out.append(LETTERS[d])
        px, py = x, y
    return "".join(out)


def square(x, y):
    return int((x - X0) // SIDE), int((y - Y0) // SIDE)


def corner(key):
    return X0 + key[0] * SIDE, Y0 + key[1] * SIDE


def outline(rings, tolerance):
    """The largest outer ring. ArcGIS draws outer rings clockwise and holes the other way."""
    outer = [r for r in rings if len(r) > 3 and area([tuple(p) for p in r[:-1]]) < 0]
    return clean(max(outer, key=lambda r: -area([tuple(p) for p in r[:-1]])), tolerance) if outer else None


def read(path):
    with gzip.open(path, "rt") as f:
        return json.load(f)


WORDS = {"ST": "STREET", "AVE": "AVENUE", "AV": "AVENUE", "RD": "ROAD", "BLVD": "BOULEVARD", "PL": "PLACE", "DR": "DRIVE", "CT": "COURT", "LN": "LANE", "PKWY": "PARKWAY", "TER": "TERRACE", "SQ": "SQUARE"}


def tidy(street):
    """One spelling per street, the one the page's search uses."""
    words = street.replace(".", "").replace("'", "").replace("SAINT ", "ST ").split()
    if len(words) < 2:
        return street
    return " ".join([*words[:-1], WORDS.get(words[-1], words[-1])])


def split_address(text):
    """House number and street. A numbered avenue alone has no house number."""
    text = re.sub(r"\s+", " ", (text or "").upper()).strip()
    m = re.fullmatch(r"(\d+(?:-\d+)?[A-Z]?(?: 1/2)?) (.+)", text)
    return (m[1], m[2]) if m and not re.fullmatch(r"(STREET|AVENUE|ROAD|DRIVE|PLACE|COURT|LANE|TERRACE)( NORTH| SOUTH| EAST| WEST)?", m[2]) else ("", text)


def lot_page(path):
    out = []
    for a, rings in read(path):
        ring = outline(rings, .25)
        if not ring or not a["BBL"]:
            continue
        a["MIH"] = "".join(str(k) for k in range(1, 5) if str(a[f"MIHOption{k}"]) == "1")
        a["Historic"] = a["HistDist"] or a["Landmark"]
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        key = square((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
        out.append((key, int(a["BBL"]), (lambda s: (s[0], tidy(s[1])))(split_address(a["Address"])), tuple(a[k] for k in RECORD), round(a["LotArea"] or 0), a["NumFloors"] or 0, a["YearBuilt"] or 0, a["LandUse"] or "", pack(ring, corner(key)),
                    (min(xs), min(ys), max(xs), max(ys)), a["Version"], a.get("BldgArea") or 0, a.get("UnitsRes") or 0))
    return out


def building_page(path):
    out = []
    for a, rings in read(path):
        ring = outline(rings, 1)
        if ring and len(ring) > 2 and a["MAPPLUTO_BBL"]:
            out.append((int(a["MAPPLUTO_BBL"]), round(a["HEIGHT_ROOF"] or 0, 1), [(round(x, 1), round(y, 1)) for x, y in ring]))
    return out


def lines(rows):
    return "[\n" + ",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in rows) + "\n]"


def main():
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    tiles = collections.defaultdict(lambda: {"names": {}, "records": {}, "lots": [], "streets": [], "box": [9e9, 9e9, -9e9, -9e9]})
    where, blocks, names, version, lost = {}, collections.defaultdict(set), collections.defaultdict(set), "", 0
    number = lambda table, value: table.setdefault(value, len(table))
    with multiprocessing.Pool() as many:
        for page in many.imap(lot_page, sorted(source.glob("lots-*.json.gz")), 4):
            for key, bbl, (house, street), record, size, floors, year, use, ring, box, version, built_area, homes in page:
                t = tiles[key]
                where[bbl] = (key, len(t["lots"]))
                t["lots"].append([bbl, house, number(t["names"], street), number(t["records"], record), size, floors, year, use, ring, built_area, homes])
                t["box"] = [min(t["box"][0], box[0]), min(t["box"][1], box[1]), max(t["box"][2], box[2]), max(t["box"][3], box[3])]
                blocks[bbl // 10000].add(key)
                if street:
                    names[(bbl // 10 ** 9, street)].add(key)
        built = collections.defaultdict(list)
        for page in many.imap(building_page, sorted(source.glob("buildings-*.json.gz")), 4):
            for bbl, height, ring in page:
                if bbl not in where:
                    lost += 1
                    continue
                key, n = where[bbl]
                built[key].append([n, height, pack(ring, corner(key))])
    main_streets = []
    for path in sorted(source.glob("streets-*.json.gz")):
        for a, paths in read(path):
            name, wide = re.sub(r"\s+", " ", (a["Street_NM"] or "")).strip(), width_of(a["Streetwidth"])
            for line in paths:
                line = [tuple(p[:2]) for p in line]
                if len(line) < 2:
                    continue
                key = square(*line[len(line) // 2])
                if key in tiles:
                    tiles[key]["streets"].append([name, wide, pack(line, corner(key))])
                if wide >= 100 and math.dist(line[0], line[-1]) > 60:
                    main_streets.append([name, pack([line[0], line[-1]] if len(line) < 5 else line, (X0, Y0))])
    shore = []
    for path in source.glob("boroughs-*.json.gz"):
        for a, rings in read(path):
            shore += [pack(clean([tuple(p) for p in r[:-1]], 40), (X0, Y0)) for r in rings if len(r) > 3 and abs(area([tuple(p) for p in r[:-1]])) > 400000]
    order = sorted(tiles)
    at = {k: n for n, k in enumerate(order)}
    for key in order:
        t, name = tiles[key], f"{key[0]}-{key[1]}.json"
        (target / f"lots-{name}").write_text("{" + ",\n".join(f'"{k}":{v}' for k, v in (("names", json.dumps(list(t["names"]))), ("records", lines(t["records"])), ("streets", lines(t["streets"])), ("lots", lines(t["lots"])))) + "}", encoding="utf-8")
        (target / f"buildings-{name}").write_text(lines(built[key]), encoding="utf-8")
    index = {"version": version, "side": SIDE, "x0": X0, "y0": Y0, "record": RECORD, "tiles": [[f"{k[0]}-{k[1]}", *(round(v) for v in tiles[k]["box"])] for k in order], "shore": shore, "main": main_streets,
             "blocks": {str(b): sorted(at[k] for k in s) for b, s in sorted(blocks.items())}, "names": [[boro, name, sorted(at[k] for k in s)] for (boro, name), s in sorted(names.items())]}
    (target / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")
    sizes = [p.stat().st_size for p in target.iterdir()]
    print(f"{len(where)} lots, {sum(len(b) for b in built.values())} buildings ({lost} without a lot), {len(sizes)} files, {sum(sizes) / 1e6:.0f} MB, largest {max(sizes) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
