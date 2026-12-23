// The drawing set of each stage, as the office issues it: a basic set, and fuller sheets that can be added.
// Read from sets the office already made. A number belongs to one stage only, because Revit does not repeat numbers.
// Each sheet: number, title, kind of view, scale (feet of model for one inch of paper x 12), basic, and floors for plans.
const Sheets = (() => {
  const s = (number, title, view, scale, basic = 1, floor) => ({ number, title, view, scale, basic: !!basic, ...(floor ? { floor } : {}) });
  const SETS = {
    zoning: { size: "11x17", list: [s("Z-001", "LOCATION PLAN", "map"), s("Z-002", "SITE PLAN", "site", 360), s("Z-003", "ZONING MAPS", "map"), s("Z-004", "ZONING ANALYSIS", "table"), s("Z-005", "MASSING STUDY", "3d", 600), s("Z-000", "COVER", "text", 0, 0), s("Z-006", "MAX ENVELOPE", "section", 600, 0)] },
    feasibility: { size: "11x17", list: [s("M-001", "SITE PLAN AND ZONING ANALYSIS", "site", 360), s("M-002", "SECTION", "section", 360), s("M-002B", "FLOOR AREA CALCULATIONS", "table"), s("M-002C", "UNIT MIX", "table"), s("M-003", "MASSING", "3d", 600), s("M-004", "PROPOSED CELLAR FLOOR PLAN", "plan", 240), s("M-005", "PROPOSED 1ST FLOOR PLAN", "plan", 240, 1, "first"), s("M-006", "PROPOSED 2ND FLOOR PLAN", "plan", 240, 1, "second"), s("M-007", "PROPOSED TYPICAL FLOOR PLAN", "plan", 240, 1, "typical"), s("M-008", "PROPOSED SETBACK FLOOR PLAN", "plan", 240, 1, "setback"), s("M-000", "COVER", "text", 0, 0)] },
    concept: { size: "48x36", list: [s("T-001", "TITLE SHEET", "text"), s("A-101", "PROPOSED 1ST FLOOR PLAN", "plan", 64, 1, "first"), s("A-102", "PROPOSED 2ND FLOOR PLAN", "plan", 64, 1, "second"), s("A-103", "PROPOSED TYPICAL FLOOR PLAN", "plan", 64, 1, "typical"), s("A-104", "PROPOSED SETBACK FLOOR PLAN", "plan", 64, 1, "setback"), s("A-100", "PROPOSED CELLAR PLAN", "plan", 64, 0), s("A-006", "SITE PLAN", "site", 192, 0)] },
    massing: { size: "11x17", list: [s("MA-001", "MASSING ANALYSIS", "text"), s("MA-002", "MASSING, FRONT AND REAR", "3d", 600), s("MA-003", "SITE PLAN", "site", 360), s("MA-004", "FLOOR AREA BY LEVEL", "table"), s("MA-005", "CONCEPT FLOOR PLANS", "plan", 192, 0, "typical")] },
    // The number is a proposal: the office set has none for unit plans. Revit makes the sheet; a person places the plans on it.
    types: { size: "48x36", list: [s("A-410", "UNIT TYPES", "text")] },
    // One sheet for each different floor plan, from the ground up. The numbers are a proposal.
    plans: { size: "24x36", list: [1, 2, 3, 4, 5, 6].map(k => s("A-11" + k, "FLOOR PLAN WITH UNIT LAYOUTS " + k, "plan", 96, 1, "plan" + k)) },
    pyrevit: { size: "48x36", list: [s("Z-010", "GROSS FLOOR AREA DIAGRAMS", "plan", 96, 1, "typical"), s("Z-020", "FLOOR AREA DEDUCTIONS", "plan", 96, 1, "typical"), s("A-010", "EGRESS / LIFE SAFETY PLANS", "plan", 96, 1, "typical"), s("A-200", "ELEVATIONS", "elevation"), s("A-300", "BUILDING SECTIONS", "section"), s("A-400", "DOOR & WINDOW LEGEND & SCHEDULE", "table", 0, 0), s("A-500", "WALL TYPES & DETAILS", "text", 0, 0), s("A-601", "DETAILS", "text", 0, 0), s("A-800", "REFLECTED CEILING PLANS", "plan", 96, 0, "typical"), s("EN-001", "ENERGY", "table", 0, 0)] }
  };
  const VIEWS = { plan: "Floor plan", site: "Site plan", section: "Section", elevation: "Elevation", "3d": "3D view", table: "Table", map: "Map", text: "Text or image" }, SIZES = ["11x17", "24x36", "30x42", "48x36"];
  const fresh = () => ({ off: [], on: [], add: [], size: "" }), size = (id, w) => w?.size || SETS[id].size;
  const all = (id, w = fresh()) => [...SETS[id].list.map(q => ({ ...q, own: false, used: q.basic ? !w.off.includes(q.number) : w.on.includes(q.number) })), ...w.add.map(q => ({ ...q, own: true, used: true }))];
  // Which floors a plan shows, from the floors laid out in Blocking.
  const floors = (floor, tf) => { if (!floor || !tf?.length) return null; if (/^plan/.test(floor)) return tf[+floor.slice(4) - 1]?.from ?? null; const top = tf.at(-1).to, high = tf.find(p => p.id === "T3") || null, mid = tf.find(p => p.id === "T2"); return floor === "first" ? 1 : floor === "second" ? (top > 1 ? 2 : null) : floor === "typical" ? (mid ? Math.min(mid.to, mid.from + 1) : top > 1 ? 2 : 1) : floor === "setback" ? high?.from ?? null : +floor || null; };
  const two = n => String(n).padStart(2, "0");
  const ops = (id, w, values) => !SETS[id] ? [] : all(id, w).filter(q => q.used).flatMap(q => { const n = floors(q.floor, values.typical_floors); const own = /^plan/.test(q.floor || ""), g = own && values.typical_floors?.find(p => p.from === n); if ((q.floor === "setback" || own) && !n) return []; return [{ op: "sheet", id: id + ".sheet." + q.number, number: q.number, name: g ? `FLOOR${g.from === g.to ? " " + g.from : `S ${g.from}-${g.to}`} PLAN, UNIT LAYOUTS` : q.title, size: size(id, w), view: q.view, ...(q.scale ? { scale: own && values.floor_plans?.scale || q.scale } : {}), ...(n ? { level: "massing.L" + two(n) } : q.view === "site" ? { level: "massing.L01" } : {}) }]; });
  const taken = (number, inputs) => Object.keys(SETS).find(id => all(id, inputs[id]?.sheets).some(q => q.number.toUpperCase() === number.toUpperCase()));
  return { SETS, VIEWS, SIZES, fresh, all, ops, size, taken };
})();
globalThis.Sheets = Sheets;
