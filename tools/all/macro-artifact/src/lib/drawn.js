// A building whose plans come from a PDF drawn by the office. tools/all/read-drawing reads the PDF; this turns its file into the
// same values Concept and Blocking make, so every later stage works the same. Nothing here moves a wall. Pure, except button().
// plan = { schema: "arye-drawn/1", source, at: [x, y] on the lot, floors: [{ from, to, ring, gross, cores, corridor, rooms, units, walls }] }
const Drawn = (() => {
  const r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000, E = 0.01, T = ["studio", "br1", "br2", "br3"], kept = new Map();
  const area = r => Math.abs(r.reduce((t, a, k) => { const b = r[(k + 1) % r.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const box = r => { const X = r.map(p => p[0]), Y = r.map(p => p[1]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; }, rect = b => ({ x: r3(b.x0), y: r3(b.y0), w: r3(b.x1 - b.x0), d: r3(b.y1 - b.y0) });
  const isRing = r => Array.isArray(r) && r.length > 2 && r.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
  // The part of an outline behind y.
  const behind = (r, y) => { const o = []; r.forEach((a, k) => { const b = r[(k + 1) % r.length], da = a[1] - y, db = b[1] - y; if (da >= -1e-9) o.push(a); if (da * db < -1e-12) o.push([r3(a[0] + (b[0] - a[0]) * da / (da - db)), y]); }); return o.filter((p, k) => { const q = o[(k + 1) % o.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.005; }); };

  function parse(text) {
    let p; try { p = typeof text === "string" ? JSON.parse(text) : text; } catch { return null; }
    if (p?.schema !== "arye-drawn/1" || !Array.isArray(p.floors) || !p.floors.length) return null; const [ox, oy] = p.at || [0, 0]; if (!Number.isFinite(ox) || !Number.isFinite(oy)) return null;
    const pt = q => [r3(q[0] + ox), r3(q[1] + oy)], ring = r => r.map(pt), bx = b => ({ x: r3(b[0] + ox), y: r3(b[1] + oy), w: b[2], d: b[3] }), seg = s => s.map((n, k) => r3(n + (k % 2 ? oy : ox)));
    const floors = [...p.floors].sort((a, b) => a.from - b.from); let next = 1;
    for (const f of floors) { if (f.from !== next || !(f.to >= f.from) || !isRing(f.ring) || !f.units.every(u => T.includes(u.type) && isRing(u.ring) && isRing(u.outline))) return null; next = f.to + 1; }
    // The ground floor has its own height, so it is a floor of its own even when the plan above is the same.
    if (floors[0].to > 1) floors.splice(0, 1, { ...floors[0], to: 1 }, { ...floors[0], from: 2 });
    const space = q => ({ ...rect(box(ring(q.outline))), outline: ring(q.outline), inner: ring(q.ring), net: q.net });
    return { source: String(p.source || "PDF"), floors: floors.map((f, n) => ({ id: "T" + (n + 1), from: f.from, to: f.to, ring: ring(f.ring), cores: f.cores.map(c => ({ kind: c.kind, ...bx(c.box) })), halls: f.corridor.map(space), rooms: f.rooms.map(r => ({ ...space(r), name: r.name, use: r.use || "" })), walls: f.walls.map(w => ({ kind: w.kind, line: seg(w.line) })),
      units: f.units.map(u => ({ ...space(u), id: u.id, type: u.type, front: u.front, sides: u.sides || "", door: pt(u.door), rooms: u.rooms.map(r => ({ name: r.name, kind: r.kind, net: r.net, inner: ring(r.ring) })), wet: u.wet.map(ring), solid: u.solid.map(ring), walls: u.walls.map(seg), doors: u.doors.map(seg), slides: u.slides.map(seg), windows: u.windows.map(bx), things: u.things.map(bx) })) })) };
  }
  // The same text gives the same object, so later stages can keep what they measured on it.
  function read(text) { if (!text) return null; if (!kept.has(text)) { if (kept.size > 12) kept.delete(kept.keys().next().value); kept.set(text, parse(text)); } return kept.get(text); }

  // ---- Concept: outline of every floor, cores and first volume, over what the page would have drawn ----
  function concept(plan, v, base) {
    const H = v.floor_heights, top = n => H.ground + (n - 1) * H.typical, F0 = plan.floors[0], B = box(F0.ring), last = plan.floors.at(-1), counted = base.first_volume[0].counted;
    const typ = plan.floors.reduce((a, b) => (b.to - b.from) > (a.to - a.from) && b.halls.length ? b : a, plan.floors.find(f => f.halls.length) || F0), hall = typ.halls[0] || { x: B.x0, y: (B.y0 + B.y1) / 2, w: 0, d: 0 };
    const cores = F0.cores.map((c, k) => { const { kind, ...q } = c, stair = kind === "stair"; return { id: "core-" + (stair ? "S" : "C") + (F0.cores.findIndex(z => z.kind === kind) === k ? "" : k), ...q, stairs: stair ? 2 : 0, lifts: stair ? 0 : 1, [stair ? "stair" : "lift"]: q }; });
    // Above the base the wall steps back: what stays on the street wall is a dormer.
    const plates = plan.floors.map(f => { const b = box(f.ring), front = new Map(); f.ring.forEach((p, k) => { const q = f.ring[(k + 1) % f.ring.length]; if (Math.abs(p[1] - q[1]) < 0.3 && Math.abs(p[0] - q[0]) > 1 && p[1] < (b.y0 + b.y1) / 2) front.set(k, { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), y: Math.min(p[1], q[1]) }); });
      const L = [...front.values()], back = Math.max(...L.map(q => q.y)), bumps = back > b.y0 + 1 ? L.filter(q => q.y < back - 1).map((q, k) => ({ id: "dormer-" + (k + 1), x: r3(q.x0), y: r3(q.y), w: r3(q.x1 - q.x0), d: r3(back - q.y) })) : [], z1 = r3(top(f.to)), gross = r3(area(f.ring));
      return { id: f.id, from: f.from, to: f.to, height: f.from === 1 ? H.ground : H.typical, ring: f.ring, box: b, strips: [], gross, z1, dormers: bumps, corridor: lane(f, hall), ...(bumps.length ? { plain: behind(f.ring, back), bumps } : {}), set: r3(back - B.y0) }; });
    const split = plates.findLast(p => !p.bumps && p.set < 1)?.to || 0, floors = last.to, gross = plates.reduce((t, p) => t + p.gross * (p.to - p.from + 1), 0), S = cores.filter(c => c.stairs), base1 = plates.findLast(p => p.to <= split) || plates[0], up = Math.max(0, ...plates.map(p => p.set)), W = B.x1 - B.x0;
    const volume = plates.reduce((L, p) => { const l = L.at(-1), q = { from: p.from, to: p.to, ring: p.ring, counted, drawn: true, ...(p.plain ? { plain: p.plain, bumps: p.bumps } : {}) }; if (l && JSON.stringify(l.ring) === JSON.stringify(p.ring)) l.to = p.to; else L.push(q); return L; }, []);
    const facts = { ...base.facts, floors, height: last ? r3(top(floors)) : 0, gross: r3(gross), split, wall: split ? r3(top(split)) : 0, W: r3(W), depth: r3(B.y1 - B.y0), x0: B.x0, y0: B.y0, wings: [], dormers: [], tops: plates.map(p => ({ from: p.from, to: p.to, gross: p.gross, z1: p.z1 })), zfa: gross * counted / 100, up: r3(up), short: 0, single: false, step: null, drawn: plan.source, share: r3(Math.max(0, ...plates.map(p => p.dormers.reduce((t, q) => t + q.w, 0))) / W * 100) };
    return { ...base, facts, cores, first_volume: volume, footprint: { ring: F0.ring, box: B, wings: [], corridor: { ...hall }, backs: [], strips: [], plates, open: [], lit: [], slim: [], rooms: [], drawn: plan } };
  }
  const lane = (f, hall) => f.halls[0] || { x: hall.x, y: hall.y, w: 0, d: 0 };

  // How far the floors keep from the lines of the lot, measured straight back, side by side.
  function yards(v, plates) {
    const lot = v.boundary.ring, far = (r, x, k) => { const Y = r.flatMap((a, j) => { const b = r[(j + 1) % r.length]; return (a[k] > x) !== (b[k] > x) ? [a[1 - k] + (b[1 - k] - a[1 - k]) * (x - a[k]) / (b[k] - a[k])] : []; }); return Y.length ? [Math.min(...Y), Math.max(...Y)] : null; };
    const B = box(plates[0].ring), rear = [], side = { W: 1e9, E: 1e9 };
    for (const p of plates) { let run = null; for (let x = B.x0 + 0.75; x < B.x1 - 0.5; x += 0.5) { const a = far(p.ring, x, 0), l = far(lot, x, 0); if (!a || !l) continue; const got = l[1] - a[1], deep = l[1] - l[0]; if (run && Math.abs(run.got - got) < 0.4 && Math.abs(run.deep - deep) < 0.6) { run.got = Math.min(run.got, got); run.deep = Math.min(run.deep, deep); run.x1 = x; } else rear.push(run = { p, got, deep, x0: x, x1: x }); }
      const b = box(p.ring); for (let y = b.y0 + 0.5; y < b.y1; y += 1) { const a = far(p.ring, y, 1), X = lot.flatMap((q, j) => { const n = lot[(j + 1) % lot.length]; return (q[1] > y) !== (n[1] > y) ? [q[0] + (n[0] - q[0]) * (y - q[1]) / (n[1] - q[1])] : []; }).sort((m, n) => m - n); if (!a) continue; for (let k = 0; k + 1 < X.length; k += 2) if (X[k] < a[0] + 2 && X[k + 1] > a[1] - 2) { side.W = Math.min(side.W, a[0] - X[k]); side.E = Math.min(side.E, X[k + 1] - a[1]); } } }
    return { rear: rear.filter(q => q.x1 - q.x0 > 1), side };
  }
  // The rules Concept can measure on a drawing.
  function verify(o, v) {
    const f = o.facts, checks = [], S = v.setbacks, P = o.footprint.plates, ft = x => U.n(x, 1) + " ft", N = x => U.n(x) + " sf", add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source }), span = p => p.from === p.to ? "floor " + p.from : `floors ${p.from}-${p.to}`, SRC = "Zoning analysis, to verify", Y = yards(v, P);
    add("Plans of this building", `${P.length} plans for ${f.floors} floors`, "Taken from " + f.drawn, true, "Every wall is where the drawing has it. Concept does not move it");
    for (const [low, name] of S.rear_low ? [[true, `Rear yard up to ${ft(S.rear_to)} high`], [false, `Rear yard above ${ft(S.rear_to)}`]] : [[false, "Rear yard"]]) {
      const L = Y.rear.filter(q => !S.rear_low || (q.p.z1 <= S.rear_to + E) === low), need = low ? S.rear_low : S.rear || 0; if (!L.length) continue;
      const seen = [...new Map(L.map(q => [Math.round(q.got * 5), q])).values()].sort((a, b) => a.got - b.got), miss = L.filter(q => q.got < need - 0.05), shallow = miss.length && miss.every(q => q.deep < 95 && need - q.got <= (95 - q.deep) / 2 + 0.05);
      add(name, seen.slice(0, 3).map(q => ft(q.got)).join(" and "), "At least " + ft(need), !miss.length ? true : shallow ? null : false, !miss.length ? "ZR 23-342, to verify" : shallow ? `The lot is ${ft(Math.min(...miss.map(q => q.deep)))} deep there. A lot under 95 ft deep can have a smaller yard, if it was that shallow before the 1961 rules: to verify with the deed` : miss.map(q => span(q.p)).filter((t, k, A) => A.indexOf(t) === k).join(", "));
    }
    { const need = ZoningLot.seismic(f.height), inch = x => x > 3 ? ft(x) : U.n(x * 12, 1) + " in", fronts = ArYe.site.fronts(v.boundary), L = ["W", "E"].filter(k => Y.side[k] < 1e8 && !fronts.some(q => q.side === k)); if (L.length) { const got = Math.min(...L.map(k => Y.side[k])); add("Seismic gap beside other buildings", L.map(k => `${inch(Math.max(0, Y.side[k]))} ${k === "W" ? "west" : "east"}`).join(", "), `At least ${inch(need)}: 1 in for every 50 ft of ${ft(f.height)}`, got >= need - 0.015 ? true : null, "Office rule. The structural engineer confirms it"); } }
    if (S.cover) { const big = Math.max(...P.map(p => p.gross)); add("Lot coverage", N(big) + " on the largest floor", "Up to " + N(S.cover.area), big <= S.cover.area + 1 ? true : S.cover.alone ? false : null, "ZR 23-362, to verify"); }
    add("Building height", ft(f.height), "Up to " + ft(v.max_height), f.height <= v.max_height + 1e-6, SRC); add("Street wall height", ft(f.wall), "Up to " + ft(S.base_height || v.max_height), f.wall > 0 && f.wall <= (S.base_height || v.max_height) + 1e-6, SRC);
    if (f.up > 0) add("Setback above the base, from the street wall", ft(f.up), "At least " + ft(S.upper || 0), f.up >= (S.upper || 0) - 0.05, SRC);
    if (f.share > 0) add("Dormers on the street wall", U.n(f.share, 1) + "% of the wall", "Up to 40% for all the dormers together", f.share <= 40.05, "ZR 23-413, to verify");
    add("Zoning floor area of first volume", `${N(f.zfa)} (${U.n(o.first_volume[0].counted, 1)}% of ${N(f.gross)} gross)`, "Up to " + N(v.target_area), f.zfa <= v.target_area + 1, "Feasibility study. The real deductions are measured in Massing");
    const n = o.cores.reduce((t, c) => t + c.stairs, 0); add("Two ways out", n >= 2 ? `${n} stairs` : `${n} stair`, "At least 2", n >= 2 ? null : false, "A scissor stair counts as two only if its doors are far enough apart: code consultant to confirm");
    return checks;
  }

  // ---- Blocking: the units and rooms of every floor, as the search would give them ----
  function floors(plan, cores) {
    return plan.floors.map(f => { const b = box(f.ring); return { type_id: f.id, from: f.from, to: f.to, corridor: lane(f, plan.floors.find(q => q.halls.length)?.halls[0] || { x: b.x0, y: b.y0 }), spare: [], drawn: true, walls: f.walls,
      units: f.units.map(u => ({ id: u.id, type: u.type, x: u.x, y: u.y, w: u.w, d: u.d, net: u.net, front: u.front, at: u.x, long: u.w, facade: u.y < b.y0 + 1.5 || u.sides.includes("S") ? "S" : u.sides[0] || "N", wl: 0, wr: 0, half: 1 / 3, corner: u.sides.length > 1, ends: u.sides.length > 1 ? "N" : "", lock: "", strip: "drawn", group: f.id, inner: u.inner, outline: u.outline, door: u.door, wet: "", drawn: u })) }; });
  }
  const rooms = plan => plan.floors.flatMap(f => f.rooms.map((r, k) => ({ id: `${f.id}-room-${k + 1}`, ...r, from: f.from, to: f.to })));
  // Rooms of a unit for the pages that ask Rooms: real outline and area, and the widest rectangle inside for its size.
  const lists = new WeakMap();
  function roomsOf(u) {
    const d = u.drawn; if (lists.has(d)) return lists.get(d); const R = d.rooms.map(q => { const m = PlanSet.wide(q.inner); return { kind: q.kind, name: q.name, along: r2(m.w), deep: r2(m.d), area: q.net, ...rect(box(q.inner)), outline: q.inner }; }); lists.set(d, R); return R;
  }
  // The way into each room: a door or a closet front on its edge.
  const near = (p, r) => Math.min(...r.map((a, k) => { const b = r[(k + 1) % r.length], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); }));
  const lost = u => u.drawn.rooms.filter(q => ["bed", "bath"].includes(q.kind) && ![...u.drawn.doors.map(d => [(d[0] + d[4]) / 2, (d[1] + d[5]) / 2]), ...u.drawn.slides.map(d => [(d[0] + d[2]) / 2, (d[1] + d[3]) / 2])].some(p => near(p, q.inner) < 0.6)).map(q => q.name);
  const same = u => { const d = u.drawn, x = Math.min(...d.inner.map(p => p[0])), y = Math.min(...d.inner.map(p => p[1])); return d.inner.map(p => [p[0] - x, p[1] - y]); };

  // ---- one drawing of a unit, in the pieces PlanSet draws on the page, on the PDF and on the sheets ----
  function pieces(u, name, o = {}) {
    const d = u.drawn, L = [], add = (k, p, q) => L.push({ k, p, ...q }), poly = (p, fill, q) => add("poly", p, { fill, ...q }), line = (p, lw, c = "ink") => add("line", p, { lw, c }), live = q => ["live", "bed", "cook"].includes(q.kind), bx = q => [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.d], [q.x, q.y + q.d]];
    const bar = ([a, b, c, e], t) => { const l = Math.hypot(c - a, e - b) || 1, n = [-(e - b) / l * t / 2, (c - a) / l * t / 2]; return [[a + n[0], b + n[1]], [c + n[0], e + n[1]], [c - n[0], e - n[1]], [a - n[0], b - n[1]]]; };
    poly(u.inner, u.type); for (const q of d.rooms) if (!live(q)) poly(q.inner, "bg"); for (const w of d.wet) poly(w, "spare"); for (const w of d.solid) poly(w, "core");
    for (const q of d.windows) { poly(bx(q), "bg", { line: "ink", lw: 0.4, window: 1 }); line(q.w > q.d ? [[q.x, q.y + q.d / 2], [q.x + q.w, q.y + q.d / 2]] : [[q.x + q.w / 2, q.y], [q.x + q.w / 2, q.y + q.d]], 0.5); }
    for (const s of d.slides) { poly(bar(s, 0.42), "bg", { door: "closet" }); line([[s[0], s[1]], [s[2], s[3]]], 0.4, "soft"); }
    for (const [hx, hy, tx, ty, cx, cy] of d.doors) poly(bar([hx, hy, cx, cy], near([(hx + cx) / 2, (hy + cy) / 2], u.inner) < 0.6 ? 1.1 : 0.5), "bg", { door: "door" });
    if (o.furniture !== false) for (const q of d.things) poly(bx(q), "bg", { line: "spare", lw: 0.6, thing: 1 });
    for (const [hx, hy, tx, ty, cx, cy] of d.doors) { const a = [[hx, hy], [tx, ty]]; for (let k = 1; k <= 8; k++) { const t = k / 8 * Math.PI / 2; a.push([hx + (tx - hx) * Math.cos(t) + (cx - hx) * Math.sin(t), hy + (ty - hy) * Math.cos(t) + (cy - hy) * Math.sin(t)]); } line(a, 0.4, "soft"); }
    if (o.names === "none") return L; const R = roomsOf(u), main = R.filter(live).sort((a, b) => (/^Living/.test(b.name) - /^Living/.test(a.name)) || b.area - a.area)[0], at = q => { const m = PlanSet.wide(q.outline); return o.furniture === false ? m : PlanSet.clear(m, d.things.map(t => ({ at: [t.x + t.w / 2, t.y + t.d / 2], w: t.w, d: t.d }))); };
    if (main) { const m = at(main); add("text", [m.at], { t: name, s: 10, b: 1, w: m.w, d: m.d, sub: `${U.n(u.net)} sf`, unit: 1, back: u.type, alt: { studio: "Stu", br1: "1BR", br2: "2BR", br3: "3BR" }[u.type] }); }
    if (o.names !== false) for (const q of R) if (q.name && q !== main) { const m = at(q); add("text", [m.at], { t: q.name, s: 7.5, w: m.w, d: m.d, sub: q.kind === "closet" || q.kind === "hall" || Math.min(q.along, q.deep) < 3 ? "" : `${U.n(q.along, 1)} x ${U.n(q.deep, 1)}`, back: live(q) ? u.type : "bg", room: 1 }); }
    return L;
  }
  const words = u => roomsOf(u).filter(q => q.name && !["closet", "hall"].includes(q.kind)).map(q => `${q.name}: ${U.n(q.along, 1)} x ${U.n(q.deep, 1)} ft`);
  // One unit alone, its windows below.
  function picture(u, s, big) {
    const f = u.drawn.sides[0] || "S", spin = { S: p => [p[0], -p[1]], N: p => [-p[0], p[1]], W: p => [-p[1], -p[0]], E: p => [p[1], p[0]] }[f], P = u.outline.map(spin), X = P.map(p => p[0]), Y = P.map(p => p[1]);
    const M = { all: [{ v: {}, k: 0, at: spin, L: [{ k: "poly", p: u.outline, fill: "core" }, ...pieces(u, U.types[u.type], { furniture: big, names: big ? true : "none" })], D: [] }], x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), north: null };
    return PlanSet.svg(M, s, { key: "t", label: "Layout: " + words(u).join(", ") });
  }
  // Leave the drawing and let the page place the building. Only on a version: an original stays as it is.
  const button = '<button type="button" class="btn" data-undraw>Design it here instead</button>', bind = (el, ctx) => { const b = el.querySelector("[data-undraw]"); if (b) b.onclick = () => ctx.setIn({ concept: { drawn: "" } }, "The page places the building now. Undo brings the drawing back"); };
  return { read, concept, verify, floors, rooms, roomsOf, lost, same, pieces, picture, words, area, box, button, bind };
})();
globalThis.Drawn = Drawn;
