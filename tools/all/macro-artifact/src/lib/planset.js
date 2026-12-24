// Overall floor plans: every floor with the layout chosen for each unit. One drawing, made once as simple pieces,
// goes to the page, to a PDF at scale and to the plan of all the buildings together. Pure, except panel().
const PlanSet = (() => {
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, PI = Math.PI, EXT = 1, COR = 0.5;
  const RGB = { studio: [.984, .984, .925], br1: [.925, .98, .98], br2: [.984, .925, .925], br3: [.925, .98, .925], bg: [1, 1, 1], fill: [.96, .96, .96], core: [.463, .463, .463], spare: [.725, .725, .7], ink: [.07, .07, .07], soft: [.45, .45, .45], line: [.75, .75, .75] };
  const span = f => f.from === f.to ? `Floor ${f.from}` : `Floors ${f.from}-${f.to}`, area = r => Math.abs(r.reduce((t, a, k) => { const b = r[(k + 1) % r.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const box = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]], mid = r => { const X = r.map(p => p[0]), Y = r.map(p => p[1]); return [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2]; };
  const plateOf = (v, f) => v.footprint.plates.find(p => p.id === f.type_id), laneOf = (v, f) => f.corridor || plateOf(v, f).corridor || v.footprint.corridor;
  // The inside of a service or ground floor room, as Blocking sends it to Revit.
  function roomRing(v, f, q) {
    const B = plateOf(v, f).box, half = 1 / 3, s = q.y < laneOf(v, f).y; if (q.inner) return q.inner;
    if (q.pieces) return Outline.ring(Outline.inner(q.pieces, half, half, () => s ? EXT : COR, () => s ? COR : EXT));
    const a = q.x + (Math.abs(q.x - B.x0) < 0.01 ? EXT : half), b = q.x + q.w - (Math.abs(q.x + q.w - B.x1) < 0.01 ? EXT : half), lane = laneOf(v, f), flat = Math.abs(q.y - lane.y) < 0.01 && Math.abs(q.d - lane.d) < 0.01, c = q.y + (flat ? 0 : s ? EXT : COR), d = q.y + q.d - (flat ? 0 : s ? COR : EXT);
    return b - a < 0.5 || d - c < 0.5 ? null : box(a, c, b - a, d - c);
  }
  const roomsAt = (v, f) => (v.units.rooms || []).filter(q => q.from <= f.from && q.to >= f.to);
  const typeOf = (v, f, u) => v.unit_types?.units[f.type_id + "." + u.id]?.name || U.types[u.type];

  // The pieces of one floor, in feet of the building. deep: how much of each unit is drawn.
  function pieces(v, f, o = {}) {
    const L = [], plate = plateOf(v, f), lane = laneOf(v, f), add = (k, p, q = {}) => L.push({ k, p, ...q }), poly = (p, fill, q) => p && add("poly", p, { fill, ...q }), line = (p, lw = 0.5, c = "ink", q) => add("line", p, { lw, c, ...q }), text = (at, t, s, q) => add("text", [at], { t, s, ...q });
    poly(plate.ring, "core", { line: "ink", lw: 1 });
    if (f.drawn) { if (lane.inner) poly(lane.inner, "bg"); } else for (const w of [lane, ...(v.footprint.wings || []).map(q => q.corridor)]) if (w) { // the outside wall closes a corridor that reaches the facade
      const out = (x, y) => inside(plate.ring, [x, y]) ? 0 : EXT, cx = w.x + w.w / 2, cy = w.y + w.d / 2, l = out(w.x - 0.1, cy), r = out(w.x + w.w + 0.1, cy), d = out(cx, w.y - 0.1), u = out(cx, w.y + w.d + 0.1); poly(box(w.x + l, w.y + d, w.w - l - r, w.d - d - u), "bg"); }
    for (const q of f.spare || []) poly(q.pieces ? Outline.ring(q.pieces) : box(q.x, q.y, q.w, q.d), "spare");
    for (const q of roomsAt(v, f)) { const r = roomRing(v, f, q); if (!r) continue; const net = q.net || area(r); poly(r, "fill", { tip: `${q.name}\nInside: ${U.n(net)} sf` }); const m = q.pieces || r.length > 4 ? wide(r) : { at: mid(r), w: Math.max(...r.map(p => p[0])) - Math.min(...r.map(p => p[0])), d: Math.max(...r.map(p => p[1])) - Math.min(...r.map(p => p[1])) }; text(m.at, q.name, 9, { b: 1, w: m.w, d: m.d, wrap: 1, sub: `${U.n(net)} sf` }); }
    for (const u of f.units) unit(v, f, u);
    for (const c of v.cores) core(c);
    line([...plate.ring, plate.ring[0]], 1.4);
    return L;

    function unit(v, f, u) {
      if (u.drawn) { L.push(...Drawn.pieces(u, typeOf(v, f, u), o)); return poly(u.outline, null, { hit: { u: u.id, n: typeOf(v, f, u) }, tip: [`${typeOf(v, f, u)}, unit ${u.id}`, `Net area: ${U.n(u.net)} sf`, ...Drawn.words(u)].join("\n") }); }
      const inner = ArYe.unitRing(u, true, lane.x, lane.x + lane.w), l = Types.layout(v, f, u), P = Types.plan(u, l), F = P.F, at = (a, b) => { const q = F.out({ a, b, w: 0, d: 0 }); return [q.x, q.y]; }, rc = q => [at(q.a, q.b), at(q.a + q.w, q.b), at(q.a + q.w, q.b + q.d), at(q.a, q.b + q.d)], name = typeOf(v, f, u), slant = !!u.pieces && !u.edited, live = q => ["live", "bed", "cook"].includes(q.kind), who = { u: u.id, n: name };
      if (!P.R.length || slant) poly(inner, u.type);
      for (const q of P.free) poly(rc({ ...q, w: q.w + 0.05 }), "spare", { clip: inner });
      for (const q of P.R) poly(rc(q), live(q) ? u.type : "bg", { ...(slant ? { line: "core", lw: 1.2, clip: inner } : {}) });
      for (const d of P.doors) poly(rc(d.v ? { a: d.at - d.gap / 2 - 0.03, w: d.gap + 0.06, b: d.s, d: d.e - d.s } : { a: d.s, w: d.e - d.s, b: d.at - d.gap / 2 - 0.03, d: d.gap + 0.06 }), "bg", { door: d.kind });
      for (const q of P.R) if (live(q) && q.kind !== "cook" && q.name && q.b < 0.3 && q.w > 4) { const at0 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(k => q.a + q.w * k / 12).filter(a => !inside(plate.ring, at(a, -1.2 - Math.max(0, q.b)))), lo = Math.min(...at0) + 0.3, hi = Math.max(...at0) - 0.3, long = Math.min(q.w * 0.6, hi - lo), c = Math.min(hi - long / 2, Math.max(lo + long / 2, q.a + q.w / 2)); if (!(long > 2)) continue; const g = { a: c - long / 2, w: long }; poly(rc({ ...g, b: -0.99, d: 0.98 }), "bg", { line: "ink", lw: 0.4, window: 1 }); line([at(g.a, -0.5), at(g.a + g.w, -0.5)], 0.5); }
      if (o.furniture !== false) for (const q of P.things) poly(rc(q), "bg", { line: "spare", lw: 0.6, thing: 1 });
      for (const d of P.doors) { if (d.kind === "closet") line(d.v ? [at(d.at, d.s), at(d.at, d.e)] : [at(d.s, d.at), at(d.e, d.at)], 0.4, "soft"); if (!d.swing) continue;
        const q = d.swing, w = q.w, lo = d.v ? q.a > d.at - 0.1 : q.b > d.at - 0.1, h = d.hinge ? 1 : 0, K = d.v ? [[lo ? q.a : q.a + w, h ? q.b + w : q.b], [lo ? q.a + w : q.a, h ? q.b + w : q.b], [lo ? q.a : q.a + w, h ? q.b : q.b + w]] : [[h ? q.a + w : q.a, lo ? q.b : q.b + w], [h ? q.a + w : q.a, lo ? q.b + w : q.b], [h ? q.a : q.a + w, lo ? q.b : q.b + w]], [O, tip, end] = K, arc = [O, tip]; for (let k = 1; k <= 8; k++) { const t = k / 8 * PI / 2; arc.push([O[0] + (tip[0] - O[0]) * Math.cos(t) + (end[0] - O[0]) * Math.sin(t), O[1] + (tip[1] - O[1]) * Math.cos(t) + (end[1] - O[1]) * Math.sin(t)]); } line(arc.map(p => at(...p)), 0.4, "soft"); }
      // The name of the unit goes in its largest living space; the rooms are named where the name fits.
      const main = [...P.R].filter(live).sort((a, b) => (/^Living/.test(b.name) - /^Living/.test(a.name)) || b.w * b.d - a.w * a.d)[0], size = q => { const r = rc(q), X = r.map(p => p[0]), Y = r.map(p => p[1]); return { at: mid(r), w: Math.max(...X) - Math.min(...X), d: Math.max(...Y) - Math.min(...Y) }; };
      const clear = m => o.furniture === false ? m : PlanSet.clear(m, P.things.map(size));
      if (main) { const m = clear(size(main)); text(m.at, name, 10, { b: 1, w: m.w, d: m.d, sub: `${U.n(u.net)} sf`, unit: 1, back: u.type, alt: SHORT[u.type] }); } else { const m = wide(inner); text(m.at, name, 10, { b: 1, w: m.w, d: m.d, sub: `${U.n(u.net)} sf`, unit: 1, back: u.type, alt: SHORT[u.type] }); }
      if (o.names !== false) for (const q of P.R) if (q.name && q !== main) { const m = clear(size(q)); text(m.at, q.name === "Living and sleeping" ? "Living" : q.name, 7.5, { w: m.w, d: m.d, sub: q.kind === "closet" || q.kind === "hall" || Math.min(q.w, q.d) < 3 ? "" : `${r1(q.w)} x ${r1(q.d)}`, back: live(q) ? u.type : "bg", room: 1 }); }
      const rooms = P.R.filter(q => q.name && q.kind !== "closet" && q.kind !== "hall").map(q => `${q.name}: ${r1(q.w)} x ${r1(q.d)} ft`);
      poly(ArYe.unitRing(u), null, { hit: who, tip: [`${name}, unit ${u.id}`, `Net area: ${U.n(u.net)} sf`, ...rooms].join("\n") });
    }
    // Stairs with their steps, elevators with their cabs. Walls 10 in, as the office draws them.
    function core(c) {
      const W = 0.6, S = c.stair || (c.stairs && !c.lifts ? c : null), E = c.lift || (c.lifts && !c.stairs ? c : null); poly(box(c.x, c.y, c.w, c.d), "core");
      if (S) { const x = S.x + W, y = S.y + W, w = S.w - 2 * W, d = S.d - 2 * W, along = w >= d, l = along ? w : d, t = along ? d : w, P = (a, b) => along ? [x + a, y + b] : [x + b, y + a]; poly(box(x, y, w, d), "bg", { tip: `${c.stairs > 1 ? c.stairs + " stairs" : "Stair"}\n${r1(S.w)} x ${r1(S.d)} ft` }); const land = Math.min(4, l * 0.22); for (let a = land; a <= l - land + 0.01; a += 11 / 12) line([P(a, 0), P(a, t)], 0.35, "soft"); line([P(land, t / 2), P(l - land, t / 2)], 1, "ink"); }
      if (E) { const n = Math.max(1, c.lifts || 1), along = E.w >= E.d || n === 1, l = (along ? E.w : E.d) - W, each = l / n, t = (along ? E.d : E.w) - 2 * W; for (let k = 0; k < n; k++) { const a = W + k * each, q = along ? [E.x + a, E.y + W, each - W, t] : [E.x + W, E.y + a, t, each - W], r = box(...q); poly(r, "bg", { tip: `Elevator ${k + 1} of ${n}\nShaft ${r1(q[2])} x ${r1(q[3])} ft` }); line([r[0], r[2]], 0.4, "soft"); line([r[1], r[3]], 0.4, "soft"); } }
    }
  }
  const SHORT = { studio: "Stu", br1: "1BR", br2: "2BR", br3: "3BR" };
  const inside = (r, [x, y]) => r.reduce((o, a, k) => { const b = r[(k + 1) % r.length]; return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
  // The widest place inside a room that no furniture takes, for its name.
  const clear = (m, all) => { const T = all.filter(t => Math.abs(t.at[0] - m.at[0]) < (t.w + m.w) / 2 && Math.abs(t.at[1] - m.at[1]) < (t.d + m.d) / 2); let best = m, most = 0; const X = [m.at[0] - m.w / 2, m.at[0] + m.w / 2, ...T.flatMap(t => [t.at[0] - t.w / 2, t.at[0] + t.w / 2])].filter(x => Math.abs(x - m.at[0]) <= m.w / 2 + 0.01).sort((a, b) => a - b), Y = [m.at[1] - m.d / 2, m.at[1] + m.d / 2, ...T.flatMap(t => [t.at[1] - t.d / 2, t.at[1] + t.d / 2])].filter(y => Math.abs(y - m.at[1]) <= m.d / 2 + 0.01).sort((a, b) => a - b); for (const x0 of X) for (const x1 of X) for (const y0 of Y) for (const y1 of Y) { const w = x1 - x0, d = y1 - y0; if (w < 3 || d < 1.8) continue; const v = Math.min(w, 7) * Math.min(d, 4) + w * d / 200; if (v > most && !T.some(t => t.at[0] - t.w / 2 < x1 - 0.05 && t.at[0] + t.w / 2 > x0 + 0.05 && t.at[1] - t.d / 2 < y1 - 0.05 && t.at[1] + t.d / 2 > y0 + 0.05)) { most = v; best = { at: [(x0 + x1) / 2, (y0 + y1) / 2], w, d }; } } return best; };
  // The widest rectangle of a room drawn with straight corners, for its name.
  // Measured once for each outline: every stage asks again for the same rooms, and the search is slow on a room with many corners.
  const known = new Map(), wide = r => { const key = r.map(p => r2(p[0]) + "," + r2(p[1])).join(" "); let m = known.get(key); if (!m) { if (known.size > 4000) known.clear(); known.set(key, m = widest(r)); } return { ...m, at: [...m.at] }; };
  function widest(r) {
    const X = [...new Set(r.map(p => r2(p[0])))].sort((a, b) => a - b), Y = [...new Set(r.map(p => r2(p[1])))].sort((a, b) => a - b), has = (x, y) => inside(r, [x, y]); let best = null;
    for (let a = 0; a < X.length; a++) for (let b = a + 1; b < X.length; b++) for (let c = 0; c < Y.length; c++) for (let d = c + 1; d < Y.length; d++) { const w = X[b] - X[a], h = Y[d] - Y[c]; if (best && w * h <= best.w * best.d) continue; let ok = true; for (let i = a; i < b && ok; i++) for (let j = c; j < d && ok; j++) ok = has((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2); if (ok) best = { at: [(X[a] + X[b]) / 2, (Y[c] + Y[d]) / 2], w, d: h }; }
    return best || { at: mid(r), w: 5, d: 5 };
  }
  // Dimensions: the walls of the units on the street side and on the rear side, and the whole building.
  function sizes(v, f) {
    if (f.drawn) { const b = plateOf(v, f).box, X = s => [...new Set([b.x0, b.x1, ...f.units.filter(u => u.facade === s && (s === "S" ? u.y < b.y0 + 12 : true)).flatMap(u => [u.x, u.x + u.w])].map(r2))].sort((p, q) => p - q).filter((x, k, A) => !k || x - A[k - 1] > 0.6 || k === A.length - 1); return [{ xs: X("S"), y: b.y0, side: -1, at: 1 }, { xs: [b.x0, b.x1], y: b.y0, side: -1, at: 2 }, { xs: X("N"), y: b.y1, side: 1, at: 1 }, { ys: [b.y0, b.y1], x: b.x0, side: -1, at: 1 }]; }
    const b = plateOf(v, f).box, ys = plateOf(v, f).ring.map(p => p[1]), B = { x0: b.x0, x1: b.x1, y0: Math.min(...ys), y1: Math.max(...ys) }, lane = laneOf(v, f), near = q => q.y + q.d / 2 < lane.y + lane.d / 2, X = s => [...new Set([B.x0, B.x1, ...f.units.filter(u => !u.turn && near(u) === s).flatMap(u => [u.x, u.x + u.w]), ...roomsAt(v, f).filter(q => near(q) === s && Math.abs(q.y - lane.y) > 0.1).flatMap(q => [q.x, q.x + q.w])].map(r2))].sort((a, b) => a - b).filter((x, k, L) => !k || x - L[k - 1] > 0.4 || k === L.length - 1);
    return [{ xs: X(true), y: B.y0, side: -1, at: 1 }, { xs: [B.x0, B.x1], y: B.y0, side: -1, at: 2 }, { xs: X(false), y: B.y1, side: 1, at: 1 }, { ys: [B.y0, lane.y, lane.y + lane.d, B.y1].map(r2), x: B.x0, side: -1, at: 1 }, { ys: [B.y0, B.y1], x: B.x0, side: -1, at: 2 }];
  }
  // Quarter turns only, so the plan stays square to the page with north within 45 degrees of up.
  const turnOf = v => { const n = Marks.local(v); return n ? Marks.flat(n) : 0; }, turner = t => { const c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t)); return p => [p[0] * c + p[1] * s, p[0] * s - p[1] * c]; }; // to a page whose y goes down
  // What a sheet holds: one building, or several placed on their lot. at(p) = feet of the building to feet of the page.
  function layout(list, o = {}) {
    const base = list[0].v, turn = v => (v.surroundings?.turn || 0) * PI / 180, off = v => v.zoning_lot?.offset || [0, 0], spin = turner(turnOf(base)), b0 = turn(base);
    const place = v => { if (list.length < 2) return spin; const t = turn(v), c = off(v); return p => { const x = p[0] - c[0], y = p[1] - c[1], X = x * Math.cos(t) - y * Math.sin(t), Y = x * Math.sin(t) + y * Math.cos(t); return spin([X * Math.cos(b0) + Y * Math.sin(b0), -X * Math.sin(b0) + Y * Math.cos(b0)]); }; };
    const all = list.map((q, k) => ({ ...q, k: q.k ?? k, at: place(q.v), L: q.f ? pieces(q.v, q.f, o) : [], D: q.f && o.dims !== false && list.length < 2 ? sizes(q.v, q.f) : [] })), P = all.flatMap(q => (o.lot ? [...(q.v.boundary?.ring || []), ...q.v.footprint.ring] : q.f ? plateOf(q.v, q.f).ring : q.v.footprint.ring).map(q.at)), X = P.map(p => p[0]), Y = P.map(p => p[1]);
    return { all, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), north: (n => { if (!n) return null; const a = spin([0, 0]), b = spin(n); return [b[0] - a[0], b[1] - a[1]]; })(Marks.local(base)) };
  }

  // ---- on the page ----
  function padOf(M, o = {}) { // left, top, right, bottom, in pixels
    const p = [10, 10, 10, o.key ? 10 : 48]; for (const q of M.all) for (const e of q.D) { const a = q.at([0, 0]), b = q.at(e.xs ? [0, e.side] : [e.side, 0]), k = Math.abs(b[0] - a[0]) > 0.5 ? (b[0] < a[0] ? 0 : 2) : b[1] < a[1] ? 1 : 3; p[k] = Math.max(p[k], 22 * e.at + 14 + (k === 3 ? 34 : 0)); } return p;
  }
  function svg(M, s, o = {}) {
    const pad = padOf(M, o), W = r1((M.x1 - M.x0) * s + pad[0] + pad[2]), H = r1((M.y1 - M.y0) * s + pad[1] + pad[3]), out = [], css = c => `var(--${c})`; let id = 0;
    for (const q of M.all) {
      const pt = p => { const a = q.at(p); return [r1(pad[0] + (a[0] - M.x0) * s), r1(pad[1] + (a[1] - M.y0) * s)]; }, d = p => p.map(a => pt(a).join(",")).join(" "), flat = (() => { const a = q.at([0, 0]), b = q.at([1, 0]); return Math.abs(b[1] - a[1]) < 0.5; })();
      if (o.lot && q.v.boundary) out.push(`<polygon points="${d(q.v.boundary.ring)}" fill="none" stroke="var(--prop)" stroke-width="1.2" stroke-dasharray="9 3 2 3"/>`);
      const hits = [];
      for (const e of q.L) {
        if (e.k === "poly") { if (e.thing && s < 5) continue; if (e.hit) { hits.push(`<polygon points="${d(e.p)}" fill="transparent" data-planunit="${q.k}|${U.esc(e.hit.u)}" data-type="${U.esc(e.hit.n)}" data-tip="${U.esc(e.tip)}" tabindex="0" role="button" aria-label="${U.esc(e.tip.split("\n").slice(0, 2).join(". "))}"${o.type === e.hit.n ? ' class="on"' : ""}/>`); continue; }
          const c = e.clip ? `ps${o.key || ""}${q.k}-${id++}` : ""; if (c) out.push(`<clipPath id="${c}"><polygon points="${d(e.clip)}"/></clipPath>`); out.push(`<polygon points="${d(e.p)}" fill="${css(e.fill)}"${e.line ? ` stroke="${css(e.line)}" stroke-width="${e.lw}"` : ""}${c ? ` clip-path="url(#${c})"` : ""}${e.tip ? ` data-tip="${U.esc(e.tip)}"` : ""}/>`); }
        else if (e.k === "line") { if (s < 3.5 && e.c === "soft") continue; out.push(`<polyline points="${d(e.p)}" fill="none" stroke="${css(e.c)}" stroke-width="${e.lw * (s < 5 ? 0.8 : 1.3)}" pointer-events="none"/>`); }
        else for (const t of words(e, s, flat, 1.3)) { const [x, y] = pt(e.p[0]), up = t.up ? ` transform="rotate(-90 ${x} ${y})"` : ""; out.push(`<text x="${x}" y="${r1(y + t.dy)}" font-size="${r1(t.s)}" text-anchor="middle" pointer-events="none"${t.b ? ' font-weight="650"' : ""}${up} style="fill:var(--ink)${e.back ? `;paint-order:stroke;stroke:${css(e.back)};stroke-width:3px` : ""}">${U.esc(t.t)}</text>`); }
      }
      if (M.all.length > 1) { const m = pt(mid(q.v.footprint.ring)); out.push(`<g pointer-events="none"><circle cx="${m[0]}" cy="${m[1]}" r="12" fill="var(--bg)" stroke="var(--ink)"/><text x="${m[0]}" y="${m[1] + 5}" font-size="14" font-weight="650" text-anchor="middle">${q.k + 1}</text></g>`); if (!q.f) out.push(`<polygon points="${d(q.v.footprint.ring)}" fill="none" stroke="var(--soft)" stroke-dasharray="4 4"/>`); }
      for (const e of q.D) for (const g of dims(e, pt, 22)) out.push(g.t !== undefined ? `<text x="${r1(g.x)}" y="${r1(g.y)}" font-size="12" text-anchor="middle"${g.up ? ` transform="rotate(-90 ${r1(g.x)} ${r1(g.y)})"` : ""}>${g.t}</text>` : `<path d="M${g.a.map(r1).join(" ")}L${g.b.map(r1).join(" ")}" stroke="${css(g.tick ? "ink" : "soft")}" stroke-width="${g.tick ? 1.4 : 0.8}"/>`);
      out.push(...hits);
    }
    return `<svg class="pset" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="${U.esc(o.label || "Floor plan")}">${out.join("")}</svg>`;
  }
  // The lines of a name that fit in its room at this scale; nothing when none does. min = size of the type against the PDF.
  function words(e, s, flat, k) {
    const w = (flat ? e.w : e.d) * s - 4, d = (flat ? e.d : e.w) * s - 2, z = e.s * k, fit = (t, z) => Pdf.width(Pdf.plain(t), z, e.b), sub = z * 0.86;
    for (const up of [false, true]) { const W = up ? d : w, D = up ? w : d; let L = [e.t]; if (e.wrap && fit(e.t, z) > W) { L = []; for (const q of e.t.split(" ")) if (L.length && fit(L.at(-1) + " " + q, z) <= W) L[L.length - 1] += " " + q; else L.push(q); }
      if (e.alt && L.some(t => fit(t, z) > W)) L = [e.alt]; if (L.some(t => fit(t, z) > W) || L.length * z * 1.15 > D) continue; const two = e.sub && fit(e.sub, sub) <= W && (L.length * z + sub) * 1.2 <= D, n = L.length * z * 1.15 + (two ? sub * 1.2 : 0); let y = -n / 2 + z * 0.85;
      return [...L.map(t => { const q = { t, s: z, b: e.b, dy: y, up }; y += z * 1.15; return q; }), ...(two ? [{ t: e.sub, s: sub, dy: y, up }] : [])]; }
    return [];
  }
  // A dimension string in page units: gap = distance between strings.
  function dims(e, pt, gap) {
    const V = (e.xs || e.ys), P = V.map(t => pt(e.xs ? [t, e.y] : [e.x, t])), probe = pt(e.xs ? [V[0], e.y + e.side] : [e.x + e.side, V[0]]), n = [Math.sign(r1(probe[0] - P[0][0])), Math.sign(r1(probe[1] - P[0][1]))], o = gap * e.at - 4, Q = P.map(p => [p[0] + n[0] * o, p[1] + n[1] * o]), out = [{ a: Q[0], b: Q.at(-1) }], up = Math.abs(Q[0][0] - Q.at(-1)[0]) < 0.5;
    for (const q of Q) out.push({ a: [q[0] - 3, q[1] + 3], b: [q[0] + 3, q[1] - 3], tick: 1 });
    for (let k = 1; k < Q.length; k++) { const l = Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]), t = feet(V[k] - V[k - 1]); if (l < t.length * 6.2) continue; const m = [(Q[k][0] + Q[k - 1][0]) / 2, (Q[k][1] + Q[k - 1][1]) / 2]; out.push(up ? { t, x: m[0] - 4, y: m[1], up } : { t, x: m[0], y: m[1] - 4 }); }
    return out;
  }
  const feet = x => { let n = Math.round(x * 12); return `${Math.floor(n / 12)}'-${n % 12}"`; };

  // ---- PDF: one page for each different floor, 24 x 36 in, at the scale chosen ----
  const PAGE = [36, 24], SCALES = [["192", `1/16" = 1'-0"`], ["96", `1/8" = 1'-0"`], ["64", `3/16" = 1'-0"`], ["48", `1/4" = 1'-0"`]], ROOM = [PAGE[0] - 7, PAGE[1] - 3.5]; // inches, without the title strip and the dimensions
  const best = v => +(SCALES.map(q => q[0]).reverse().find(q => fits(v, +q)) || 192);
  const fits = (v, scale, page = ROOM) => { const B = v.footprint.box, a = (B.x1 - B.x0) * 12 / scale, b = (B.y1 - B.y0) * 12 / scale, q = Math.abs(Math.round(Math.sin(turnOf(v)))) === 1; return (q ? b : a) <= page[0] && (q ? a : b) <= page[1]; };
  function pdf(list, o) { // list: [{v, name}]; o: name, date, scale
    const W = PAGE[0] * 72, H = PAGE[1] * 72, d = Pdf.make(W, H, o.name + " - Floor Plans"), f2 = x => r2(x).toString(), col = c => RGB[c].join(" "), s = 72 * 12 / o.scale, k = W - 4.4 * 72; let page = 0; const total = list.reduce((t, q) => t + q.v.units.floors.length, 0);
    const path = r => r.map((p, i) => `${f2(p[0])} ${f2(H - p[1])} ${i ? "l" : "m"}`).join(" "), text = (x, y, t, z, b, up) => d.raw(`q ${up ? "0 1 -1 0" : "1 0 0 1"} ${f2(x)} ${f2(H - y)} cm ${col("ink")} rg BT /F${b ? 2 : 1} ${f2(z)} Tf ${f2(-Pdf.width(Pdf.plain(t), z, b) / 2)} 0 Td (${Pdf.safe(t)}) Tj ET Q`);
    for (const { v, name } of list) for (const f of v.units.floors) {
      d.page(); page++; const M = layout([{ v, f }], { names: true }), w = (M.x1 - M.x0) * s, h = (M.y1 - M.y0) * s, ox = (k + 60 - w) / 2, oy = (H - h) / 2 - 10, q = M.all[0], pt = p => { const a = q.at(p); return [ox + (a[0] - M.x0) * s, oy + (a[1] - M.y0) * s]; }, flat = Math.abs(q.at([1, 0])[1] - q.at([0, 0])[1]) < 0.5;
      for (const e of q.L) { if (e.k === "poly") { if (e.hit || !e.fill) continue; d.raw(`q ${e.clip ? path(e.clip.map(pt)) + " h W n " : ""}${col(e.fill)} rg ${e.line ? `${col(e.line)} RG ${e.lw} w ` : ""}${path(e.p.map(pt))} h ${e.line ? "B" : "f"} Q`); } else if (e.k === "line") d.raw(`q ${col(e.c)} RG ${e.lw} w ${path(e.p.map(pt))} S Q`); else { const [x, y] = pt(e.p[0]); for (const t of words(e, s, flat, 0.95)) t.up ? text(x + t.dy, y, t.t, t.s, t.b, true) : text(x, y + t.dy, t.t, t.s, t.b); } }
      for (const e of q.D) for (const g of dims(e, pt, 20)) g.t !== undefined ? text(g.x, g.y, g.t, 8, 0, g.up) : d.line(...g.a, ...g.b, g.tick ? 1.1 : 0.4);
      // Title strip on the right, as the office sheets.
      d.line(k + 40, 36, k + 40, H - 36, 1); d.poly([[24, 24], [W - 24, 24], [W - 24, H - 24], [24, H - 24]], { lw: 1.5 }); const x = k + 60; let y = 90; d.text(x, y, "AR|YE", 30, { b: 1 }); y += 46; for (const t of Pdf.wrap(o.name.toUpperCase(), 14, 230, 1)) { d.text(x, y, t, 14, { b: 1 }); y += 18; } if (name) { d.text(x, y, name.toUpperCase(), 11); y += 16; } y += 16;
      const c = f.units.reduce((t, u) => (t[u.type] = (t[u.type] || 0) + 1, t), {}), row = (a, b, m) => { if (m) { d.tint(x, y - 8, 11, 10, RGB[m]); d.poly([[x, y - 8], [x + 11, y - 8], [x + 11, y + 2], [x, y + 2]], { lw: 0.4 }); } d.text(x + (m ? 18 : 0), y, a, 9.5); d.text(W - 50, y, b, 9.5, { a: "end", b: 1 }); y += 16; }; d.line(x, y - 12, W - 50, y - 12, 0.4);
      row("UNITS ON THIS FLOOR", String(f.units.length)); for (const t of Object.keys(U.types)) if (c[t]) row(U.types[t].toUpperCase(), String(c[t]), t); row("AREA INSIDE UNITS", U.n(f.units.reduce((t, u) => t + u.net, 0)) + " SF"); row("GROSS FLOOR AREA", U.n(area(plateOf(v, f).ring)) + " SF"); y += 10; d.line(x, y - 12, W - 50, y - 12, 0.4);
      const n = new Map(); for (const u of f.units) { const t = typeOf(v, f, u), z = n.get(t) || { c: 0, a: u.net, m: u.type }; z.c++; n.set(t, z); } for (const [t, z] of [...n].sort((a, b) => a[0] < b[0] ? -1 : 1)) row(`${t.toUpperCase()}${z.c > 1 ? `, ${z.c} UNITS` : ""}`, U.n(z.a) + " SF", z.m);
      if (M.north) { const a = Math.atan2(M.north[0], -M.north[1]), cx = x + 26, cy = H - 236, P = (r, t) => [cx + Math.sin(a + t) * r, cy - Math.cos(a + t) * r]; d.poly([P(26, 0), P(15, 2.6), P(6, PI), P(15, -2.6)], { fill: 0 }); const t = P(38, 0); d.text(t[0], t[1] + 4, "N", 11, { b: 1, a: "middle" }); }
      y = H - 180; for (const t of [span(f).toUpperCase() + (f.from === f.to ? " PLAN" : " PLAN, TYPICAL")]) d.text(x, y, t, 15, { b: 1 }); d.text(x, y + 20, `SCALE: ${SCALES.find(q => +q[0] === +o.scale)[1]}`, 9.5); d.text(x, y + 36, `DATE: ${o.date}`, 9.5); d.text(x, y + 52, "PRELIMINARY, NOT FOR CONSTRUCTION", 8); d.text(W - 50, H - 50, `${page} OF ${total}`, 12, { b: 1, a: "end" });
    }
    return { pdf: d.end(), pages: page };
  }

  // Square feet of each floor against its outline: nothing overlaps and nothing is without a name.
  function measure(v, f) {
    const ring = q => q.outline || (q.pieces ? Outline.ring(q.pieces) : box(q.x, q.y, q.w, q.d)), lane = laneOf(v, f), wings = (v.footprint.wings || []).map(q => q.corridor), sum = L => L.reduce((t, r) => t + area(r), 0);
    return { gross: area(plateOf(v, f).ring), named: sum([...f.units.map(u => ArYe.unitRing(u)), ...roomsAt(v, f).map(ring), ...(f.spare || []).map(ring), ...[lane, ...wings].filter(Boolean).map(ring), ...v.cores.map(ring)]), left: sum((f.spare || []).map(ring)) };
  }

  // ---- the panel of the stage, for one building or for all ----
  const ui = { floor: "", zoom: 1, names: true, furniture: true, dims: true, type: "", all: 0 };
  function bar(floors, on) {
    const chip = (k, t) => `<button class="btn" data-pshow="${k}" aria-pressed="${ui[k]}">${t}</button>`;
    return `<div class="psbar"><div class="vals" role="group" aria-label="Floor">${floors.map(q => `<button class="btn${q.id === on ? " main" : ""}" data-pfloor="${U.esc(q.id)}" aria-pressed="${q.id === on}">${q.name}</button>`).join("")}</div><span class="sp"></span><div class="vals" role="group" aria-label="What is drawn">${chip("names", "Rooms")}${chip("furniture", "Furniture")}${chip("dims", "Dimensions")}</div><div class="vals" role="group" aria-label="Zoom"><button class="btn" data-pzoom="-1" aria-label="Smaller"${ui.zoom <= 1 ? " disabled" : ""}>−</button><button class="btn" data-pzoom="1" aria-label="Larger"${ui.zoom >= 6 ? " disabled" : ""}>+</button></div><button class="btn" data-ppdf>Save PDF</button></div>`;
  }
  function wire(el, redraw, save) {
    const on = (q, f) => el.querySelectorAll(q).forEach(b => { b.onclick = () => f(b); }), sheet = () => el.querySelector(".psheet"), keep = f => { const b = sheet(), cx = b ? (b.scrollLeft + b.clientWidth / 2) / b.scrollWidth : 0.5, cy = b ? (b.scrollTop + b.clientHeight / 2) / b.scrollHeight : 0.5; f(); const n = sheet(); if (n) { n.scrollLeft = cx * n.scrollWidth - n.clientWidth / 2; n.scrollTop = cy * n.scrollHeight - n.clientHeight / 2; } };
    on("[data-pshow]", b => { ui[b.dataset.pshow] = !ui[b.dataset.pshow]; keep(() => redraw(`[data-pshow="${b.dataset.pshow}"]`)); });
    on("[data-pzoom]", b => { ui.zoom = Math.min(6, Math.max(1, ui.zoom * (+b.dataset.pzoom > 0 ? 1.5 : 1 / 1.5))); if (ui.zoom < 1.05) ui.zoom = 1; keep(() => redraw(`[data-pzoom="${b.dataset.pzoom}"]`)); });
    on("[data-ppdf]", b => save(b)); const box = sheet(); if (!box) return;
    // Drag to move the plan when it is larger than its frame. A finger scrolls it by itself.
    let g = null; box.onpointerdown = e => { if (e.pointerType === "mouse" && e.button === 0 && ui.zoom > 1) g = [e.clientX, e.clientY, box.scrollLeft, box.scrollTop]; }; box.onpointermove = e => { if (!g) return; if (!e.buttons) { g = null; return; } box.scrollLeft = g[2] - e.clientX + g[0]; box.scrollTop = g[3] - e.clientY + g[1]; }; box.onpointerup = box.onpointerleave = () => { g = null; };
    if (box.classList.toggle("big", ui.zoom > 1)) box.tabIndex = 0;
  }
  // The scale in pixels for each foot that shows the whole plan, times the zoom.
  const scaleOf = (el, M) => { const w = (el.clientWidth || 900) - 2, tall = Math.max(420, Math.min(1100, innerHeight * 1.15)), q = padOf(M), pad = [q[0] + q[2], q[1] + q[3]]; return Math.max(1.2, Math.min((w - pad[0]) / (M.x1 - M.x0), w < 700 ? 1e9 : (tall - pad[1]) / (M.y1 - M.y0))) * ui.zoom; };
  function panel(el, ctx, focus) {
    const v = ctx.values, F = v.units?.floors || []; if (!F.length || !F.some(f => f.units.length)) { el.innerHTML = "<p>No units yet. Place them in Blocking.</p>"; return; }
    const tabs = [...F.map(f => ({ id: f.type_id, name: span(f) })), ...(F.length > 1 ? [{ id: "*", name: "All floors" }] : [])]; if (!tabs.some(q => q.id === ui.floor)) ui.floor = F.reduce((a, b) => (b.to - b.from) * Math.sign(b.units.length) > (a.to - a.from) * Math.sign(a.units.length) ? b : a).type_id;
    const f = F.find(q => q.type_id === ui.floor), narrow = el.clientWidth < 700, o = { names: ui.names, furniture: ui.furniture, dims: ui.dims && !narrow || ui.dims && ui.zoom > 1.4, type: ui.type }; let body = "";
    if (f) { const M = layout([{ v, f }], o), s = scaleOf(el, M), T = new Map(); for (const u of f.units) { const n = typeOf(v, f, u), q = T.get(n) || { t: u.type, n: 0, a: [] }; q.n++; q.a.push(u.net); T.set(n, q); } if (!T.has(ui.type)) ui.type = ""; o.type = ui.type;
      const m = measure(v, f), net = f.units.reduce((t, u) => t + u.net, 0);
      body = `<div class="pswrap"><div class="psheet">${svg(M, s, { ...o, label: span(f) + " plan" })}</div></div><p class="psay" aria-live="polite">${ui.type ? `<b>${U.esc(ui.type)}</b>, ${T.get(ui.type).n} on this floor <button class="btn" data-ptype="${U.esc(ui.type)}">Open in Unit types</button>` : narrow ? "Tap a unit to see its rooms. Zoom in to read them on the plan." : "Move over a unit to see its rooms. Select it to find the ones like it."}</p>
        <div class="pskey">${[...T].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([n, q]) => `<button data-pkey="${U.esc(n)}" aria-pressed="${n === ui.type}"><span class="sw" style="background:var(--${q.t})"></span><b>${U.esc(n)}</b> ${q.n > 1 ? `${q.n} x ` : ""}${[...new Set([Math.min(...q.a), Math.max(...q.a)].map(x => U.n(x)))].join("-")} sf</button>`).join("")}</div>
        <dl class="figs">${[["Units on this floor", f.units.length], ["Inside units", U.n(net) + " sf"], ["Gross", U.n(m.gross) + " sf"], ["Inside units, of gross", U.n(net / m.gross * 100, 1) + "%"], ["Floors like this", f.to - f.from + 1]].map(q => `<div><dt>${q[0]}</dt><dd>${q[1]}</dd></div>`).join("")}</dl>`;
      el.innerHTML = bar(tabs, ui.floor) + body; Marks.put(el.querySelector(".pswrap"), M.north, s, false);
    } else { const each = narrow ? el.clientWidth - 24 : Math.min(520, (el.clientWidth - 40) / 2); el.innerHTML = bar(tabs, "*") + `<div class="psgrid">${F.map((f, k) => { const M = layout([{ v, f }], { ...o, dims: false }); return `<button data-pfloor="${f.type_id}" aria-label="Open ${span(f)}"><b>${span(f)}</b><small>${f.units.length} unit${f.units.length === 1 ? "" : "s"}</small>${svg(M, (each - 40) / (M.x1 - M.x0), { key: "g" + k, label: span(f) }).replace(/ tabindex="0" role="button"/g, "")}</button>`; }).join("")}</div>`; }
    wire(el, q => panel(el, ctx, q), b => ctx.savePlans?.(b, [{ v }]));
    const on = (q, g) => el.querySelectorAll(q).forEach(b => { b.onclick = () => g(b); }), pick = n => { ui.type = ui.type === n ? "" : n; const b = el.querySelector(".psheet"), x = b?.scrollLeft, y = b?.scrollTop; panel(el, ctx, `[data-pkey="${n}"]`); const c = el.querySelector(".psheet"); if (c) { c.scrollLeft = x; c.scrollTop = y; } };
    on("[data-pfloor]", b => { ui.floor = b.dataset.pfloor; panel(el, ctx, `.psbar [data-pfloor="${ui.floor}"]`); }); on("[data-pkey]", b => pick(b.dataset.pkey)); on(".psheet [data-type]", b => pick(b.dataset.type)); el.querySelectorAll(".psheet [data-type]").forEach(b => { b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.onclick(); } }; });
    on("[data-ptype]", b => { ArYe.openType?.(b.dataset.ptype); document.querySelector('nav [data-v="types"]')?.click(); }); if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
  }
  // All the buildings on their lot, at one floor.
  function together(el, runs, save, focus) {
    const top = Math.max(...runs.map(q => q.R.values.units.floors.at(-1)?.to || 1)), cuts = [...new Set(runs.flatMap(q => q.R.values.units.floors.map(f => f.from)))].sort((a, b) => a - b), tabs = cuts.map((n, k) => { const to = (cuts[k + 1] || top + 1) - 1; return { id: String(n), name: n === to ? `Floor ${n}` : `Floors ${n}-${to}`, size: to - n }; }); if (!tabs.some(q => q.id === String(ui.all))) ui.all = tabs.reduce((a, b) => b.size > a.size ? b : a).id;
    const n = +ui.all, list = runs.map(q => ({ v: q.R.values, k: q.k, f: q.R.values.units.floors.find(f => f.from <= n && f.to >= n) || null })), M = layout(list, { names: ui.names, furniture: ui.furniture, lot: true }), s = scaleOf(el, M), units = list.reduce((t, q) => t + (q.f?.units.length || 0), 0);
    el.innerHTML = bar(tabs, String(n)).replace(/<button class="btn" data-pshow="dims".*?<\/button>/, "") + `<div class="pswrap"><div class="psheet">${svg(M, s, { lot: true, label: "All the buildings, floor " + n })}</div></div><p class="psay">${units} units on this floor in ${list.filter(q => q.f).length} buildings. Select a building number above to see it with its dimensions.</p>`; Marks.put(el.querySelector(".pswrap"), M.north, s, false);
    wire(el, q => together(el, runs, save, q), b => save(b, runs.map(q => ({ v: q.R.values, name: q.name })))); el.querySelectorAll("[data-pfloor]").forEach(b => { b.onclick = () => { ui.all = b.dataset.pfloor; together(el, runs, save, `[data-pfloor="${ui.all}"]`); }; }); if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
  }
  return { pieces, wide, clear, layout, svg, pdf, fits, measure, panel, together, span, feet, words, typeOf, SCALES, best, PAGE, ui };
})();
globalThis.PlanSet = PlanSet;
