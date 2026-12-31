# Stage module contract

One file per stage: `src/stages/<id>.js`, with `<id>` from `process/stages.json`. The shell owns state, navigation, approvals and change propagation. A module only computes and draws.

```js
ArYe.stage("blocking", {
  intro: "One sentence: what is decided here.",
  inputs: { key: { label: "Corridor width", unit: "ft", type: "number", min: 4, max: 8, step: 0.5, value: 5.5 },
            other: { label: "Scheme", type: "select", options: [["a","Central core"],["b","End cores"]], value: "a" } },
  // PURE and deterministic: no DOM, no Date, no Math.random. Runs in node for the tests.
  // v = every value in "reads". i = this stage's inputs. Must return EVERY value in "delivers".
  // inputs may also be { type:"hidden" } (set from the drawing) or carry show: i => boolean.
  compute(v, i) { return { units: {...}, typical_floors: [...],
    checks: [{ rule: "Unit 03-05 net area", measured: "512 sf", limit: "500-550 sf", ok: true, source: "HPD 2026, to verify" }] } },
  // Revit instructions for THIS stage, from its result. PURE. Omit only if the stage puts nothing in Revit.
  revit(v, i, out) { return [{ op: "area", id: "blocking.F03-10.A05", floors: [3, 10], ring: [[..]], name: "A05", type: "br1" }] },
  // Draws into el. ctx = { v, i, out, set(inputKey, value), U }. Called again after every change.
  render(el, ctx) {}
});
```

`ctx.set` also takes several inputs at once, as one step that Undo reverts: `ctx.set({ studio: 10, br1: 25 }, "Mix: More families")`.

`ok` is `true`, `false` or `null` (not measured). Never report `true` for something the code did not measure. If no solution exists, still return every value and add a failing check that names the rule that prevents it. Never relax a rule silently.

A result may also return `hold: "reason"`: the stage can be approved, but it and the stages that need it stay out of the Revit file until the reason is solved. `ctx.setIn({ concept: {..}, massing: {..} }, "message")` changes inputs of several stages in one step.

## Values (feet, square feet; x east, y north; rings counter-clockwise, not closed)

| Value | Shape |
|---|---|
| boundary | `{ring:[[x,y]..], streets:[{edge:0,name:"South street",width:60}]}` (edge n goes from ring[n] to ring[n+1]) |
| surroundings | `{buildings:[{id,lot,ring,height,height_source}], turn}` around the lot, same local axes; turn = degrees from true orientation |
| lot_area, far, max_height, target_area, unit_estimate, floor_estimate | number |
| district, program | string; program is `"MIH"`, `"UAP"` or `"Market"` |
| setbacks | `{front, rear, side, base_height, upper, floor_plate:{base, upper}}` (upper = extra front setback above base_height; floor_plate = largest floor the yards allow, sf, because Feasibility does not read the boundary). Also `zfa` (permitted, sf) and `sides`: `[{side:"S"\|"E"\|"N"\|"W", at, street, need, upper}]`, every side of a rectangular lot with its lot line, yard and upper setback, so Massing measures them all. Empty when the lot is not a rectangle |
| setbacks.cover | Only on an eligible site. `{share, area, alone}`: lot coverage allowed (ZR 23-362), what is left of it for this building in sf, and whether it is the only new building. An eligible site (ZR 23-434) gains height and lowers this share; the choice is `zoning.eligible`: auto, yes or no. A project saved before the rule opens with "no" |
| setbacks.tower | `{can, min, low, why, on, was, most}`: whether ZR 23-435 allows a tower here, its coverage limits, the reason in plain words, and the height without it. Show nothing about towers when `can` is false except `why` |
| unit_sizes | `{studio:{min,max}, br1:{..}, br2:{..}, br3:{..}}` net sf |
| min_frontage | `{studio, br1, br2, br3}` |
| footprint | `{ring, corridor:{x,y,w,d}, strips:[{id,x,y,w,d,facade:"S"\|"N"\|"E"\|"W"}]}`; strips are the space left for units. Also `plates` (ring, height and strips of each floor group) `open` (sides with windows: open space or a street) and `rooms` (`[{id,name,x,y,w,d,from,to}]`, service and ground floor rooms), used by Blocking |
| area_share | `{counted, net}` percent of gross that counts as ZFA and that is inside units, from the real core in `src/lib/cores.js`, or typed |
| cores | `[{id,x,y,w,d,stairs,lifts,stair,lift}]`; `stair` and `lift` are the rectangles of each part inside the core. Distances are measured to them |
| first_volume | `[{from,to,ring,counted}]` floors inclusive; `counted` = share of gross that counts as ZFA, comes from `area_share`. A floor with dormers also has `plain` (its ring without them) and `bumps`: `[{id,x,y,w,d}]` |
| unit_mix | `{studio, br1, br2, br3}` percent, total 100, and `estimate: {mix, feasibility, net}` to compare with the real count |
| units | `{floors:[{type_id,from,to,units:[{id,type,x,y,w,d,net,front,facade,door:[x,y]}]}], totals:{studio,br1,br2,br3,all}, corridor, rooms}` |
| typical_floors | `[{id,from,to,ring,height,gross}]` |
| volume | `[{id,from,to,ring,z0,z1}]` |
| unit_types | `{types:[{name,type,key,count,mirrored,net,width,depth,floors,layout,chosen,choices,short,lost,clash,spare,baths,unit}], units:{"T2.N01":{name,id}}}`. `layout` is the order of the bays; `lost` = rooms nobody reaches, `clash` = doors that open onto a fixture, `spare` = sf with no room on it |
| floor_plans | `{scale, floors:[{id,from,to,units,net,gross}]}`. scale = 48, 64, 96 or 192. The rooms are not repeated here: they come from `units` and `unit_types`. |
| levels | `[{name,elevation}]` including roof |
| model | the instruction object for pyRevit |

