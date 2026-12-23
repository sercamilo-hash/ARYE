// Unit types: units with the same shape, or its mirror, become one type with one layout. Pure: no DOM, no state.
const Types = (() => {
  const r3 = x => Math.round(x * 1000) / 1000, r1 = x => Math.round(x * 10) / 10, WALL = 0.4, ORDER = ["studio", "br1", "br2", "br3"];
  // The unit seen from inside its window wall, windows below: widths and depths from left to right.
  const seen = u => { if (u.drawn) return { z: Drawn.same(u), dark: 0, back: false, wet: false, drawn: true }; const L = Rooms.local(u), back = u.facade === "N" || u.facade === "W"; return { z: back ? [...L.zones].reverse() : L.zones, dark: Math.round((u.bays || []).reduce((t, q) => t + (q.dark ? q.w : 0), 0)), back, wet: (u.wet === "R") !== back }; };
  const away = (a, b) => a.length !== b.length ? 1e9 : Math.max(...a.map((q, k) => Math.max(Math.abs(q[0] - b[k][0]), Math.abs(q[1] - b[k][1])))), flip = z => [...z].reverse(), name = z => z.map(q => `${r1(q[0])}x${r1(q[1])}`).join("_");
  const turnId = (id, on) => !on || !id ? id : id.endsWith("'") ? id.slice(0, -1) : id + "'";
  // Groups of one floor list. within = how far, in feet, two shapes may differ and still be one type.
  function group(floors, within) {
    const exact = new Map(); for (const f of floors) for (const u of f.units) { const s = seen(u); if (!s.z.length) continue; const a = name(s.z), b = s.drawn ? a + "~" : name(flip(s.z)), key = u.type + ":" + (b < a ? b : a) + (s.dark ? "+" + s.dark : ""), g = exact.get(key) || { key, type: u.type, z: b < a ? flip(s.z) : s.z, dark: s.dark, all: [], n: 0 }; g.all.push({ f, u, s }); g.n += f.to - f.from + 1; exact.set(key, g); }
    const out = []; for (const g of [...exact.values()].sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1))) { const t = out.find(t => t.type === g.type && t.dark === g.dark && Math.min(away(t.z, g.z), away(t.z, flip(g.z))) <= within + 1e-6); if (t) { t.all.push(...g.all); t.n += g.n; } else out.push(g); }
    out.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || b.n - a.n || (a.key < b.key ? -1 : 1));
    const seq = {}; for (const t of out) { const k = seq[t.type] = (seq[t.type] ?? -1) + 1; t.name = `${U.types[t.type]}-${k < 26 ? String.fromCharCode(65 + k) : k + 1}${t.all[0].u.office && Rooms.of(t.all[0].u).rooms.some(q => q.name === "Home office") ? " + office" : ""}`; const even = away(t.z, flip(t.z)) < 0.3; for (const q of t.all) q.mirror = q.s.drawn ? false : even ? q.s.wet : away(q.s.z, t.z) > away(flip(q.s.z), t.z); }
    return out;
  }
  // From the layout of a type to the layout of one of its units, and back.
  const own = (q, id) => turnId(id, q.mirror !== q.s.back);
  // ---- inside a unit: a goes along the windows from the side where its layout starts, b goes in from them ----
  // Everything placed here uses these two, never the building, so mirrored units get mirrored doors and furniture.
  const COUNTER = 2.1, CLEAR = 3, DOOR = { bed: 2.67, office: 2.67, bath: 2.33 }, HOST = { live: ["hall", "live", "cook"], cook: ["hall", "live", "cook"], hall: ["hall", "live", "cook"], bed: ["hall", "live", "cook"], office: ["hall", "live", "cook"], bath: ["hall", "live", "cook", "bed"], closet: ["bed", "hall", "live", "cook", "bath"], wash: ["hall", "live", "cook"] };
  const kindOf = q => q.name === "W/D" ? "wash" : q.name === "Home office" ? "office" : q.kind, wallKitchen = q => q.kind === "cook" && Math.min(q.w, q.d) < 3 && q.d > q.w * 2, hit = (p, q) => Math.min(p.a + p.w, q.a + q.w) - Math.max(p.a, q.a) > 0.05 && Math.min(p.b + p.d, q.b + q.d) - Math.max(p.b, q.b) > 0.05;
  function frame(u, back) {
    const L = Rooms.local(u), S = L.far ? -1 : 1;
    return { L, into: q => { const w = L.turn ? q.d : q.w, d = L.turn ? q.w : q.d, a = (L.turn ? q.y : q.x) - L.a0, p = L.turn ? q.x : q.y; return { ...q, a: back ? L.W - a - w : a, b: (L.far ? L.out - p - d : p - L.out) - 1, w, d }; },
      out: q => { const A = L.a0 + (back ? L.W - q.a - q.w : q.a), p = L.far ? L.out - 1 - q.b - q.d : L.out + 1 + q.b; return L.turn ? { ...q, x: p, y: A, w: q.d, d: q.w } : { ...q, x: A, y: p, w: q.w, d: q.d }; } };
  }
  // How two rooms touch: the line between them, its stretch and the thickness of the wall. v = the wall goes in from the windows.
  function touch(p, q) {
    for (const [s, w, t, l, v] of [["a", "w", "b", "d", 1], ["b", "d", "a", "w", 0]]) for (const [m, n] of [[p, q], [q, p]]) { const gap = n[s] - m[s] - m[w], from = Math.max(m[t], n[t]), to = Math.min(m[t] + m[l], n[t] + n[l]); if (gap > -0.06 && gap < 0.62 && to - from > 0.3) return { v, at: (m[s] + m[w] + n[s]) / 2, s: from, e: to, gap }; } return null;
  }
  // Which room each one is entered from, from the entry inwards. lost = nobody gets there without crossing a bedroom or a counter.
  function reach(R) {
    const n = R.length, T = R.map((p, i) => R.map((q, j) => i < j ? touch(p, q) : null)), start = R.findIndex(q => q.name === "Entry"), links = [], got = new Set(start < 0 ? [] : [start]), pass = i => kindOf(R[i]) !== "office" && (R[i].kind !== "cook" || !wallKitchen(R[i]) && R[i].w >= CLEAR && R[i].d - COUNTER >= CLEAR);
    const at = (i, j) => { let t = T[Math.min(i, j)][Math.max(i, j)]; if (t) for (const k of [i, j]) if (R[k].kind === "cook" && !wallKitchen(R[k]) && t.v) t = { ...t, e: Math.min(t.e, R[k].b + R[k].d - COUNTER) }; return t; };
    const grow = kinds => { for (;;) { for (let go = true; go;) { go = false; for (const i of [...got]) if (pass(i)) for (let j = 0; j < n; j++) { const t = !got.has(j) && at(i, j); if (t && t.gap < 0.15 && t.e - t.s > 2 && ["live", "cook", "hall"].includes(R[i].kind) && ["live", "cook", "hall"].includes(R[j].kind)) { got.add(j); go = true; } } }
      let best = null; for (let j = 0; j < n; j++) { const k = kindOf(R[j]); if (got.has(j) || !kinds.includes(k)) continue; const small = k === "closet" || k === "wash", need = DOOR[k] ? DOOR[k] + 0.1 : small ? 2 : 2.5; for (const i of got) { if (!pass(i)) continue; const t = at(i, j), rank = HOST[k].indexOf(R[i].kind); if (!t || rank < 0 || t.e - t.s < need) continue; const cost = small ? rank * 0.01 - (t.e - t.s) : rank * 10 + j * 0.01; if (!best || cost < best.cost) best = { cost, i, j, t, k }; } }
      if (!best) return; got.add(best.j); links.push(best); } };
    if (start >= 0) { grow(["hall", "live", "cook"]); grow(["bed"]); grow(["office"]); grow(["bath"]); grow(["closet", "wash"]); }
    return { T, links, lost: R.filter((q, k) => !got.has(k) && q.name && !wallKitchen(q)).map(q => q.name) };
  }
  const lost = (u, l) => { if (u.drawn) return Drawn.lost(u); const F = frame(u, l.id.endsWith("'")); return reach(l.rooms.map(F.into)).lost; };
  // Fixtures and beds a room can take, the usual one first.
  function sets(q) {
    const put = (a, b, w, d) => a < -0.01 || b < -0.01 || a + w > q.w + 0.01 || b + d > q.d + 0.01 ? null : { a: q.a + a, b: q.b + b, w, d }, o = [], W = q.w, D = q.d;
    if (q.kind === "bath") for (const end of [1, 0]) for (const side of [0, 1]) o.push(D > W ? [put(0.1, end ? D - 2.6 : 0.1, W - 0.2, 2.5), put(side ? W - 2.4 : 0.1, end ? D - 5.2 : 3.5, 2.3, 1.7), put(side ? W - 1.9 : 0.1, end ? D - 8.4 : D - 3.2, 1.8, 2.4)] : [put(end ? W - 2.6 : 0.1, 0.1, 2.5, D - 0.2), put(end ? W - 5.2 : 3.5, side ? 0.1 : D - 2.4, 1.7, 2.3), put(end ? W - 8.4 : D > 9 ? D - 3.2 : 6.2, side ? 0.1 : D - 1.9, 2.4, 1.8)]);
    if (q.kind === "bed" && W > 8 && D > 8) for (const b of [1.2, Math.max(0.2, (D - 5) / 2), D - 5.2, 0.2]) for (const side of [0, 1]) o.push([put(side ? W - 6.9 : 0.2, b, 6.7, 5), put(side ? W - 1.6 : 0.2, b + 0.4, 1.4, 4.2)]);
    if (/^Living/.test(q.name) && W > 7 && D > 8) for (const b of [(D - 6.4) / 2, 0.8, D - 6.8]) for (const side of [0, 1]) o.push([put(side ? W - 3.2 : 0.3, b, 2.9, 6.4)]);
    if (q.name === "Home office") for (const s of [[0.2, 0.2, 4.5, 2], [0.2, 0.2, 2, 4.5], [W - 4.7, 0.2, 4.5, 2], [W - 2.2, 0.2, 2, 4.5], [0.2, D - 2.2, 4.5, 2], [W - 4.7, D - 2.2, 4.5, 2]]) o.push([put(...s)]);
    return o.map(s => s.filter(Boolean));
  }
  const kept = new WeakMap();
  // The whole inside of a unit with one layout: rooms, doors, openings, furniture and what does not work.
  function plan(u, l) {
    const had = kept.get(l); if (had?.u === u) return had;
    if (u.drawn) { const own = { u, F: { L: { W: u.w, full: u.d }, into: q => q, out: q => q }, R: l.rooms, T: [], doors: [], things: u.drawn.things, lost: Drawn.lost(u), clash: [], free: [], spare: 0 }; kept.set(l, own); return own; }
    const F = frame(u, l.id.endsWith("'")), R = l.rooms.map(F.into), { T, links, lost } = reach(R), doors = [], things = [], clash = [], entry = R.find(q => q.name === "Entry"), top = F.L.full, front = d => d.v ? { a: d.at - 2, w: 4, b: d.s, d: d.e - d.s } : { a: d.s, w: d.e - d.s, b: d.at - 2, d: 4 };
    let door = null; if (u.gate && l.id[0] === "G") { const Z = l.id.endsWith("'") ? [...F.L.zones].reverse() : F.L.zones, w0 = Z[0][0], s = Math.min(top - 4.2, top - 2.67 - 1.5); door = { v: 1, at: w0 + 0.25, s, e: s + 3, gap: 0.5, kind: "entry", swing: { a: w0 - 3, b: s, w: 3, d: 3 }, hinge: 0, to: -1 }; } else if (entry && entry.b + entry.d > top - 0.3) { const w = Math.min(3, entry.w - 0.2); door = { v: 0, at: top + 0.25, s: entry.a + (entry.w - w) / 2, e: entry.a + (entry.w + w) / 2, gap: 0.5, kind: "entry", swing: { a: entry.a + (entry.w - w) / 2, b: top - w, w, d: w }, hinge: 0, to: -1 }; }
    for (const { i, j, t, k } of links) if (!DOOR[k]) { const small = k === "closet" || k === "wash", w = Math.min(small ? 5 : 4, t.e - t.s - (small ? 0.2 : 0)), s = (t.s + t.e - w) / 2; doors.push({ v: t.v, at: t.at, s, e: s + w, gap: Math.max(t.gap, 0.1), kind: small ? "closet" : "open", to: j, from: i }); }
    for (const { i, j, t, k } of links) if (DOOR[k]) { // the door and the furniture are chosen together
      const q = R[j], w = DOOR[k], near = doors.filter(d => d.to === j || d.from === j).map(front); let best = null;
      const ends = [[t.s + 0.3, 0], [t.e - 0.3 - w, 1], [(t.s + t.e - w) / 2, 0]].map(([s, h]) => [Math.max(t.s, Math.min(t.e - w, s)), h]); if (t.v ? k === "bed" : q.kind === "bed") ends.splice(0, 2, ends[1], ends[0]);
      ends.forEach(([s, hinge], n) => { const in1 = t.v ? q.a > t.at - 0.1 : q.b > t.at - 0.1, swing = t.v ? { a: in1 ? q.a : q.a + q.w - w, b: s, w, d: w } : { a: s, b: in1 ? q.b : q.b + q.d - w, w, d: w }; const S = sets(q); (S.length ? S : [[]]).forEach((set, m) => { const bump = set.filter(z => hit(z, swing)).length, cost = bump * 100 + near.filter(z => set.some(y => hit(y, z))).length * 3 + n * 4 + m * 0.5 + (set.length < (S[0]?.length || 0) ? 6 : 0); if (!best || cost < best.cost) best = { cost, bump, set, d: { v: t.v, at: t.at, s, e: s + w, gap: Math.max(t.gap, 0.1), kind: "door", to: j, from: i, swing, hinge } }; }); });
      doors.push(best.d); things.push(...best.set); if (best.bump) clash.push(q.name || "Bath"); }
    R.forEach((q, k) => { if (q.kind === "cook") things.push(wallKitchen(q) ? { a: q.a, b: q.b, w: q.w, d: q.d } : { a: q.a, b: q.b + q.d - COUNTER, w: q.w, d: COUNTER }); if (/^Living/.test(q.name)) { const no = [...doors.map(front), ...R.filter(z => z.kind === "cook")], s = sets(q).find(s => s.length && !s.some(z => no.some(y => hit(z, y)))); if (s) things.push(...s); } });
    // Floor of the unit with no room on it, in cells of half a foot.
    const free = []; let a = 0; const Z = (F.L.zones.length && l.id.endsWith("'") ? [...F.L.zones].reverse() : F.L.zones), cover = R.map(q => ({ a: q.a - 0.45, b: q.b - 0.45, w: q.w + 0.9, d: q.d + 0.9 })); for (const [w, d] of Z) { for (let x = a; x < a + w - 0.4; x += 0.5) { let run = null; for (let y = 0; y < d; y += 0.5) { const on = cover.some(q => x + 0.25 > q.a && x + 0.25 < q.a + q.w && y + 0.25 > q.b && y + 0.25 < q.b + q.d); if (on || y + 0.5 > d) run = null; else if (run) run.d += 0.5; else free.push(run = { a: x, b: y, w: 0.5, d: 0.5 }); } } a += w; }
    const spare = Math.round(free.reduce((t, q) => t + q.w * q.d, 0)), out = { u, F, R, T, doors: door ? [door, ...doors] : doors, things, lost: door || !R.length ? lost : ["the unit, from the corridor", ...lost], clash, free: spare > 10 ? free : [], spare: spare > 10 ? spare : 0 }; kept.set(l, out); return out;
  }
  // Axis of every wall between rooms, in the building. Openings are left out; doors are not, because a door sits in its wall.
  function walls(u, l) {
    if (u.drawn) return u.drawn.walls;
    const { R, T, F, doors } = plan(u, l), L = []; T.forEach(r => r.forEach(t => { if (!t || t.gap < 0.2) return; let q = L.find(q => q.v === t.v && Math.abs(q.at - t.at) < 0.08); if (!q) L.push(q = { v: t.v, at: t.at, X: [] }); q.X.push([t.s, t.e]); }));
    const S = []; for (const q of L) { let run = null; for (const [s, e] of q.X.sort((a, b) => a[0] - b[0])) if (run && s <= run.e + WALL + 0.1) run.e = Math.max(run.e, e); else S.push(run = { v: q.v, at: q.at, s, e }); }
    for (const q of S) for (const k of ["s", "e"]) { const m = S.find(o => o.v !== q.v && Math.abs(o.at - q[k]) < 0.45 && q.at > o.s - 0.45 && q.at < o.e + 0.45); if (m) q[k] = m.at; }
    let out = S; for (const d of doors.filter(d => d.kind === "open")) out = out.flatMap(q => q.v !== d.v || Math.abs(q.at - d.at) > 0.1 || d.e <= q.s || d.s >= q.e ? [q] : [{ ...q, e: d.s }, { ...q, s: d.e }]);
    return out.filter(q => q.e - q.s > 0.5).map(q => { const z = F.out(q.v ? { a: q.at, b: q.s, w: 0, d: q.e - q.s } : { a: q.s, b: q.at, w: q.e - q.s, d: 0 }); return [z.x, z.y, z.x + z.w, z.y + z.d].map(r3); });
  }
  const layout = (v, f, u) => Rooms.of(u, v.unit_types?.units[f.type_id + "." + u.id]?.id), picks = v => { const m = new Map(); for (const f of v.units?.floors || []) for (const u of f.units) { const q = v.unit_types?.units[f.type_id + "." + u.id]; if (q) m.set(u, q); } return m; };
  const furniture = (u, l) => { const p = plan(u, l); return p.things.map(p.F.out); };
  // ---- drawing: windows below, walls solid, one scale ----
  function draw(u, l, s, big) {
    if (u.drawn) return Drawn.picture(u, s, big);
    const { F, R, doors, things, free, spare } = plan(u, l), L = F.L, rev = u.facade === "N" || u.facade === "W", turn = l.id.endsWith("'") !== rev, W = L.W, pad = big ? 22 : 3, H = L.full * s + pad * 2, lo = Math.min(0, ...R.map(q => q.dark ? q.a - 0.4 : 0)), hi = Math.max(W, ...R.map(q => q.dark ? q.a + q.w + 0.4 : 0)), A = a => turn ? hi - a : a - lo, X = a => r1(pad + A(a) * s), Y = b => r1(H - pad - b * s), rect = (q, fill, more = "") => `<rect x="${Math.min(X(q.a), X(q.a + q.w))}" y="${Y(q.b + q.d)}" width="${r1(q.w * s)}" height="${r1(q.d * s)}" fill="${fill}" ${more}/>`, soft = `stroke="var(--soft)" stroke-width="1" fill="none"`;
    let a = 0, g = ""; const z = l.id.endsWith("'") ? [...L.zones].reverse() : L.zones, top = []; for (const [w, d] of z) { top.push([a, d], [a + w, d]); a += w; } g += `<polygon points="${[[0, 0], ...top, [W, 0]].map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="var(--core)" stroke="var(--core)" stroke-width="${r1(0.9 * s)}"/>`;
    for (const q of R) if (q.dark) g += rect({ a: q.a - 0.5, b: q.b - 0.5, w: q.w + 1, d: q.d + 1 }, "var(--core)");
    for (const q of free) g += rect({ ...q, w: q.w + 0.05 }, "var(--spare)");
    const live = q => ["live", "bed", "cook"].includes(q.kind); for (const q of R) g += rect(q, live(q) ? `var(--${u.type})` : "var(--bg)", big && q.name ? `data-tip="${U.esc(`${q.name}\n${r1(q.w)} x ${r1(q.d)} ft\n${U.n(q.area)} sf`)}"` : "");
    for (const d of doors) g += rect(d.v ? { a: d.at - d.gap / 2 - 0.03, w: d.gap + 0.06, b: d.s, d: d.e - d.s } : { a: d.s, w: d.e - d.s, b: d.at - d.gap / 2 - 0.03, d: d.gap + 0.06 }, "var(--bg)");
    for (const q of R) if ((["live", "bed"].includes(q.kind)) && q.name && q.b < 0.3 && q.w > 4) g += rect({ a: q.a + q.w * 0.2, b: -0.45, w: q.w * 0.6, d: 0.45 }, "var(--bg)", `stroke="var(--core)" stroke-width="0.6"`);
    if (big) { for (const q of things) g += rect(q, "var(--bg)", `stroke="#b5b5b5" stroke-width="0.8" pointer-events="none"`);
      for (const d of doors) { if (d.kind === "closet") g += d.v ? `<path d="M${X(d.at)} ${Y(d.s)}V${Y(d.e)}" ${soft}/>` : `<path d="M${X(d.s)} ${Y(d.at)}H${X(d.e)}" ${soft}/>`; if (!d.swing) continue;
        const q = d.swing, w = q.w, lo = d.v ? q.a > d.at - 0.1 : q.b > d.at - 0.1, h = d.hinge ? 1 : 0, P = d.v ? [[lo ? q.a : q.a + w, h ? q.b + w : q.b], [lo ? q.a + w : q.a, h ? q.b + w : q.b], [lo ? q.a : q.a + w, h ? q.b : q.b + w]] : [[h ? q.a + w : q.a, lo ? q.b : q.b + w], [h ? q.a + w : q.a, lo ? q.b + w : q.b], [h ? q.a : q.a + w, lo ? q.b : q.b + w]], [O, tip, end] = P.map(p => [X(p[0]), Y(p[1])]), cross = (tip[0] - O[0]) * (end[1] - O[1]) - (tip[1] - O[1]) * (end[0] - O[0]);
        g += `<path d="M${O.join(" ")}L${tip.join(" ")}A${r1(w * s)} ${r1(w * s)} 0 0 ${cross > 0 ? 1 : 0} ${end.join(" ")}" ${soft} pointer-events="none"/>`; }
      const word = (q, T, size, back) => { const w = q.w * s, h = q.d * s, cx = r1((X(q.a) + X(q.a + q.w)) / 2), cy = Y(q.b + q.d / 2), t = (y, x, b) => `<text x="${cx}" y="${r1(y)}" font-size="${b ? 13 : 12}" text-anchor="middle" pointer-events="none" style="fill:var(--ink);paint-order:stroke;stroke:${back};stroke-width:4px" ${b ? 'font-weight="600"' : ""}>${x}</text>`; if (T.length * 7.4 < w && h > 15) { const two = h > 38 && size.length * 6.6 < w; return t(cy + (two ? -2 : 4.5), T, 1) + (two ? t(cy + 14, size) : ""); } return T.length * 7.4 < h && w > 15 ? `<text transform="translate(${r1(cx + 4)} ${cy}) rotate(-90)" font-size="12" text-anchor="middle" pointer-events="none">${T}</text>` : ""; };
      for (const q of R) if (q.name) g += word(q, q.name === "Living and sleeping" ? "Living" : q.name, q.kind === "closet" ? "" : `${r1(q.w)} x ${r1(q.d)}`, live(q) ? `var(--${u.type})` : "var(--bg)");
      if (spare) { const x0 = Math.min(...free.map(q => q.a)), x1 = Math.max(...free.map(q => q.a + q.w)), y0 = Math.min(...free.map(q => q.b)), y1 = Math.max(...free.map(q => q.b + q.d)); if ((x1 - x0) * (y1 - y0) < spare * 1.6) g += word({ a: x0, b: y0, w: x1 - x0, d: y1 - y0 }, "Unassigned", `${spare} sf`, "var(--spare)"); } }
    const w = r1((hi - lo) * s + pad * 2); return `<svg viewBox="0 0 ${w} ${r1(H)}" width="${w}" height="${r1(H)}" role="img" aria-label="Layout: ${R.filter(q => q.name).map(q => `${q.name} ${r1(q.w)} by ${r1(q.d)} ft`).join(", ")}">${g}</svg>`;
  }
  return { group, own, turnId, plan, lost, walls, furniture, layout, picks, draw, WALL };
})();
globalThis.Types = Types;
