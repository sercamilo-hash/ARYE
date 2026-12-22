# Change propagation
Lists which stages must be redone when one value changes, and why.

## When to run it
At any stage, before changing a value that was already approved.

## What it needs
Python 3.9 or later, and the name of the value (for example `cores` or `lot_area`). Names are in `process/stages.json`, under `values`.

## Run it
From the repository folder:

    python3 tools/all/change-propagation/propagate.py cores

## What you get
One line per stage to redo, in order, with the values that caused it. Stages not listed keep their work. It only reports: it does not regenerate anything yet.

## If it fails
If it prints `Usage`, the value name is wrong; pick one from the list it shows.

## Tested
Command above run on 2026-12-22, plus `test_propagate.py`. Not connected to the generators or Revit, which do not exist yet.
