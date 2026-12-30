// Floor plans: every floor drawn whole, with the layout chosen for each unit. It decides the scale of the sheets.
ArYe.stage("plans", {
  intro: "See each floor as one plan, with the layout chosen in Unit types inside every unit. To change a wall go to Blocking; to change a layout go to Unit types.",
  inputs: { scale: { label: "Scale of the sheets", type: "select", options: [["fit", "Largest that fits"], ...PlanSet.SCALES], value: "fit" } },
  compute(v, i) {
    const scale = i.scale === "fit" ? PlanSet.best(v) : +i.scale, F = v.units.floors, checks = [], add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source }), floors = F.map(f => { const m = PlanSet.measure(v, f); return { id: f.type_id, from: f.from, to: f.to, units: f.units.length, net: Math.round(f.units.reduce((t, u) => t + u.net, 0) * 10) / 10, gross: Math.round(m.gross * 10) / 10, named: m.named, left: m.left }; });
    const top = v.typical_floors.at(-1)?.to || 0, seen = Array.from({ length: top }, (_, k) => k + 1).filter(n => floors.some(f => f.from <= n && f.to >= n)), all = F.flatMap(f => f.units.map(u => ({ f, u, n: f.to - f.from + 1 }))), drawn = all.filter(q => Types.layout(v, q.f, q.u).rooms.length), sum = L => L.reduce((t, q) => t + q.n, 0);
    add("Every floor has a plan", `${seen.length} of ${top} floors, ${floors.length} different plans`, "All floors", top > 0 && seen.length === top, "Blocking");
    add("Every unit shows its rooms", `${sum(drawn)} of ${sum(all)} units`, "All units", all.length > 0 && drawn.length === all.length, "Layouts chosen in Unit types");
    const own = v.footprint?.drawn, out = own ? Drawn.astray(own).sort((a, b) => !!b.into - !!a.into) : [], say = q => `${PlanSet.span(q)}, unit ${q.id} ${q.into ? "opens into unit " + q.into : q.bare ? "has no corridor drawn" : "does not touch the corridor"}`; if (own && all.length) add("Front doors open into the corridor", out.length ? out.slice(0, 3).map(say).join("; ") + (out.length > 3 ? `; and ${out.length - 3} more` : "") : "All units", "All units", out.some(q => q.into) ? false : out.length ? null : true, "Measured on the drawing, up to 1 ft from a corridor or a lobby");
    const off = floors.map(f => ({ f, d: f.named - f.gross })).filter(q => Math.abs(q.d) > q.f.gross * 0.01); add("Every space on the plan has one use", off.length ? off.map(q => `${PlanSet.span(q.f)}: ${U.n(Math.abs(q.d))} sf ${q.d > 0 ? "used twice" : "without a use"}`).slice(0, 3).join("; ") : `All ${floors.length} plans add up to their outline`, "Within 1% of each floor", off.length ? null : true, "Units, rooms, corridor and cores measured against the outline of the floor");
    const left = floors.filter(f => f.left > 1); if (left.length) add("Space left over", left.map(f => `${PlanSet.span(f)}: ${U.n(f.left)} sf`).join("; "), "None", null, "From Blocking. Name it as a room or give it to a unit");
    const ok = PlanSet.fits(v, scale); add("Plans fit on a 24 x 36 in sheet", PlanSet.SCALES.find(q => +q[0] === scale)[1], ok ? "Fits" : "A smaller scale", ok, "Measured with room for dimensions and the title strip");
    add("Doors and windows in Revit", "", "", null, "They are drawn here as a proposal. Revit gets walls, rooms and sheets, not doors or windows yet");
    return { floor_plans: { scale, floors: floors.map(({ named, left, ...q }) => q) }, checks };
  },
  revit() { return []; }, // the walls and rooms go with their own stages; this one sends its sheets
  render(el, ctx) { PlanSet.panel(el, ctx); }
});
