---
name: critique-artifact
description: Use every time the Lot to Revit page is generated or changed, before publishing it, and when the user asks for a critique or proposals to improve it. Two critics look at the built page, code measures it, and the best proposals are applied or listed.
---

# Critique the artifact

A page nobody criticised is a draft. One round takes the page as a person sees it, finds what is wrong, and changes it or proposes the change.

## 1. Measure (code)
1. `python3 tools/all/macro-artifact/build.py OUT/index.html`, then the tests in the page's README. Stop if a test fails.
2. `node tools/all/macro-artifact/review.js OUT/index.html SHOTS` takes every stage on a desk and a phone, light and dark, drags the massing, and writes `SHOTS/measures.json`: errors, sideways scroll, small text, small buttons, words on each screen, checks that fail.

What `measures.json` lists is a fact. Fix it; no critic is needed for it.

## 2. Critics (two agents, at the same time)
- `architect-critic`: the building. Gets the screenshots of Concept, Unit mix, Blocking, Massing and the measures.
- `page-critic`: the page. Gets all the screenshots and the measures.

Give them the files and the open points of `improvement/critique.json`, never your own opinion or what you changed. Ask for at most six points each: where, what is wrong, why it matters, what to change, what is lost.

## 3. Check each point
Look at the screenshot or run the number. Drop a point you cannot confirm and write why. Two points with one cause are one point.

## 4. Decide
| The change | Do |
|---|---|
| Fixes a mistake, or makes the page clearer without changing how the office works | Apply it now, at most five in a round |
| Changes a rule, an order of work, a default of the office, or removes something | Propose it: one line, with what is gained and lost |
| Asked for twice and still open | Move it to the top of the proposals |

## 5. Record and close
- `improvement/critique.json`: each point with `id`, `round`, `critic`, `where`, `what`, `change`, `state` (`done`, `proposed`, `declined`, `dropped`) and `why`. A declined point is not raised again unless something changed.
- Points about the sample building also go in `src/critique.json`, which the page shows in its stage. Remove the ones that are solved.
- Build and test again. Run step 1 once more; do not start a second round of critics unless the user asks.
- `python3 improvement/check.py` fails while the page changed after its last critique. Run `node tools/all/macro-artifact/review.js --seal` when the round is closed.
- Tell the user, in Spanish: what changed, and at most three proposals that need a yes.

## Limits
Critics edit nothing. No real project in this repository: critique the sample here, and keep notes about real projects with the private page. A critic that finds nothing important says so.
