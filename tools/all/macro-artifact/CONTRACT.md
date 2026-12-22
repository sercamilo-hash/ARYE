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

`ok` is `true`, `false` or `null` (not measured). Never report `true` for something the code did not measure. If no solution exists, still return every value and add a failing check that names the rule that prevents it. Never relax a rule silently.

## Values (feet, square feet; x east, y north; rings counter-clockwise, not closed)

| Value | Shape |
|---|---|
| boundary | `{ring:[[x,y]..], streets:[{edge:0,name:"South street",width:60}]}` (edge n goes from ring[n] to ring[n+1]) |
| surroundings | `{buildings:[{id,lot,ring,height,height_source}], turn}` around the lot, same local axes; turn = degrees from true orientation |
| lot_area, far, max_height, target_area, unit_estimate, floor_estimate | number |
| district, program | string; program is `"MIH"`, `"UAP"` or `"Market"` |
| setbacks | `{front, rear, side, base_height, upper}` (upper = extra front setback above base_height) |
| unit_sizes | `{studio:{min,max}, br1:{..}, br2:{..}, br3:{..}}` net sf |
| min_frontage | `{studio, br1, br2, br3}` |
| footprint | `{ring, corridor:{x,y,w,d}, strips:[{id,x,y,w,d,facade:"S"\|"N"\|"E"\|"W"}]}`; strips are the space left for units |
| cores | `[{id,x,y,w,d}]` |
| first_volume | `[{from,to,ring}]` floors inclusive |
| unit_mix | `{studio, br1, br2, br3}` percent, total 100 |
| units | `{floors:[{type_id,from,to,units:[{id,type,x,y,w,d,net,front,facade,door:[x,y]}]}], totals:{studio,br1,br2,br3,all}}` |
| typical_floors | `[{id,from,to,ring,height,gross}]` |
| volume | `[{id,from,to,ring,z0,z1}]` |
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
| param | `target` (`project` or an id), `name`, `value` |
| hide | `target` (an id, or a prefix ending in `*`) |

- `id` is `<stage>.<thing>`, unique, stable, and never a counter that shifts when something is inserted.
- Coordinates are rounded to 0.001 ft. All lengths in feet, areas in square feet.
- `needs: ["massing"]` marks an operation that must wait for another stage (areas need levels).
- When a later stage supersedes something (final volume over first volume), use `hide` on it.
- Do not repeat what an earlier stage already sent.

### Files and versions (built by the shell)

- One stage: `{schema, stage, units, base, next, set, remove}`. Everything approved at once: `{schema, stage:"all", packs:[the same objects in stage order]}`. `apply_stage.py` must accept both.
- `base` is the version the model must have for that stage; `next` is the version afterwards. pyRevit stores `next` in the model and REFUSES a file whose `base` differs, with one clear line. Version of a stage never sent: the hash of an empty object (`Engine.hash({})`). Applying the same file twice reports "already applied" and changes nothing.
- When someone returns to an earlier stage, only the differences travel. Nothing is ever deleted that this tool did not create.
- Every operation can be written as one plain sentence (`Engine.readable`), so give elements names an architect recognises.

## Style
Office language: English. Use the CSS variables and classes in `src/shell.html`; add no fonts, colours, libraries or network calls. `U.esc(text)`, `U.n(number)`, `U.plan(items, opts)` are shared helpers; read them in the shell. Colour always means the same: `--blue` where you are or act, or a limit line; `--green` approved or passes; `--red` (orange) changed, fails or review again; `--studio`, `--br1`, `--br2`, `--br3`, `--core` only for those things; `--mass1`, `--mass2` for building volumes. Never colour alone: add a word. Prefer a drawing to a paragraph and a comparison to a table. The shell already shows inputs, checks, critique, approval and Revit instructions, so a module draws only its result and does not repeat them. SVG text must stay at least 12px on a 390px screen. The page never scrolls sideways.

## Data
The starting project is invented and says so. No real address, BBL, client or project. Every code value shown carries its source and "to verify" until a person approves it.