`id`s are stable: the same unit in the same place keeps its id when something else changes.

## Revit instructions

The result goes to Revit through an MCP, stage by stage. To spend few tokens, the geometry travels in a file that pyRevit reads; the AI only sends `apply_stage(file, stage)`, and only elements that changed are sent. So instructions must need no interpretation. Only these operations exist:

| op | Fields besides `id` |
|---|---|
| level | `name`, `z` |
| line | `style` (`property`, `setback`, `corridor`), `ring` or `pts` |
| mass | `name`, `ring`, `z0`, `z1` |
| area | `floors:[from,to]`, `ring`, `name`, `type` |
| slab | `floors:[from,to]` (the roof is one above the last floor), `ring`, `holes` |
| wall | `floors`, `kind` (`exterior`, `core`, `corridor`, `unit`, `partition`; a `partition` does not divide the room of its unit), `width`, `lines:[[x0,y0,x1,y1]]` on the wall axis |
| room | `floors`, `points:[[x, y, name, unit id]]` |
| sheet | `number`, `name`, `size`, `view` (`plan`, `site`, `section`, `elevation`, `3d`, `table`, `map`, `text`); for plans `scale` and `level` |
| param | `target` (`project` or an id), `name`, `value` |
| hide | `target` (an id, or a prefix ending in `*`) |

- Feasibility owns the floor heights (`floor_heights`: `ground`, `typical`). No other stage asks for them.
- `id` is `<stage>.<thing>`, unique, stable, and never a counter that shifts when something is inserted.
- Coordinates are rounded to 0.001 ft. All lengths in feet, areas in square feet.
- `needs: ["massing"]` marks an operation that must wait for another stage (areas need levels).
- Walls, slabs and rooms are written by `src/lib/walls.js` from the plan of each floor and sent by the stage Revit model. A shared wall travels once; floors with the same plan travel once.
- When a later stage supersedes something (final volume over first volume), use `hide` on it.
- Do not repeat what an earlier stage already sent.

- Sheets come from `src/lib/sheets.js`, not from the modules: the basic set of each stage, plus what the person adds or leaves out. A sheet number belongs to one stage only. Revit places a plan on its sheet when the level exists; sections and elevations get an empty view because a person places the cut.

### Files and versions (built by the shell)

- One stage: `{schema, stage, units, base, next, set, remove}`. Everything approved at once: `{schema, stage:"all", packs:[the same objects in stage order]}`. `apply_stage.py` must accept both.
- `base` is the version the model must have for that stage; `next` is the version afterwards. pyRevit stores `next` in the model and REFUSES a file whose `base` differs, with one clear line. Version of a stage never sent: the hash of an empty object (`Engine.hash({})`). Applying the same file twice reports "already applied" and changes nothing.
- "Mark as applied" records the file that was saved, not what the page shows at that moment (`Engine.made`, `Engine.mark`). The page keeps the last six versions of each stage, so the refusal line from Revit is enough to continue (`Engine.follow`).
- When someone returns to an earlier stage, only the differences travel. Nothing is ever deleted that this tool did not create.
- Every operation can be written as one plain sentence (`Engine.readable`), so give elements names an architect recognises.

