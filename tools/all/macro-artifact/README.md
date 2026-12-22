# Lot to Revit page
Builds one page that takes a project from its lot to Revit in nine linked stages, and applies the approved changes to the model.

## When to run it
Every stage. Approve the stages in order on the page; only approved stages go to Revit. Build the page again after changing `process/stages.json` or any file in `src/`.

## What it needs
- To build and test: Python 3.9 or later, and Node 18 or later. Nothing to install.
- To start a real project: the lot file written by `tools/lot/nyc-lot`, kept outside this repository. Without it the page opens with an invented block.
- To apply changes: Revit 2026 with pyRevit, and an MCP tool that calls `apply_stage` from `apply_stage.py`. That tool is not in this repository yet.
- Units: feet and square feet.

## Run it
From the repository folder:

    python3 tools/all/macro-artifact/build.py page.html
    node tools/all/macro-artifact/test.js
    node tools/all/macro-artifact/test_ui.js page.html     (needs Playwright; uses the page on a phone and a computer)
    python3 -B tools/all/macro-artifact/test_apply_stage.py

Open `page.html` in a browser. Then, for each round of changes:

1. Decide and approve. If an earlier value changes, the stages that use it say "Review again".
2. Open **Changes for Revit**, choose the stages and select **Download file**.
3. Select **Copy instruction** and give it to Claude. It does a dry run and asks before applying.
4. When Revit confirms, select **Mark as applied in Revit**. The next file then has only the differences.

## What you get
- `page.html`: one file. It keeps your work in that browser only.
- `changes.json`: the elements that are new, changed or removed since the last time.
- One line from Revit, such as `all: 0 created, 38 updated, 0 removed, 0 errors.` One Undo in Revit reverts it.
- The tests worked if they end with `15 passed` and `OK`.

## If it fails
- "Missing module": a stage in `process/stages.json` has no file in `src/stages/`.
- "the file follows version ... the model has ...": the file was made for another state of the model. If the last file was applied but not marked, mark it and download again. If it was marked but not applied, select **The last file was not applied** in Changes for Revit and download again.
- New or empty Revit model: select **Send everything to a new model** in Changes for Revit.
- "Could not draw" or "Stage could not be calculated": read the failing check; it names the value to change.

## Tested
On 2026-12-22, with the invented project:
- The three commands above, and 800 random sets of inputs with no calculation error.
- In a browser at 1280 and 390 px, light and dark: every stage, changes in early stages, approval, download, mark as applied, one change and a second download with only the differences.
- The downloaded files through `apply_stage.py` against a small imitation of Revit.

NOT tested:
- `apply_stage.py` has not run inside Revit, and the call through an MCP does not exist yet. Try it first on a copy of a model.
- Lots that are not rectangles are not solved; the page shows a failing check.
- Code values (FAR, heights, unit sizes, egress) are not verified against their sources.

Units arrive in Revit as areas, and buildings and cores as masses. Walls, floors and rooms are not created.
