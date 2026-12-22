# City map files
Downloads the lots, buildings, streets and zoning of New York City and packs them for the page, for places where the page cannot ask the city itself.

## When to run it
Project and lot stage. Only for a copy of the page inside claude.ai or without internet. On the web the page asks the city directly and does not need this.

## What it needs
Python 3.9 or later, about 2 GB of free space, and access to `services5.arcgis.com` and `services6.arcgis.com`. No key. State Plane feet.

## Run it
From the repository folder:

    python3 tools/lot/city-map/download.py DOWNLOAD_FOLDER
    python3 tools/lot/city-map/make_map.py DOWNLOAD_FOLDER city
    python3 tools/lot/city-map/make_zoning.py DOWNLOAD_FOLDER city RELEASE_DATE

If the host takes few files, `python3 tools/lot/city-map/join.py city joined` makes about 60 files instead of 390; use that folder as `city`.

`RELEASE_DATE` is the date of the city's zoning districts, as YYYY-MM-DD.

## What you get
A folder `city` of about 110 MB, to put next to the page. The page shows the release date whenever it uses this copy.

## If it fails
Run `download.py` again: it continues where it stopped.

## Tested
All lots of the five boroughs on 2026-12-22. The zoning of 14 lots in this copy was the same as the live answer of the city.
