// Concept: footprint, corridor and cores. Rectangular lot, street on the south edge, double-loaded corridor.
const R3 = x => Math.round(x * 1000) / 1000, R2 = x => Math.round(x * 100) / 100;
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(p => p.map(R3));
const EXT = 1, STAIR = 10, LIFT = 18, END = 17, FULL = 24, MIN_W = 45, SHALLOW = 16;
const SCHEMES = {
  central: ["Central core", "Elevators in the middle, a stair near each end. Short walks, and every corner stays free for units. Three pieces to build."],
  ends: ["Two end cores", "One elevator and one stair at each end. No dead ends and one long run of units. The two rear corners go to the cores."],
  offset: ["Offset core", "Elevators and a stair together on one side, second stair on the other. Compact, but the walk to the elevator is long."]
};

function scheme(key, v, i) {
  const xs = v.boundary.ring.map(p => p[0]), ys = v.boundary.ring.map(p => p[1]), s = v.setbacks;
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys), LW = X1 - X0;
  // Width
  const zs = s.side || 0, two = i.side_at === "both", side = Math.max(zs, Math.min(i.side, two ? (LW - MIN_W) / 2 : LW - MIN_W - zs)), other = two ? side : zs;
  const W = Math.max(LW - side - other, Math.min(LW, 20)), x0 = Math.min(X0 + (i.side_at === "east" ? other : side), X1 - W);
  // Depth: never leaves the yards; a shortfall is reported in the checks.
  const front = (s.front || 0) + i.street, y0 = Y0 + front, room = Y1 - (s.rear || 0) - y0;
  const depth = Math.max(Math.min(i.depth, room), i.corridor + 8), sd = (depth - i.corridor) / 2, cy = y0 + sd, ny = cy + i.corridor;
  // Cores, all on the rear side so the street front stays free
  const k = Math.min(1, W / MIN_W), st = STAIR * k, li = LIFT * k, en = END * k, fu = FULL * k;
  const nRooms = key === "offset" ? 1 : 2, sv = Math.max(0, Math.min(i.service * k, (W - (key === "central" ? li + 2 * st : key === "ends" ? 2 * en : fu + st)) / nRooms));
  const e = Math.max(0, Math.min(i.end_bay, key === "central" ? (W - li - 2 * st - 2 * sv) / 2 : (W - fu - st - sv) / 2));
  const C = {
    central: [["W", e, st, 1, 0], ["C", (W - li) / 2, li, 0, 2], ["E", W - e - st, st, 1, 0]],
    ends: [["W", 0, en, 1, 1], ["E", W - en, en, 1, 1]],
    offset: [["W", e, fu, 1, 2], ["E", W - e - st, st, 1, 0]]
  }[key].map(([id, a, w, stairs, lifts]) => {
    // In a shared core the stair goes on the outer side: stairs stay further apart and dead ends get shorter.
    const c = { id: "core-" + id, x: R3(x0 + a), y: R3(ny), w: R3(w), d: R3(sd), stairs, lifts }, sw = !stairs ? 0 : lifts ? Math.min(w * 0.5, 9.5) : w, bay = (x, q) => ({ x: R3(x), y: c.y, w: R3(q), d: c.d });
    if (stairs) c.stair = bay(id === "W" ? x0 + a : x0 + a + w - sw, sw);
    if (lifts) c.lift = bay(id === "W" ? x0 + a + sw : x0 + a, w - sw);
    return c;
  });
  // Trash and electrical rooms next to the elevators, on every floor.
  const mk = (id, name, x, w) => ({ id, name, x: R3(x), y: R3(ny), w: R3(w), d: R3(sd) }), L0 = C.find(c => c.lifts), rooms = sv < 0.5 ? [] : {
    central: () => [mk("trash", "Trash room", L0.x - sv, sv), mk("electrical", "Electrical room", L0.x + L0.w, sv)],
    ends: () => [mk("service-W", "Trash and electrical", x0 + en, sv), mk("service-E", "Trash and electrical", x0 + W - en - sv, sv)],
    offset: () => [mk("service-W", "Trash and electrical", L0.x + L0.w, sv)]
  }[key]();
  // Space left for units
  const north = []; let a = x0; const names = ["N1", "N2", "N3", "N4", "N5", "N6"];
  // Narrow spaces are kept too: no unit fits there, and Blocking reports them as left over.
  for (const c of [...C, ...rooms, { x: x0 + W, w: 0 }].sort((p, q) => p.x - q.x)) { if (c.x - a > 0.1) north.push([a, c.x - a]); a = c.x + c.w; }
  const strips = up => {
    const S = { id: "S1", x: R3(x0), y: R3(y0 + up), w: R3(W), d: R3(sd - up), facade: "S" };
    return [...(S.d > 4 && !(up && single) ? [S] : []), ...north.map(([x, w], n) => ({ id: names[n], x: R3(x), y: R3(ny), w: R3(w), d: R3(sd), facade: "N" }))];
  };
  // Upper floors
  // If what is left on the street side is too shallow for units, upper floors keep only the rear units and the roof becomes a terrace.
  const up = Math.max(0, (s.upper || 0) - (i.setback_from === "line" ? i.street : 0)), single = up > 0 && sd - up < SHALLOW, upCut = single ? Math.max(up, sd - 1) : up;
  const base = W * depth, upper = W * (depth - upCut), limit = v.target_area / (i.counted / 100);
  let n = 0, z = 0, gross = 0, split = 0;
  while (n < 60) {
    const h = n ? i.floor_h : i.ground_h, isUp = z + h > (s.base_height || Infinity) + 1e-6, g = isUp ? upper : base;
    if (n && (z + h > v.max_height + 1e-6 || gross + g > limit + 1)) break;
    n++; z += h; gross += g; if (!isUp) split = n;
    if (z > v.max_height) break;
  }
  const plates = [], ring = rect(x0, y0, W, depth), all = strips(0);
  plates.push({ id: "T1", from: 1, to: 1, height: i.ground_h, ring: split ? ring : rect(x0, y0 + upCut, W, depth - upCut), strips: i.ground === "both" ? all : i.ground === "rear" ? all.filter(q => q.facade === "N") : [] });
  if (split > 1) plates.push({ id: "T2", from: 2, to: split, height: i.floor_h, ring, strips: all });
  if (n > Math.max(split, 1)) plates.push({ id: "T3", from: Math.max(split, 1) + 1, to: n, height: i.floor_h, ring: rect(x0, y0 + upCut, W, depth - upCut), strips: strips(upCut) });
  if (!split && i.ground === "both") plates[0].strips = strips(upCut);
  // Ground floor, street side: entrance in line with the elevators and the rooms a building needs.
  const zones = [], asked = [["bikes", "Bike room", i.bikes], ["laundry", "Laundry", i.laundry], ["holding", "Trash holding", i.holding], ["meters", "Meters and mechanical", i.meters]], zy = plates[0].ring[0][1], zd = cy - zy;
  let short = 0;
  if (i.ground !== "both" && zd >= 8) {
    const lw = Math.min(i.lobby, W), lm = C.filter(c => c.lifts).map(c => c.lift.x + c.lift.w / 2), mid = key === "ends" ? x0 + W / 2 : lm[0], lx = Math.min(x0 + W - lw, Math.max(x0, mid - lw / 2)), put = (id, name, x, w) => w > 0.01 && zones.push({ id, name, x: R3(x), y: R3(zy), w: R3(w), d: R3(zd), from: 1, to: 1 });
    put("lobby", "Entrance and lobby", lx, lw);
    // Two rooms on each side; one that does not fit goes to the other side.
    const left = [lx - x0, x0 + W - lx - lw], side2 = [[], []];
    asked.forEach((q, n) => { const own = n < 2 ? 0 : 1, to = left[own] >= q[2] - 1e-6 || left[1 - own] < q[2] ? own : 1 - own; side2[to].push(q); left[to] -= Math.min(q[2], left[to]); });
    for (const [dir, list, id] of [[-1, side2[0], "common-W"], [1, side2[1], "common-E"]]) {
      let room2 = dir < 0 ? lx - x0 : x0 + W - lx - lw, at = dir < 0 ? lx : lx + lw;
      const go = (id, name, w) => { put(id, name, dir < 0 ? at - w : at, w); at += dir * w; room2 -= w; };
      for (const [id, name, w] of list) { const g = Math.min(w, room2); short += w - g; go(id, name, g); }
      if (room2 > 0.01) go(id, "Common room", room2);
    }
  } else short = null;
  if (i.ground === "none") north.forEach(([x, w], n) => zones.push({ id: "rear-" + names[n], name: "Rear space " + (n + 1), x: R3(x), y: R3(ny), w: R3(w), d: R3(sd), from: 1, to: 1 }));
  for (const p of plates) p.gross = Math.round((p.ring[1][0] - p.ring[0][0]) * (p.ring[2][1] - p.ring[1][1]));
  // Measures along the corridor
  const mid = c => c.x + c.w / 2, S2 = C.filter(c => c.stairs).map(c => c.stair), stairs = S2.map(mid), lifts = C.filter(c => c.lifts).map(c => mid(c.lift)), far = P => { let m = 0; for (let t = 0; t <= 200; t++) m = Math.max(m, Math.min(...P.map(p => Math.abs(x0 + W * t / 200 - p)))); return m };
  const dead = Math.max(0, Math.min(...S2.map(c => c.x)) - x0, x0 + W - Math.max(...S2.map(c => c.x + c.w)));
  // Windows at the ends: an open side or a street.
  const onStreet = n => v.boundary.streets.some(q => q.edge === n), gapW = x0 - X0, gapE = X1 - x0 - W, open = [...(gapW > 0.5 || onStreet(3) ? ["W"] : []), ...(gapE > 0.5 || onStreet(1) ? ["E"] : [])];
  const useful = S => S.reduce((t, q) => t + (q.w > 6 ? q.w * q.d : 0), 0), atEnd = e => C.some(c => e === "W" ? c.x - x0 < 1 : x0 + W - c.x - c.w < 1), fl = p => p.to - p.from + 1;
  const facts = {
    unitShare: useful(all) / base * 100, whole: plates.reduce((t, p) => t + useful(p.strips) * fl(p), 0) / plates.reduce((t, p) => t + p.gross * fl(p), 0) * 100, lost: [...C, ...rooms].reduce((t, c) => t + c.w, 0), short, gapW, gapE,
    clear: n > split && upCut > 0 ? Math.max(0, Math.min(i.corridor, ny - (y0 + upCut + EXT))) : i.corridor, lift: far(lifts), dead,
    apart: Math.max(...stairs) - Math.min(...stairs), third: Math.hypot(W, depth) / 3, corners: open.reduce((t, e) => t + (atEnd(e) ? 1 : 2), 0),
    floors: n, height: z, gross, wall: split ? i.ground_h + (split - 1) * i.floor_h : 0, side, room, W, depth, front, sd, up: upCut, single, limit, zfa: gross * i.counted / 100, other, rear: Y1 - y0 - depth
  };
  return {
    key, facts, cores: C, first_volume: [...(split ? [{ from: 1, to: split, ring, counted: i.counted }] : []), ...(n > split ? [{ from: split + 1, to: n, ring: rect(x0, y0 + upCut, W, depth - upCut), counted: i.counted }] : [])],
    footprint: { ring, corridor: { x: R3(x0), y: R3(cy), w: R3(W), d: R3(i.corridor) }, strips: all, plates, open, rooms: [...rooms.map(q => ({ ...q, from: 1, to: n })), ...zones] }
  };
}

