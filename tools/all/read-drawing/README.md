# Read drawing
Reads the floor plans of a PDF made by the office and writes one short file the Lot to Revit page can use: outline, units, rooms, walls, doors and windows, with the measures of the PDF.

## When to run it
Before Concept, when a project already has plans in a PDF and the page has to show those, not design its own.

## What it needs
Python 3.9 or later with `pymupdf` and `shapely`, and a PDF with vector plans in one of the two office styles: grey walls with white units, or dark navy walls with each unit in the colour of its type. The reader tells which one by the colours. Every unit needs its blue label. A scan does not work.

## Run it
From the repository folder:

    python3 -I tools/all/read-drawing/read_drawing.py set.pdf plans.json 13:1 14:2-3 15:4-6 --street right --source "the set of May 1"

`14:2-3` is sheet 14 for floors 2 to 3. `--street` is the side of the sheet where the street is. `--scale` is inches of paper for each foot (0.1875 by default; `--scale 0.25` for 1/4 in = 1 ft). `--use lobby=corridor` says what a room counts as in the deductions.

## What you get
`plans.json`, and one line per sheet: gross area, each unit with its area and the one on its label, and how many square feet have no name. The content goes in the `drawn` value of Concept. It is project data: never put it in this repository.

## If it fails
- `Unit A: 0 shapes of 560 sf under its label`: the label and the drawing do not agree, or `--scale` is wrong.
- `Unit A: no door from the corridor`: the entry door is not drawn as a line and an arc.

## Tested
2026-12-24, with an invented plan drawn as a PDF in both styles, and with two real sets of 40 and 99 units: every unit gave the area of its label.

    python3 -B tools/all/read-drawing/test_read_drawing.py
