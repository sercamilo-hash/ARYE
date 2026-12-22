# Revit test kit
A pyRevit extension with four buttons that proves the instructions of the page work in a real Revit model.

## When to run it
Revit model stage, once before the first real project, and again when `apply_stage.py` changes.

## What it needs
Revit 2025 to 2027 with pyRevit, and any project open. Node 18 and Python 3.9 to build it.

## Run it
From the repository folder:

    node tools/pyrevit/revit-test/build_kit.js kit.zip

Unzip it, add the folder that contains `LotToRevit.extension` in pyRevit, Settings, Custom Extension Directories, and select Save and Reload. Open any project (it is not touched), go to the tab **Lot to Revit** and press **Run test**. It works in a new blank project. **Apply file** is for later: it applies a `changes.json` from the page to the open model, after a trial run. **Sheets** creates or updates a set from the text copied in the Sheets section of the page, also after a trial run. **Check model** measures what these buttons made in the open model and copies a report; paste it in the page, Changes for Revit, Compare with Revit. Apply file gives the same report when it ends. Nothing here needs an MCP connection.

## What you get
In Downloads: a model with levels, volumes, areas, walls, slabs, rooms, sheets and parameters of the invented project after a change, and a text report that ends with `RESULT: everything passed` or `something failed`.

## If it fails
Send the text report. Each file is applied completely or not at all.

## Tested
`python3 -B tools/pyrevit/revit-test/test_kit.py` runs the steps against an imitation of Revit. NOT tested in a real Revit yet.
