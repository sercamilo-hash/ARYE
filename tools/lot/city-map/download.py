#!/usr/bin/env python3
"""Downloads every New York City lot, building and street once, to build the map of the Lot to Revit page.

Usage: python3 download.py FOLDER        (about 2 GB of traffic; run it again to resume)
Public city data. Owner names are never requested here: the zoning PDF asks for its own block. FOLDER must be outside this repository.
"""
import concurrent.futures as pool
import gzip
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

DCP = "https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/"
SOURCES = {
    "lots": (DCP + "MAPPLUTO/FeatureServer/0", "BBL,Address,LotArea,BldgArea,UnitsRes,NumFloors,NumBldgs,YearBuilt,LandUse,ZoneDist1,ZoneDist2,Overlay1,SPDist1,SPDist2,SplitZone,LtdHeight,LotType,ZoneMap,CD,EDesigNum,PFIRM15_FLAG,"
             "MIHOption1,MIHOption2,MIHOption3,MIHOption4,TrnstZone,ResidFAR,AffResFAR,CommFAR,FacilFAR,ManuFAR,HistDist,Landmark,IrrLotCode,Version"),
    "streets": (DCP + "DCM_Street_Center_Line/FeatureServer/0", "Street_NM,Streetwidth,Borough"),
    "boroughs": (DCP + "NYC_Borough_Boundary/FeatureServer/0", "*"),
    "buildings": ("https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_view/FeatureServer/0", "MAPPLUTO_BBL,HEIGHT_ROOF"),
}
# The zoning layers are small: one file each, read by make_zoning.py.
ZONING = {"nyzd": "ZONEDIST", "nyco": "OVERLAY", "nysp": "SDNAME,SDLBL", "nysp_sd": "SUBDIST,SUB_AREA_NM,SDLBL", "nycmih": "Status,ProjectNam,DateAdopte,ZR_Map,MIH_Option", "nyedesignations": "ENUMBER,BBL,DESCRIPTION"}


def ask(url, params):
    for wait in (2, 5, 15, 40, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(url + "?" + urllib.parse.urlencode(params), headers={"User-Agent": "lot-reader/1.0"}), timeout=120) as reply:
                data = json.load(reply)
            if "error" not in data:
                return data
            problem = data["error"]
        except (OSError, ValueError) as error:
            problem = error
        time.sleep(wait)
    raise SystemExit(f"{url}: {problem}")


def page(folder, name, url, fields, key, start, size):
    target = folder / f"{name}-{start:08d}.json.gz"
    if target.exists():
        return 0
    data = ask(url + "/query", {"where": f"{key}>={start} AND {key}<{start + size}", "outFields": fields, "outSR": 2263, "geometryPrecision": 1, "f": "json"})
    if data.get("exceededTransferLimit"):
        raise SystemExit(f"{name}: {size} is too many for one page")
    rows = [[f["attributes"], (f.get("geometry") or {}).get("rings") or (f.get("geometry") or {}).get("paths") or []] for f in data["features"]]
    part = target.with_suffix(".part")
    with gzip.open(part, "wt", compresslevel=3) as f:
        json.dump(rows, f)
    part.rename(target)
    return len(rows)


def layer(name, fields):
    rows = []
    while True:
        data = ask(DCP + name + "/FeatureServer/0/query", {"where": "1=1", "outFields": fields, "outSR": 2263, "geometryPrecision": 1, "resultOffset": len(rows), "f": "json"})
        rows += [[f["attributes"], (f.get("geometry") or {}).get("rings") or []] for f in data["features"]]
        if not data.get("exceededTransferLimit") or not data["features"]:
            return rows


def main():
    folder = Path(sys.argv[1]).resolve()
    if Path(__file__).resolve().parents[3] in [folder, *folder.parents]:
        sys.exit("Use a folder outside this repository.")
    folder.mkdir(parents=True, exist_ok=True)
    for name, (url, fields) in SOURCES.items():
        info = ask(url, {"f": "json"})
        key, size = info["objectIdField"], min(info["maxRecordCount"], 2000)
        stats = json.dumps([{"statisticType": t, "onStatisticField": key, "outStatisticFieldName": t} for t in ("min", "max")])
        ends = {k.lower(): v for k, v in ask(url + "/query", {"where": "1=1", "outStatistics": stats, "f": "json"})["features"][0]["attributes"].items()}
        starts, count = range(int(ends["min"]), int(ends["max"]) + 1, size), 0
        with pool.ThreadPoolExecutor(6) as many:
            for k, n in enumerate(many.map(lambda s: page(folder, name, url, fields, key, s, size), starts)):
                count += n
                if k % 50 == 0:
                    print(name, k, "of", len(starts), flush=True)
        print(name, "done,", count, "new records", flush=True)
    for name, fields in ZONING.items():
        rows = layer(name, fields)
        with gzip.open(folder / f"{name}.json.gz", "wt") as f:
            json.dump(rows, f)
        print(name, len(rows), "records", flush=True)


if __name__ == "__main__":
    main()
