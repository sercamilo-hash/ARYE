// Unit types: one layout for every unit that repeats. The person chooses among the layouts that code can draw.
const r1 = x => Math.round(x * 10) / 10, parse = s => new Map(String(s || "").split(";").map(q => q.trim().split("=")).filter(q => q.length === 2 && q[0] && q[1])), write = m => [...m].map(q => q.join("=")).join("; "), span = q => q[0] === q[1] ? `Floor ${q[0]}` : `Floors ${q[0]}-${q[1]}`;
const rep = t => t.all[0]; // the shape most units of the type have
// Layouts of a type as its first unit sees them: the ones that work first, and never the same room sizes twice.
function choices(t) {
  const q = rep(t), all = Rooms.list(q.u).filter(l => l.rooms.length).map(l => { const p = Types.plan(q.u, l); return { ...l, plan: l, type_id: Types.own(q, l.id), lost: p.lost, clash: p.clash }; }), whole = all.filter(l => !l.lost.length), some = whole.length ? whole : all, fine = some.filter(l => l.bad < 60);
  return (fine.length ? fine : some.slice(0, 1)).slice(0, 4);
}
ArYe.stage("types", {
  intro: "Units with the same shape, or its mirror, are one type. Choose the layout of each type; every unit of that type follows it.",
  inputs: {
    within: { label: "Units of one type", type: "select", options: [["0", "Exactly equal"], ["0.5", "Within 6 in"], ["1.5", "Within 18 in"]], value: "0.5" },
    walls: { label: "Interior walls in Revit", type: "select", options: [["all", "Every unit"], ["none", "None"]], value: "all" },
    picks: { label: "Chosen layouts", type: "hidden", value: "" }
  },
  compute(v, i) {
    const G = Types.group(v.units.floors, +i.within), picks = parse(i.picks), units = {}, checks = [], used = new Set(), add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source });
    const types = G.map(t => {
      const L = choices(t), pick = L.find(l => l.type_id === picks.get(t.key)), l = pick || L[0], id = l?.type_id || ""; if (pick) used.add(t.key); const short = new Set(), lost = new Set(), clash = new Set(); let off = 0, spare = 0;
      for (const q of t.all) { const own = Types.own(q, id), R = Rooms.of(q.u, own), G2 = Types.plan(q.u, R); units[q.f.type_id + "." + q.u.id] = { name: t.name, id: own }; R.short.forEach(s => short.add(s)); G2.lost.forEach(s => lost.add(s)); G2.clash.forEach(s => clash.add(s)); spare = Math.max(spare, G2.spare); if (R.short.length) off += q.f.to - q.f.from + 1; }
      const nets = t.all.map(q => q.u.net), at = [...new Set(t.all.map(q => `${q.f.from}-${q.f.to}`))].map(s => s.split("-").map(Number)).sort((a, b) => a[0] - b[0]).reduce((o, s) => { const p = o.at(-1); if (p && s[0] <= p[1] + 1) p[1] = Math.max(p[1], s[1]); else o.push([...s]); return o; }, []);
      return { name: t.name, type: t.type, key: t.key, count: t.n, mirrored: t.all.filter(q => q.mirror !== rep(t).mirror).reduce((a, q) => a + q.f.to - q.f.from + 1, 0), net: [Math.min(...nets), Math.max(...nets)], ...(rep(t).u.drawn ? { width: r1(Math.max(...t.z.map(z => z[0]))), depth: r1(Math.max(...t.z.map(z => z[1]))) } : { width: r1(t.z.reduce((a, z) => a + z[0], 0)), depth: r1(Math.max(...t.z.map(z => z[1]))) }), floors: at, layout: id, chosen: !!pick, choices: L.map(q => q.type_id), short: [...short].filter(s => !/^No way into|^The entry does/.test(s)), off, lost: [...lost], clash: [...clash], spare, baths: Rooms.of(rep(t).u, Types.own(rep(t), id)).rooms.filter(q => q.kind === "bath").length, unit: [rep(t).f.type_id, rep(t).u.id] };
    });
    const all = types.reduce((a, t) => a + t.count, 0), off = types.reduce((a, t) => a + t.off, 0), names = q => q.map(t => t.name).join(", ");
    if (!types.length) add("Unit types", "No units to group", "At least 1", false, "Caused by Blocking: no units placed");
    else {
      add("Every unit has a type", `${all} of ${v.units.totals.all} units`, "All units", all === v.units.totals.all, "Measured on the plans");
      add("Different unit plans", `${types.length} for ${all} units`, "As few as possible", null, "Office judgement: fewer plans are faster to draw and to build. Let units of one type differ more, or make strips equal in Concept");
      const bad = types.filter(t => t.short.length); add("Rooms reach their smallest size", bad.length ? `${off} units: ${bad.map(t => `${t.name}, ${t.short[0].charAt(0).toLowerCase() + t.short[0].slice(1)}`).slice(0, 3).join("; ")}${bad.length > 3 ? `; and ${bad.length - 3} more types` : ""}` : `All ${types.length} types`, "All types", bad.length ? null : true, Rooms.SOURCE + ". A person confirms these limits");
      const shut = types.filter(t => t.lost.length); add("Every room has a door that does not cross a bedroom", shut.length ? shut.map(t => `${t.name}: ${t.lost.join(", ")}`).slice(0, 3).join("; ") + (shut.length > 3 ? `; and ${shut.length - 3} more types` : "") : `All ${types.length} types`, "All types", !shut.length, "Measured on the layouts. Choose another layout, or give the unit fewer bedrooms or another shape in Blocking");
      const hits = types.filter(t => t.clash.length); add("Doors open clear of fixtures and beds", hits.length ? hits.map(t => `${t.name}: ${t.clash.join(", ")}`).slice(0, 3).join("; ") + (hits.length > 3 ? `; and ${hits.length - 3} more types` : "") : `All ${types.length} types`, "All types", !hits.length, "Measured on the layouts. Doors are a proposal");
      const waste = types.filter(t => t.spare); if (waste.length) add("Floor inside the units with no room on it", waste.map(t => `${t.name}: ${t.spare} sf`).slice(0, 4).join("; "), "None", null, "The shape of the unit, from Blocking");
      const B = ["studio", "br1", "br2", "br3"].map(k => [k, [...new Set(types.filter(t => t.type === k).map(t => t.baths))].sort()]).filter(q => q[1].length); add("Bathrooms in each unit", B.map(q => `${U.types[q[0]]} ${q[1].join(" or ")}`).join(", "), "Office to confirm", null, "Today a deep bedroom gets its own bathroom. The office has not set a number by type");
      const gone = [...picks.keys()].filter(k => !used.has(k)); if (gone.length) add("Layouts chosen by hand", `${gone.length} not used: the shape of that unit changed`, "All in use", null, "Choose the layout again, or leave the suggested one");
      { const want = v.units.floors.flatMap(f => f.units.filter(u => u.office).map(u => ({ u, n: f.to - f.from + 1 }))), got = types.filter(t => / \+ office$/.test(t.name)).reduce((s, t) => s + t.count, 0), all = want.reduce((s, q) => s + q.n, 0); if (all) add("Home office in the units that ask for one", `${got} of ${all} units`, "All", got >= all, "Office decision in HPD and MIH rules. A wider range gives it room"); }
      add("Accessible bathrooms, kitchens and doors", "", "", null, "Not measured yet. The rules are not loaded");
      const rare = types.filter(t => t.count === 1); if (rare.length) add("Types used only once", names(rare), "None, if possible", null, "Office judgement");
    }
    return { unit_types: { types, units }, checks };
  },
  // Interior walls of every unit. Floors with the same plan travel once. Doors are not sent yet.
  revit(v, i, out) {
    if (i.walls === "none") return []; const w = { ...v, unit_types: out.unit_types };
    return v.units.floors.flatMap(f => { const lines = f.units.flatMap(u => Types.walls(u, Types.layout(w, f, u))); return lines.length ? [{ op: "wall", id: "types.wall.partition-" + f.type_id, floors: [f.from, f.to], kind: "partition", width: Types.WALL, lines, needs: ["massing", "blocking"] }] : []; });
  },
  render(el, ctx) { show(el, ctx); }
});
const at = { name: "" }, label = (L, k) => !k ? "Suggested" : L[k].type_id === Types.turnId(L[0].type_id, true) ? "Flipped" : `Option ${k + 1}`;
ArYe.openType = n => { at.name = n; }; // from the floor plans
let now = null; // a unit touched on the building opens its type
if (typeof addEventListener === "function") addEventListener("unit-type", e => { if (!now?.el.isConnected || at.name === e.detail) return; at.name = e.detail; show(now.el, now.ctx); });
function show(el, ctx, focus) {
  now = { el, ctx };
  const { v, i, out, U } = ctx, T = out.unit_types.types; if (!T.length) { el.innerHTML = `<p>No units yet. Place them in Blocking.</p>`; return; }
  const G = Types.group(v.units.floors, +i.within), t = T.find(q => q.name === at.name) || T.reduce((a, b) => b.count > a.count ? b : a), g = G.find(q => q.key === t.key), u = rep(g).u, L = choices(g), l = L.find(q => q.type_id === t.layout) || L[0] || { rooms: [], type_id: "" }, room = Math.min(el.clientWidth || 600, 1100), narrow = room < 700, wide = Math.max(...T.map(q => q.width)), s = Math.min(17, ((narrow ? room : room * 0.6) - 46) / Math.max(t.width, 24)), left = el.querySelector(".utypes")?.scrollLeft || 0, plain = [t.net[0], t.net[1]].map(x => U.n(x));
  at.name = t.name; const draw = (g, id, s) => { const q = rep(g); return Types.draw(q.u, Rooms.of(q.u, Types.own(q, id)), s, false); }, R = l.rooms.filter(q => q.name), once = R.filter(q => q.kind !== "hall" || q.area > 12);
  el.innerHTML = `<div class="utypes" role="group" aria-label="Unit types">${T.map(q => `<button data-type="${q.name}" aria-pressed="${q === t}">${draw(G.find(z => z.key === q.key), q.layout, 116 / wide)}<b>${q.name}</b><small>${q.count} unit${q.count > 1 ? "s" : ""}${q.lost.length ? `, <i class="bad">no door</i>` : q.short.length ? ", tight" : ""}</small></button>`).join("")}</div>
    <div class="uone"><div>${L.length > 1 ? `<div class="ulay" role="group" aria-label="Layouts for ${t.name}">${L.map((q, k) => `<button data-layout="${U.esc(q.type_id)}" aria-pressed="${q === l}">${label(L, k)}</button>`).join("")}</div>` : ""}${Types.draw(u, l.plan || Rooms.of(u), s, true)}</div><div><h3>${t.name}</h3><p class="soft">${t.floors.map(span).join(", ")}${t.mirrored ? `. ${t.mirrored} mirrored` : ""}</p>
      <dl class="figs">${[["Units", t.count], ["Net area", (plain[0] === plain[1] ? plain[0] : plain.join("-")) + " sf"], ["Baths", t.baths || ""], ["Inside", `${U.n(t.width, 1)} x ${U.n(t.depth, 1)} ft`]].filter(q => q[1] !== "").map(q => `<div><dt>${q[0]}</dt><dd>${q[1]}</dd></div>`).join("")}</dl>
      ${t.lost.length ? `<div class="why bad">No way into ${U.esc(t.lost.join(", "))}. Give it fewer bedrooms or another shape in Blocking</div>` : ""}${t.short.length ? `<div class="why">${t.short.map(U.esc).join("<br>")}<br><span class="soft">Limits to verify</span></div>` : ""}
      <details data-more="types-rooms"><summary>Rooms</summary><table class="num1">${once.map(q => `<tr><td>${U.esc(q.name)}</td><td>${U.n(q.along, 1)} x ${U.n(q.deep, 1)} ft</td><td>${U.n(q.area)} sf</td></tr>`).join("")}</table></details></div></div>
    <p class="note">Every unit of a type follows its layout, mirrored where the shape is. Drawn by code from the office frontage rule and room sizes to verify; doors are a proposal and are not sent to Revit.</p>`;
  const row = el.querySelector(".utypes"), on = row.querySelector("[aria-pressed=true]"); row.scrollLeft = left; if (on.offsetLeft + on.offsetWidth > left + row.clientWidth || on.offsetLeft < left) row.scrollLeft = on.offsetLeft - row.offsetLeft - 20; if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
  el.querySelectorAll("[data-type]").forEach(b => { b.onclick = () => { at.name = b.dataset.type; show(el, ctx, `[data-type="${at.name}"]`); }; });
  el.querySelectorAll("[data-layout]").forEach(b => { b.onclick = () => { const m = parse(i.picks); if (b.dataset.layout === L[0].type_id) m.delete(t.key); else m.set(t.key, b.dataset.layout); ctx.set({ picks: write(m) }, `${t.name}: ${label(L, L.findIndex(q => q.type_id === b.dataset.layout)).toLowerCase()} layout`); }; });
}
