// Concept: footprint, corridor and cores of one building: a bar on the street, with the wings, dormers and moved cores of lib/shape.js, in the largest rectangle of the lot. Street on the south edge, double-loaded corridor.
const R3 = x => Math.round(x * 1000) / 1000, R2 = x => Math.round(x * 100) / 100;
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(p => p.map(R3));
const EXT = 1, MIN_W = 45, SHALLOW = 16, SCHEMES = Cores.SCHEMES;
// The plan when its walls go past the straight rectangle b. Pieces from Outline, the reach of the corridor, and where the
// rear wall is not in its place, so no core goes there.
function follows(v, s, own, b) {
  const LEAST = 15.5, TAIL = 24, O = Outline, N = own.wings.length ? 0 : own.past.N, S = b.street > 0.01 ? 0 : own.past.S, at = new Set(v.boundary.streets.map(t => t.edge));
  const need = k => { if (at.has(k)) return s.front || 0; const q = ArYe.site.side(v.boundary.ring, k); return q === "N" ? s.rear || 0 : s.side || 0; };
  const lo = b.y0 - S, hi = b.yb + N, tx0 = b.x0 - b.X0 < 0.01 ? b.x0 - own.past.W : b.x0, tx1 = b.X1 - b.x1 < 0.01 ? b.x1 + own.past.E : b.x1, mid = (b.x0 + b.x1) / 2;
  const L = O.map(O.cutAt(O.clip(O.lot(v.boundary, (b.cy + b.ny) / 2, need, [lo, b.y0, b.cy - LEAST, b.cy - 1, b.cy, b.ny, b.ny + 1, b.ny + LEAST, b.yb, hi]), tx0, tx1), [b.x0, b.x1, mid]), p => { const m = (p.x0 + p.x1) / 2, inB = m > b.x0 && m < b.x1; for (const k of ["a0", "a1"]) p[k] = inB ? Math.min(b.y0, Math.max(lo, p[k])) : Math.max(lo, p[k]); for (const k of ["b0", "b1"]) p[k] = inB ? Math.max(b.yb, Math.min(hi, p[k])) : Math.min(hi, p[k]); return p.b0 - p.a0 + p.b1 - p.a1 > 0.01 && p.b0 >= p.a0 - 0.01 && p.b1 >= p.a1 - 0.01 ? p : null; });
  if (!L.some(p => p.x0 < mid && p.x1 > mid - 0.01)) return null;
  const band = p => Math.max(p.a0, p.a1) <= b.cy - 0.99 && Math.min(p.b0, p.b1) >= b.ny + 0.99, room = p => b.cy - (p.a0 + p.a1) / 2 >= LEAST || (p.b0 + p.b1) / 2 - b.ny >= LEAST, base = L.filter(p => p.x0 >= b.x0 - 0.01 && p.x1 <= b.x1 + 0.01), out = [...base], own2 = {};
  let c0 = b.x0, c1 = b.x1;
  for (const dir of [-1, 1]) { const E = dir > 0 ? L.filter(p => p.x0 >= b.x1 - 0.01) : L.filter(p => p.x1 <= b.x0 + 0.01).reverse(); let edge = dir > 0 ? b.x1 : b.x0, prev = dir > 0 ? base.at(-1) : base[0], inC = true;
    const near = p => dir > 0 ? [p.x0, p.a0, p.b0] : [p.x1, p.a1, p.b1], far = p => dir > 0 ? [p.x1, p.a1, p.b1] : [p.x0, p.a0, p.b0], decide = () => { const [, a, c] = far(prev); own2[dir] = b.cy - a >= c - b.ny ? "S" : "N"; };
    for (const p of E) { const [x, a, c] = near(p), [px, pa, pc] = far(prev); if (Math.abs(x - px) > 0.02 || Math.min(c, pc) - Math.max(a, pa) < 1) break;
      if (inC && band(p) && room(p)) { edge = far(p)[0]; out[dir > 0 ? "push" : "unshift"](p); prev = p; continue; }
      if (inC) { inC = false; decide(); }
      // Past the end of the corridor only the end unit can use the space, so it is kept short and on its own side.
      const end = edge + dir * TAIL, q = O.clip([p], Math.min(edge, end), Math.max(edge, end))[0], Sx = own2[dir] === "S"; if (!q) break; const deep = Sx ? Math.min(b.ny, (q.b0 + q.b1) / 2) - (q.a0 + q.a1) / 2 : (q.b0 + q.b1) / 2 - Math.max(b.cy, (q.a0 + q.a1) / 2); if (deep < 3) break;
      if (Sx) { q.b0 = Math.min(q.b0, b.ny); q.b1 = Math.min(q.b1, b.ny); } else { q.a0 = Math.max(q.a0, b.ny); q.a1 = Math.max(q.a1, b.ny); } if (q.b0 - q.a0 < -0.01 || q.b1 - q.a1 < -0.01) break; out[dir > 0 ? "push" : "unshift"](q); prev = q; if (Math.abs(far(q)[0] - far(p)[0]) > 0.01) break; }
    if (inC) decide(); if (dir > 0) c1 = edge; else c0 = edge; }
  const inC = p => p.x0 >= c0 - 0.01 && p.x1 <= c1 + 0.01, P = O.map(out, p => { if (inC(p) && (p.b0 + p.b1) / 2 - b.ny < LEAST) p.b0 = p.b1 = b.ny + 1; return p; });
  const soft = P.filter(p => !inC(p) || Math.min(p.b0, p.b1) < b.yb - 0.02).map(p => [p.x0, p.x1]);
  return { P, c0, c1, soft, LEAST, owner: x => own2[x > mid ? 1 : -1] };
}
// Seismic gap at the lot lines without a street, 1 in for every 50 ft of height. The height comes from a first pass. On a zoning lot
// with several buildings the ground of each one already leaves it (lib/zoninglot.js).
function scheme(name, v, i) {
  const o = scheme0(name, v, i, 0); return i.seismic !== "yes" || v.zoning_lot?.seismic ? o : scheme0(name, v, i, ZoningLot.seismic(o.facts.height));
}
function scheme0(name, v, i, seis) {
  let key = name === "corner" ? "central" : name; // the corner core needs an inside corner; without one it is drawn as a central core
  const s = v.setbacks, B0 = ArYe.site.core(v.boundary), closed = e => !ArYe.site.fronts(v.boundary).some(q => q.side === e), Y0 = B0.y0, Y1 = B0.y1, X0 = B0.x0 + (closed("W") ? seis : 0), X1 = B0.x1 - (closed("E") ? seis : 0), LW = X1 - X0; // the rectangle this building can use
  // Width
  const zs = s.side || 0, two = i.side_at === "both", side = Math.max(zs, Math.min(i.side, two ? (LW - MIN_W) / 2 : LW - MIN_W - zs)), other = two ? side : zs;
  let W = Math.max(LW - side - other, Math.min(LW, 20)), x0 = Math.min(X0 + (i.side_at === "east" ? other : side), X1 - W);
  // Depth: never leaves the yards; a shortfall is reported in the checks.
  const front = (s.front || 0) + i.street, y0 = Y0 + front, shaped = Shape.read(i.shape), sizes = room => { const depth = Math.max(Math.min(i.depth, room), i.corridor + 8), two2 = depth - i.corridor, more = Math.max(-(two2 / 2 - 8), Math.min(i.front_more, two2 / 2 - 8)); return { room, depth, more, fd: (two2 + more) / 2, sd: (two2 - more) / 2 }; };
  // Rear wall that steps back: the low floors go to the smaller yard, the floors above that height to the full one. Only a straight
  // bar can do it, and the upper rear units keep a useful depth. cut = the difference between the two yards.
  const plainBar = !shaped.wings.length && !Object.values(shaped.past).some(q => q > 0) ; let dims = sizes(Y1 - (s.rear || 0) - y0), cut = 0;
  if (i.rear_step === "yes" && s.rear_low < s.rear && plainBar) { const d = sizes(Y1 - s.rear_low - y0), c = R3(Math.max(0, y0 + d.depth - (Y1 - s.rear))); if (c > 0.01 && d.sd - s.rear + s.rear_low >= SHALLOW) { dims = d; cut = R3(s.rear - s.rear_low); } }
  const { room, depth, more, fd, sd } = dims, kr = cut ? Math.max(0, 1 + Math.floor((s.rear_to - v.floor_heights.ground) / v.floor_heights.typical + 1e-6)) : 0, cy = y0 + fd, ny = cy + i.corridor, own = shaped; // fd front units, sd rear units
  // On an irregular lot the walls can go past the straight rectangle; the lot and its yards cut them (lib/outline.js).
  const F = Object.values(own.past).some(q => q > 0) ? follows(v, s, own, { x0, x1: x0 + W, y0, yb: y0 + depth, cy, ny, X0, X1, street: front - (s.front || 0) }) : null; let cx0 = x0, cW = W;
  if (F) { x0 = F.P[0].x0; W = F.P.at(-1).x1 - x0; cx0 = F.c0; cW = F.c1 - F.c0; }
  // Cores, all on the rear side so the street front stays free
  // Real sizes (lib/cores.js). Each piece moves by itself. Only a building too narrow for them gets smaller ones, and a check says so.
  const own2 = (a, b) => a > 0 ? a : b, Z0 = Cores.SIZE, Z = { ...Z0, scissor: { w: own2(i.stair_w, Z0.scissor.w), d: own2(i.stair_d, Z0.scissor.d) }, bank: n => { const b = Z0.bank(n); return { w: own2(i.lift_w, b.w), d: own2(i.lift_d, b.d) }; } }, n1 = Math.max(1, Math.ceil(i.lifts / 2)); let fullW = { central: 2 * Z.stair.w + Z.bank(i.lifts).w, ends: 2 * (Z.stair.w + Z.bank(n1).w), offset: 2 * Z.stair.w + Z.bank(i.lifts).w, scissor: Z.scissor.w + Z.bank(i.lifts).w, split: Math.max(Z.scissor.w, Z.bank(i.lifts).w) }[key];
  // On a corner the floors above the base also step back from the second street. Cores stay inside those floors, so they go straight up.
  // A wing on that side, a plan that follows the lot or a building too narrow for it keeps its wall, and a check says so.
  const cutAt = e => { const q = (s.sides || []).find(q => q.side === e && q.street && q.upper > 0); return !q || F || !((s.base_height || Infinity) < v.max_height) ? 0 : R3(Math.max(0, q.upper - (i.setback_from === "line" ? (e === "E" ? q.at - x0 - W : x0 - q.at) : 0))); };
  let cutW = cutAt("W"), cutE = cutAt("E"); if (own.wings.some(q => q.x < cutW)) cutW = 0; if (own.wings.some(q => q.x + q.w > W - cutE)) cutE = 0; if (W - cutW - cutE < Math.max(30, fullW)) cutW = cutE = 0; const Wi = W - cutW - cutE;
  // Split core: one half sits on the street side, so every floor needs room for it behind the setback, and a straight bar.
  // flip = the elevators are the half on the street and the stair the one at the rear.
  const flip = i.lifts_at === "street", half = flip ? Z.bank(1).d : Z.scissor.d;
  const upS = Math.max(0, (s.upper || 0) - (i.setback_from === "line" ? i.street : 0)); let halves = key === "split";
  if (halves && (F || own.wings.length || fd - upS < Math.max(SHALLOW, half + 1) || Wi < Z.scissor.w + 24)) { halves = false; key = "scissor"; fullW = Z.scissor.w + Z.bank(i.lifts).w; }
  const k = Math.min(1, Wi / fullW), st = Z.stair.w * k, li = (key === "ends" ? Z.bank(n1).w : Z.bank(i.lifts).w) * k, sc = Z.scissor.w * k, core = fullW * k;
  const nRooms = key === "offset" || key === "scissor" ? 1 : 2, sv = halves ? 0 : Math.max(0, Math.min(i.service * k, (Wi - core) / nRooms));
  const e = Math.max(0, Math.min(i.end_bay, key === "central" ? (Wi - core - 2 * sv) / 2 : (Wi - core - sv) / 2)), a0 = cutW, a1 = W - cutE, mid0 = a0 + (Wi - sc - li - sv) / 2;
  const block = { central: { W: [0, st, 0], C: [sv, li, sv], E: [0, st, 0] }, ends: { W: [0, st, 0], LW: [0, li, sv], LE: [sv, li, 0], E: [0, st, 0] }, offset: { W: [0, st, 0], C: [0, li, sv], E: [0, st, 0] }, scissor: { S: [0, sc, 0], C: [0, li, sv] }, split: flip ? { S: [0, sc, 0] } : { C: [0, li, 0] } }[key];
  // A lot that is not a rectangle can go on behind the bar: each wing reaches as far as the lot does at its place.
  const odd = ArYe.site.area(v.boundary.ring) < (Math.max(...v.boundary.ring.map(p => p[0])) - Math.min(...v.boundary.ring.map(p => p[0]))) * (Math.max(...v.boundary.ring.map(p => p[1])) - Math.min(...v.boundary.ring.map(p => p[1]))) * 0.9995, yb0 = y0 + depth, land = odd ? Outline.land(v.boundary, yb0, s, v.max_height > 75) : [{ x0: X0, x1: X1, l0: Y1, l1: Y1, yard: Y1 - yb0 - room + depth, stop: null, open: 0, mid: 0, street: "" }];
  const go = (q, k) => Outline.least(land, x0 + q.x, q.w, k) - yb0,  reach = Math.max(room - depth, ...land.filter(p => p.x1 - p.x0 >= 24).map(p => Math.max(p.l0, p.l1) - p.yard - yb0)); let wings = reach < 12 ? [] : Shape.row(own.wings, W, 12, 24).filter(q => go(q, "hi") >= 12).filter(q => !F || (x0 + q.x > X0 - 0.01 && x0 + q.x + q.w < X1 + 0.01)), crowded = false; const walls = F ? F.soft.map(([a, b]) => ({ x: a - x0, w: b - a })) : [];
  // tail = the space beside the end stair. It has a window, so the last unit of the wing takes it.
  // Wings: which sides see enough open space, the corridor, the strips for units, and the inside corners, which have no windows.
  const layWings = () => {
    wings = wings.map((q, n) => ({ x: q.x, w: q.w, d: Math.min(q.d, go(q, "hi") - (odd ? 0.05 : 0)), n }));
    const sideStreet = e => ArYe.site.fronts(v.boundary).some(q => q.side === e);
  wings.forEach((q, n) => {
    q.corner = q.core = q.tail = undefined; q.id = "AB CDEFGH".replace(" ", "")[n]; const by = (x, dir) => odd ? Outline.beside(v.boundary.ring, x, dir, yb0, yb0 + q.d) : 1e9, west = Math.min(n ? q.x - wings[n - 1].x - wings[n - 1].w : odd ? 1e9 : q.x + x0 - X0, by(x0 + q.x, -1)), east = Math.min(n < wings.length - 1 ? wings[n + 1].x - q.x - q.w : odd ? 1e9 : X1 - x0 - q.x - q.w, by(x0 + q.x + q.w, 1)), seeW = west >= Shape.SEE - 0.01 || (!n && sideStreet("W")), seeE = east >= Shape.SEE - 0.01 || (n === wings.length - 1 && sideStreet("E"));
    q.west = west; q.east = east; q.blind = !seeW && !seeE; q.sides = q.w >= Shape.BOTH && (seeW === seeE || q.w > 52) ? "WE" : seeE || !seeW ? "E" : "W"; if (q.sides === "WE" && seeW !== seeE) q.half = seeW ? "east" : "west";
    q.ya = ny; q.yb = y0 + depth; q.yc = q.yb + q.d; const cw = i.corridor, sw = q.sides === "WE" ? (q.w - cw) / 2 : q.w - cw, cx = x0 + q.x + (q.sides.includes("W") ? sw : 0); q.cx = cx; q.sw = sw; q.stair = q.d > 40 ? Z.stair.w : 0;
    q.corridor = { x: R3(cx), y: R3(ny), w: R3(cw), d: R3(q.yc - ny) };
    q.strips = []; for (const e of q.sides) { const free = e === "W" ? q.x < 0.01 && seeW : q.x + q.w > W - 0.01 && seeE, start = free ? ny : q.yb, cut = q.stair && e === (q.half ? (q.half === "west" ? "W" : "E") : q.sides[0]) ? q.stair : 0, len = q.yc - cut - start, wide = e === "W" ? x0 + q.x : cx + cw; if (len > 0.1) q.strips.push({ id: q.id + e, x: R3(wide), y: R3(start), w: R3(sw), d: R3(len), facade: e, turn: true, end: !cut }); if (!free) q.corner = [...(q.corner || []), { id: "corner-" + q.id + e, name: "Inside corner", x: R3(wide), y: R3(ny), w: R3(sw), d: R3(sd) }]; if (cut) { const w = Math.min(sw, Z.stair.d), x = e === "W" ? cx - w : wide, b = { x: R3(x), y: R3(q.yc - cut), w: R3(w), d: R3(cut) }; q.core = { id: "core-wing-" + q.id, ...b, stairs: 1, lifts: 0, wing: q.id, stair: b }; q.tail = sw - w > 0.05 ? { id: "tail-" + q.id, turn: true, strip: q.id + e, x: b.y, w: b.d, zones: [{ x: b.y, w: b.d, y: R3(e === "W" ? wide : wide + w), d: R3(sw - w) }] } : null; } }
  });
  };
  // Where a wing meets the bar there is no light, so elevators, their rooms and the stair of that end go there first.
  // Cores moved by hand, or in the way of a wing, go to the nearest free piece of the rear wall with their service rooms.
  const settle = L => { if (!wings.length && !walls.length && !L.some(([c]) => own.cores[c] !== undefined)) return L;
    for (;;) { layWings(); const dark = wings.flatMap(q => (q.corner || []).filter(z => z.id.startsWith("corner")).map(z => ({ m: z.x - x0, n: z.x + z.w - x0, wing: q }))); let free = [], at = a0; for (const q of [...wings, ...walls, { x: a1, w: 0 }].sort((p, q) => p.x - q.x)) { if (q.x > at) free.push([at, q.x]); at = Math.max(at, q.x + q.w); }
      free = [...free, ...dark.map(q => [q.m, q.n])].filter(q => q[1] - q[0] > 0.01).sort((p, q) => p[0] - q[0]).reduce((L, q) => { const l = L.at(-1); if (l && Math.abs(l[1] - q[0]) < 0.01) l[1] = q[1]; else L.push([...q]); return L; }, []); const P = {}; let ok = true;
      for (const [c, a, w] of [...L].sort((p, q) => (own.cores[q[0]] !== undefined) - (own.cores[p[0]] !== undefined) || q[4] - p[4])) { const [l, , r0] = block[c], full = l + w + r0, want = (own.cores[c] ?? a) - l; let hit = null; const lift = L.find(q => q[0] === c)[4] > 0;
        if (own.cores[c] === undefined) for (const z of dark) { if (!lift && (a > z.wing.x + z.wing.w - 0.01 || a + w < z.wing.x + 0.01)) continue; const g = free.find(q => q[0] <= z.m + 0.01 && q[1] >= z.n - 0.01 || q[0] >= z.m - 0.01 && q[1] <= z.n + 0.01 || q[0] < z.n - w && q[1] > z.m + w); if (!g) continue; const lo = Math.max(g[0], z.m - l - (lift ? 3 : 0)), hi = Math.min(g[1] - full, z.n - w - l + (lift ? 3 : 0)); if (hi < lo - 0.001) continue; const x = Math.max(lo, Math.min(want, hi)); if (!hit || Math.abs(x - want) < Math.abs(hit.x - want)) hit = { x, m: g[0], n: g[1] }; }
        if (!hit) for (const [m, n] of free) if (n - m >= full - 0.001) { const x = Math.max(m, Math.min(want, n - full)); if (!hit || Math.abs(x - want) < Math.abs(hit.x - want)) hit = { x, m, n }; } if (!hit) { ok = false; break; } P[c] = hit.x + l; free = free.flatMap(q => q[0] === hit.m ? [[hit.m, hit.x], [hit.x + full, hit.n]].filter(z => z[1] - z[0] > 0.01) : [q]); }
      if (ok) return L.map(q => [q[0], P[q[0]], ...q.slice(2)]); if (!wings.length) return L; wings = wings.slice(0, -1); crowded = true; } };
  // Corner core: the pieces fill the dark corner between the bar and a wing, which has two corridors to open to. Elevators face the
  // corridor of the bar, the stair and one room face the corridor of the wing, and the unit of the rear strip takes the rest.
  const packed = name === "corner" ? pack() : null;
  function pack() {
    if (!wings.length) return null; layWings();
    const B = Z.bank(1).d, deepS = Z.stair.d, wideS = Z.stair.w, spots = wings.flatMap(q => (q.corner || []).filter(z => z.id.startsWith("corner")).map(z => ({ ...z, q, e: z.id.at(-1) }))).filter(z => z.w >= deepS && z.d >= B + wideS).sort((a, b) => a.x - b.x); if (!spots.length) return null;
    const split = spots.length > 1 && i.lifts > 1, has = z => split ? z === spots[0] || z === spots.at(-1) : z === spots[0], num = split ? n1 : i.lifts, bw = Z.bank(num).w; if (bw > spots[0].w) return null;
    const cores = [], rooms = [], bays = [];
    spots.forEach((z, n) => { const W = z.e === "W", at = (u, w) => W ? z.x + z.w - u - w : z.x + u, box = (u, y, w, d) => ({ x: R3(at(u, w)), y: R3(z.y + y), w: R3(w), d: R3(d) }), tag = spots.length > 1 ? "-" + (n + 1) : "", room = (id, name, u, y, w, d) => rooms.push({ id: id + tag, name, ...box(u, y, w, d) }), piece = (id, o, b) => cores.push({ id: "core-" + id, ...b, ...o, corner: z.q.id, [o.lifts ? "lift" : "stair"]: b });
      const lift = has(z), first = lift ? bw : 0, row = Math.max(deepS, first), left = z.w - row; // u runs from the corridor of the wing, y from the corridor of the bar
      if (lift) piece("C" + (split ? n ? "E" : "W" : ""), { stairs: 0, lifts: num }, box(0, 0, first, B));
      const y1 = lift ? B : 0, rest = z.d - y1 - wideS; piece("S" + (n + 1), { stairs: 1, lifts: 0 }, box(0, y1, deepS, wideS));
      if (rest > 0.05) rooms.push({ id: (rest < 4 ? "shaft" : "service") + tag, name: rest < 4 ? "Pipe shaft" : "Trash and electrical", ...box(0, y1 + wideS, deepS, rest) });
      const base = lift ? z.w - first : 0; if (base > 0.05) { if (base > 11) { room("electrical", "Electrical room", first, 0, base - 8, B); room("trash", "Trash room", z.w - 8, 0, 8, B); } else room("electrical", base < 4 ? "Pipe shaft" : "Electrical room", first, 0, base, B); }
      if (z.w - deepS > 0.05) bays.push({ ...box(deepS, y1, z.w - deepS, z.d - y1), dark: true });
      z.q.corner = z.q.corner.filter(q => q.id !== z.id); });
    // A stair at each end of the bar that is more than the longest dead end away from the corner stairs.
    const S = () => cores.filter(c => c.stairs), ends = [["W", x0 + a0, 1, () => S().map(c => c.x)], ["E", x0 + a1, -1, () => S().map(c => c.x + c.w)]];
    for (const [e, end, dir, near] of ends) { const wing = wings.find(q => dir > 0 ? x0 + q.x < end + 0.1 : x0 + q.x + q.w > end - 0.1); if (wing || Math.min(...near().map(x => Math.abs(x - end))) <= Cores.DEAD && S().length > 1) continue; const lim2 = dir > 0 ? Math.min(...wings.map(q => x0 + q.x)) : Math.max(...wings.map(q => x0 + q.x + q.w)), want = own.cores[e] !== undefined ? x0 + own.cores[e] : dir > 0 ? end : end - wideS, x = dir > 0 ? Math.max(end, Math.min(want, lim2 - wideS)) : Math.min(end - wideS, Math.max(want, lim2)); if (dir > 0 ? lim2 - end < wideS : end - lim2 < wideS) continue; const b = { x: R3(x), y: R3(ny), w: wideS, d: R3(Math.min(sd, Z.stair.d)) }; cores.push({ id: "core-" + e, ...b, stairs: 1, lifts: 0, stair: b }); }
    return S().length + wings.filter(q => q.core).length > 1 ? { cores: cores.sort((a, b) => a.x - b.x), rooms, bays } : null;
  }
  const C = packed ? packed.cores : settle({
    central: [["W", a0 + e, st, 1, 0], ["C", a0 + (Wi - li) / 2, li, 0, i.lifts], ["E", a1 - e - st, st, 1, 0]],
    ends: [["W", a0, st, 1, 0], ["LW", a0 + st, li, 0, n1], ["LE", a1 - st - li, li, 0, n1], ["E", a1 - st, st, 1, 0]],
    offset: [["W", a0 + e, st, 1, 0], ["C", a0 + e + st, li, 0, i.lifts], ["E", a1 - e - st, st, 1, 0]],
    scissor: [["S", mid0, sc, 2, 0], ["C", mid0 + sc, li, 0, i.lifts]],
    split: [flip ? ["S", a0 + (Wi - sc) / 2, sc, 2, 0] : ["C", a0 + (Wi - li) / 2, li, 0, i.lifts]]
  }[key]).map(([id, a, w, stairs, lifts]) => {
    const c = { id: "core-" + id, x: R3(x0 + a), y: R3(ny), w: R3(w), d: R3(Math.min(sd, (stairs === 2 ? Z.scissor : stairs ? Z.stair : Z.bank(1)).d)), stairs, lifts }, bay = { x: c.x, y: c.y, w: c.w, d: c.d };
    if (stairs) c.stair = bay; if (lifts) c.lift = bay; return c;
  });
  // The other half of a split core: a scissor stair across the corridor, and the trash room at the end of the corridor.
  const CS = []; let trash = null;
  if (halves) { const wide = flip ? li : sc, x = R3(x0 + Math.max(a0, Math.min(a1 - wide, own.cores[flip ? "C" : "S"] ?? a0 + (Wi - wide) / 2))), b = { x, y: R3(cy - half), w: R3(wide), d: R3(half) }; CS.push(flip ? { id: "core-C", ...b, stairs: 0, lifts: i.lifts, lift: b } : { id: "core-S", ...b, stairs: 2, lifts: 0, stair: b });
    if (i.service > 0.5 && i.refuse > 0) { const w = i.refuse, west = i.refuse_at === "west"; trash = { id: "trash", name: "Trash room", x: R3(west ? x0 + a0 : x0 + a1 - w), y: R3(cy), w: R3(w), d: R3(i.corridor) }; if (west) cx0 = x0 + a0 + w; cW = x0 + a1 - (west ? 0 : w) - cx0; } }
  const CC = [...C, ...CS];
  // Trash and electrical rooms next to the elevators, on every floor.
  const mk = (id, name, x, w) => ({ id, name, x: R3(x), y: R3(ny), w: R3(w), d: R3(Math.min(sd, Z.bank(1).d)) }), LL = C.filter(c => c.lifts), L0 = LL[0], rooms = packed ? packed.rooms : sv < 0.5 ? [] : {
    central: () => [mk("trash", "Trash room", L0.x - sv, sv), mk("electrical", "Electrical room", L0.x + L0.w, sv)],
    ends: () => [mk("service-W", "Trash and electrical", L0.x + L0.w, sv), mk("service-E", "Trash and electrical", LL[1].x - sv, sv)],
    offset: () => [mk("service-W", "Trash and electrical", L0.x + L0.w, sv)], scissor: () => [mk("service-W", "Trash and electrical", L0.x + L0.w, sv)]
  }[key]();
  // Floor space between a core piece and the rear wall. It has windows, so in Blocking the unit beside the core takes it as a room.
  const shade = wings.map(q => [x0 + q.x, x0 + q.x + q.w]), parts = c => { const X = [c.x, ...shade.flat().filter(x => x > c.x + 0.05 && x < c.x + c.w - 0.05), c.x + c.w].sort((a, b) => a - b); return X.slice(1).map((x, n) => ({ ...c, x: R3(X[n]), w: R3(x - X[n]), dark: shade.some(([a, b]) => (X[n] + x) / 2 > a && (X[n] + x) / 2 < b) })); };
  if (!packed) for (const q of wings) { const K = [...C, ...rooms].flatMap(parts).filter(c => c.dark && c.x > x0 + q.x - 0.01 && c.x + c.w < x0 + q.x + q.w + 0.01).sort((a, b) => a.x - b.x), out = []; if (!K.length) continue;
    for (const z of q.corner || []) { const on = z.id.startsWith("corner") ? K.filter(c => c.x > z.x - 0.01 && c.x < z.x + z.w - 0.01) : []; if (!on.length) { out.push(z); continue; } let at = z.x, n = 0; for (const c of [...on, { x: z.x + z.w, w: 0 }]) { if (c.x - at > 0.1) out.push({ ...z, id: z.id + (n++ || ""), x: R3(at), w: R3(c.x - at) }); at = c.x + c.w; } let l = null; for (const c of on) { const d = R3(sd - c.d); if (d < 0.05) continue; if (l && Math.abs(l.x + l.w - c.x) < 0.02 && l.d === d) l.w = R3(c.x + c.w - l.x); else out.push(l = { id: "inside-" + z.id.slice(7) + (n++ || ""), name: "Storage", x: c.x, y: R3(ny + c.d), w: c.w, d }); } }
    q.corner = out; }
  const backs = []; for (const c of [...C, ...rooms].flatMap(parts).filter(c => !c.dark).sort((p, q) => p.x - q.x)) { const d = R3(sd - c.d); if (d < 0.05) continue; const z = { x: c.x, y: R3(ny + c.d), w: c.w, d }, l = backs.at(-1); if (l && Math.abs(l.x + l.w - z.x) < 0.02) { l.w = R3(z.x + z.w - l.x); l.zones.push(z); } else backs.push({ id: "back-" + (backs.length + 1), x: z.x, w: z.w, zones: [z] }); }
  if (packed) for (const z of packed.bays) backs.push({ id: "back-" + (backs.length + 1), x: z.x, w: z.w, zones: [z] });
  for (const q of wings) if (q.tail) backs.push(q.tail);
  // Space left for units
  // Wings go back from the bar. A wing takes the rear strip in front of it, and needs 20 ft of open space to give units light (ZR 23-372).
  const north = []; let a = x0; const names = Array.from({ length: 16 }, (_, n) => "N" + (n + 1));
  // Narrow spaces are kept too: no unit fits there, and Blocking reports them as left over.
  for (const c of [...C, ...rooms, ...wings.map(q => ({ x: x0 + q.x, w: q.w })), { x: x0 + W, w: 0 }].sort((p, q) => p.x - q.x)) { if (c.x - a > 0.1) north.push([a, c.x - a]); a = Math.max(a, c.x + c.w); }
  const strips = (up, dorm = [], hi = false) => {
    if (F) return [...floorOf(up, dorm).S, ...wings.flatMap(q => q.strips), ...rearStrips];
    const S = [], from = hi ? a0 : 0, to = hi ? a1 : W, cut = [...dorm, { x: to, w: 0 }]; let at = from, k = 0;
    for (const q of cut) { if (q.x - at > 0.1) S.push({ id: "S" + ++k, x: R3(x0 + at), y: R3(y0 + up), w: R3(q.x - at), d: R3(fd - up), facade: "S" }); if (q.w) S.push({ id: q.id, x: R3(x0 + q.x), y: R3(y0 + q.d), w: R3(q.w), d: R3(fd - q.d), facade: "S" }); at = q.x + q.w; }
    if (halves) { const c = CS[0], cutS = []; for (const q of S) { const m = Math.max(q.x, c.x), e = Math.min(q.x + q.w, c.x + c.w); if (e - m < 0.05) { cutS.push(q); continue; } if (m - q.x > 0.1) cutS.push({ ...q, w: R3(m - q.x) }); if (q.x + q.w - e > 0.1) cutS.push({ ...q, id: q.id + (m - q.x > 0.1 ? "b" : ""), x: R3(e), w: R3(q.x + q.w - e) }); } S.splice(0, S.length, ...cutS); }
    return [...S.filter(q => q.id[0] === "D" || (q.d > 4 && !(up && single))), ...wings.flatMap(q => q.strips), ...north.map(([x, w], n) => { const m = Math.max(x, x0 + from), e = Math.min(x + w, x0 + to); return { id: names[n], x: R3(m), y: R3(ny), w: R3(e - m), d: R3(sd), facade: "N" }; }).filter(q => q.w > 0.1)];
  };
  if (F) { const over = [...C, ...rooms].map(c => [c.x, c.x + c.w]); F.P = Outline.map(Outline.cutAt(F.P, over.flat()), p => { const m = (p.x0 + p.x1) / 2; if (over.some(([a, b]) => m > a && m < b)) { p.b0 = Math.min(p.b0, y0 + depth); p.b1 = Math.min(p.b1, y0 + depth); } return p; }); }
  const strip = (id, Q, facade) => { const x = R3(Q[0].x0), w = R3(Q.at(-1).x1 - Q[0].x0), J = Outline.join(Q), d = R3(Outline.area(J) / w); return { id, x, y: R3(facade === "S" ? cy - d : ny), w, d, facade, ...(Outline.plain(J) ? {} : { pieces: J.map(q => Object.fromEntries(Object.entries(q).map(([k, z]) => [k, R3(z)]))) }) }; };
  // One floor of a plan that follows the lot: where the street strip is too shallow for units the wall goes back to the corridor.
  const plans = new Map(), floorOf = (up, D = []) => { const key = up + "|" + D.map(q => [q.id, q.x, q.w, q.d]).join(); if (plans.has(key)) return plans.get(key);
    const P = [], runs = []; let last = null;
    for (const p of Outline.cutAt(F.P, D.flatMap(q => [x0 + q.x, x0 + q.x + q.w]))) { const m = (p.x0 + p.x1) / 2, dn = D.find(q => m > x0 + q.x && m < x0 + q.x + q.w), off = dn ? dn.d : up, inC = m > cx0 && m < cx0 + cW, S = inC || F.owner(m) === "S";
      if (!S) { P.push(p); last = null; continue; }
      const T = { ...p, a0: p.a0 + off, a1: p.a1 + off, b0: inC ? cy : Math.min(ny, p.b0), b1: inC ? cy : Math.min(ny, p.b1) };
      for (const t of Outline.cross([T], F.LEAST)) { const deep = (t.b0 - t.a0 + t.b1 - t.a1) / 2 >= F.LEAST && !(single && up && !dn), b0 = Outline.at(p, t.x0, "b"), b1 = Outline.at(p, t.x1, "b"), l = deep ? [t.a0, t.a1] : inC ? [cy - 1, cy - 1] : [t.b0, t.b1]; if (b0 - l[0] + b1 - l[1] < 0.01) { last = null; continue; } P.push({ x0: t.x0, x1: t.x1, a0: l[0], a1: l[1], b0, b1 });
        if (!deep) { last = null; continue; } if (last && last.dn === dn && Math.abs(last.Q.at(-1).x1 - t.x0) < 0.01) last.Q.push(t); else runs.push(last = { dn, Q: [t] }); } }
    const out = { P, S: runs.filter(q => q.Q.at(-1).x1 - q.Q[0].x0 > 0.1).map((q, n) => strip(q.dn ? q.dn.id : "S" + (runs.slice(0, runs.indexOf(q)).filter(z => !z.dn).length + 1), q.Q, "S")) }; plans.set(key, out); return out; };
  // Rear strips between the cores.
  const rearOf = () => { const L = []; for (const [x, w] of north) { let last = null; for (const p of Outline.clip(F.P, x, x + w)) { const m = (p.x0 + p.x1) / 2, inC = m > cx0 && m < cx0 + cW; if (!inC && F.owner(m) === "S") { last = null; continue; } const q = { ...p, a0: Math.max(ny, p.a0), a1: Math.max(ny, p.a1) }; if (q.b0 - q.a0 + q.b1 - q.a1 < 3) { last = null; continue; } if (last) last.push(q); else L.push(last = [q]); } } return L.filter(Q => Q.at(-1).x1 - Q[0].x0 > 0.1).map((Q, n) => strip(names[n], Q, "N")); };
  const rearStrips = F ? rearOf() : null;
  // What stays between the stair of a split core and the street, one piece for each line of the street wall.
  const southOf = (up, dorm, hi) => { if (!halves) return []; const c = CS[0], from = hi ? a0 : 0, to = hi ? a1 : W, X = [c.x, ...dorm.flatMap(q => [x0 + q.x, x0 + q.x + q.w]).filter(x => x > c.x + 0.05 && x < c.x + c.w - 0.05), c.x + c.w].sort((a, b) => a - b), out = []; for (let n = 1; n < X.length; n++) { const m = (X[n - 1] + X[n]) / 2, q = dorm.find(q => m > x0 + q.x && m < x0 + q.x + q.w), off = q ? q.d : up, x = R3(X[n - 1]), w = R3(X[n] - X[n - 1]), d = R3(c.y - y0 - off); if (d < 0.05 || m < x0 + from || m > x0 + to) continue; out.push({ id: "front-" + n, side: "S", x, w, zones: [{ x, y: R3(y0 + off), w, d }] }); } return out; };
  // Upper floors
  // If what is left on the street side is too shallow for units, upper floors keep only the rear units and the roof becomes a terrace.
  const up = Math.max(0, (s.upper || 0) - (i.setback_from === "line" ? i.street : 0)), single = up > 0 && fd - up < SHALLOW, upCut = single ? Math.max(up, fd - 1) : up;
  const extra = wings.reduce((t, q) => t + q.w * q.d, 0), fitD = L => upCut > 0 ? Shape.cap(Shape.row(L, W, 0, 8), W, 8).map((q, n) => ({ ...q, d: Math.min(Math.max(0, q.d), upCut), id: "D" + (n + 1) })).filter(q => q.d < upCut - 0.01).map(q => { const m = Math.max(q.x, a0), e = Math.min(q.x + q.w, a1); return m === q.x && e === q.x + q.w ? q : { ...q, x: m, w: e - m }; }).filter(q => q.w > 7.99) : [], tower = s.tower?.on ? s.tower : null;
  let dorms = fitD(own.dormers);
  // In a tower (ZR 23-435) dormers stop at 75% of the height of the tower portion (ZR 23-413). lid = floors above the base that may have one.
  let lid = Infinity; const lastOf = q => Math.min(q.n || Infinity, lid), active = k => dorms.filter(q => k <= lastOf(q));
  const base = F ? Outline.area(floorOf(0).P) + extra : W * depth + extra, upper = k => F ? Outline.area(floorOf(upCut, active(k)).P) + extra : Wi * (depth - upCut) + extra + active(k).reduce((t, q) => t + q.w * (upCut - q.d), 0), counted = R2(v.area_share.counted), limit = v.target_area / (counted / 100);
  let n = 0, z = 0, gross = 0, split = 0;
  const stack = () => { n = z = gross = split = 0; while (n < 90) {
    const h = n ? v.floor_heights.typical : v.floor_heights.ground, isUp = z + h > (s.base_height || Infinity) + 1e-6, g = (isUp ? upper(n - split + 1) : base) - (cut && z + h > s.rear_to + 1e-6 ? cut * (isUp ? Wi : W) : 0);
    if (n && (z + h > v.max_height + 1e-6 || gross + g > limit + 1)) break;
    n++; z += h; gross += g; if (!isUp) split = n;
    if (z > v.max_height) break;
  } };
  stack();
  // The building is a tower only when it is taller than the ordinary height limit.
  const isTower = () => !!tower && split > 0 && z > tower.was + 1e-6;
  // Floor area still missing: a dormer over 40% of the street wall, which ZR 23-413 allows at any height. It can be changed or removed.
  let auto = false; const tall0 = [n, z, gross, split];
  if (i.dormers !== "none" && !own.dormers.length && upCut > 0 && split && n > split && gross < limit * 0.995) { dorms = fitD([{ ...Shape.start({ W, cutW, cutE }), auto: true }]); stack(); auto = dorms.length > 0 && gross > tall0[2] + 1; if (!auto) { dorms = []; [n, z, gross, split] = tall0; } }
  for (let t = 0; t < 6 && isTower() && dorms.length; t++) { const most = Math.max(0, Math.floor((n - split) * 0.75 + 1e-6)); if (lid <= most) break; lid = most; stack(); }
  const wide = wings.map(q => ({ x: q.x, w: q.w, y: q.yc })), high = y0 + depth, tops = P => wings.length ? Outline.map(Outline.cutAt(P, wings.flatMap(q => [x0 + q.x, x0 + q.x + q.w])), p => { const q = wings.find(q => (p.x0 + p.x1) / 2 > x0 + q.x && (p.x0 + p.x1) / 2 < x0 + q.x + q.w); if (q) p.b0 = p.b1 = q.yc; return p; }) : P, ringOf = (low, D = [], hi = false) => F ? Outline.ring(tops(floorOf(R3(low - y0), D).P)) : hi ? Shape.outline(x0 + a0, Wi, low, high, D.map(q => ({ x: q.x - a0, w: q.w, y: y0 + q.d })), wide.map(q => ({ ...q, x: q.x - a0 }))) : Shape.outline(x0, W, low, high, D.map(q => ({ x: q.x, w: q.w, y: y0 + q.d })), wide), lane = cutW || cutE ? { x: R3(x0 + a0), y: R3(cy), w: R3(Wi), d: R3(i.corridor) } : undefined, box = (low, hi) => { const P = F && floorOf(R3(low - y0)).P; return { x0: R3(P ? P[0].x0 : hi ? x0 + a0 : x0), x1: R3(P ? P.at(-1).x1 : hi ? x0 + a1 : x0 + W), y0: R3(low), y1: R3(high) }; };
  const plates = [], ring = ringOf(y0), all = strips(0);
  plates.push({ id: "T1", from: 1, to: 1, height: v.floor_heights.ground, ring: split ? ring : ringOf(y0 + upCut, [], true), box: box(split ? y0 : y0 + upCut, !split), corridor: split ? undefined : lane, strips: i.ground === "both" ? all : i.ground === "rear" ? all.filter(q => q.facade !== "S") : [] });
  if (split > 1) plates.push({ id: "T2", from: 2, to: split, height: v.floor_heights.typical, ring, box: box(y0), strips: all });
  // Upper floors: a new plan each time a dormer ends.
  for (let from = Math.max(split, 1) + 1, t = 3; from <= n; t++) { const now = active(from - split), next = Math.min(n, ...now.map(q => split + lastOf(q))); plates.push({ id: "T" + t, from, to: next, height: v.floor_heights.typical, ring: ringOf(y0 + upCut, now, true), box: box(y0 + upCut, true), corridor: lane, plain: now.length ? ringOf(y0 + upCut, [], true) : undefined, bumps: now.length ? now.map(q => ({ id: q.id, x: R3(x0 + q.x), y: R3((F ? Outline.y(F.P, x0 + q.x + q.w / 2, "a") : y0) + q.d), w: R3(q.w), d: R3(upCut - q.d) })) : undefined, dormers: now, strips: strips(upCut, now, true) }); from = next + 1; }
  if (!split && i.ground === "both") plates[0].strips = strips(upCut, [], true);
  if (!split) plates[0].box = box(y0 + upCut, true);
  if (halves) for (const p of plates) { const up = p.from > split; p.backs = [...backs, ...southOf(up ? upCut : 0, up ? p.dormers || [] : [], up)]; }
  // The floors above the smaller rear yard: the same plan with a shallower rear strip.
  if (cut) { const back = r => r.map(([x, y]) => [x, y > high - 0.01 ? R3(high - cut) : y]), less = p => ({ ...p, ring: back(p.ring), ...(p.plain ? { plain: back(p.plain) } : {}), box: { ...p.box, y1: R3(high - cut) }, strips: p.strips.map(q => q.facade === "N" ? { ...q, d: R3(q.d - cut) } : q), backs: (p.backs || backs).map(b => b.side ? b : ({ ...b, zones: b.zones.map(z => ({ ...z, d: R3(z.d - cut) })).filter(z => z.d > 0.05) })).filter(b => b.zones.length) });
    plates.splice(0, plates.length, ...plates.flatMap(p => p.to <= kr ? [p] : p.from > kr ? [less(p)] : [{ ...p, to: kr }, less({ ...p, from: kr + 1 })]).map((p, n) => ({ ...p, id: "T" + (n + 1) }))); }
  // Ground floor, street side: entrance in line with the elevators and the rooms a building needs.
  const zones = [], bikes = ["bikes", "Bike room", i.bikes], bags = ["holding", "Trash holding", i.holding], central = key === "central", asked = [central ? bags : bikes, ["laundry", "Laundry", i.laundry], central ? bikes : bags, // with a central core the trash room is west of the elevators: bags do not cross the lobby
    ["meters", "Meters and mechanical", i.meters]], zy = plates[0].box.y0, zd = cy - zy;
  let short = 0; const front0 = F ? floorOf(split ? 0 : upCut).S.reduce((a, q) => !a || q.w > a.w ? q : a, null) : null;
  if (i.ground !== "both" && zd >= 8 && (!F || front0)) { const [gx, gW] = front0 ? [front0.x, front0.w] : [x0, W], cutZ = (x, w) => { if (halves) { const c = CS[0], m = Math.max(x, c.x), e = Math.min(x + w, c.x + c.w), pc = (p, q, b) => ({ x0: R3(p), x1: R3(q), a0: R3(zy), a1: R3(zy), b0: R3(b), b1: R3(b) }); return e - m < 0.05 ? {} : { pieces: [pc(x, m, cy), pc(m, e, c.y), pc(e, x + w, cy)].filter(p => p.x1 - p.x0 > 0.05) }; } if (!front0?.pieces) return {}; const J = Outline.join(Outline.clip(front0.pieces, x, x + w)); return !J.length || (Outline.plain(J) && Math.abs(J[0].a0 - zy) < 0.01) ? {} : { pieces: J }; };
    const lw = Math.min(i.lobby, gW), lm = CC.filter(c => c.lifts).map(c => c.lift.x + c.lift.w / 2), mid = key === "ends" || lm.length > 1 ? gx + gW / 2 : lm[0], way = lx => !halves || lx <= CS[0].x - 6 || lx + lw >= CS[0].x + CS[0].w + 6, /* the lobby has to reach the corridor beside the stair */ lx0 = Math.min(gx + gW - lw, Math.max(gx, halves ? CS[0].x - 8 : mid - lw / 2)), put = (id, name, x, w) => w > 0.01 && zones.push({ id, name, x: R3(x), y: R3(zy), w: R3(w), d: R3(zd), ...cutZ(x, w), from: 1, to: 1 });
    // Two rooms on each side; one that does not fit goes to the other side. When something is still missing the lobby slides up to 12 ft.
    const share = lx => { const left = [lx - gx, gx + gW - lx - lw], side2 = [[], []]; let miss = 0; asked.forEach((q, n) => { const own = n < 2 ? 0 : 1, to = left[own] >= q[2] - 1e-6 || left[1 - own] < q[2] ? own : 1 - own; side2[to].push(q); miss += Math.max(0, q[2] - left[to]); left[to] -= Math.min(q[2], left[to]); }); return { lx, side2, miss }; };
    let set = share(lx0); for (let m = 1; m <= 12 && set.miss > 0.01; m++) for (const x of [lx0 - m, lx0 + m].filter(way)) { const q = share(Math.max(gx, Math.min(gx + gW - lw, x))); if (q.miss < set.miss - 0.01) set = q; } const { lx, side2 } = set;
    put("lobby", "Entrance and lobby", lx, lw);
    for (const [dir, list, id] of [[-1, side2[0], "common-W"], [1, side2[1], "common-E"]]) {
      let room2 = dir < 0 ? lx - gx : gx + gW - lx - lw, at = dir < 0 ? lx : lx + lw;
      const go = (id, name, w) => { put(id, name, dir < 0 ? at - w : at, w); at += dir * w; room2 -= w; };
      for (const [id, name, w] of list) { const g = Math.min(w, room2); short += w - g; go(id, name, g); }
      if (room2 > 0.01) go(id, "Common room", room2);
    }
    if (F) floorOf(split ? 0 : upCut).S.filter(q => q !== front0).forEach((q, n) => zones.push({ id: "common-" + (n + 1), name: "Common room", x: q.x, y: q.y, w: q.w, d: q.d, ...(q.pieces ? { pieces: q.pieces } : {}), from: 1, to: 1 }));
  } else short = null;
  if (i.ground === "none") north.forEach(([x, w], n) => zones.push({ id: "rear-" + names[n], name: "Rear space " + (n + 1), x: R3(x), y: R3(ny), w: R3(w), d: R3(sd), from: 1, to: 1 }));
  for (const p of plates) { p.gross = Math.round(Shape.area(p.ring)); p.z1 = v.floor_heights.ground + (p.to - 1) * v.floor_heights.typical; p.dormers ||= []; }
  // Measures along the corridor
  const mid = c => c.x + c.w / 2, S2 = CC.filter(c => c.stairs).map(c => c.stair), stairs = CC.filter(c => c.stairs).flatMap(c => c.stairs === 2 ? [c.x + 2.5, c.x + c.w - 2.5] : [mid(c)]), lifts = CC.filter(c => c.lifts).map(c => mid(c.lift)), far = P => { let m = 0; for (let t = 0; t <= 200; t++) m = Math.max(m, Math.min(...P.map(p => Math.abs(cx0 + cW * t / 200 - p)))); return m };
  const dead = Math.max(0, Math.min(...S2.map(c => c.x)) - cx0, cx0 + cW - Math.max(...S2.map(c => c.x + c.w)));
  // Windows at the ends. A window a room needs by law wants 20 ft to the lot line (ZR 23-372) or a street; any gap lights the corridor.
  const onStreet = n => ArYe.site.fronts(v.boundary).some(q => q.side === (n === 3 ? "W" : "E")), gapW = Math.max(0, x0 - X0), gapE = Math.max(0, X1 - x0 - W), ends2 = least => [...(gapW > least || onStreet(3) ? ["W"] : []), ...(gapE > least || onStreet(1) ? ["E"] : [])], open = ends2(Shape.SEE - 0.01), lit = ends2(0.5), slim = [gapW, gapE].filter(g => g > 0.5).map(R3);
  const behind = [...backs, ...southOf(0, [], false)].filter(b => !b.turn).reduce((t, b) => t + b.zones.reduce((a, q) => a + (q.d >= 9 ? q.w * q.d : 0), 0), 0), useful = S => (S.some(q => q.facade === "N") ? behind : 0) + S.reduce((t, q) => t + ((q.turn ? q.d : q.w) > 6 ? q.w * q.d : 0), 0), atEnd = e => CC.some(c => e === "W" ? c.x - x0 < 1 : x0 + W - c.x - c.w < 1), fl = p => p.to - p.from + 1;
  const facts = {
    unitShare: useful(all) / base * 100, whole: plates.reduce((t, p) => t + useful(p.strips) * fl(p), 0) / plates.reduce((t, p) => t + p.gross * fl(p), 0) * 100, lost: [...CC, ...rooms, ...(trash ? [trash] : [])].reduce((t, c) => t + c.w * c.d, 0), scale: k, tall: isTower(), lid, towerTop: split && n > split ? (n - split) * v.floor_heights.typical : 0, tops: plates.map(p => ({ from: p.from, to: p.to, gross: p.gross, z1: p.z1 })), short, gapW: R3(gapW + X0 - B0.x0), gapE: R3(gapE + B0.x1 - X1),
    clear: n > split && upCut > 0 ? Math.max(0, Math.min(i.corridor, ny - (y0 + upCut + EXT))) : i.corridor, lift: far(lifts), dead,
    slim, apart: Math.max(...stairs) - Math.min(...stairs), third: Math.hypot(W, depth) / 3, corners: open.reduce((t, e) => t + (atEnd(e) ? 1 : 2), 0),
    floors: n, height: z, gross, wings: wings.map(q => ({ id: q.id, x: q.x, w: q.w, d: q.d, west: q.west, east: q.east, half: q.half, blind: q.blind, stair: q.stair })), dormers: dorms.map(q => ({ ...q, top: Math.min(n, split + lastOf(q)) })), dormerRule: Shape.dormers(plates, W, split ? v.floor_heights.ground + (split - 1) * v.floor_heights.typical : 0), split, x0, y0, X0, X1, Y0, Y1, asked: own, reach, crowded, packed: !!packed, halves, land: land.map(p => ({ ...p, x0: R3(p.x0 - x0), x1: R3(p.x1 - x0), l0: R3(p.l0 - yb0), l1: R3(p.l1 - yb0), stop: p.stop === null ? null : R3(p.stop - yb0), mid: p.mid ? R3(p.mid - yb0) : 0 })), wall: split ? v.floor_heights.ground + (split - 1) * v.floor_heights.typical : 0, side, room, W, depth, front, auto, past: own.past, follows: !!F, can: Outline.can(v.boundary, s, { X0, X1, Y0, Y1 }), soft: F ? F.soft : [], sd, fd, more, step: cut ? { cut, from: kr + 1, low: R3(Y1 - high), high: R3(Y1 - high + cut), to: s.rear_to, sd: R3(sd - cut) } : null, up: upCut, cutW, cutE, single, limit, counted, zfa: gross * counted / 100, other, rear: R3(Math.min(Y1 - y0 - depth, ...wings.flatMap(q => { const L = land.filter(p => !p.street && p.x1 > x0 + q.x + 0.05 && p.x0 < x0 + q.x + q.w - 0.05); return L.length ? [Outline.least(land.filter(p => !p.street || p.open >= 0), x0 + q.x, q.w, "line") - q.yc] : []; }))), odd
  };
  // With a step the first volume follows the plates, floors with one outline together.
  const stacked = cut ? plates.reduce((L, p) => { const l = L.at(-1), q = { from: p.from, to: p.to, ring: p.ring, ...(p.plain ? { plain: p.plain, bumps: p.bumps } : {}), counted }; if (l && JSON.stringify(l.ring) === JSON.stringify(p.ring)) l.to = p.to; else L.push(q); return L; }, []) : null;
  return {
    key: name, facts, cores: [...CC, ...wings.map(q => q.core).filter(Boolean)], first_volume: stacked || [...(split ? [{ from: 1, to: split, ring, counted }] : []), ...(split ? plates.filter(p => p.from > split) : plates).map(p => ({ from: p.from, to: p.to, ring: p.ring, ...(p.plain ? { plain: p.plain, bumps: p.bumps } : {}), counted }))].map(q => F ? { ...q, follows: own.past } : q).map(q => odd ? { ...q, rear: facts.rear } : q),
    footprint: { ring, box: box(y0), wings: wings.map(q => ({ id: q.id, corridor: q.corridor, box: { x0: R3(x0 + q.x), x1: R3(x0 + q.x + q.w), y0: R3(q.yb), y1: R3(q.yc) } })), corridor: { x: R3(cx0), y: R3(cy), w: R3(cW), d: R3(i.corridor) }, backs, strips: all, plates, open, lit, slim, rooms: [...[...rooms, ...(trash ? [trash] : []), ...wings.flatMap(q => q.corner || [])].map(q => ({ ...q, from: 1, to: n })), ...zones] }
  };
}