ArYe.stage("concept", {
  intro: "Decide where the building sits, how deep it is, and where people go up and down.",
  inputs: {
    scheme: { label: "Scheme", type: "select", options: Object.entries(SCHEMES).map(([k, s]) => [k, s[0]]), value: "central", show: () => false },
    depth: { label: "Building depth", unit: "ft", type: "number", min: 40, max: 75, step: 0.5, value: 58 },
    corridor: { label: "Corridor width", unit: "ft", type: "number", min: 4, max: 8, step: 0.25, value: 5.5 },
    street: { label: "Street wall, behind the front line", unit: "ft", type: "number", min: 0, max: 20, step: 0.5, value: 0 },
    setback_from: { label: "Upper setback measured from", type: "select", options: [["wall", "Street wall"], ["line", "Front line of the lot"]], value: "wall" },
    side: { label: "Open space at the side", unit: "ft", type: "number", min: 0, max: 40, step: 0.5, value: 12 },
    side_at: { label: "Side left open", type: "select", options: [["east", "East"], ["west", "West"], ["both", "Both, same width"]], value: "east" },
    end_bay: { label: "Units beyond the end stairs", unit: "ft", type: "number", min: 0, max: 70, step: 0.5, value: 30, show: i => i.scheme !== "ends" },
    ground: { label: "Ground floor", type: "select", options: [["rear", "Units at the rear only"], ["none", "No units"], ["both", "Units on both sides"]], value: "rear" },
    service: { label: "Trash and electrical rooms beside the elevators, width of each", unit: "ft", type: "number", min: 0, max: 12, step: 0.5, value: 7 },
    ground_h: { label: "Ground floor height", unit: "ft", type: "number", min: 9, max: 18, step: 0.25, value: 15 },
    floor_h: { label: "Typical floor height", unit: "ft", type: "number", min: 8.5, max: 12, step: 0.25, value: 10 },
    counted: { label: "Gross area that counts as ZFA", unit: "%", type: "number", min: 80, max: 100, step: 1, value: 95 },
    lobby: { label: "Entrance and lobby, width", unit: "ft", type: "number", min: 8, max: 60, step: 1, value: 24, show: i => i.ground !== "both" },
    bikes: { label: "Bike room, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 24, show: i => i.ground !== "both" },
    laundry: { label: "Laundry, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 18, show: i => i.ground !== "both" },
    holding: { label: "Trash holding, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 16, show: i => i.ground !== "both" },
    meters: { label: "Meters and mechanical, width", unit: "ft", type: "number", min: 0, max: 60, step: 1, value: 24, show: i => i.ground !== "both" }
  },
  compute(v, i) {
    const options = Object.keys(SCHEMES).map(k => scheme(k, v, i)), o = options.find(q => q.key === i.scheme), f = o.facts, checks = [], ft = x => R2(x) + " ft";
    const r = v.boundary.ring, xs = r.map(p => p[0]), ys = r.map(p => p[1]), box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    const area = Math.abs(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2), e = (v.boundary.streets[0] || {}).edge, a = r[e], b = r[(e + 1) % r.length], south = !!a && a[1] === Math.min(...ys) && b[1] === a[1];
    const add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source });
    if (Math.abs(area - box) > 1 || !south) add("Lot this code can handle", Math.abs(area - box) > 1 ? "Lot is not a rectangle" : "Street is not on the south edge", "Rectangle, street on the south edge", false, "Limit of this mockup");
    const line = i.setback_from === "line", rings = o.first_volume.map(q => q.ring), upper = rings.length > 1 ? rings[1] : null, off = (q, g) => q.side === "S" ? g[0][1] - q.at : q.side === "E" ? q.at - g[1][0] : q.side === "N" ? q.at - g[2][1] : g[0][0] - q.at;
    if (v.boundary.streets.length > 1) add("Second street front", "Its street wall and entrance are not designed yet", "", null, "Limit of this mockup");
    // Every other street needs its own front yard and upper setback; every side lot line, its side yard.
    for (const q of v.setbacks.sides || []) {
      if (q.side === "S") continue;
      if (q.street && q.need > 0) add("Front yard on " + q.street, ft(off(q, rings[0])), "At least " + ft(q.need), off(q, rings[0]) >= q.need - 1e-6, "Zoning analysis, to verify");
      if (q.street && upper && q.upper > 0) { const got = off(q, upper) - (line ? 0 : off(q, rings[0])); add("Setback above the base on " + q.street, ft(got), "At least " + ft(q.upper), got >= q.upper - 1e-6, "Zoning analysis, to verify. This code only steps back from the south street"); }
      if (!q.street && q.side !== "N" && q.need > 0) add("Side yard, " + (q.side === "E" ? "east" : "west"), ft(off(q, rings[0])), "At least " + ft(q.need), off(q, rings[0]) >= q.need - 1e-6, "Zoning analysis, to verify");
    }
    add("Building depth asked for", ft(i.depth), "Up to " + ft(f.room) + " between front line and rear yard", i.depth <= f.room + 1e-6, "Rear yard from zoning analysis, to verify");
    add("Rear yard", ft(f.rear), "At least " + ft(v.setbacks.rear || 0), f.rear >= (v.setbacks.rear || 0) - 1e-6, "Zoning analysis, to verify");
    if (i.side > f.side + 1e-6) add("Open space at the side", ft(f.side) + " possible", ft(i.side) + " asked for", false, "Building needs " + MIN_W + " ft of width");
    else add("Open space at the side", ft(f.side) + (i.side < (v.setbacks.side || 0) ? ", set by the side yard" : ""), v.setbacks.side ? "At least " + ft(v.setbacks.side) + "; minimum width of a side open area not loaded" : "Minimum width of a side open area not loaded", null, "Zoning Resolution, section to be added by the team");
    add("Building height", ft(f.height), "Up to " + ft(v.max_height), f.height <= v.max_height + 1e-6, "Zoning analysis, to verify");
    add("Street wall height", ft(f.wall), "Up to " + ft(v.setbacks.base_height || v.max_height), f.wall > 0 && f.wall <= (v.setbacks.base_height || v.max_height) + 1e-6, "Zoning analysis, to verify");
    if (o.first_volume.length > 1) add("Setback above the base, from the " + (i.setback_from === "line" ? "front line" : "street wall"), ft((i.setback_from === "line" ? i.street : 0) + f.up), "At least " + ft(v.setbacks.upper || 0), (i.setback_from === "line" ? i.street : 0) + f.up >= (v.setbacks.upper || 0) - 1e-6, "Zoning analysis, to verify");
    if (o.first_volume.length > 1 && i.setback_from === "line") add("Setback may be measured from the front line", ft(f.up) + " behind the street wall", "Team to confirm", null, "Zoning Resolution, section missing");
    if (o.first_volume.length > 1 && f.single) add("Street units above the setback", "None: the setback leaves less than " + SHALLOW + " ft", "Rear units only, with a street terrace", null, "Working rule of this mockup, to confirm");
    const N = x => Math.round(x).toLocaleString("en-US") + " sf";
    add("Zoning floor area of first volume", N(f.zfa) + " (" + i.counted + "% of " + N(f.gross) + " gross)", "Up to " + N(v.target_area), f.zfa <= v.target_area + 1, "Feasibility study. Percentage is an office assumption, to verify");
    add("Distance between the two stairs", ft(f.apart), "At least " + ft(f.third) + " (1/3 of the diagonal)", f.apart >= f.third, "NYC Building Code ch. 10, sprinklered building, to verify");
    add("Longest dead end in the corridor", ft(f.dead), "Limit not loaded", null, "NYC Building Code ch. 10, team to add");
    if (upper) add("Corridor width on the upper floors", ft(f.clear) + " clear", ft(i.corridor) + ", as asked for", f.clear >= i.corridor - 0.01, "Measured behind a 1 ft front wall. The upper setback reaches the corridor: make the building deeper, move the street wall back or review the setback");
    if (f.short === null) add("Entrance from the street", i.ground === "both" ? "None: units take the whole street side" : "None: no depth left for it", "An entrance and lobby", false, "Change the ground floor");
    else add("Ground floor rooms fit", f.short > 0.01 ? ft(f.short) + " of front missing" : "All placed", "All placed", f.short < 0.01, "Widths are office assumptions, to verify");
    add("Core sizes", "Stair " + STAIR + " ft, two elevators " + LIFT + " ft", "Not checked against code", null, "Sketch sizes of this mockup");
    return { footprint: o.footprint, cores: o.cores, first_volume: o.first_volume, options, checks };
  },
  revit(v, i, out) {
    const f = out.footprint, z = n => R3(n <= 0 ? 0 : i.ground_h + (n - 1) * i.floor_h), c = f.corridor, top = z(Math.max(...out.first_volume.map(q => q.to)));
    return [
      ...out.first_volume.map(q => ({ op: "mass", id: "concept.volume." + (q.from === 1 ? "base" : "upper"), name: "First volume, floors " + q.from + "-" + q.to, ring: q.ring, z0: z(q.from - 1), z1: z(q.to) })),
      { op: "line", id: "concept.corridor", style: "corridor", ring: rect(c.x, c.y, c.w, c.d) },
      ...out.cores.map(q => ({ op: "mass", id: "concept." + q.id, name: "Core " + q.id.slice(5), ring: rect(q.x, q.y, q.w, q.d), z0: 0, z1: top }))
    ];
  },
  render(el, ctx) {
    const { v, i, out, U } = ctx, A = v.boundary.ring;
    const ft = x => U.n(x, 1) + " ft";
    const plan = (o, big) => {
      const xs = A.map(p => p[0]), ys = A.map(p => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
      const Wd = big ? 900 : 300, m = big ? [54, 40, 20, 46] : [2, 2, 2, 2], s = (Wd - m[0] - m[2]) / (X1 - X0), H = (Y1 - Y0) * s + m[1] + m[3], X = x => R2(m[0] + (x - X0) * s), Y = y => R2(m[1] + (Y1 - y) * s);
      const box = (q, fill, x = "") => `<rect x="${X(q.x)}" y="${Y(q.y + q.d)}" width="${R2(q.w * s)}" height="${R2(q.d * s)}" fill="${fill}" ${x}/>`, tx = (x, y, t, o2 = "") => `<text x="${R2(x)}" y="${R2(y)}" font-size="14" text-anchor="middle" ${o2}>${U.esc(t)}</text>`;
      const f = o.footprint, c = f.corridor, b = { x: f.ring[0][0], y: f.ring[0][1], w: f.ring[1][0] - f.ring[0][0], d: f.ring[2][1] - f.ring[1][1] }, last = o.first_volume[o.first_volume.length - 1], uy = last.ring[0][1], ru = Y1 - (v.setbacks.rear || 0);
      let g = `<rect x="${X(X0)}" y="${Y(Y1)}" width="${R2((X1 - X0) * s)}" height="${R2((Y1 - Y0) * s)}" fill="var(--fill)"/><polygon points="${A.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="1" stroke-dasharray="${big ? "10 4 2 4" : "5 3"}"/>`;
      g += [...f.strips, ...f.rooms.filter(q => q.to > 1)].map(q => box(q, q.name ? "var(--mass2)" : "var(--mass1)", 'stroke="var(--ink)" stroke-width="1"')).join("") + box(c, "var(--bg)", 'stroke="var(--ink)" stroke-width="1"') + o.cores.map(q => box(q, "var(--core)")).join("") + box(b, "none", `stroke="var(--ink)" stroke-width="${big ? 3 : 2}"`);
      if (uy > b.y + 0.1) g += `<path d="M${X(b.x)} ${Y(uy)}H${X(b.x + b.w)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
      if (big) {
        if (v.setbacks.rear) g += `<path d="M${X(X0)} ${Y(ru)}H${X(X1)}" stroke="var(--soft)" stroke-dasharray="3 4"/>`;
        g += tx(X((X0 + X1) / 2), Y((Y1 + Math.max(ru, b.y + b.d)) / 2) + 5, "Rear yard, " + ft(Y1 - b.y - b.d)) + tx(X((X0 + X1) / 2), H - 6, (v.boundary.streets[0] || {}).name || "Street") + tx(X(b.x + b.w / 2), Y(c.y + c.d / 2) + 5, "Corridor " + ft(c.d));
        g += f.strips.map(q => tx(X(q.x + q.w / 2), Y(q.y + q.d / 2) + (q.facade === "S" ? 24 : 5), q.w * s > 170 ? "Units " + ft(q.w) + " x " + ft(q.d) : q.w * s > 44 ? ft(q.w) : "")).join("");
        g += f.rooms.filter(q => q.to > 1 && q.w * s > 15).map(q => `<text transform="translate(${R2(+X(q.x + q.w / 2) + 5)} ${Y(q.y + q.d / 2)}) rotate(-90)" font-size="13" text-anchor="middle">${q.d * s > 150 ? q.name : q.d * s > 80 ? q.name.split(" ")[0] : ""}</text>`).join("");
        g += o.cores.map(q => q.w * s < 30 ? "" : [q.lifts && "Elev.", q.stairs && "Stair"].filter(Boolean).map((t, k, L) => `<text x="${X(q.x + q.w / 2)}" y="${Y(q.y + q.d / 2) + 5 + (k - (L.length - 1) / 2) * 17}" font-size="14" text-anchor="middle" style="fill:var(--bg)">${t}</text>`).join("")).join("");
        if (uy > b.y + 0.1) g += tx(X(b.x + b.w / 2), Y(uy) + 19, (cur.facts.single ? "Upper floors stop at the corridor" : "Upper floors start here"), "");
        const dy = Y(Y1) - 16, dx = X(X0) - 16;
        g += `<path d="M${X(b.x)} ${dy}H${X(b.x + b.w)}M${X(b.x)} ${dy - 5}v10M${X(b.x + b.w)} ${dy - 5}v10M${dx} ${Y(b.y)}V${Y(b.y + b.d)}M${dx - 5} ${Y(b.y)}h10M${dx - 5} ${Y(b.y + b.d)}h10" stroke="var(--ink)" fill="none"/>` + tx(X(b.x + b.w / 2), dy - 8, ft(b.w)) + `<text transform="translate(${dx - 9} ${Y(b.y + b.d / 2)}) rotate(-90)" font-size="14" text-anchor="middle">${ft(b.d)}</text>`;
      }
      return `<svg viewBox="0 0 ${Wd} ${R2(H)}" role="img" aria-label="${SCHEMES[o.key][0]} plan" style="width:100%;${big ? "min-width:800px" : ""}">${g}</svg>`;
    };
    const cur = out.options.find(o => o.key === i.scheme), rows = [["For units on a typical floor, before walls", f => U.n(f.unitShare) + "%"], ["For units in the whole building, before walls", f => U.n(f.whole) + "%"], ["Longest walk to an elevator", f => ft(f.lift)], ["Longest dead end", f => ft(f.dead)], ["Rear front used by cores and service rooms", f => ft(f.lost)], ["Unit corners with windows on two sides", f => f.corners + " of 4"]];
    el.innerHTML = `<div class="cards">` + out.options.map(o => { const on = o === cur; return `<div class="card${on ? " on" : ""}"><h3>${SCHEMES[o.key][0]}</h3>${plan(o)}<p class="grow">${SCHEMES[o.key][1]}</p><table>${rows.map(([n, g]) => `<tr><td>${n}</td><td>${g(o.facts)}</td></tr>`).join("")}</table><button class="btn${on ? " main" : ""}" data-scheme="${o.key}" aria-pressed="${on}">${on ? "Selected" : "Choose"}</button></div>`; }).join("") + `</div>
      <h3 class="sub">${SCHEMES[cur.key][0]} on the lot</h3><div class="scroll" tabindex="0" role="group" aria-label="Plan, scrolls sideways on small screens">${plan(cur, 1)}</div>
      <p class="note">${cur.facts.floors} floors, ${ft(cur.facts.height)} tall, ${U.n(cur.facts.gross)} sf gross (feasibility estimated ${U.n(v.floor_estimate, 1)} floors). ${out.first_volume.length > 1 ? `Floors ${out.first_volume[1].from} to ${out.first_volume[1].to} step back from the street${cur.facts.single ? ", with units only at the rear" : ""}.` : "No floor needs the upper setback."} ${out.footprint.open.length ? "The corridor ends in a window at the open side." : "Side walls are on the lot line, so the corridor has no windows."}</p>`;
    el.querySelectorAll("[data-scheme]").forEach(b => b.onclick = () => ctx.set("scheme", b.dataset.scheme));
  }
});
