# NYC lot reader
Reads a real lot, its neighbours and building heights from the city, and writes the file the Lot to Revit page opens.

## When to run it
Stage 1, Project and lot. Nothing has to be approved before.

## What it needs
Python 3.9 or later, internet, and an address or a 10-digit BBL. Sources: GeoSearch, MapPLUTO, Building Footprints and the Digital City Map, the same as the NYC Lot Boundary button in ARYE.OfficeTools.

## Run it
From the repository folder. Save the result outside the repository, because the repository is public:

    python3 tools/lot/nyc-lot/fetch_lot.py "<address or BBL>" ~/lot.json

Then, on the page: Project and lot, Load a real lot, and choose the file.

## What you get
One JSON file in feet, and a line with the number of lots, buildings and street sides found. On the page the block appears with the lot highlighted.

## If it fails
- "did not answer": the city service is down or the network blocks it.
- "No lot found": try the BBL.
- "Too many results": add `--reach 200`.
- The page says the lot is not a rectangle: correct, later stages only work with rectangles today.

## Tested
`test_fetch_lot.py` with invented records, and one run against the city's services on a public Manhattan building, both on 2026-12-22. Street widths were missing for three of its four streets: type them from the City Map. City records are not a survey, and the street sides are deduced from the absence of a neighbour: check both.