## Style
Office language: English. Use the CSS variables and classes in `src/shell.html`; add no fonts, colours, libraries or network calls. `U.esc(text)`, `U.n(number)`, `U.plan(items, opts)` are shared helpers; read them in the shell. Drawings are black lines on white. Colour is only for unit types (`--studio`, `--br1`, `--br2`, `--br3`, with `--unit` for their lines), the lot line (`--prop`) and a failing check. Never colour alone: add a word. Prefer a drawing to a paragraph and a comparison to a table. The shell already shows inputs, checks, critique, approval and Revit instructions, so a module draws only its result and does not repeat them. Shared classes: `.facts` (large figures), `.cards` with `.card` and `.card.on` (options to choose), `h3.sub` (heading inside a result), `.legend`, `.note`. Say "unit", not "home". SVG text must stay at least 12px on a 390px screen. The page never scrolls sideways.

## Data
The starting project is invented and says so. No real address, BBL, client or project. Every code value shown carries its source and "to verify" until a person approves it.

## Text and phones
- The page works on a 320 px phone. Options go in `.cards` (they swipe on a phone); wide plans go in `.scroll`.
- Keep text on screen short. The shell turns a long `.note`, a sentence without numbers inside a `.card`, and the `<title>` of a shape into an explanation that opens on hover, tap or keyboard focus. A note that says something is to be verified keeps a visible "To verify" mark.
- Put the most important decisions first in `inputs`: after the fifth, they go under "More decisions" when there are more than six. Tables of eight rows or more start closed.
- While a slider moves, `render` runs without keeping the change, so it must be fast and must not store anything.

## Live plan, core places and paths

- `src/lib/types.js`: groups equal and mirrored units and makes the inside of one: rooms, doors, furniture and interior walls. It works in the coordinates of the unit (along its windows, in from them), never in those of the building, so mirrored units get mirrored doors
- `src/lib/flow.js`: `units` solves one option of Blocking fast enough to follow the pointer; `rail` measures every place of a core piece along the corridor; `rank` picks up to three; `settle` moves all pieces until nothing improves.
- `src/lib/story.js`: the drawing of the project, one step per stage. `scene(M, p)` says what each part does at position `p` (0 to 11), `paint` draws it and lists the parts under the pointer, `marks` and `info` give the values of a stage, `mount` ties it to the scroll of the overview and `enter` plays it in a stage. It only reads results. A new stage needs its name in `STEPS` in the order of `process/stages.json`, its moves in `scene` and its cards in `marks` and `info`.
- `src/lib/fit.js`: `start` measures about 50 real buildings on a lot and returns the first values of Concept. The page calls it when the lot or the zoning changes, only while nobody has changed or approved Concept. `tight` counts units whose rooms do not fit.
- `src/lib/floorplan.js`: floors edited by hand. Reads the hidden input `plan` of Blocking (`{party, floors:[{from,to,N:[cell],S:[cell]}]}`, cell = type or room, width, end of the corridor) and cuts units and rooms with the core, the walls and the dormers. Units get `pieces`, `inner` and `edited`; rooms get `use` and `net`. `blocked` says why a plan cannot be edited.
- `src/lib/planedit.js`: the editor of those floors. It only writes the plan.
- `src/lib/planset.js`: the overall floor plans. `pieces` makes one list of shapes in feet for a floor, with the layout chosen for each unit; `svg` and `pdf` draw that same list. `measure` compares the floor with its outline, `best` is the largest scale that fits a 24 x 36 in sheet.
- `src/lib/mixchart.js`: the picture of Unit mix and floor area, for one building or several. Deductions are typed (`d_*`, 15% at first) or measured by `Deduct`.
- Seismic gap: `ZoningLot.seismic(height)` in feet. `lot.plan.seismic` holds the height of the tallest building; a single building uses `concept.seismic`. `lot.plan.wide` and `lot.plan.deep` hold survey dimensions of a front.
- `src/lib/deduct.js`: measures on the plans of each floor what does not count as zoning floor area (wet walls, amenities up to 5%, bikes, half of the corridor, mechanical, 3 sf of refuse per unit, 5% energy) in the order the office lists it. Massing shows the table and can pass the share to Feasibility.
- Core `split`: elevators in the middle of one side of the corridor, scissor stair in the middle of the other. `footprint.plates[].backs` lists the area behind each one, with its side; the trash room takes the east end of the corridor. The rule `min_frontage.room = 8` turns on the layouts with 8 ft rooms.
- `src/lib/corepick.js`: measures every type of core on the building in use and orders them: rules first, then floor area lost, then units. Lost area is what no unit, corridor, core or needed room takes. The `corner` core (`src/stages/concept.js`, `pack`) fills the inside corner of L, U and T plans with elevators, stair and service rooms; the rest goes to the next unit as a windowless room (`dark`), never a bedroom, or to a mechanical room up to 5.2% of the floor. Room sizes are to verify.
- `src/lib/paths.js`: `search` calculates real buildings for each combination of plan, unit depths, building depth, dormers, tower and core. Nothing is learned: the same project gives the same network.
- Both are generators, run in slices between frames. They use `Editor.run`, the same calculation as Concept. Never write a second, simpler calculation for a preview.
- Lower cost is better: broken rules first, then front left over, distance to the mix, and area lost.
- Rear units repeat on every floor unless a person changes it, so shafts line up.

