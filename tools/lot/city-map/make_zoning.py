#!/usr/bin/env python3
"""Makes zoning.json, the copy of the city's zoning layers the page uses only when it cannot ask the city.

Usage: python3 make_zoning.py DOWNLOAD_FOLDER OUTPUT_FOLDER RELEASE_DATE
RELEASE_DATE is the date the city gives for its zoning districts (YYYY-MM-DD). The page shows it.
"""
import json
import sys
from pathlib import Path

from make_map import pack, read

LAYERS = {"district": "nyzd", "overlay": "nyco", "special": "nysp", "sub": "nysp_sd", "mih": "nycmih"}


def rows(path):
    for attributes, rings in read(path):
        points = [p for r in rings for p in r]
        if points:
            xs, ys = [p[0] for p in points], [p[1] for p in points]
            yield [attributes, [min(xs), min(ys), max(xs), max(ys)]] + [pack(r, (0, 0)) for r in rings]


def make(source, release):
    out, needs = {"release": release, "needs": []}, {}
    for key, name in LAYERS.items():
        out[key] = list(rows(source / (name + ".json.gz")))
    out["edes"] = [[a["ENUMBER"], int(a["BBL"]), needs.setdefault(a["DESCRIPTION"] or "", len(needs))] for a, _ in read(source / "nyedesignations.json.gz") if a["BBL"]]
    out["needs"] = list(needs)
    return out


if __name__ == "__main__":
    folder = Path(sys.argv[2])
    text = json.dumps(make(Path(sys.argv[1]), sys.argv[3]), separators=(",", ":"))
    (folder / "zoning.json").write_text(text)
    print("zoning.json", len(text) // 1024, "KB")