ArYe.stage("concept", {
  intro: "Decide where the building sits, how deep it is, and where people go up and down.",
  inputs: {
    drawn: { label: "Plans taken from a drawing", type: "hidden", value: "" },
    shape: { label: "Shape drawn by hand: dormers, wings and cores", type: "hidden", value: "" },
    scheme: { label: "Scheme", type: "select", options: Object.entries(SCHEMES).map(([k, s]) => [k, s[0]]), value: "central", show: () => false },
    depth: { label: "Building depth", unit: "ft", type: "number", min: 40, max: 90, step: 0.05, value: 58 },
    rear_step: { label: "Rear wall", type: "select", options: [["no", "Straight up"], ["yes", "Steps back above 75 ft"]], value: "no" },
    front_more: { label: "Street units deeper than rear units by", unit: "ft", type: "number", min: -10, max: 20, step: 0.05, value: 0 },
    corridor: { label: "Corridor width", unit: "ft", type: "number", min: 4, max: 8, step: 0.05, value: 5.5 },
    street: { label: "Street wall, behind the front line", unit: "ft", type: "number", min: 0, max: 20, step: 0.5, value: 0 },
    setback_from: { label: "Upper setback measured from", type: "select", options: [["wall", "Street wall"], ["line", "Front line of the lot"]], value: "wall" },
    side: { label: "Open space at the side", unit: "ft", type: "number", min: 0, max: 40, step: 0.5, value: 12 },
    seismic: { label: "Seismic gap at the neighbors, 1 in for every 50 ft of height", type: "select", options: [["no", "Not reserved"], ["yes", "Reserved"]], value: "no" },
    side_at: { label: "Side left open", type: "select", options: [["east", "East"], ["west", "West"], ["both", "Both, same width"]], value: "east" },
    end_bay: { label: "Units beyond the end stairs", unit: "ft", type: "number", min: 0, max: 70, step: 0.5, value: 30, show: i => i.scheme === "central" || i.scheme === "offset" },
    dormers: { label: "Dormers when floor area is missing", type: "select", options: [["auto", "Add one over 40% of the street wall"], ["none", "No dormers"]], value: "auto" },
    lifts: { label: "Elevators", type: "number", min: 1, max: 3, step: 1, value: 2 },
    lifts_at: { label: "Split core, elevators on", type: "select", options: [["rear", "The rear side"], ["street", "The street side"]], value: "rear", show: i => i.scheme === "split" },
    lift_w: { label: "Elevator block, width. 0 = measured size", unit: "ft", type: "number", min: 0, max: 40, step: 0.05, value: 0 },
    lift_d: { label: "Elevator block, depth. 0 = measured size", unit: "ft", type: "number", min: 0, max: 14, step: 0.05, value: 0 },
    stair_w: { label: "Scissor stair, width. 0 = measured size", unit: "ft", type: "number", min: 0, max: 40, step: 0.05, value: 0, show: i => i.scheme === "split" || i.scheme === "scissor" },
    stair_d: { label: "Scissor stair, depth. 0 = measured size", unit: "ft", type: "number", min: 0, max: 14, step: 0.05, value: 0, show: i => i.scheme === "split" || i.scheme === "scissor" },
    refuse: { label: "Trash room at the end of the corridor, width", unit: "ft", type: "number", min: 0, max: 14, step: 0.05, value: 6.5, show: i => i.scheme === "split" },
    refuse_at: { label: "That end of the corridor", type: "select", options: [["east", "East"], ["west", "West"]], value: "east", show: i => i.scheme === "split" },
    ground: { label: "Ground floor", type: "select", options: [["rear", "Units at the rear only"], ["none", "No units"], ["both", "Units on both sides"]], value: "rear" },
    service: { label: "Trash and electrical rooms beside the elevators, width of each", unit: "ft", type: "number", min: 0, max: 12, step: 0.5, value: 8 },
    lobby: { label: "Entrance and lobby, width", unit: "ft", type: "number", min: 8, max: 60, step: 1, value: 24, show: i => i.ground !== "both" },
    bikes: { label: "Bike room, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 24, show: i => i.ground !== "both" },
    laundry: { label: "Laundry, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 18, show: i => i.ground !== "both" },
    holding: { label: "Trash holding, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 16, show: i => i.ground !== "both" },
    meters: { label: "Meters and mechanical, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 24, show: i => i.ground !== "both" },
    // For plans that came from a drawing (plans: true): where the building stands, and the limits its checks use.
    ...Drawn.INPUTS
  },
  compute(v, i) {
    const plan = Drawn.read(i.drawn, i); if (plan) { const o = Drawn.concept(plan, v, scheme(i.scheme, v, i)); return { footprint: o.footprint, cores: o.cores, first_volume: o.first_volume, options: [o], checks: Drawn.verify(o, v, i) }; }
    const options = Object.keys(SCHEMES).map(k => scheme(k, v, i)).filter(q => (q.key !== "corner" || q.facts.packed || i.scheme === "corner") && (q.key !== "split" || q.facts.halves || i.scheme === "split")), o = options.find(q => q.key === i.scheme);
    return { footprint: o.footprint, cores: o.cores, first_volume: o.first_volume, options, checks: [...(i.drawn ? [{ rule: "Plans taken from a drawing", measured: "The file cannot be read", limit: "Plans of every floor, from the first to the last", ok: false, source: "Read the PDF again. The page places the building until then" }] : []), ...this.verify(o, v, i)] };
  },
  one: scheme,
  // Every rule measured on one option. Also used by the search of paths, which compares options that are not chosen.
  verify(o, v, i) {
    const f = o.facts, checks = [], ft = x => R2(x) + " ft";
    const add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source });
    const line = i.setback_from === "line", rings = o.first_volume.map(q => q.plain || q.ring), has = f.step ? f.floors > f.split && f.split > 0 : rings.length > 1, upper = has ? (f.step ? rings.at(-1) : rings[1]) : null, off = (q, g) => { const X = g.map(p => p[0]), Y = g.map(p => p[1]); return q.side === "S" ? Math.min(...Y) - q.at : q.side === "E" ? q.at - Math.max(...X) : q.side === "N" ? q.at - Math.max(...Y) : Math.min(...X) - q.at; };
    if (ArYe.site.fronts(v.boundary).length > 1) add("Second street front", "Its street wall and entrance are not designed yet", "", null, "Limit of this mockup");
    // Every other street needs its own front yard and upper setback; every side lot line, its side yard.
    for (const q of v.setbacks.sides || []) {
      if (q.side === "S" || f.past[q.side] > 0) continue;
      if (q.street && q.need > 0) add("Front yard on " + q.street, ft(off(q, rings[0])), "At least " + ft(q.need), off(q, rings[0]) >= q.need - 1e-6, "Zoning analysis, to verify");
      if (q.street && upper && q.upper > 0) { const got = off(q, upper) - (line ? 0 : off(q, rings[0])); add("Setback above the base on " + q.street, ft(got), "At least " + ft(q.upper), got >= q.upper - 1e-6, "Zoning analysis, to verify" + (got >= q.upper - 1e-6 ? "" : ". A wing on that street, a plan that follows the lot or a narrow building does not step back yet")); }
      if (!q.street && q.side !== "N" && q.need > 0) add("Side yard, " + (q.side === "E" ? "east" : "west"), ft(off(q, rings[0])), "At least " + ft(q.need), off(q, rings[0]) >= q.need - 1e-6, "Zoning analysis, to verify");
    }
    add("Building depth asked for", ft(i.depth), "Up to " + ft(f.room) + " between front line and rear yard", i.depth <= f.room + 1e-6, "Rear yard from zoning analysis, to verify");
    if (f.step) { add("Rear yard up to " + ft(f.step.to) + " high", ft(f.step.low), "At least " + ft(v.setbacks.rear_low), f.step.low >= v.setbacks.rear_low - 1e-6, "ZR 23-342, to verify"); add("Rear yard above " + ft(f.step.to), ft(f.step.high) + " from floor " + f.step.from, "At least " + ft(v.setbacks.rear), f.step.high >= v.setbacks.rear - 1e-3, "ZR 23-342, to verify"); }
    else add("Rear yard", ft(f.rear), "At least " + ft(v.setbacks.rear || 0), f.rear >= (v.setbacks.rear || 0) - 1e-6, "Zoning analysis, to verify");
    if (i.rear_step === "yes" && !f.step) add("Step in the rear wall", "Not drawn", "Asked for", null, !v.setbacks.rear_low ? "Zoning gives one rear yard for every height" : f.asked.wings.length || f.follows ? "Only a straight building can step back" : "The building ends before the deeper yard, or its rear units would be too shallow");
    if (Math.abs(f.more - i.front_more) > 0.01) add("Difference between street and rear units", ft(f.more) + " possible", ft(i.front_more) + " asked for", false, "Each side needs at least 8 ft");
    if (f.follows) add("Plan that follows the lot", Object.entries(f.past).filter(q => q[1] > 0).map(([k, x]) => ({ S: "street", E: "east", N: "rear", W: "west" })[k] + " up to " + ft(x)).join(", "), "Cut by the lot lines and their yards", true, "City lot data, not a survey. Yards from zoning analysis, to verify");
    if (i.side > f.side + 1e-6) add("Open space at the side", ft(f.side) + " possible", ft(i.side) + " asked for", false, "Building needs " + MIN_W + " ft of width");
    else { const slim = f.slim, low = slim.length ? Math.min(...slim) : 0, need = Math.max(5, v.setbacks.side || 0); add("Open space at the side", slim.length ? slim.map(ft).join(" and ") : "None, the walls are on the lot line", slim.length ? "At least " + ft(need) : "None required", !slim.length || low >= need - 0.01, "ZR 23-335, to verify");
      if (slim.length) add("Windows on that side", low >= Shape.SEE - 0.01 ? "Count for the rooms" : "Extra light only: " + ft(low) + " to the lot line", "20 ft for a window a room needs by law", low >= Shape.SEE - 0.01 ? true : null, "ZR 23-372, to verify"); }
    if (f.dormerRule) add("Dormers on the street wall", U.n(f.dormerRule.share, 1) + "% of the wall, " + ft(f.dormerRule.up) + " above the base", "Up to 40% for all the dormers together", f.dormerRule.ok, "ZR 23-413, to verify");
    for (const [n, q] of f.wings.entries()) { const next = f.wings[n + 1], tall = f.height > 75, court = tall ? 30 : 20; if (next && q.east < Math.max(court, 0) && q.east < q.d) add("Court between wings " + q.id + " and " + next.id, ft(q.east) + " wide", "At least " + court + " ft, or as wide as it is deep", false, "ZR 23-353, to verify"); if (q.blind || q.half) add("Light for wing " + q.id, q.blind ? "No side has " + Shape.SEE + " ft of open space" : "The " + q.half + " side has " + ft(q.half === "west" ? q.west : q.east), "At least " + Shape.SEE + " ft from a window to a lot line or a wall", false, "ZR 23-372, to verify"); }
    // A lot that reaches a street at the back is a through lot there: no building in the middle, and the setback counts on that street too.
    for (const q of f.wings) { const P = f.land.filter(p => p.street && p.x1 > q.x + 0.05 && p.x0 < q.x + q.w - 0.05), p = P.find(p => p.open), t = P[0]; if (p) { const tall = f.height > 75, open = p.open - (!tall && p.open === 60 ? 20 : 0), stop = p.mid + 10 - open / 2; add("Open area between the two streets, wing " + q.id, q.d > stop + 0.01 ? "The wing is " + ft(q.d) + " long and closes it" : "Kept", ft(open) + " deep, midway to " + p.street + ": the wing can be " + ft(Math.max(0, stop)) + " long", q.d <= stop + 0.01, "ZR 23-343. A second building on " + p.street + " can use the rest of the lot"); }
      if (t && f.floors > f.split && f.split && q.d > (t.line = Outline.least(P, Math.max(q.x, P[0].x0), Math.min(q.x + q.w, P.at(-1).x1) - Math.max(q.x, P[0].x0), "line")) - (v.setbacks.upper || 0) + 0.01) add("Setback above the base on " + t.street + ", wing " + q.id, ft(Math.max(0, t.line - q.d)), "At least " + ft(v.setbacks.upper || 0), false, "ZR 23-433, to verify"); }
    if (f.asked.wings.length > f.wings.length) add("Wings asked for", f.wings.length + " of " + f.asked.wings.length + " fit", "All of them", false, f.reach < 12 ? "No depth left behind the bar. Make it shallower" : "The cores or the other wings need that wall");
    if (v.setbacks.cover && f.tops?.length) { const C = v.setbacks.cover, big = Math.max(...f.tops.map(p => p.gross)); add("Lot coverage", U.n(big) + " sf on the largest floor", "Up to " + U.n(C.area) + " sf" + (C.alone ? "" : ", this building's part of what is left"), big <= C.area + 1 ? true : C.alone ? false : null, "ZR 23-362, " + U.n(C.share * 100) + "% of the lot, less what stays"); }
    { const need = ZoningLot.seismic(f.height), z = v.zoning_lot, own = z?.seismic, fronts = ArYe.site.fronts(v.boundary), sides = [["W", f.gapW], ["E", f.gapE]].filter(q => !fronts.some(t => t.side === q[0])), got = own || (sides.length ? Math.min(...sides.map(q => q[1])) : need), inch = x => U.n(x * 12, 1) + " in";
      add("Seismic gap beside other buildings", sides.length || own ? got > 5 ? ft(got) : inch(got) : "Streets on both sides", "At least " + inch(need) + ": 1 in for every 50 ft of " + ft(f.height), got >= need - 0.004 ? true : null, "Office rule. The structural engineer confirms it" + (got >= need - 0.004 ? "" : z ? ". Turn it on in Edit buildings" : ". Reserve it in More settings")); }
    add("Building height", ft(f.height), "Up to " + ft(v.max_height), f.height <= v.max_height + 1e-6, "Zoning analysis, to verify");
    add("Street wall height", ft(f.wall), "Up to " + ft(v.setbacks.base_height || v.max_height), f.wall > 0 && f.wall <= (v.setbacks.base_height || v.max_height) + 1e-6, "Zoning analysis, to verify");
    if (has || f.dormers.length) add("Setback above the base, from the " + (i.setback_from === "line" ? "front line" : "street wall"), ft((i.setback_from === "line" ? i.street : 0) + f.up), "At least " + ft(v.setbacks.upper || 0), (i.setback_from === "line" ? i.street : 0) + f.up >= (v.setbacks.upper || 0) - 1e-6, "Zoning analysis, to verify");
    if (has && i.setback_from === "line") add("Setback may be measured from the front line", ft(f.up) + " behind the street wall", "Team to confirm", null, "Zoning Resolution, section missing");
    if (has && f.single) add("Street units above the setback", f.dormers.length ? "Only in the dormers: elsewhere the setback leaves less than " + SHALLOW + " ft" : "None: the setback leaves less than " + SHALLOW + " ft", f.dormers.length ? "A street terrace beside them" : "Rear units only, with a street terrace", null, "Working rule of this mockup, to confirm");
    const N = x => Math.round(x).toLocaleString("en-US") + " sf";
    add("Zoning floor area of first volume", N(f.zfa) + " (" + f.counted + "% of " + N(f.gross) + " gross)", "Up to " + N(v.target_area), f.zfa <= v.target_area + 1, "Feasibility study. The percentage comes from the core and corridor there");
    add("Distance between the two stairs", ft(f.apart), "At least " + ft(f.third) + " (1/3 of the diagonal)", f.apart >= f.third, "NYC Building Code ch. 10, sprinklered building, to verify");
    add("Longest dead end in the corridor", ft(f.dead), "Up to " + Cores.DEAD + " ft", f.dead <= Cores.DEAD + 0.01, "Limit of the office core study, to verify in NYC Building Code ch. 10");
    add("Longest walk to an elevator", ft(f.lift), "Up to " + Cores.WALK + " ft", f.lift <= Cores.WALK + 0.01, "Limit of the office core study, to verify");
    if (v.setbacks.tower?.on) { const T = v.setbacks.tower, A = v.setbacks.zfa / (v.setbacks.far || 1), over = f.split ? f.tops.filter(p => p.from > f.split) : [], share = p => p.gross / A * 100, most = over.length ? Math.max(...over.map(share)) : 0, least = over.length ? Math.min(...over.map(share)) : 0, high = over.filter(p => p.z1 > 300);
      if (!f.tall) add("Tower rule", "Not needed: " + ft(f.height) + " tall", "Taller than " + ft(T.was), null, "ZR 23-435 is chosen, but this building stays under the ordinary height");
      else {
        add("Tower lot coverage", U.n(most, 1) + "% of the lot", "Up to 65% to 300 ft high, 50% above", most <= 65.05 && !high.some(p => share(p) > 50.05), "ZR 23-435, to verify");
        if (T.min) add("Smallest tower floor", U.n(least, 1) + "% of the lot", "At least " + T.min + "%, except the highest 15% of the tower", least >= T.min - 0.05, "ZR 23-441, to verify");
        if (T.low) { const H = v.floor_heights, under = f.tops.reduce((t, p) => { for (let n = p.from; n <= p.to; n++) if ((n === 1 ? 0 : H.ground + (n - 2) * H.typical) < 150) t += p.gross; return t; }, 0) / f.gross * 100, need = least >= 40 ? 55 : Math.min(60, 55 + Math.ceil(40 - least) * 0.5); add("Floor area below 150 ft", U.n(under, 1) + "%", "At least " + need + "%", under >= need - 0.05, "ZR 23-441, tower on a base, to verify"); }
        if (f.asked.dormers.length) { const top = f.dormers.length ? Math.max(...f.dormers.map(q => q.top)) - f.split : 0, h = Math.max(0, top) * v.floor_heights.typical; add("Dormer height in a tower", ft(h) + " of a " + ft(f.towerTop) + " tower portion", "Up to 75%: " + ft(f.towerTop * 0.75), h <= f.towerTop * 0.75 + 0.01, "ZR 23-413 (dormers) and 23-435 (towers), to verify"); }
      } }
    if (upper) add("Corridor width on the upper floors", ft(f.clear) + " clear", ft(i.corridor) + ", as asked for", f.clear >= i.corridor - 0.01, "Measured behind a 1 ft front wall. The upper setback reaches the corridor: make the building deeper, move the street wall back or review the setback");
    if (f.short === null) add("Entrance from the street", i.ground === "both" ? "None: units take the whole street side" : "None: no depth left for it", "An entrance and lobby", false, "Change the ground floor");
    else add("Ground floor rooms fit", f.short > 0.01 ? ft(f.short) + " of front missing" : "All placed", "All placed", f.short < 0.01, "Widths are office assumptions, to verify");
    if (o.key === "corner" && !f.packed) add("Corner core", "This plan has no inside corner for it: drawn as a central core", "An L, T or U plan", false, "Choose another type of core or add a wing");
    if (o.key === "split" && !f.halves) add("Split core", "This plan cannot take the stair on the street side: drawn as a scissor stair beside the elevators", "A straight building, deep enough behind the setback", false, "Choose another type of core, or make the street side deeper");
    { const Z = Cores.SIZE, S = i.scheme === "split" || o.key === "split" || i.scheme === "scissor" || o.key === "scissor" ? Z.scissor : Z.stair, b = Z.bank(i.lifts), deep = Math.max(S.d, b.d); add("Core at its real size", f.scale < 0.999 ? "The building is too narrow: drawn at " + U.n(f.scale * 100) + "%" : f.sd < deep - 0.01 ? "The strip beside the corridor is " + ft(f.sd) + " deep" : "Stair " + S.w + " x " + S.d + " ft, " + i.lifts + " elevator" + (i.lifts > 1 ? "s " : " ") + b.w + " x " + b.d + " ft", S.w + " x " + S.d + " and " + b.w + " x " + b.d + " ft, with walls", f.scale >= 0.999 && f.sd >= deep - 0.01, Cores.SOURCE); }
    return checks;
  },
  revit(v, i, out) {
    const f = out.footprint, z = n => R3(n <= 0 ? 0 : v.floor_heights.ground + (n - 1) * v.floor_heights.typical), c = f.corridor, top = z(Math.max(...out.first_volume.map(q => q.to)));
    return [
      ...out.first_volume.map((q, n) => ({ op: "mass", id: "concept.volume." + (n === 0 && q.from === 1 ? "base" : n < 2 ? "upper" : "upper-" + n), name: "First volume, floors " + q.from + "-" + q.to, ring: q.ring, z0: z(q.from - 1), z1: z(q.to) })),
      { op: "line", id: "concept.corridor", style: "corridor", ring: rect(c.x, c.y, c.w, c.d) },
      ...f.wings.map(q => ({ op: "line", id: "concept.corridor-" + q.id, style: "corridor", ring: rect(q.corridor.x, q.corridor.y, q.corridor.w, q.corridor.d) })),
      ...out.cores.map(q => ({ op: "mass", id: "concept." + q.id, name: "Core " + q.id.slice(5).replace("-", " "), ring: rect(q.x, q.y, q.w, q.d), z0: 0, z1: top }))
    ];
  },
  render(el, ctx) {
    const { v, i, out, U } = ctx, A = v.boundary.ring;
    if (out.footprint.drawn) { const o = out.options[0].facts, F = Drawn.floors(out.footprint.drawn), w = { ...v, footprint: out.footprint, cores: out.cores, units: { floors: F, rooms: Drawn.rooms(out.footprint.drawn) } };
      el.innerHTML = `<h3 class="sub">Taken from ${U.esc(out.footprint.drawn.source)}</h3><p class="note">${o.floors} floors, ${U.n(o.height, 1)} ft tall, ${U.n(o.gross)} sf gross. Every wall stays where the drawing has it.</p><div class="cards">${F.map((f, k) => { const M = PlanSet.layout([{ v: w, f }], { names: false, dims: false, lot: true }); return `<div class="card"><h3>${PlanSet.span(f)}</h3>${PlanSet.svg(M, Math.min(300, (el.clientWidth || 320) - 60) / (M.x1 - M.x0), { key: "d" + k, lot: true, label: PlanSet.span(f) }).replace(/ tabindex="0" role="button"/g, "")}<p class="soft">${U.n(out.footprint.plates[k].gross)} sf</p></div>`; }).join("")}</div><div class="bar">${Drawn.button}</div>`; Drawn.bind(el, ctx); return; }
    const ft = x => U.n(x, 1) + " ft";
    const plan = (o, big) => {
      const xs = A.map(p => p[0]), ys = A.map(p => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
      const Wd = big ? 900 : 300, m = big ? [54, 40, 20, 46] : [2, 2, 2, 2], s = (Wd - m[0] - m[2]) / (X1 - X0), H = (Y1 - Y0) * s + m[1] + m[3], X = x => R2(m[0] + (x - X0) * s), Y = y => R2(m[1] + (Y1 - y) * s);
      const box = (q, fill, x = "") => `<rect x="${X(q.x)}" y="${Y(q.y + q.d)}" width="${R2(q.w * s)}" height="${R2(q.d * s)}" fill="${fill}" ${x}/>`, tx = (x, y, t, o2 = "") => `<text x="${R2(x)}" y="${R2(y)}" font-size="14" text-anchor="middle" ${o2}>${U.esc(t)}</text>`;
      const f = o.footprint, c = f.corridor, b = { x: f.box.x0, y: f.box.y0, w: f.box.x1 - f.box.x0, d: f.box.y1 - f.box.y0 }, last = o.first_volume[o.first_volume.length - 1], uy = (last.plain || last.ring)[0][1], ru = Y1 - (v.setbacks.rear || 0);
      let g = `<rect x="${X(X0)}" y="${Y(Y1)}" width="${R2((X1 - X0) * s)}" height="${R2((Y1 - Y0) * s)}" fill="var(--fill)"/><polygon points="${A.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="1" stroke-dasharray="${big ? "10 4 2 4" : "5 3"}"/>`;
      g += [...f.strips, ...f.backs.flatMap(b => b.turn ? b.zones.map(z => ({ x: z.y, y: z.x, w: z.d, d: z.w })) : b.zones), ...f.rooms.filter(q => q.to > 1)].map(q => box(q, q.name ? "var(--mass2)" : "var(--mass1)", 'stroke="var(--ink)" stroke-width="1"')).join("") + [c, ...f.wings.map(q => q.corridor)].map(q => box(q, "var(--bg)", 'stroke="var(--ink)" stroke-width="1"')).join("") + o.cores.map(q => box(q, "var(--core)")).join("") + `<polygon points="${f.ring.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="${big ? 3 : 2}"/>`;
      if (uy > b.y + 0.1) g += `<path d="M${X(b.x)} ${Y(uy)}H${X(b.x + b.w)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
      if (big) {
        if (v.setbacks.rear) g += `<path d="M${X(X0)} ${Y(ru)}H${X(X1)}" stroke="var(--soft)" stroke-dasharray="3 4"/>`;
        g += tx(X((X0 + X1) / 2), Y((Y1 + Math.max(ru, b.y + b.d)) / 2) + 5, "Rear yard, " + ft(Y1 - b.y - b.d)) + tx(X((X0 + X1) / 2), H - 6, (v.boundary.streets[0] || {}).name || "Street") + tx(X(b.x + b.w / 2), Y(c.y + c.d / 2) + 5, "Corridor " + ft(c.d));
        g += f.strips.map(q => tx(X(q.x + q.w / 2), Y(q.y + q.d / 2) + (q.facade === "S" ? 24 : 5), q.w * s > 170 && !q.turn ? "Units " + ft(q.w) + " x " + ft(q.d) : q.w * s > 44 ? ft(q.turn ? q.d : q.w) : "")).join("");
        g += f.rooms.filter(q => q.to > 1 && q.w * s > 15).map(q => `<text transform="translate(${R2(+X(q.x + q.w / 2) + 5)} ${Y(q.y + q.d / 2)}) rotate(-90)" font-size="13" text-anchor="middle">${q.d * s > 150 ? q.name : q.d * s > 80 ? q.name.split(" ")[0] : ""}</text>`).join("");
        g += o.cores.map(q => q.w * s < 30 ? "" : [q.lifts && "Elev.", q.stairs && "Stair"].filter(Boolean).map((t, k, L) => `<text x="${X(q.x + q.w / 2)}" y="${Y(q.y + q.d / 2) + 5 + (k - (L.length - 1) / 2) * 17}" font-size="14" text-anchor="middle" style="fill:var(--bg)">${t}</text>`).join("")).join("");
        if (uy > b.y + 0.1) g += tx(X(b.x + b.w / 2), Y(uy) + 19, (cur.facts.single ? "Upper floors stop at the corridor" : "Upper floors start here"), "");
        const dy = Y(Y1) - 16, dx = X(X0) - 16;
        g += `<path d="M${X(b.x)} ${dy}H${X(b.x + b.w)}M${X(b.x)} ${dy - 5}v10M${X(b.x + b.w)} ${dy - 5}v10M${dx} ${Y(b.y)}V${Y(b.y + b.d)}M${dx - 5} ${Y(b.y)}h10M${dx - 5} ${Y(b.y + b.d)}h10" stroke="var(--ink)" fill="none"/>` + tx(X(b.x + b.w / 2), dy - 8, ft(b.w)) + `<text transform="translate(${dx - 9} ${Y(b.y + b.d / 2)}) rotate(-90)" font-size="14" text-anchor="middle">${ft(b.d)}</text>`;
      }
      return `<svg viewBox="0 0 ${Wd} ${R2(H)}" role="img" aria-label="${SCHEMES[o.key][0]} plan" style="width:100%;${big ? "min-width:800px" : ""}">${g}</svg>`;
    };
    const cur = out.options.find(o => o.key === i.scheme);
    el.innerHTML = `<h3 class="sub">${SCHEMES[cur.key][0]} on the lot</h3><div class="scroll" tabindex="0" role="group" aria-label="Plan, scrolls sideways on small screens">${plan(cur, 1)}</div>
      <p class="note">${cur.facts.floors} floors, ${ft(cur.facts.height)} tall, ${U.n(cur.facts.gross)} sf gross (feasibility estimated ${U.n(v.floor_estimate, 1)} floors). ${out.first_volume.length > 1 ? `Floors ${out.first_volume[1].from} to ${out.first_volume[1].to} step back from the street${cur.facts.single ? ", with units only at the rear" : ""}.` : "No floor needs the upper setback."} ${out.footprint.lit.length ? "The corridor ends in a window at the open side." : "Side walls are on the lot line, so the corridor has no windows."}</p>`;
    if (ctx.values?.unit_mix && ctx.setIn) { Paths.mount(el, ctx); CorePick.mount(el, ctx); }
  }
});
// The controls that place the building do nothing while its plans come from a drawing.
for (const [k, q] of Object.entries(ArYe.mods.concept.inputs)) if (q.type !== "hidden" && !q.plans) { const show = q.show; q.show = (i, v) => !Drawn.read(i.drawn) && (!show || show(i, v)); }
