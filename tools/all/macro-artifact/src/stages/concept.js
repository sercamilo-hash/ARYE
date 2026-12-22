// Concept: footprint, corridor and cores. Rectangular lot, street on the south edge, double-loaded corridor.
const R3 = x => Math.round(x * 1000) / 1000, R2 = x => Math.round(x * 100) / 100;
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].map(p => p.map(R3));
const STAIR = 10, LIFT = 18, END = 17, FULL = 24, MIN_W = 45, SHALLOW = 16;
const SCHEMES = {
  central: ["Central core", "Elevators in the middle, a stair near each end. Short walks and four corners for homes. Three pieces to build."],
  ends: ["Two end cores", "One elevator and one stair at each end. No dead ends and one long run of homes. The two rear corners go to the cores."],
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
  const e = Math.max(0, Math.min(i.end_bay, key === "central" ? (W - li - 2 * st) / 2 : (W - fu - st) / 2));
  const C = {
    central: [["W", e, st, 1, 0], ["C", (W - li) / 2, li, 0, 2], ["E", W - e - st, st, 1, 0]],
    ends: [["W", 0, en, 1, 1], ["E", W - en, en, 1, 1]],
    offset: [["W", e, fu, 1, 2], ["E", W - e - st, st, 1, 0]]
  }[key].map(([id, a, w, stairs, lifts]) => ({ id: "core-" + id, x: R3(x0 + a), y: R3(ny), w: R3(w), d: R3(sd), stairs, lifts }));
  // Space left for units
  const north = []; let a = x0; const names = ["N1", "N2", "N3", "N4"];
  for (const c of [...C, { x: x0 + W, w: 0 }]) { if (c.x - a > 6) north.push([a, c.x - a]); a = c.x + c.w; }
  const strips = up => {
    const S = { id: "S1", x: R3(x0), y: R3(y0 + up), w: R3(W), d: R3(sd - up), facade: "S" };
    return [...(S.d > 4 && !(up && single) ? [S] : []), ...north.map(([x, w], n) => ({ id: names[n], x: R3(x), y: R3(ny), w: R3(w), d: R3(sd), facade: "N" }))];
  };
  // Upper floors
  // If what is left on the street side is too shallow for homes, upper floors keep only the rear homes and the roof becomes a terrace.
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
  for (const p of plates) p.gross = Math.round((p.ring[1][0] - p.ring[0][0]) * (p.ring[2][1] - p.ring[1][1]));
  // Measures along the corridor
  const mid = c => c.x + c.w / 2, stairs = C.filter(c => c.stairs).map(mid), lifts = C.filter(c => c.lifts).map(mid), far = P => { let m = 0; for (let t = 0; t <= 200; t++) m = Math.max(m, Math.min(...P.map(p => Math.abs(x0 + W * t / 200 - p)))); return m };
  const dead = Math.max(0, Math.min(...C.filter(c => c.stairs).map(c => c.x)) - x0, x0 + W - Math.max(...C.filter(c => c.stairs).map(c => c.x + c.w)));
  const facts = {
    unitShare: all.reduce((t, q) => t + q.w * q.d, 0) / base * 100, lost: C.reduce((t, c) => t + c.w, 0), lift: far(lifts), dead,
    apart: Math.max(...stairs) - Math.min(...stairs), third: Math.hypot(W, depth) / 3, corners: 4 - (C[0].x - x0 < 1 ? 1 : 0) - (x0 + W - C[C.length - 1].x - C[C.length - 1].w < 1 ? 1 : 0),
    floors: n, height: z, gross, wall: split ? i.ground_h + (split - 1) * i.floor_h : 0, side, room, W, depth, front, sd, up: upCut, single, limit, zfa: gross * i.counted / 100, other, rear: Y1 - y0 - depth
  };
  return {
    key, facts, cores: C, first_volume: [...(split ? [{ from: 1, to: split, ring }] : []), ...(n > split ? [{ from: split + 1, to: n, ring: rect(x0, y0 + upCut, W, depth - upCut) }] : [])],
    footprint: { ring, corridor: { x: R3(x0), y: R3(cy), w: R3(W), d: R3(i.corridor) }, strips: all, plates, open: [...((two || i.side_at === "west" ? side : other) > 0.5 ? ["W"] : []), ...((two || i.side_at === "east" ? side : other) > 0.5 ? ["E"] : [])] }
  };
}

