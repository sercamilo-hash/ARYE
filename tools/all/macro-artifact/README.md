# Lot to Revit page
Builds the page that takes a project from its lot to Revit, stage by stage, and applies the approved changes to the model.

## When to run it
All stages. Build it again after changing `process/stages.json` or any file in `src/`.

## What it needs
Python 3.9 or later, and Node 18 or later for the tests. `apply_stage.py` needs Revit 2026 with pyRevit, and an MCP that exposes it as a tool called `apply_stage`.

## Run it
From the repository folder:

    python3 tools/all/macro-artifact/build.py page.html
    node tools/all/macro-artifact/test.js
    python3 tools/all/macro-artifact/test_apply_stage.py

In Revit: on the page, open Changes for Revit, choose the stages, download the file, and give Claude the instruction shown there. It does a dry run first.

## What you get
One HTML file that works by itself, and `changes.json` with only what is new or different. One Undo in Revit reverts an application.

## If it fails
- "Missing": a stage in `process/stages.json` has no file in `src/stages/`.
- Revit refuses the file: the model is on another version of that stage. Download the changes again.

## Tested
The three commands above on 2026-12-22. `apply_stage.py` has NOT run inside Revit, only against a small imitation: try it on a copy of a model. Homes arrive as areas and buildings as masses; walls and floors are not created yet. The sample project is invented and code values are to be verified.
