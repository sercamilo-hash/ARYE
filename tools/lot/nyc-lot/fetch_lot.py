#!/usr/bin/env python3
"""Reads a New York City lot and its surroundings and writes the file the Lot to Revit page opens.

Usage: python3 fetch_lot.py "<address or BBL>" output.json [--reach 350]
Same public sources and field names as the NYC Lot Boundary button (ARYE.OfficeTools).
Everything is in feet, true orientation, with the lot's first corner at 0,0.
"""
import argparse
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

GEOSEARCH = "https://geosearch.planninglabs.nyc/v2/search"
PLUTO = "https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/MAPPLUTO/FeatureServer/0/query"
STREETS = "https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/DCM_Street_Center_Line/FeatureServer/0/query"
FOOTPRINTS = "https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_view/FeatureServer/0/query"
FLOOR_FT = 10.0  # only for a building without a measured height; marked "estimated"


class LotError(Exception):
    pass


def get(url, params):
    request = urllib.request.Request(url + "?" + urllib.parse.urlencode(params), headers={"User-Agent": "lot-reader/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=30) as reply:
            data = json.load(reply)
    except (OSError, ValueError) as error:
        raise LotError(f"{urllib.parse.urlsplit(url).hostname} did not answer: {error}")
    if "error" in data:
        raise LotError(f"{urllib.parse.urlsplit(url).hostname}: {data['error'].get('message', 'query refused')}")
    if data.get("exceededTransferLimit") or data.get("properties", {}).get("exceededTransferLimit"):
        raise LotError("Too many results for one query. Use a smaller --reach.")
    return data


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def inside(point, ring):
    x, y = point
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            hit = not hit
    return hit


def clean(ring, tolerance=0.25):
    """Open, counter-clockwise, without points that sit on a straight side."""
    ring = [tuple(p[:2]) for p in ring]
    if ring[0] == ring[-1]:
        ring = ring[:-1]
    if area(ring) < 0:
        ring.reverse()
    k = 0
    while k < len(ring) and len(ring) > 3:
        a, p, b = ring[k - 1], ring[k], ring[(k + 1) % len(ring)]
        length = math.dist(a, b)
        off = abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length if length else 0
        if off < tolerance:
            ring.pop(k)
            k = max(0, k - 1)
        else:
            k += 1
    return ring


def outer_rings(geometry):
    if not geometry:
        return []
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    return [clean(p[0]) for p in polygons if len(p[0]) > 3]


def to_segment(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


def street_edges(ring, others, streets):
    """An edge faces a street when no lot lies just outside it. Longest first."""
    found = []
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        length = math.dist(a, b)
        if length < 5:
            continue
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        probe = (mid[0] + (b[1] - a[1]) / length * 4, mid[1] - (b[0] - a[0]) / length * 4)
        if any(inside(probe, r) for r in others):
            continue
        near = min(streets, key=lambda s: min(to_segment(mid, p, q) for p, q in s["segments"]), default=None)
        found.append((length, {"edge": k, "name": near["name"] if near else "Street, name missing", "width": near["width"] if near else 0}))
    return [edge for _, edge in sorted(found, key=lambda e: -e[0])]


def width_of(text):
    numbers = re.findall(r"\d+(?:\.\d+)?", str(text or ""))
    return float(numbers[0]) if len(numbers) == 1 else 0.0  # ranges and "varies" stay missing


def build(subject_bbl, lots, footprints, streets):
    """City records in, page file out. No network: this is what the tests run."""
    subject = next(l for l in lots if l["id"] == subject_bbl)
    ox, oy = subject["ring"][0]
    move = lambda ring: [[round(x - ox, 3), round(y - oy, 3)] for x, y in ring]
    result = []
    for lot in lots:
        others = [l["ring"] for l in lots if l is not lot]
        buildings = []
        for shape in footprints.get(lot["id"], []):
            height, source = shape["height"], "measured"
            if height <= 0:
                height, source = lot["floors"] * FLOOR_FT, "estimated"
            if height > 0:
                buildings.append({"ring": move(shape["ring"]), "height": round(height, 2), "height_source": source})
        result.append({"id": lot["id"], "name": lot["name"], "ring": move(lot["ring"]), "recorded_area": lot["recorded_area"],
                       "district": " / ".join(lot["districts"]) or "missing", "streets": street_edges(lot["ring"], others, streets), "buildings": buildings})
    bands = []
    for street in streets:
        half = (street["width"] or 50) / 2
        for a, b in street["segments"]:
            length = math.dist(a, b)
            if length:
                nx, ny = -(b[1] - a[1]) / length * half, (b[0] - a[0]) / length * half
                bands.append({"name": street["name"], "ring": move([(a[0] - nx, a[1] - ny), (b[0] - nx, b[1] - ny), (b[0] + nx, b[1] + ny), (a[0] + nx, a[1] + ny)])})
    return {"schema": "arye-site/1", "label": subject["name"], "note": "City records, not a survey", "subject": subject_bbl, "lots": result, "streets": bands}


def find_bbl(text):
    digits = re.sub(r"\D", "", text)
    if len(digits) == 10 and re.fullmatch(r"[\d\s,.-]+", text):
        return digits
    features = get(GEOSEARCH, {"text": text, "size": 5}).get("features", [])
    matches = [(f["properties"].get("label", ""), f["properties"].get("addendum", {}).get("pad", {}).get("bbl", "")) for f in features]
    matches = [m for m in matches if m[1]]
    if not matches:
        raise LotError("No lot found for that address.")
    if len({bbl for _, bbl in matches}) > 1:
        print("Using the first of these; run again with the BBL if it is another one:", file=sys.stderr)
        for label, bbl in matches:
            print(f"  {bbl}  {label}", file=sys.stderr)
    return matches[0][1]


def fetch(bbl, reach):
    first = get(PLUTO, {"where": f"BBL={bbl}", "outFields": "*", "outSR": 2263, "f": "geojson"})
    if not first.get("features"):
        raise LotError(f"MapPLUTO has no lot {bbl}.")
    rings = outer_rings(first["features"][0]["geometry"])
    if not rings:
        raise LotError(f"Lot {bbl} has no boundary.")
    xs, ys = [p[0] for r in rings for p in r], [p[1] for r in rings for p in r]
    envelope = f"{min(xs) - reach:.0f},{min(ys) - reach:.0f},{max(xs) + reach:.0f},{max(ys) + reach:.0f}"
    spatial = {"geometry": envelope, "geometryType": "esriGeometryEnvelope", "spatialRel": "esriSpatialRelIntersects", "inSR": 2263, "outSR": 2263, "f": "geojson"}
    lots = []
    for feature in get(PLUTO, {**spatial, "where": "1=1", "outFields": "*"})["features"]:
        props, shapes = feature["properties"], outer_rings(feature["geometry"])
        if shapes:
            lots.append({"id": str(int(float(props["BBL"]))), "name": props.get("Address") or f"Lot {props.get('Lot')}", "ring": max(shapes, key=area),
                         "recorded_area": float(props.get("LotArea") or 0), "floors": float(props.get("NumFloors") or 0),
                         "districts": [d for d in (props.get("ZoneDist1"), props.get("ZoneDist2")) if d]})
    if not any(l["id"] == bbl for l in lots):
        raise LotError(f"Lot {bbl} was not returned with its surroundings.")
    footprints, ids = {}, [l["id"] for l in lots]
    for k in range(0, len(ids), 50):
        where = "MAPPLUTO_BBL IN (" + ",".join(f"'{i}'" for i in ids[k:k + 50]) + ")"
        for feature in get(FOOTPRINTS, {"where": where, "outFields": "MAPPLUTO_BBL,HEIGHT_ROOF", "outSR": 2263, "f": "geojson"})["features"]:
            for ring in outer_rings(feature["geometry"]):
                footprints.setdefault(str(feature["properties"]["MAPPLUTO_BBL"]), []).append({"ring": ring, "height": float(feature["properties"].get("HEIGHT_ROOF") or 0)})
    streets = []
    for feature in get(STREETS, {**spatial, "where": "1=1", "outFields": "Street_NM,Streetwidth"})["features"]:
        geometry = feature["geometry"]
        lines = [geometry["coordinates"]] if geometry["type"] == "LineString" else geometry["coordinates"]
        segments = [(tuple(a[:2]), tuple(b[:2])) for line in lines for a, b in zip(line, line[1:])]
        if segments:
            streets.append({"name": feature["properties"].get("Street_NM") or "Street, name missing", "width": width_of(feature["properties"].get("Streetwidth")), "segments": segments})
    return lots, footprints, streets


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("lot")
    parser.add_argument("output", type=Path)
    parser.add_argument("--reach", type=float, default=350)
    args = parser.parse_args()
    if Path(__file__).resolve().parents[3] in args.output.resolve().parents:
        sys.exit("Save the file outside this repository: it is public.")
    try:
        bbl = find_bbl(args.lot)
        site = build(bbl, *fetch(bbl, args.reach))
    except LotError as error:
        sys.exit(str(error))
    args.output.write_text(json.dumps(site), encoding="utf-8")
    subject = next(l for l in site["lots"] if l["id"] == bbl)
    print(f"{args.output}: {len(site['lots'])} lots, {sum(len(l['buildings']) for l in site['lots'])} buildings, {len(subject['streets'])} street sides")


if __name__ == "__main__":
    main()
