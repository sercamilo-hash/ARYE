// Floors edited by hand. Each floor is two rows, the rear (N) and the street (S), read from west to east: units and rooms with the
// front a person gave them. The core, the walls, the dormers and the corridor cut them; nobody types an area. Pure: no DOM.
// plan = { party: wall between units in feet, floors: [{ from, to, N: [cell], S: [cell] }] }
// cell = { k: "studio" | "br1" | "br2" | "br3" | "room", w: feet on centre lines, name, use, end: feet of corridor it takes at its end }
const FloorPlan = (() => {
  const EXT = 1, COR = 0.5, CORE = 0.5, PARTY = 2 / 3, NECK = 3.5, r3 = x => Math.round(x * 1000) / 1000, T = ["studio", "br1", "br2", "br3"];
  // What a room counts as in the deductions table. "" = floor area like any other.
  const USES = { "": "Counts as floor area", amenity: "Amenity, ZR 23-231", bikes: "Bikes, to verify", mech: "Mechanical, ZR 12-10" };
  const ROOMS = [["Lobby", ""], ["Exit passage", ""], ["Recreation", "amenity"], ["Lounge, coworking", "amenity"], ["Laundry", "amenity"], ["Bikes, storage", "bikes"], ["Meters and mechanical", "mech"], ["Storage", ""]];
  const read = t => { if (!t) return null; try { const p = typeof t === "string" ? JSON.parse(t) : t; if (!Array.isArray(p.floors)) return null; const row = L => (Array.isArray(L) ? L : []).filter(c => c && (T.includes(c.k) || c.k === "room") && c.w > 0); const floors = p.floors.map(f => ({ from: +f.from, to: +f.to, N: row(f.N), S: row(f.S) })).filter(f => f.from > 0 && f.to >= f.from && f.N.length + f.S.length); return floors.length ? { party: p.party > 0.2 && p.party < 1.5 ? p.party : PARTY, floors } : null; } catch { return null; } };
  const write = p => p && p.floors.length ? JSON.stringify({ party: r3(p.party), floors: [...p.floors].sort((a, b) => a.from - b.from).map(f => ({ from: f.from, to: f.to, N: f.N.map(tidy), S: f.S.map(tidy) })) }) : "";
  const tidy = c => ({ k: c.k, w: r3(c.w), ...(c.k === "room" ? { name: c.name || "Room", use: c.use || "" } : {}), ...(c.end > 0 ? { end: r3(c.end) } : {}) });
  const at = (p, n) => p?.floors.find(f => f.from <= n && f.to >= n) || null;
  const area = r => r.reduce((t, p, k) => { const q = r[(k + 1) % r.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const inside = (p, r) => r.reduce((o, a, k) => { const b = r[(k + 1) % r.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
  const within = (x, y, c) => x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.d;
  // Why a floor cannot be edited here. The editor needs a straight bar with one corridor.
  const blocked = v => (v.footprint.wings || []).length ? "Floors with wings cannot be edited by hand yet" : v.footprint.strips.some(s => s.pieces) || v.footprint.ring.length > 4 ? "Plans that follow an irregular lot cannot be edited by hand yet" : "";

  // Inside faces of a right-angled outline. off(x, y, flat) = thickness of the wall on the other side of a point of an edge.
  function inner(ring, xs, ys, off) {
    const E = []; ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length], i = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1, up = Math.sign(b[i] - a[i]), lo = Math.min(a[i], b[i]), hi = Math.max(a[i], b[i]), X = [lo, ...(i ? ys : xs).filter(x => x > lo + 0.02 && x < hi - 0.02), hi].sort((p, q) => p - q).filter((x, n, L) => !n || x - L[n - 1] > 0.02), n = i ? [up, 0] : [0, -up];
      const S = X.slice(1).map((x, j) => { const m = (X[j] + x) / 2, p = i ? [a[0], m] : [m, a[1]]; return { s: X[j], e: x, o: off(p[0] + n[0] * 0.08, p[1] + n[1] * 0.08, !i) }; }).reduce((L, q) => { const l = L.at(-1); if (l && Math.abs(l.o - q.o) < 1e-6) l.e = q.e; else L.push({ ...q }); return L; }, []); if (up < 0) S.reverse();
      for (const q of S) E.push({ i, up, at: a[1 - i] - (i ? n[0] : n[1]) * q.o, s: up > 0 ? q.s : q.e, e: up > 0 ? q.e : q.s, o: q.o }); });
    const out = []; E.forEach((e, k) => { const p = E[(k + E.length - 1) % E.length]; if (p.i !== e.i) out.push(e.i ? [e.at, p.at] : [p.at, e.at]); else if (Math.abs(p.at - e.at) > 1e-6) out.push(e.i ? [p.at, e.s] : [e.s, p.at], e.i ? [e.at, e.s] : [e.s, e.at]); });
    return { ring: out.map(p => p.map(r3)), edges: E };
  }

  // The units and rooms of one floor. f = floor of the plan, plate = the floor in Concept.
  function place(f, party, plate, v) {
    const F = v.footprint, B = plate.box, lane = plate.corridor || F.corridor, cy = lane.y, ny = r3(cy + lane.d), HALF = party / 2, X0 = B.x0, X1 = B.x1, base = F.corridor, trash = (F.rooms || []).find(q => q.id === "trash"), bumps = plate.bumps || [];
    const cx0 = Math.max(base.x, X0), cx1 = Math.min(base.x + base.w, X1); let c0 = cx0, c1 = cx1;
    const row = L => { const sum = L.reduce((t, c) => t + c.w, 0), s = sum > 0 ? (X1 - X0) / sum : 1; let x = X0; return L.map((c, k) => { const a = x; x = k === L.length - 1 ? X1 : r3(x + c.w * s); return { ...c, a: r3(a), b: x, scale: s }; }); }, rows = { N: row(f.N), S: row(f.S) };
    // One cell at each end can take the end of the corridor, never where the trash room is.
    const took = {}; for (const [side, L] of Object.entries(rows)) L.forEach((c, k) => { c.reach = 0; if (!(c.end > 0)) return; const w = k === 0, e = k === L.length - 1; if (w && !took.W && !(trash && trash.x < X0 + 0.1)) { took.W = c.reach = Math.min(c.end, (X1 - X0) / 3); c.dir = "W"; c0 = r3(X0 + c.reach); } else if (e && !took.E && !(trash && trash.x + trash.w > X1 - 0.1)) { took.E = c.reach = Math.min(c.end, (X1 - X0) / 3); c.dir = "E"; c1 = r3(X1 - c.reach); } });
    const cores = v.cores.filter(c => !c.wing), halls = { x: c0, y: cy, w: r3(c1 - c0), d: lane.d }, ground = trash && plate.from >= trash.from && plate.to <= trash.to ? [trash] : [], units = [], rooms = [], cut = [];
    const wallAt = (S, x) => { const q = S && bumps.find(q => x > q.x && x < q.x + q.w); return S ? q ? q.y : B.y0 : B.y1; };
    for (const side of ["N", "S"]) {
      const S = side === "S", K = cores.filter(c => S ? c.y < cy - 0.1 : c.y >= ny - 0.1), L = rows[side], wall = x => wallAt(S, x), back = x => { const c = K.find(c => x > c.x && x < c.x + c.w); return S ? c ? c.y : cy : c ? r3(c.y + c.d) : ny; };
      const P = L.map(c => { const X = [...new Set([c.a, c.b, ...K.flatMap(k => [k.x, k.x + k.w]), ...(S ? bumps.flatMap(q => [q.x, q.x + q.w]) : [])].map(r3))].filter(x => x >= c.a - 1e-6 && x <= c.b + 1e-6).sort((p, q) => p - q); return X.slice(1).map((x, n) => { const m = (X[n] + x) / 2, w = wall(m), b = back(m); return { x0: X[n], x1: x, a0: S ? w : b, a1: S ? w : b, b0: S ? b : w, b1: S ? b : w }; }).filter(q => q.x1 - q.x0 > 0.02 && q.b0 - q.a0 > 0.5); });
      // A piece beside a core or in a dormer that is too narrow to use goes to the neighbor that has the rest of it.
      const give = (from, to, x0, x1, lo, hi) => { P[from] = P[from].flatMap(q => { const m = (q.x0 + q.x1) / 2; if (m < x0 || m > x1) return [q]; const z = { ...q }; if (Math.abs(z.b0 - hi) < 0.02) z.b0 = z.b1 = lo; else z.a0 = z.a1 = hi; return z.b0 - z.a0 > 0.5 ? [z] : []; }); const q = { x0, x1, a0: lo, a1: lo, b0: hi, b1: hi }; if (x0 >= L[to].b - 0.02) P[to].push(q); else P[to].unshift(q); };
      for (let k = 0; k + 1 < L.length; k++) { const b = L[k].b, l = L[k], r = L[k + 1];
        for (const c of K) { const e = r3(c.x + c.w), lo = S ? r3(c.y) : ny, hi = S ? cy : r3(c.y + c.d); if (b > e + 0.02 && b < e + NECK && l.a < c.x - 2.5) give(k, k + 1, e, b, lo, hi); if (b < c.x - 0.02 && b > c.x - NECK && r.b > e + 2.5) give(k + 1, k, b, c.x, lo, hi); }
        if (S) for (const q of bumps) { const e = r3(q.x + q.w); if (b > q.x + 0.02 && b < q.x + NECK + 1 && r.b > q.x + q.w / 2) give(k, k + 1, q.x, b, q.y, B.y0); if (b < e - 0.02 && b > e - NECK - 1 && l.a < q.x + q.w / 2) give(k + 1, k, b, e, q.y, B.y0); } }
      L.forEach((c, k) => { if (c.reach) { const [x0, x1] = c.dir === "W" ? [X0, c0] : [c1, X1]; let Q = Outline.cutAt(P[k], [x0, x1]).map(q => { const m = (q.x0 + q.x1) / 2; if (m > x0 && m < x1) { if (S) q.b0 = q.b1 = ny; else q.a0 = q.a1 = cy; } return q; }); const far = c.dir === "W" ? Q.at(-1)?.x1 : Q[0]?.x0; if (c.dir === "W" && far < x1 - 0.02) Q.push({ x0: far, x1, a0: cy, a1: cy, b0: ny, b1: ny }); if (c.dir === "E" && far > x0 + 0.02) Q.unshift({ x0, x1: far, a0: cy, a1: cy, b0: ny, b1: ny }); P[k] = Q; } });
      cut.push(...L.map((c, k) => ({ c, k, side, S, Q: Outline.join(P[k].map(q => Object.fromEntries(Object.entries(q).map(([n, x]) => [n, r3(x)])))) })).filter(q => q.Q.length));
    }
    const all = cut.map(q => ({ q, ring: Outline.ring(q.Q) })), xs = [...new Set([...all.flatMap(q => q.ring.map(p => p[0])), ...cores.flatMap(c => [c.x, c.x + c.w]), c0, c1, ...plate.ring.map(p => p[0])].map(r3))], ys = [...new Set([...all.flatMap(q => q.ring.map(p => p[1])), ...cores.flatMap(c => [c.y, c.y + c.d]), ...plate.ring.map(p => p[1])].map(r3))], seen = new Set();
    const off = (x, y, flat) => cores.some(c => within(x, y, c)) ? CORE : !inside([x, y], plate.ring) ? EXT : flat && y > cy && y < ny && x > c0 && x < c1 ? COR : HALF;
    for (const { q: { c, k, side, S, Q }, ring } of all) {
      const I = inner(ring, xs, ys, off), x0 = Q[0].x0, x1 = Q.at(-1).x1, y0 = Math.min(...Q.map(q => q.a0)), y1 = Math.max(...Q.map(q => q.b0)), net = Math.abs(area(I.ring)), id0 = `plan-${plate.from}-${side}${k + 1}`, box = { x: r3(x0), y: r3(y0), w: r3(x1 - x0), d: r3(y1 - y0) };
      if (c.k === "room") { rooms.push({ id: id0, name: c.name || "Room", use: c.use || "", ...box, pieces: Q, inner: I.ring, net: Math.round(net * 10) / 10, from: plate.from, to: plate.to, edited: true, cell: [side, k] }); continue; }
      // The windows: the parts of the unit that reach the street or rear wall. In a dormer they do it at two depths.
      const face = q => S ? Math.abs(q.a0 - wallAt(S, (q.x0 + q.x1) / 2)) < 0.02 : Math.abs(q.b0 - B.y1) < 0.02, lit = Q.filter(face), deep = S ? Math.min(...lit.map(q => q.a0)) : 0, dorm = S && lit.some(q => q.a0 - deep > 1) && lit.filter(q => q.a0 - deep < 1).reduce((t, q) => t + q.x1 - q.x0, 0) > 14, line = S ? cy : ny;
      const at0 = Q.filter(q => Math.abs((S ? q.b0 : q.a0) - line) < 0.02), run = at0.map(q => [Math.max(q.x0, c0), Math.min(q.x1, c1)]).filter(q => q[1] - q[0] > 0.5).reduce((L2, q) => { const l = L2.at(-1); if (l && Math.abs(l[1] - q[0]) < 0.02) l[1] = q[1]; else L2.push([...q]); return L2; }, []).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
      const cl = Math.abs(x0 - X0) < 0.02, cr = Math.abs(x1 - X1) < 0.02, front = I.edges.filter(e => !e.i && Math.abs(e.o - EXT) < 0.01 && (S ? e.up > 0 : e.up < 0)).reduce((t, e) => t + Math.abs(e.e - e.s), 0) - (cl ? EXT : HALF) - (cr ? EXT : HALF);
      let id = side + String(Math.floor((x0 - X0) / 10 + 0.01) + 1).padStart(2, "0"); while (seen.has(id)) id += "b"; seen.add(id);
      const u = { id, type: c.k, ...box, net: Math.round(net * 10) / 10, front: r3(front), at: r3(x0), long: r3(x1 - x0), ...(v.min_frontage.room ? { room: v.min_frontage.room } : {}), ...(v.unit_sizes[c.k].office ? { office: v.unit_sizes[c.k].office } : {}), facade: side, wl: cl ? EXT : r3(HALF), wr: cr ? EXT : r3(HALF), half: r3(HALF), corner: cl || cr, ends: (cl ? "W" : "") + (cr ? "E" : ""), lock: "", strip: side, group: plate.id, pieces: Q, inner: I.ring, edited: true, cell: [side, k], wet: cl ? "R" : cr ? "L" : K2(run, x0, x1) };
      if (lit.length !== Q.length || dorm) u.lit = lit; if (dorm) u.dorm = true; if (run) u.lane = run.map(r3);
      if (c.reach) { u.gate = c.dir === "W" ? "E" : "W"; u.reach = r3(c.reach); u.door = [c.dir === "W" ? c0 : c1, r3(cy + lane.d / 2)]; } else if (run) u.door = [r3((run[0] + run[1]) / 2), line]; else { u.door = [r3((x0 + x1) / 2), line]; u.shut = true; }
      if (!c.reach && run) { const e = Rooms.of(u).rooms.find(q => q.name === "Entry"); if (e) { const a = Math.max(e.x, run[0]), b = Math.min(e.x + e.w, run[1]); if (b - a > 2.5) u.door[0] = r3((a + b) / 2); } }
      units.push(u);
    }
    return { units, rooms, corridor: halls, trash: ground, rows: Object.fromEntries(Object.entries(rows).map(([s, L]) => [s, L.map(({ scale, reach, dir, w, ...c }) => c)])) };
  }
  const K2 = (run, x0, x1) => run && run[0] + run[1] < x0 + x1 - 1 ? "L" : "R";

  // The floor as it is drawn now, turned into rows to edit.
  function from(f, plate, v, rooms) {
    const X0 = plate.box.x0, X1 = plate.box.x1, lane = v.footprint.corridor, row = S => { const L = [...f.units.filter(u => (u.facade === "S") === S).map(u => { const Z = [u, ...(u.bays || [])]; return { k: u.type, a: Math.min(...Z.map(z => z.x)), b: Math.max(...Z.map(z => z.x + z.w)) }; }), ...rooms.filter(q => q.from <= f.from && q.to >= f.to && q.id !== "trash" && (q.y < lane.y - 0.1) === S && q.w > 1).map(q => ({ k: "room", name: q.name, use: q.use ?? ({ laundry: "amenity", "common-W": "amenity", "common-E": "amenity", bikes: "bikes", meters: "mech" }[q.id] || ""), a: q.x, b: q.x + q.w }))].sort((p, q) => p.a - q.a), out = []; let x = X0;
      for (const c of L) { if (c.b <= x + 1) continue; if (c.a - x > 3) out.push({ k: "room", name: "Storage", use: "", w: c.a - x }); else c.a = x; const a = Math.max(x, c.a), { a: _, b, ...o } = c; out.push({ ...o, w: r3(b - a) }); x = b; }
      if (X1 - x > 3 || !out.length) out.push({ k: "room", name: "Storage", use: "", w: r3(X1 - x) }); else out.at(-1).w = r3(out.at(-1).w + X1 - x); return out; };
    return { from: f.from, to: f.to, N: row(false), S: row(true) };
  }
  // The floors of the plan cut where the floors of the building change, so every floor of the building has at most one row set.
  // Puts one floor range in the plan. What it covered before keeps the rest of its floors.
  function put(p, f) { const floors = (p?.floors || []).flatMap(q => q.to < f.from || q.from > f.to ? [q] : [...(q.from < f.from ? [{ ...q, to: f.from - 1 }] : []), ...(q.to > f.to ? [{ ...q, from: f.to + 1 }] : [])]); return { party: p?.party || PARTY, floors: [...floors, structuredClone(f)].sort((a, b) => a.from - b.from) }; }
  const drop = (p, from, to) => { const q = put(p, { from, to, N: [], S: [] }); q.floors = q.floors.filter(f => f.N.length + f.S.length); return q.floors.length ? q : null; };
  return { read, write, at, place, from, put, drop, blocked, USES, ROOMS, TYPES: T, PARTY };
})();
globalThis.FloorPlan = FloorPlan;
