---
name: add-stage
description: Use when a project needs a step the Lot to Revit page does not have (for example environmental review, parking, facade, structure, amenities), or when a stage must be split, moved or removed.
---

# Add a stage

The page is built from data. A new stage is one entry and one file; the map, the approvals, the effect of changes and the Revit export pick it up by themselves.

1. **Ask what it decides.** Which values does it deliver that no other stage delivers? If none, it is a check or an input inside an existing stage, not a new stage.
2. **Add it to `process/stages.json`**, after every stage whose values it reads. Then add its new values to the `reads` of the stages that use them. That is what makes later stages react.
3. **Write `tools/all/macro-artifact/src/stages/<id>.js`** following `CONTRACT.md`. If some projects do not need the stage, give it an input "Does this project need it?"; when the answer is no, it delivers neutral values and sends nothing to Revit.
4. **Revit.** Use the operations that exist. If it needs another one, add it to the contract, `apply_stage.py` and its test together. Add the stage id to `STAGES` in `apply_stage.py`.
5. **Prove it.** `node tools/all/macro-artifact/test.js`, the Python tests, and the page at 1280 and 390 px. A stage nobody reads and that sends nothing to Revit is not connected.
6. If the office issues drawings at this stage, give it a set in `src/lib/sheets.js`.
7. Run `critique-artifact`, then publish with `publish-code`.

Order and dependencies change how the office works: show the user the new map and get a yes before publishing it.
