// The building as something to push and pull: drag the walls, dormers, wings and cores on the plan and see the volume,
// the floor area and the floors change while the pointer moves. Letting go writes the change in Concept.
const Editor = (() => {
  const past = []; let sel = ""; const N = x => Math.round(x).toLocaleString("en-US"), r1 = x => Math.round(x * 10) / 10, half = x => Math.round(x * 2) / 2, lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const KEYS = ["shape", "scheme", "depth", "side", "street", "side_at", "front_more", "dormers", "rear_step"], snap = c => Object.fromEntries(KEYS.map(k => [k, c[k]]));
  const run = (v, c) => { const M = ArYe.mods.concept, own = Drawn.read(c.drawn, c), o = own ? Drawn.concept(own, v, M.one(c.scheme, v, c)) : M.one(c.scheme, v, c); if (own) return { ...o, f: o.facts, checks: Drawn.verify(o, v, c) }; return { ...o, f: o.facts, checks: M.verify(o, v, c) }; };
  // What is on the plan now, as an editable shape.
  const shapeOf = o => ({ dormers: (o.f.up ? o.f.dormers : o.f.asked.dormers).map(q => ({ x: q.x, w: q.w, n: q.n || 0, d: q.d || 0, ...(q.auto ? { auto: true } : {}) })), past: { ...o.f.asked.past }, wings: o.f.wings.map(q => ({ x: q.x, w: q.w, d: q.d })), cores: { ...o.f.asked.cores } });
  // Ready-made plans. A wing with light on both sides is 60 ft wide; on a lot line it only has units towards the court.
  const PLANS = { bar: ["Bar", "M3 16h26v10H3z"], L: ["L", "M3 16h26v10H3zM20 5h9v11h-9z"], U: ["U", "M3 16h26v10H3zM20 5h9v11h-9zM3 5h9v11H3z"], T: ["T", "M3 16h26v10H3zM11 5h10v11H11z"], E: ["E", "M3 16h26v10H3zM23 5h6v11h-6zM3 5h6v11H3zM13 5h6v11h-6z"] };
  // Deepest bar where every unit type of the mix fits: largest area over narrowest front, plus walls and corridor.
  const deepest = (v, corridor) => { const T = Object.keys(v.unit_sizes || {}).filter(k => (v.unit_mix?.[k] || 0) > 0 && v.min_frontage?.[k]); return T.length ? Math.floor((2 * (Math.min(...T.map(k => v.unit_sizes[k].max / v.min_frontage[k])) + 1.25) + corridor) * 2) / 2 : 62; };
  function plan(k, f, corridor, deep = 60) {
    const W = f.W, go = (x, w) => Math.floor(Math.min(f.reach, Outline.least(f.land, x, w, "legal"))), d = 0, dbl = Math.max(Shape.BOTH + 1, Math.min(60, deep)), one = half((dbl - corridor) / 2) + corridor, wide = gap => gap >= Shape.SEE - 0.01 ? dbl : one, l = { x: 0, w: wide(f.gapW), d }, r = { w: wide(f.gapE), d }; r.x = W - r.w;
    const fit = L => L.map(q => ({ ...q, d: go(q.x, q.w) })), turn = k === "L" && go(0, l.w) > go(r.x, r.w) + 6; // on an L lot the wing goes to the deep side
    const w = { bar: [], L: [turn ? l : r], U: [l, r], T: [{ x: (W - dbl) / 2, w: dbl, d }], E: [l, { x: (W - dbl) / 2, w: dbl, d }, r] }[k], need = { bar: 0, L: r.w + 20, U: l.w + r.w + 30, T: 100, E: l.w + r.w + 120 }[k];
    const out = w && fit(w); return k === "bar" ? [] : W >= need && out.every(q => q.d >= 24) ? out : null;
  }
  const solid = (o, v) => o.first_volume.map((q, n) => ({ id: "v" + n, from: q.from, to: q.to, ring: q.ring, bumps: q.bumps, z0: q.from === 1 ? 0 : v.floor_heights.ground + (q.from - 2) * v.floor_heights.typical, z1: v.floor_heights.ground + (q.to - 1) * v.floor_heights.typical }));

  function draw(o, v, wd, live = {}) {
    const b = live.units, fl = b && (b.units.floors.find(q => q.type_id === live.floor) || b.units.floors[1] || b.units.floors[0]), upper = !!fl && o.f.split > 0 && fl.from > o.f.split;
    const f = o.f, A = v.boundary.ring, xs = A.map(p => p[0]), ys = A.map(p => p[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), b0 = Math.min(...ys), b1 = Math.max(...ys), m = 26, s = Math.min((wd - 2 * m) / (a1 - a0), 460 / (b1 - b0)), H = (b1 - b0) * s + 2 * m, ox = (wd - (a1 - a0) * s) / 2, X = x => +(ox + (x - a0) * s).toFixed(1), Y = y => +(m + (b1 - y) * s).toFixed(1), F = o.footprint, B = F.box, up = f.up && f.floors > f.split && f.split ? f.up : 0;
    const rect = (x, y, w, d, more) => `<rect x="${X(x)}" y="${Y(y + d)}" width="${Math.max(0, w * s).toFixed(1)}" height="${Math.max(0, d * s).toFixed(1)}" ${more}/>`, tx = (x, y, t, more = "") => `<text x="${X(x)}" y="${Y(y) + 4.5}" font-size="13" text-anchor="middle" pointer-events="none" ${more}>${t}</text>`, ink = "var(--ink)", poly = (p, more) => `<polygon points="${p.map(q => X(q[0]) + "," + Y(q[1])).join(" ")}" ${more}/>`;
    // Stairs with treads, elevators with a cross in each shaft, at their real size.
    const symbol = c => { const a = X(c.x), e = X(c.x + c.w), t = Y(c.y + c.d), u2 = Y(c.y), w = e - a, d = u2 - t, L = `stroke="var(--bg)" stroke-width="1" fill="none" pointer-events="none"`; if (w < 9 || d < 9) return ""; const i = 2.5;
      if (c.lifts) return Array.from({ length: c.lifts }, (_, n) => { const p = a + i + (w - 2 * i) / c.lifts * n + 1, z = a + i + (w - 2 * i) / c.lifts * (n + 1) - 1; return `<path d="M${p} ${t + i}H${z}V${u2 - i}H${p}ZM${p} ${t + i}L${z} ${u2 - i}M${z} ${t + i}L${p} ${u2 - i}" ${L}/>`; }).join("");
      const flat = c.stairs === 2, n = Math.max(3, Math.min(14, Math.floor((flat ? w : d) * 0.6 / 4))), g2 = []; for (let k = 0; k <= n; k++) g2.push(flat ? `M${(a + w * (0.2 + 0.6 * k / n)).toFixed(1)} ${t + i}V${u2 - i}` : `M${a + i} ${(t + d * (0.2 + 0.6 * k / n)).toFixed(1)}H${e - i}`);
      return `<path d="${g2.join("")}${flat ? `M${a + w * 0.2} ${(t + u2) / 2}H${a + w * 0.8}` : `M${(a + e) / 2} ${t + d * 0.2}V${t + d * 0.8}`}" ${L}/>`; };
    // A handle is a small mark with a finger-sized area around it.
    const grip = (id, x, y, dir, name) => `<g data-drag="${id}" class="grip ${dir}" tabindex="0" role="slider" aria-label="${name}" aria-valuenow="0" aria-valuetext="${name}. Use the arrow keys"><rect x="${X(x) - 20}" y="${Y(y) - 20}" width="40" height="40" fill="transparent"/><rect x="${X(x) - (dir === "ns" ? 13 : 4)}" y="${Y(y) - (dir === "ns" ? 4 : 13)}" width="${dir === "ns" ? 26 : 8}" height="${dir === "ns" ? 8 : 26}" rx="4" fill="var(--bg)" stroke="${ink}" stroke-width="2"/></g>`;
    let g = poly(A, `fill="var(--fill)" stroke="var(--soft)" stroke-dasharray="10 4 2 4"`), h = ""; const rear = f.Y1 - (v.setbacks.rear || 0);
    if (v.setbacks.rear) g += `<path d="M${X(f.X0)} ${Y(rear)}H${X(f.X1)}" stroke="var(--soft)" stroke-dasharray="3 4"/>` + (v.setbacks.rear * s > 18 ? tx((f.X0 + f.X1) / 2, rear + v.setbacks.rear / 2, `Rear yard ${r1(v.setbacks.rear)} ft`) : "");
    g += poly(F.ring, `fill="var(--mass1)" stroke="${ink}" stroke-width="2"`);
    for (const c of [F.corridor, ...F.wings.map(q => q.corridor)]) g += rect(c.x, c.y, c.w, c.d, `fill="var(--bg)"`);
    if (up && (!fl || upper)) g += rect(B.x0, B.y0, B.x1 - B.x0, up, `fill="var(--bg)" stroke="${ink}" stroke-width="1" stroke-dasharray="5 4"`);
    // The units of the floor on show, in the office colours. They follow the pieces that move.
    const SH = { studio: "Studio", br1: "1BR", br2: "2BR", br3: "3BR" };
    if (fl) {
      for (const q of [...F.rooms.filter(q => q.from <= fl.from && q.to >= fl.to), ...b.stores]) g += rect(q.x, q.y, q.w, q.d, `fill="var(--mass2)" stroke="${ink}" stroke-width=".8"`) + (q.w * s > 44 && q.name ? tx(q.x + q.w / 2, q.y + q.d / 2, U.esc(q.name.split(" ")[0]), 'style="font-size:11px"') : "");
      for (const q of fl.spare) g += rect(q.x, q.y, q.w, q.d, `fill="var(--spare)" stroke="var(--unit)" stroke-dasharray="4 3"`);
      for (const u of fl.units) { const w = u.w * s, wide = w > 38 && u.d * s > 13, low = u.d * s < 32; g += `<g data-k="${u.strip}${fl.units.filter(z => z.strip === u.strip).indexOf(u)}" data-x="${X(u.x)}">${poly(ArYe.unitRing(u), `fill="var(--${u.type})" stroke="var(--unit)" stroke-width="1.1"`)}${wide ? tx(u.x + u.w / 2, u.y + u.d / 2 + (w > 46 && !low ? 7 / s : 0), SH[u.type] + (low && w > 70 ? " " + N(u.net) : ""), 'style="font-weight:600"') + (w > 46 && !low ? tx(u.x + u.w / 2, u.y + u.d / 2 - 8 / s, N(u.net), 'style="font-size:12px"') : "") : ""}</g>`; }
      if (up && !upper) g += `<path d="M${X(B.x0)} ${Y(B.y0 + up)}H${X(B.x1)}" stroke="${ink}" stroke-dasharray="5 4" fill="none"/>`;
      g += poly(F.plates.find(p => p.id === fl.type_id)?.ring || F.ring, `fill="none" stroke="${ink}" stroke-width="2"`);
    }
    const piece = (id, x, y, w, d, label, name) => { const on = sel === id; h += `<g data-drag="${id}" class="piece" tabindex="0" role="button" aria-pressed="${on}" aria-label="${name}">${rect(x, y, w, d, `fill="${on ? "var(--mass2)" : "var(--mass1)"}" ${fl ? `fill-opacity="${on ? .45 : upper ? 0 : .3}"` : ""} stroke="${ink}" stroke-width="${on ? 2.5 : 1.5}"`)}${w * s > 34 ? tx(x + w / 2, y + d / 2, label) : ""}</g>`; };
    f.wings.forEach((q, n) => { const id = "wing:" + n; h += `<g data-drag="${id}" class="piece" tabindex="0" role="button" aria-pressed="${sel === id}" aria-label="Wing ${q.id}">${rect(B.x0 + q.x, B.y1, q.w, q.d, `fill="${sel === id ? "var(--mass2)" : "transparent"}" fill-opacity="${fl ? .25 : .5}" stroke="${ink}" stroke-width="${sel === id ? 2.5 : 1}"`)}${fl ? "" : tx(B.x0 + q.x + q.w / 2, B.y1 + q.d / 2, `Wing ${q.id}`, 'style="paint-order:stroke;stroke:var(--bg);stroke-width:5px"')}</g>`; });
    if (up) f.dormers.forEach((q, n) => piece("dormer:" + n, B.x0 + q.x, B.y0 + q.d, q.w, up - q.d, fl ? "" : q.w * s > 90 ? `Dormer ${r1(q.w)} ft` : `${r1(q.w)}`, "Dormer " + (n + 1)));
    o.cores.forEach(c => { const k = c.id.slice(5), move = !c.wing && !c.corner, on = sel === "core:" + k; h += `<g ${move ? `data-drag="core:${k}" class="piece" tabindex="0" role="button" aria-pressed="${on}"` : ""} aria-label="${c.lifts ? "Elevators" : "Stair"} ${k}">${move ? `<rect x="${X(c.x + c.w / 2) - Math.max(44, c.w * s) / 2}" y="${Y(c.y + c.d / 2) - Math.max(44, c.d * s) / 2}" width="${Math.max(44, c.w * s)}" height="${Math.max(44, c.d * s)}" fill="transparent"/>` : ""}${rect(c.x, c.y, c.w, c.d, `fill="var(--core)" stroke="${on ? ink : "none"}" stroke-width="4"`)}${symbol(c)}</g>`; });
    if (live.rail?.length) { const y = F.corridor.y + F.corridor.d * 0.3, h2 = F.corridor.d * 0.4, L = live.rail; g += L.map((q, n) => { const a = n ? (L[n - 1].x + q.x) / 2 : q.x, e = n < L.length - 1 ? (L[n + 1].x + q.x) / 2 : q.x, m = q.w / 2; return rect(B.x0 + a + m, y, Math.max(0.6, e - a), h2, `fill="${ink}" fill-opacity="${(0.06 + 0.8 * q.good ** 2).toFixed(2)}"`); }).join("") + (live.best || []).map((q, n) => `<g pointer-events="none"><circle cx="${X(B.x0 + q.x + q.w / 2)}" cy="${Y(F.corridor.y + F.corridor.d / 2)}" r="9" fill="var(--bg)" stroke="${ink}" stroke-width="2"/><text x="${X(B.x0 + q.x + q.w / 2)}" y="${Y(F.corridor.y + F.corridor.d / 2) + 4}" font-size="12" font-weight="600" text-anchor="middle">${n + 1}</text></g>`).join(""); }
    h += grip("lane", B.x0 + (B.x1 - B.x0) * 0.06 + 6, F.corridor.y + F.corridor.d / 2, "ns", "Corridor: deeper units on the street or at the rear");
    const [kind, n] = sel.split(":"), cx = (B.x0 + B.x1) / 2, dw = f.dormers[n], ww = f.wings[n];
    if (kind === "dormer" && dw && up) h += grip(sel + ":l", B.x0 + dw.x, B.y0 + up / 2, "ew", "Left side of the dormer") + grip(sel + ":r", B.x0 + dw.x + dw.w, B.y0 + up / 2, "ew", "Right side of the dormer") + grip(sel + ":f", B.x0 + dw.x + dw.w / 2, B.y0 + dw.d, "ns", "Front of the dormer");
    else if (kind === "wing" && ww) h += grip(sel + ":l", B.x0 + ww.x, B.y1 + ww.d / 2, "ew", "Left side of the wing") + grip(sel + ":r", B.x0 + ww.x + ww.w, B.y1 + ww.d / 2, "ew", "Right side of the wing") + grip(sel + ":e", B.x0 + ww.x + ww.w / 2, B.y1 + ww.d, "ns", "End of the wing");
    else { let at = cx; const taken = x => f.wings.some(q => Math.abs(B.x0 + q.x + q.w / 2 - x) < q.w / 2); for (const x of [cx, B.x0 + (B.x1 - B.x0) / 4, B.x1 - (B.x1 - B.x0) / 4]) if (!taken(x)) { at = x; break; } h += grip("wall:n", at, B.y1, "ns", "Rear wall: building depth") + grip("wall:s", cx, B.y0, "ns", "Street wall") + grip("wall:e", B.x1, F.corridor.y + 2, "ew", "East wall") + grip("wall:w", B.x0, F.corridor.y + 2, "ew", "West wall"); }
    g += tx((f.X0 + f.X1) / 2, b0 - 14 / s, U.esc((v.boundary.streets[0] || {}).name || "Street"));
    return { svg: `<svg viewBox="0 0 ${wd} ${H.toFixed(0)}" width="${wd}" height="${H.toFixed(0)}" role="group" aria-label="Plan to edit. Drag walls, the corridor, dormers, wings and cores; the units follow">${g}${h}</svg>`, s };
  }

  // One movement, in feet, applied to the inputs as they were when it started.
  // walls: x of the unit walls below, from the west wall. A dormer side within 3 ft of one goes to it, so walls and pipes continue.
  function moved(c0, o0, id, dx, dy, walls = []) {
    const c = { ...c0 }, f = o0.f, S = shapeOf(o0), [kind, n, part] = id.split(":"), W = f.W;
    if (kind === "wall") { const P = S.past, can = f.can || {}, pull = (k, have, by) => { const t = have - (P[k] || 0) - by; P[k] = lim(half(-t), 0, S.wings.length && k === "N" ? 0 : can[k] || 0); return Math.max(0, half(t)); }; // past the straight rectangle first the open space is used, then the wall follows the lot
      if (n === "n") { const most = Math.min(90, f.room), left = pull("N", most - Math.min(c0.depth, most), dy); c.depth = lim(half(most - left), 40, most); c.shape = Shape.write(S); } if (n === "s") { c.street = lim(pull("S", c0.street, -dy), 0, 20); c.shape = Shape.write(S); }
      if (n === "e" || n === "w") { const L = { w: f.gapW, e: f.gapE }; L[n] = pull(n.toUpperCase(), P[n.toUpperCase()] ? 0 : L[n], n === "e" ? dx : -dx); c.shape = Shape.write(S); const other = n === "e" ? "w" : "e"; if (L[other] < 0.6) { c.side = L[n]; c.side_at = n === "e" ? "east" : "west"; } else if (L[n] < 0.6) { c.side = L[other]; c.side_at = other === "e" ? "east" : "west"; } else { c.side = L[n]; c.side_at = "both"; } c.side = lim(c.side, 0, 40); } return c; }
    if (kind === "lane") { c.front_more = lim(half((c0.front_more || 0) + 2 * dy), -10, 20); return c; }
    if (kind === "core") { const q = o0.cores.find(z => z.id === "core-" + n); S.cores[n] = lim(q.x - f.x0 + dx, 0, W - q.w); }
    const L = kind === "dormer" ? S.dormers : S.wings, q = L[n], min = kind === "dormer" ? 8 : 24;
    if (q && kind !== "core") { const lo = n > 0 ? L[n - 1].x + L[n - 1].w + (kind === "wing" ? 12 : 0) : 0, hi = +n < L.length - 1 ? L[+n + 1].x - (kind === "wing" ? 12 : 0) : W, right = q.x + q.w;
      if (!part) q.x = lim(half(q.x + dx), lo, hi - q.w); if (part === "l") { q.x = lim(half(q.x + dx), lo, right - min); q.w = right - q.x; } if (part === "r") q.w = lim(half(q.w + dx), min, hi - q.x); if (kind === "dormer") { const most = Shape.spare(L, W, +n); if (q.w > most) { if (part === "l") q.x = right - most; q.w = most; } } if (part === "f") q.d = lim(q.d + dy, 0, f.up - 3); if (part === "e") q.d = lim(q.d + dy, 12, Math.max(12, Math.min(f.reach, Outline.least(f.land, q.x, q.w, "hi")))); }
    if (kind === "dormer") L.forEach(z => { delete z.auto; });
    if (kind === "dormer" && q && Math.abs(dx) > 0.01) { const lo = n > 0 ? L[n - 1].x + L[n - 1].w : 0, hi = +n < L.length - 1 ? L[+n + 1].x : W, near = x => walls.reduce((b, w) => Math.abs(w - x) < Math.abs(b - x) ? w : b, 1e9), a = near(q.x), b = near(q.x + q.w), end = q.x + q.w;
      if (part === "l") { if (Math.abs(a - q.x) <= 3 && a >= lo && end - a >= 8) { q.w = end - a; q.x = a; } } else if (part === "r") { if (Math.abs(b - end) <= 3 && b <= hi && b - q.x >= 8) q.w = b - q.x; }
      else if (!part) { const da = a - q.x, db = b - end, d = Math.abs(da) <= Math.abs(db) ? da : db; if (Math.abs(d) <= 3 && q.x + d >= lo && end + d <= hi) q.x += d; } }
    c.shape = Shape.write(S); return c;
  }
  const wallsOf = (units, f) => { const p = units?.floors?.find(q => q.type_id === "T2"); return p ? [...new Set(p.units.filter(u => u.facade === "S").flatMap(u => [u.x, u.x + u.w]).map(x => Math.round((x - f.x0) * 1000) / 1000))].sort((a, b) => a - b) : []; };
  const NAMES = { wall: { n: "Building depth", s: "Street wall", e: "East side", w: "West side" }, dormer: "Dormer", wing: "Wing", core: "Core", lane: "Corridor" };

  // A new dormer or wing in the largest free piece of wall.
  function added(kind, c0, o, walls) {
    const f = o.f, S = shapeOf(o), L = S[kind + "s"], gap = kind === "wing" ? 12 : 0, want = kind === "wing" ? 60 : Math.max(16, Math.min(30, f.W * 0.4)), min = kind === "wing" ? 24 : 8; let best = null, x = 0; for (const q of [...[...L].sort((a, c) => a.x - c.x), { x: f.W + gap, w: 0 }]) { const room = q.x - gap - x; if (!best || room > best.w) best = { x, w: room }; x = q.x + q.w + gap; }
        if (kind === "dormer") { L.forEach(z => { delete z.auto; }); best.w = Math.min(best.w, Math.max(Shape.spare(L, f.W), 0)) || 0; } if (best.w < min) return null; let w = Math.min(want, best.w), x0 = best.x + (best.w - w) / 2; if (kind === "dormer") { // between two unit walls of the floor below, when there are any
          let top = null; for (const a of walls) for (const b of walls) if (b - a >= 12 && b - a <= 46 && a >= best.x - .01 && b <= best.x + best.w + .01) { const far = Math.abs(b - a - want) + Math.abs((a + b) / 2 - best.x - best.w / 2) / 4; if (!top || far < top.far) top = { far, a, b }; } if (top) { x0 = top.a; w = top.b - top.a; } }
        const q = { x: x0, w, n: 0, d: 0 }; if (kind === "wing") { const at = x => Outline.least(f.land, x, w, "legal"); let top = q.x; for (let x = best.x; x <= best.x + best.w - w + 0.01; x += 2) if (at(x) > at(top) + 3) top = x; q.x = top; q.d = Math.max(12, Math.min(f.reach, at(top) >= 12 ? at(top) : Outline.least(f.land, top, w, "hi"))); } L.push(q); L.sort((a, c) => a.x - c.x); return { c: { ...c0, shape: Shape.write(S) }, sel: kind + ":" + L.indexOf(q) }; 
  }
  // Write a change in Concept and remember how it was, for Undo.
  function keep(h, c, msg) { const a = snap(h.inputs.concept), b = snap(c), d = Object.fromEntries(KEYS.filter(k => a[k] !== b[k]).map(k => [k, b[k]])); if (!Object.keys(d).length) return false; past.push(a); if (past.length > 60) past.shift(); h.setIn({ concept: d }, msg); return true; }
  function undo(h) { if (!past.length) return; const { goal, ...p } = past.pop(); h.setIn({ concept: p, ...(goal === undefined ? {} : { feasibility: { goal } }) }, "Last change undone"); }

  return { added, keep, undo, wallsOf, plan, deepest, run, shapeOf, moved, PLANS, past };
})();
globalThis.Editor = Editor;
