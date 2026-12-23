# Lot to Revit page
Builds one page that takes a project from its lot to Revit in ten linked stages, and applies the approved changes to the model.

## When to run it
Every stage. Approve the stages in order on the page; only approved stages go to Revit. Build the page again after changing `process/stages.json` or any file in `src/`.

## What it needs
- To build and test: Python 3.9 or later, and Node 18 or later. Nothing to install.
- Optional, only for the browser test `test_ui.js`: Playwright. Install it once with `npm install playwright` and `npx playwright install chromium`.
- To start a real project: the lot file written by `tools/lot/nyc-lot`, kept outside this repository. Without it the page opens with an invented block.
- To apply changes: Revit 2026 with pyRevit, and an MCP tool that calls `apply_stage` from `apply_stage.py`. That tool is not in this repository yet.
- Units: feet and square feet.

## Run it
From the repository folder:

    python3 tools/all/macro-artifact/build.py page.html
    node tools/all/macro-artifact/test.js
    python3 -B tools/all/macro-artifact/test_apply_stage.py

Before publishing, look at it: `node tools/all/macro-artifact/review.js page.html shots` measures every screen and is the first step of the skill `critique-artifact`.

Optional, with Playwright installed. It uses the page as a person would, on a phone and on a computer:

    node tools/all/macro-artifact/test_ui.js page.html      # or in halves: test_ui.js page.html shots 1/2, then 2/2
    node tools/all/macro-artifact/check_projects.js FOLDER   # every saved project against the imitation of Revit; FOLDER holds index.json and stays private

Open `page.html` in a browser. Then, for each round of changes:

1. Decide and approve. If an earlier value changes, the stages that use it say "Review again".
2. Open **Changes for Revit**, choose the stages and select **Download file**.
3. Select **Copy instruction** and give it to Claude. It does a dry run and asks before applying.
4. When Revit confirms, select **Mark as applied in Revit**. The mark records the file you saved, even if you changed something afterwards. The next file then has only the differences.

A stage with a point the critic marked "Blocks" asks for a written reason before it can be approved.

## What you get
- `page.html`: one file. It keeps your work in that browser only.
- `changes.json`: the elements that are new, changed or removed since the last time.
- A PDF of the zoning analysis (Zoning analysis, **Save as PDF**), 11 x 17, with every unconfirmed value marked TO VERIFY.
- The sheets of each stage, created in Revit with number, title and view. Each stage can send its sheets alone: **Copy for Claude** gives a text of one line per sheet, only with what is new, different or removed. The `revit-sheets` skill, or the **Sheets** button in Revit, runs it with `apply_sheets`.
- One line from Revit, such as `all: 0 created, 38 updated, 0 removed, 0 errors.` One Undo in Revit reverts it.
- `test.js` worked if no line starts with `FAIL` and it ends with `65 passed`; `test_apply_stage.py` ends with `OK`; `test_ui.js` ends with `all passed`.

## Work with the lot map
- Type an address and choose from the list, or type borough, block and lot, as three numbers with dashes. Without the city's service the list comes from the saved copy.
- **Select several lots** joins lots that touch into one zoning lot. Every tap adds a lot or takes it out.
- Zoom in to see the length of each side and the lot numbers. They come from the city's lot data and do not replace a survey.

## Work with the building
- **Tabs**: each stage is one screen. **Model** holds the building and its decisions, without scrolling on a computer; its results, **Checks** and **Sheets** are in their own tabs. Zoning opens on the zoning sheet.
- **One viewer** sits in the same place in every stage from Zoning on, except HPD and MIH rules: 3D, plan of any floor and section at any cut. It follows a control while it moves and keeps its angle, floor and cut between stages. Drag to turn, pinch or + and - to zoom, tap a floor or a unit to see it.
- In Blocking the floors open apart. Choose a floor to lift it out, then go from unit to unit.
- **Rooms** inside the units can be shown, light or hidden. They are a test fit made from the office frontage rule and the Unit Aggregator study; no HPD page is loaded, so every size is to verify. Choose a unit and **See the unit** for its rooms and what does not fit. Rooms do not go to Revit yet.
- **By hand, in Concept, Blocking and Massing**: in the viewer, in 3D or in plan, pull the round marks on the walls, dormers, wings and cores. Units, floors and floor area follow while you pull. The bar under the picture changes the shape, adds a dormer or a wing, and undoes. Choose a dormer or a wing to type its measures; choose a core to see its best places.
- **Irregular lots**: drag a wall or the end of a wing to the lot line, or use **Follow the lot**. **Make it straight** goes back to a rectangle.
- A dormer is added when area is missing. All dormers together stay within 40% of the street wall. **No dormers** keeps them out.
- **Compare with other projects** (Blocking and Massing) puts up to three saved projects side by side and copies their unit area ranges to this one.

## Publish it on the web
`vercel.json` in the root of the repository builds the page for Vercel. There it asks the city databases directly, so it needs no saved map. Import the repository in Vercel, choose this branch, and turn on Deployment Protection if only the office should open it. Projects stay in each browser; never add project files to the repository.

Where a page cannot ask the city, put next to it a folder `city` made by `tools/lot/city-map`. Cards of real projects can be placed in a folder `projects` with an `index.json`, only in a private copy.

## If it fails
- "Missing module": a stage in `process/stages.json` has no file in `src/stages/`.
- "the file follows version ... the model has ...": the file was made for another state of the model. In **Changes for Revit**, paste that line under **Compare with Revit** and select **Compare**, then download again. It shows up to five stages at a time, so repeat it if Revit names more. If the page says it did not make that version, use a new model.
- New or empty Revit model: select **Send everything to a new model** in Changes for Revit.
- "Could not draw" or "Stage could not be calculated": read the failing check; it names the value to change.

## Tested
On 2026-12-22, with the invented project:
- The four commands above, and 600 random sets of inputs with no calculation error. Each measured limit has a case that breaks it.
- In a browser (Chromium only) at 1280 and 390 px: every stage, changes in early stages, approval, download, mark as applied, a refused file and how to continue, two tabs, and the keyboard.
- The downloaded files through `apply_stage.py` against a small imitation of Revit.

NOT tested:
- `apply_stage.py` has not run inside Revit, and the call through an MCP does not exist yet. Try it first on a copy of a model.
- On a corner lot the upper floors step back only from the main street; the other street shows a failing check. Only one building per lot.
- Code values (FAR, heights, unit sizes, egress) are not verified against their sources.

Units arrive in Revit as areas, and buildings and cores as masses. Walls, floors and rooms are not created. Sections and elevations on sheets are empty views until a person places them.