## Several tax lots, several buildings
- `src/lib/zoninglot.js`: roles of the tax lots (`inputs.lot.roles`), the ground of each new building (`inputs.lot.plan`: `n`, `touch`, `w`, `share`) and the table of floor area. `zoning_lot` is null for one lot and one building, and nothing changes in that case.
- The lot, the zoning and the rules are shared. From Feasibility on, each building has its own decisions, approvals and record of Revit in `S.buildings["B2"]`. The open one is in `S.inputs`. `sync` calculates the others and leaves their volumes in `inputs.lot.masses`; `go` opens another. Buildings left out go to `S.parked` and come back.
- One Revit model per building. The others go in as masses.
- `src/lib/sitepanel.js`: the page "All buildings". It edits the open building through the same inputs as the stages.

## What goes in the Revit model
- `src/lib/modelset.js` filters every operation by `inputs.pyrevit.build` (`full`, `study`, `masses`, `custom`) and `off` (elements, and `set.<stage>` for sheets). Levels and parameters always go. What Revit has and is no longer wanted goes out as a removal in the next file.

## Plans taken from a PDF
- `tools/all/read-drawing` turns the plan sheets of an office PDF into one JSON (`arye-drawn/1`: outline, cores, corridor, rooms, units with their walls, doors and windows, in feet from the street corner). It goes in `inputs.concept.drawn`, with `at` = where the building stands on the lot.
- `src/lib/drawn.js` reads it once (`Drawn.read`) and gives Concept, Blocking and later stages the same values they make by themselves, plus `outline` on units and rooms. No stage moves a wall. A plan that cannot be read, or one outside the lot, is a failed check. The ground floor is always a floor of its own, because its height is.
- Upper floors of a drawing may go over a lot of the zoning lot whose building stays. `setbacks.whole` (`ring`, `area`, `stays`) carries that zoning lot; Concept measures the cantilever, Massing marks the volume `over`, and a person confirms the easement. The ground floor never may.
- For a drawn building on a corner, Concept checks the light behind instead of a rear yard, one setback for each street, and the floor size of a tower. Deductions take 8 sf for each laundry closet, and all of a corridor that ends at a home of 3 bedrooms (ZR 23-232).
- What a person can change on a drawing is in `Drawn.INPUTS` (`plans: true`): its place on the lot and the limits of its checks. The rates of the deductions are inputs of Massing. `fresh: true` marks an input newer than saved projects: at its first value it does not ask to approve the stage again.
- `inputs.lot.roles[id].stays` keeps the building of a development lot beside the new one: its `zfa` and `units` are taken from what the lot allows, and it is a neighbor in the drawings and in Revit. No distance is asked in Project and lot; the zoning sheet measures it.
- `inputs.lot.plan.wide` and `.deep` hold the front and depth of the survey, by street, within 10% of the city (`ZoningLot.survey`).
- Later stages read walls and rooms from `units.floors[]`, never from the drawing again. "Design it here instead" (`data-undraw`) clears `drawn`.
- A building with no room for 40 ft beside one that stays on the zoning lot stands against it (`against`), and the check of the distance says to verify. Lot coverage counts only the ground of the lots that stay (`foot`, typed or from the city).

## Originals and versions
- `S.project` = `{id, name, fixed}` for an original and `{id, name, of, base, ver}` for a version: `of` is the id of its original. Every study that comes with the page is an original; a project of the person becomes one with "Keep as original".
- An original is never written. `change()`, `keep()` and the sheets compare the project before and after (`fork`); when an original changed, the change goes to "Unsaved changes" (`draft: true`), kept in the list so nothing is lost. "Save version" names it and makes it a version; "Discard changes" deletes it. A saved version keeps its own later changes. Opening another building is not a change.
- In `projects/index.json`, `rev` is the hash of the file, `origin` says where it comes from and `kept` its figures. `check_projects.js` fails when any of them moves. A better study is a new entry, never a new file for an old one.
- `chat` in a card marks a project that comes from an office chat: ◆ in the list and beside the title.
