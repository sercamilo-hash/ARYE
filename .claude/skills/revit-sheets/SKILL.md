---
name: revit-sheets
description: Use when a message contains "ARYE SHEETS", or asks to create or update a set of sheets in Revit from the Lot to Revit page.
---

# Revit sheets

The text already holds every decision and code does the work. Do not rewrite, complete or explain it.

1. Through the Revit MCP, run in pyRevit, with the text exactly as received:
   `import apply_stage as A; print(A.apply_sheets(TEXT, dry_run=True))`
2. Show the line it returns and ask for a yes.
3. After the yes, run it again without `dry_run` and show the line.

If it reports an error, show it and stop. Never delete, rename or move sheets another way.
Without a Revit MCP: ask the user to copy the text and press **Lot to Revit > Sheets** in Revit. It does the same steps.