ArYe.stage("concept", {
  intro: "Decide where the building sits, how deep it is, and where people go up and down.",
  inputs: {
    scheme: { label: "Scheme", type: "select", options: Object.entries(SCHEMES).map(([k, s]) => [k, s[0]]), value: "central" },
    depth: { label: "Building depth", unit: "ft", type: "number", min: 40, max: 75, step: 0.5, value: 58 },
    corridor: { label: "Corridor width", unit: "ft", type: "number", min: 4, max: 8, step: 0.25, value: 5.5 },
    street: { label: "Street wall, behind the front line", unit: "ft", type: "number", min: 0, max: 20, step: 0.5, value: 0 },
    setback_from: { label: "Upper setback measured from", type: "select", options: [["wall", "Street wall"], ["line", "Front line of the lot"]], value: "wall" },
    side: { label: "Open space at the side", unit: "ft", type: "number", min: 0, max: 40, step: 0.5, value: 12 },
    side_at: { label: "Side left open", type: "select", options: [["east", "East"], ["west", "West"], ["both", "Both, same width"]], value: "east" },
    end_bay: { label: "Homes beyond the end stairs", unit: "ft", type: "number", min: 0, max: 70, step: 0.5, value: 39.5 },
    ground: { label: "Ground floor", type: "select", options: [["rear", "Common rooms on street, homes at rear"], ["none", "No homes"], ["both", "Homes on both sides"]], value: "rear" },
    ground_h: { label: "Ground floor height", unit: "ft", type: "number", min: 9, max: 18, step: 0.25, value: 15 },
    floor_h: { label: "Typical floor height", unit: "ft", type: "number", min: 8.5, max: 12, step: 0.25, value: 10 },
    counted: { label: "Gross area that counts as ZFA", unit: "%", type: "number", min: 80, max: 100, step: 1, value: 95 }
  },
  compute(v, i) {
    const options = Object.keys(SCHEMES).map(k => scheme(k, v, i)), o = options.find(q => q.key === i.scheme), f = o.facts, checks = [], ft = x => R2(x) + " ft";
    const r = v.boundary.ring, xs = r.map(p => p[0]), ys = r.map(p => p[1]), box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    const area = Math.abs(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2), e = (v.boundary.streets[0] || {}).edge, a = r[e], b = r[(e + 1) % r.length], south = !!a && a[1] === Math.min(...ys) && b[1] === a[1];
    const add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source });
    if (Math.abs(area - box) > 1 || !south) add("Lot this code can handle", Math.abs(area - box) > 1 ? "Lot is not a rectangle" : "Street is not on the south edge", "Rectangle, street on the south edge", false, "Limit of this mockup");
    if (v.boundary.streets.length > 1) add("Second street front", "Only the south street is used", "", null, "Limit of this mockup");
    add("Building depth asked for", ft(i.depth), "Up to " + ft(f.room) + " between front line and rear yard", i.depth <= f.room + 1e-6, "Rear yard from zoning analysis, to verify");
    add("Rear yard", ft(f.rear), "At least " + ft(v.setbacks.rear || 0), f.rear >= (v.setbacks.rear || 0) - 1e-6, "Zoning analysis, to verify");
    if (i.side > f.side + 1e-6) add("Open space at the side", ft(f.side) + " possible", ft(i.side) + " asked for", false, "Building needs " + MIN_W + " ft of width");
    else add("Open space at the side", ft(f.side) + (i.side < (v.setbacks.side || 0) ? ", set by the side yard" : ""), v.setbacks.side ? "At least " + ft(v.setbacks.side) + "; minimum width of a side open area not loaded" : "Minimum width of a side open area not loaded", null, "Zoning Resolution, section to be added by the team");
    add("Building height", ft(f.height), "Up to " + ft(v.max_height), f.height <= v.max_height + 1e-6, "Zoning analysis, to verify");
    add("Street wall height", ft(f.wall), "Up to " + ft(v.setbacks.base_height || v.max_height), f.wall > 0 && f.wall <= (v.setbacks.base_height || v.max_height) + 1e-6, "Zoning analysis, to verify");
    if (o.first_volume.length > 1) add("Setback above the base, from the " + (i.setback_from === "line" ? "front line" : "street wall"), ft((i.setback_from === "line" ? i.street : 0) + f.up), "At least " + ft(v.setbacks.upper || 0), (i.setback_from === "line" ? i.street : 0) + f.up >= (v.setbacks.upper || 0) - 1e-6, "Zoning analysis, to verify");
    if (o.first_volume.length > 1 && i.setback_from === "line") add("Setback may be measured from the front line", ft(f.up) + " behind the street wall", "Team to confirm", null, "Zoning Resolution, section missing");
    if (o.first_volume.length > 1 && f.single) add("Street homes above the setback", "None: the setback leaves less than " + SHALLOW + " ft", "Rear homes only, with a street terrace", null, "Working rule of this mockup, to confirm");
    const N = x => Math.round(x).toLocaleString("en-US") + " sf";
    add("Zoning floor area of first volume", N(f.zfa) + " (" + i.counted + "% of " + N(f.gross) + " gross)", "Up to " + N(v.target_area), f.zfa <= v.target_area + 1, "Feasibility study. Percentage is an office assumption, to verify");
    add("Distance between the two stairs", ft(f.apart), "At least " + ft(f.third) + " (1/3 of the diagonal)", f.apart >= f.third, "NYC Building Code ch. 10, sprinklered building, to verify");
    add("Longest dead end in the corridor", ft(f.dead), "Limit not loaded", null, "NYC Building Code ch. 10, team to add");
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
      g += f.strips.map(q => box(q, "var(--br1)", 'stroke="var(--ink)" stroke-width="1"')).join("") + box(c, "var(--bg)", 'stroke="var(--ink)" stroke-width="1"') + o.cores.map(q => box(q, "var(--core)")).join("") + box(b, "none", `stroke="var(--ink)" stroke-width="${big ? 3 : 2}"`);
      if (uy > b.y + 0.1) g += `<path d="M${X(b.x)} ${Y(uy)}H${X(b.x + b.w)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
      if (big) {
        if (v.setbacks.rear) g += `<path d="M${X(X0)} ${Y(ru)}H${X(X1)}" stroke="var(--soft)" stroke-dasharray="3 4"/>`;
        g += tx(X((X0 + X1) / 2), Y((Y1 + Math.max(ru, b.y + b.d)) / 2) + 5, "Rear yard, " + ft(Y1 - b.y - b.d)) + tx(X((X0 + X1) / 2), H - 6, (v.boundary.streets[0] || {}).name || "Street") + tx(X(b.x + b.w / 2), Y(c.y + c.d / 2) + 5, "Corridor " + ft(c.d));
        g += f.strips.map(q => tx(X(q.x + q.w / 2), Y(q.y + q.d / 2) + (q.facade === "S" ? -8 : 5), q.w * s > 130 ? "Homes " + ft(q.w) + " x " + ft(q.d) : ft(q.w))).join("");
        g += o.cores.map(q => q.w * s < 30 ? "" : [q.lifts && (q.lifts > 1 ? "Lifts" : "Lift"), q.stairs && "Stair"].filter(Boolean).map((t, k, L) => `<text x="${X(q.x + q.w / 2)}" y="${Y(q.y + q.d / 2) + 5 + (k - (L.length - 1) / 2) * 17}" font-size="14" text-anchor="middle" style="fill:var(--bg)">${t}</text>`).join("")).join("");
        if (uy > b.y + 0.1) g += tx(X(b.x + b.w / 2), Y(uy) - 7, "Upper floors start here", "");
        const dy = Y(Y1) - 16, dx = X(X0) - 16;
        g += `<path d="M${X(b.x)} ${dy}H${X(b.x + b.w)}M${X(b.x)} ${dy - 5}v10M${X(b.x + b.w)} ${dy - 5}v10M${dx} ${Y(b.y)}V${Y(b.y + b.d)}M${dx - 5} ${Y(b.y)}h10M${dx - 5} ${Y(b.y + b.d)}h10" stroke="var(--ink)" fill="none"/>` + tx(X(b.x + b.w / 2), dy - 8, ft(b.w)) + `<text transform="translate(${dx - 9} ${Y(b.y + b.d / 2)}) rotate(-90)" font-size="14" text-anchor="middle">${ft(b.d)}</text>`;
      }
      return `<svg viewBox="0 0 ${Wd} ${R2(H)}" role="img" aria-label="${SCHEMES[o.key][0]} plan" style="width:100%;${big ? "min-width:800px" : ""}">${g}</svg>`;
    };
    const cur = out.options.find(o => o.key === i.scheme), rows = [["Floor left for homes", f => U.n(f.unitShare) + "%"], ["Longest walk to an elevator", f => ft(f.lift)], ["Longest dead end", f => ft(f.dead)], ["Rear front used by cores", f => ft(f.lost)], ["Corners free for homes", f => f.corners + " of 4"]];
    el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:18px">` + out.options.map(o => { const on = o === cur; return `<div style="border:${on ? "3px solid var(--blue)" : "1.5px solid var(--line)"};padding:14px;display:flex;flex-direction:column;gap:10px"><h3>${SCHEMES[o.key][0]}</h3>${plan(o)}<p style="font-size:14px;flex:1">${SCHEMES[o.key][1]}</p><table>${rows.map(([n, g]) => `<tr><td style="padding:5px 8px 5px 0;font-size:14px">${n}</td><td style="padding:5px 0;font-size:14px;text-align:right;white-space:nowrap;font-weight:600">${g(o.facts)}</td></tr>`).join("")}</table><button class="btn${on ? " main" : ""}" data-scheme="${o.key}" aria-pressed="${on}">${on ? "Selected" : "Choose"}</button></div>`; }).join("") + `</div>
      <h3 style="margin:28px 0 10px">${SCHEMES[cur.key][0]} on the lot</h3><div class="scroll" tabindex="0" role="group" aria-label="Plan, scrolls sideways on small screens">${plan(cur, 1)}</div>
      <p class="note">${cur.facts.floors} floors, ${ft(cur.facts.height)} tall, ${U.n(cur.facts.gross)} sf gross (feasibility estimated ${U.n(v.floor_estimate, 1)} floors). ${out.first_volume.length > 1 ? `Floors ${out.first_volume[1].from} to ${out.first_volume[1].to} step back from the street${cur.facts.single ? ", with homes only at the rear" : ""}.` : "No floor needs the upper setback."} ${out.footprint.open.length ? "The corridor ends in a window at the open side." : "Side walls are on the lot line, so the corridor has no windows."}</p>`;
    el.querySelectorAll("[data-scheme]").forEach(b => b.onclick = () => ctx.set("scheme", b.dataset.scheme));
  }
});
