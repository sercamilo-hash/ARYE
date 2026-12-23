// Blocking: fills every strip with units. Deterministic search, no random numbers.
// 1. Each strip is cut by locked units into runs. 2. Every set of units that fills a run exactly is listed.
// 3. A beam search picks the sets that together come closest to the mix. 4. Units are ordered and walls placed.
const T = ["studio", "br1", "br2", "br3"], SHORT = { studio: "Stu", br1: "1BR", br2: "2BR", br3: "3BR" }, BEDS = { studio: 0, br1: 1, br2: 2, br3: 3 };
const EXT = 1, COR = 0.5, PARTY = 2 / 3, HALF = PARTY / 2, CORE = 0.5, EPS = 1e-6, GRID = 0.5, SHALLOW = 14, DOOR = 10, ROOM = 9, NECK = 6.5; // NECK: the same width when rooms may be 8 ft wide and the entry is a passage beside the core. DOOR: least width at the corridor of a unit that wraps the core. ROOM: least depth of a room behind it
const OPTIONS = {
  mix: ["Closest to the mix", "Gets as near as possible to the target percentages."],
  corners: ["3 bedrooms at the corners", "Uses the building corners for the largest units, then gets close to the mix."],
  more: ["More units", "Fits more units on each floor. The mix moves towards smaller ones."]
};
const r3 = x => Math.round(x * 1000) / 1000, r1 = x => Math.round(x * 10) / 10;

// Gross width range of each type in a strip: party walls included, net area and frontage both respected.
const ranges = (dn, sizes, front) => T.map(t => { const lo = Math.max(front[t], sizes[t].min / dn), hi = sizes[t].max / dn; return { t, lo: lo + PARTY, hi: hi + PARTY, ok: dn > 0 && lo <= hi + EPS }; });

// Every set of units (how many of each type) that fills a width. If none does, the sets that leave least over.
function fills(W, R, need = W) { // need: the most the units must be able to reach, when the end units give some
  const full = [], part = []; let least = Infinity;
  const go = (k, c, lo, hi) => {
    if (lo > W + EPS) return;
    if (k === 4) { if (hi >= need - EPS && lo > 0) full.push(c); else { const left = need - hi; least = Math.min(least, left); part.push([c, left]); } return; }
    if (!R[k].ok) return go(k + 1, [...c, 0], lo, hi);
    for (let n = 0; lo + n * R[k].lo <= W + EPS; n++) go(k + 1, [...c, n], lo + n * R[k].lo, hi + n * R[k].hi);
  };
  go(0, [], 0, 0);
  if (!full.length && !part.length) return [[0, 0, 0, 0]]; // narrower than its own walls
  if (full.length) { full.full = true; return full; }
  const out = part.filter(p => p[1] <= least + 0.25).map(p => p[0]); out.least = least; return out;
}

// The space behind the stairs and elevators has windows but no corridor. The unit beside it takes it as rooms:
// more area and more front for the same corridor length. p = { area, front } of that space.
const plus = (dn, sizes, front, ...ps) => T.map(t => { const A = ps.reduce((a, p) => a + p.area, 0), L = ps.reduce((a, p) => a + p.front, 0), lo = Math.max(front.room ? NECK : DOOR, front[t] - L, (sizes[t].min - A) / dn), hi = (sizes[t].max - A) / dn; return { t, lo: lo + PARTY, hi: hi + PARTY, ok: dn > 0 && lo <= hi + EPS && !(t === "studio" && ps.some(p => p.dark)) && !(t === "br3" && ps.some(p => p.tail)) }; }); // a studio has no use for a room without a window, and beside an end stair the third bedroom would be reached through the second
// Like fills, when one or both end units have that extra space. Each set remembers which types go at the ends.
function fillsEnds(W, R, RL, RR, Rb) {
  const full = new Map(), part = []; let least = Infinity;
  const keep = (c, ends, lo, hi) => { if (lo > W + EPS) return; if (hi >= W - EPS) { const k = c.join() + "|" + ends.join(), s = [...c]; s.ends = ends; if (!full.has(k)) full.set(k, s); } else { const s = [...c]; s.ends = ends; least = Math.min(least, W - hi); part.push([s, W - hi]); } };
  if (RL && RR) T.forEach((_, k) => { if (Rb[k].ok) keep([0, 1, 2, 3].map(n => +(n === k)), [k, k], Rb[k].lo, Rb[k].hi); });
  for (const a of RL ? [0, 1, 2, 3] : [-1]) for (const b of RR ? [0, 1, 2, 3] : [-1]) {
    if ((a >= 0 && !RL[a].ok) || (b >= 0 && !RR[b].ok)) continue; const lo = (a >= 0 ? RL[a].lo : 0) + (b >= 0 ? RR[b].lo : 0), hi = (a >= 0 ? RL[a].hi : 0) + (b >= 0 ? RR[b].hi : 0); if (lo > W + EPS) continue;
    const base = [0, 0, 0, 0]; if (a >= 0) base[a]++; if (b >= 0) base[b]++; keep(base, [a, b], lo, hi);
    for (const m of fills(W - lo, R, W - hi)) if (m.some(x => x)) keep(m.map((x, k) => x + base[k]), [a, b], lo + m.reduce((t, x, k) => t + x * R[k].lo, 0), hi + m.reduce((t, x, k) => t + x * R[k].hi, 0));
  }
  if (full.size) { const out = [...full.values()]; out.full = true; return out; }
  const out = part.length ? part.filter(p => p[1] <= least + 0.25).map(p => p[0]) : [[0, 0, 0, 0]]; out.least = part.length ? least : W; return out;
}

// Large units at building corners, small ones towards the core.
function order(c, L, R, want, lift) {
  if (c.ends) { const [a, b] = c.ends, one = a >= 0 && b >= 0 && c[0] + c[1] + c[2] + c[3] === 1, m = [...c]; if (a >= 0) m[a]--; if (b >= 0 && !one) m[b]--; const mid = order(m, L && a < 0, R && b < 0, want, a >= 0 && b < 0 ? "L" : b >= 0 && a < 0 ? "R" : lift); return [...(a >= 0 ? [a] : []), ...mid, ...(b >= 0 && !one ? [b] : [])]; }
  let list = c.flatMap((n, k) => Array(n).fill(k)).sort((a, b) => b - a);
  const lead = []; if (want >= 0) for (let q = (L ? 1 : 0) + (R ? 1 : 0); q > 0; q--) { const a = list.indexOf(want); if (a >= 0) { lead.push(want); list.splice(a, 1); } }
  list = [...lead, ...list];
  if (!L && !R && lift) return lift === "R" ? list : list.reverse();
  if (L === R) { const a = [], b = []; list.forEach((k, n) => (n % 2 ? b : a).push(k)); return [...a, ...b.reverse()]; }
  return R ? list.reverse() : list;
}

// Widths for an ordered list: slack is shared so units of one type repeat. Middle units settle on a quarter
// foot and the two end units take the difference, when the ranges allow it.
function place(run, list, R0, flip) {
  const RR = list.map((k, n) => n === 0 && run.pl ? (list.length === 1 && run.pr ? run.Rb : run.RL)[k] : n === list.length - 1 && run.pr ? run.RR[k] : R0[k]);
  const W = run.w - run.extra, sum = q => RR.reduce((s, z) => s + z[q], 0), lo = sum("lo"), hi = sum("hi"), f = hi > lo ? Math.min(1, Math.max(0, (W - lo) / (hi - lo))) : 0, last = list.length - 1;
  let w = RR.map(z => z.lo + f * (z.hi - z.lo)); const used = w.reduce((a, b) => a + b, 0), left = W - used;
  if (left < 0.01 && last > 0) { const q = w.map((x, n) => n && n < last ? Math.round(x * 4) / 4 : x), d = (used - q.reduce((a, b) => a + b, 0)) / 2; q[0] += d; q[last] += d; if (q.every((x, n) => x >= RR[n].lo - EPS && x <= RR[n].hi + EPS)) w = q; }
  const over = left > 0.01; if (list.length) { if (!over || !flip) w[0] += run.xl; if (!over || flip) w[last] += run.xr; }
  const gap = list.length ? run.w - w.reduce((a, b) => a + b, 0) : run.w; let x = run.x + (gap > 0.01 && flip ? gap : 0);
  const units = list.map((k, n) => { const u = { k, x, w: w[n] }; x += w[n]; return u; });
  return { units, left: gap > 0.01 ? { x: flip ? run.x : x, w: gap } : null };
}

// Above the setback: cuts a run so its walls meet the walls of the floor below ("marks"). price steers the mix.
function follow(run, R, marks, price, want) {
  const N = Math.round(run.w / GRID), at = n => n === N ? run.w : n * GRID, best = Array(N + 1).fill(null); best[0] = { c: 0 };
  const hit = Array.from({ length: N + 1 }, (_, n) => n === N || marks.some(m => Math.abs(m - run.x - at(n)) < 0.3));
  for (let a = 0; a < N; a++) { if (!best[a]) continue;
    for (let k = 0; k < 4; k++) { if (!R[k].ok) continue; const x0 = a ? 0 : run.xl;
      if (want >= 0 && a === 0 && run.cl && k !== want) continue;
      for (let b = a + Math.max(1, Math.floor((R[k].lo + x0) / GRID) - 1); b <= N; b++) { const w = at(b) - at(a) - x0 - (b === N ? run.xr : 0); if (w > R[k].hi + EPS) { if (b < N) { if (at(b) - at(a) > R[k].hi + x0 + run.xr + 1) break; } continue; } if (w < R[k].lo - EPS) continue;
        if (want >= 0 && b === N && run.cr && k !== want) continue;
        const c = best[a].c + price[k] + (hit[b] ? 0 : 3) + (((a === 0 && run.cl) || (b === N && run.cr)) && k < 2 ? 2 : 0);
        if (!best[b] || c < best[b].c - EPS) best[b] = { c, a, k }; } } }
  if (!best[N]) return null;
  const out = []; for (let b = N; b > 0; b = best[b].a) out.unshift({ k: best[b].k, x: run.x + at(best[b].a), w: at(b) - at(best[b].a) });
  return out;
}
const PRICES = []; for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) for (const c of [0, 1, 2]) for (const d of [0, 1, 2]) if (Math.min(a, b, c, d) === 0) PRICES.push([a + 1, b + 1.6, c + 2.2, d + 3]);

// "T2/S1:br3:0:38.5; ..." Anything unreadable is ignored and counted.
function readLocks(text) {
  const good = [], bad = [];
  String(text || "").split(";").map(s => s.trim()).filter(Boolean).forEach(s => { const m = /^(\w+)\/(\w+):(studio|br1|br2|br3):(-?[\d.]+):([\d.]+)$/.exec(s); if (m && isFinite(m[4]) && isFinite(m[5]) && +m[5] > 0) good.push({ text: s, group: m[1], strip: m[2], k: T.indexOf(m[3]), x: +m[4], w: +m[5] }); else bad.push(s); });
  return { good, bad };
}

// Gives the space behind the cores to the units on its two sides. Tries every split in eighths and keeps the one that
// lets both strips be filled exactly with the least space left as storage.
function shareBacks(groups, F, v) {
  const left = []; if (!(F.backs || []).length) return left;
  const near = (a, b) => Math.abs(a - b) < 0.02, cut = (b, x0, x1) => b.zones.map(z => { const a = Math.max(z.x, x0), e = Math.min(z.x + z.w, x1); return e - a > 0.05 ? { x: r3(a), y: z.y, w: r3(e - a), d: z.d, ...(z.dark ? { dark: true } : {}) } : null; }).filter(Boolean);
  // A piece only counts while every zone from the unit on is deep enough to be a room.
  const good = Z => Z.every(z => z.d >= ROOM && (!z.dark || z.w >= 3)), sum = Z => ({ zones: Z, area: Math.max(0, Z.reduce((t, z) => t + z.w * (z.d - EXT - CORE), 0) - (Z.length ? CORE * 0 : 0)), front: Z.reduce((t, z) => t + (z.dark ? 0 : z.w), 0), dark: Z.reduce((t, z) => t + (z.dark ? z.w * z.d : 0), 0) }); // a dark zone adds area, never front
  for (const p of F.plates) {
    const of = b => groups.filter(g => g.plates[0] === p.id && (b.turn ? g.strip.id === b.strip : b.side ? g.street && b.zones.every(z => near(z.y, g.strip.y)) : !g.strip.turn && g.strip.facade === "N"));
    const at = (p.backs || F.backs).filter(b => of(b).length).map(b => { const gs = of(b), run = (e, side) => { for (const g of gs) { if (!near(side ? g.strip.x : g.strip.x + g.strip.w, e)) continue; const r = side ? g.runs.find(q => near(q.x, e)) : g.runs.find(q => near(q.x + q.w, e)); return r ? { r } : { u: g.fixed.find(u => near(side ? u.x : u.x + u.w, e)), g }; } return null; }; return { b, gs, L: run(b.x, 0), R: run(b.x + b.w, 1) }; });
    const refit = r => { const g = r.g; if (!r.pl && !r.pr) { r.RL = r.RR = r.Rb = null; r.sets = fills(r.w - r.extra, g.R); return; } const S = [g.dn, g.sizes || v.unit_sizes, g.front || v.min_frontage]; r.RL = r.pl ? plus(...S, r.pl) : null; r.RR = r.pr ? plus(...S, r.pr) : null; r.Rb = r.pl && r.pr ? plus(...S, r.pl, r.pr) : null; r.sets = fillsEnds(r.w - r.extra, g.R, r.RL, r.RR, r.Rb); };
    const put = (q, a, c) => { const { b, L, R } = q, ZL = a ? cut(b, b.x, b.x + b.w * a / 8) : [], ZR = c ? cut(b, b.x + b.w * (1 - c / 8), b.x + b.w) : []; if (!good(ZL) || !good(ZR)) return false; if (L?.r) L.r.pr = ZL.length ? { ...sum(ZL), tail: b.turn } : null; if (R?.r) R.r.pl = ZR.length ? { ...sum(ZR), tail: b.turn } : null; q.a = a; q.c = c; for (const r of new Set([L?.r, R?.r].filter(Boolean))) refit(r); return true; };
    const TRY = []; for (let a = 0; a <= 8; a++) for (let c = 0; a + c <= 8; c++) TRY.push([a, c]); TRY.sort((p, q) => (8 - p[0] - p[1]) - (8 - q[0] - q[1]) || Math.abs(p[0] - p[1]) - Math.abs(q[0] - q[1]));
    // Cost of a split: strips not filled first, then a poor choice of units, then space lost.
    const cost = q => [q.L?.r, q.R?.r].filter(Boolean).reduce((t, r) => t + (r.sets.full ? Math.max(0, 5 - r.sets.length) * 0.6 : 40 + (r.sets.least ?? r.w) * 3), 0) + (8 - q.a - q.c) * (q.b.zones.some(z => z.dark) ? 2.5 : 1.2);
    for (let turn = 0; turn < 2; turn++) for (const q of at) { let best = null; for (const [a, c] of TRY) { if ((a && !q.L?.r) || (c && !q.R?.r) || !put(q, a, c)) continue; const z = cost(q); if (!best || z < best.z - EPS) best = { z, a, c }; } if (best) put(q, best.a, best.c); }
    for (const q of at) for (const z of cut(q.b, q.b.x + q.b.w * (q.a || 0) / 8, q.b.x + q.b.w * (1 - (q.c || 0) / 8))) left.push({ ...(q.b.turn ? { ...z, x: z.y, y: z.x, w: z.d, d: z.w } : z), plates: q.gs[0].plates });
  }
  return left;
}

function setup(v, i) {
  const F = v.footprint, plates = F.plates || [{ id: "T1", from: 1, to: 1, height: 10, ring: F.ring, box: F.box, strips: F.strips }], groups = [], locks = readLocks(i.locks), lost = [];
  // A wing strip runs along y. It is laid out as if it ran along x, and turned back when the units are ready.
  for (const p of plates) for (const s0 of p.strips) {
    const s = s0.turn ? { ...s0, x: s0.y, y: s0.x, w: s0.d, d: s0.w, facade: s0.facade === "W" ? "S" : "N" } : s0;
    const key = [s.id, s.x, s.y, s.w, s.d].join("|"); let g = groups.find(q => q.key === key);
    const x0 = s.turn ? -1e9 : p.box.x0, x1 = s.turn ? (s.end ? s.x + s.w : 1e9) : p.box.x1;
    if (!g) groups.push(g = { key, strip: s, x0, x1, plates: [], n: 0, dn: s.d - EXT - COR });
    g.plates.push(p.id); g.n += p.to - p.from + 1;
  }
  const near = (a, b) => Math.abs(a - b) < 0.01, want = T.indexOf(i.corners);
  for (const g of groups) {
    if (g.strip.pieces) { g.cut = Outline.warp(g.strip.pieces); const m = Math.min(1.3, g.cut.deepest / g.cut.D); g.front = Object.fromEntries(T.map(t => [t, v.min_frontage[t] * m])); g.sizes = Object.fromEntries(T.map(t => { const q = v.unit_sizes[t], z = Math.min(12, (q.max - q.min) / 4); return [t, { min: q.min + z, max: q.max - z }]; })); }
    g.R = ranges(g.dn, g.sizes || v.unit_sizes, g.front || v.min_frontage); g.S = g.strip.facade === "S"; g.street = g.S && !g.strip.turn; g.fixed = [];
    for (const l of locks.good.filter(l => l.strip === g.strip.id && g.plates.includes(l.group)).sort((a, b) => a.x - b.x)) {
      const x = g.strip.x + l.x, prev = g.fixed[g.fixed.length - 1];
      if (x < g.strip.x - 0.01 || x + l.w > g.strip.x + g.strip.w + 0.01 || (prev && x < prev.x + prev.w - 0.01)) { l.used = true; lost.push(l); continue; }
      l.used = true; g.fixed.push({ k: l.k, x, w: l.w, lock: l.text });
    }
    g.runs = []; let a = g.strip.x; const end = g.strip.x + g.strip.w;
    for (const f of [...g.fixed, { x: end, w: 0 }]) {
      if (f.x - a > 0.1) { const cl = near(a, g.x0), cr = near(f.x, g.x1), edge = (c, q) => c ? EXT - HALF : near(q, g.strip.x) || near(q, end) ? CORE - HALF : 0, xl = edge(cl, a), xr = edge(cr, f.x), lifts = g.S || g.strip.turn ? [] : (v.cores || []).map(c => c.lift).filter(Boolean), lift = lifts.some(c => near(c.x, f.x)) ? "R" : lifts.some(c => near(c.x + c.w, a)) ? "L" : "";
        g.runs.push({ g, x: a, w: f.x - a, cl, cr, xl, xr, lift, extra: xl + xr, n: g.n, sets: fills(f.x - a - xl - xr, g.R) }); }
      a = f.x + f.w;
    }
  }
  const backs = shareBacks(groups, F, v);
  locks.good.filter(l => !l.used).forEach(l => lost.push(l));
  // Upper street strips are solved against the walls below, the rest by search.
  const S = groups.filter(g => g.street).sort((a, b) => b.n * b.strip.w - a.n * a.strip.w || b.strip.d - a.strip.d);
  const halves = plates.some(p => (p.backs || []).some(b => b.side)); // the stair cuts the street side: every piece of it is solved by the search
  return { halves, plates, groups, main: groups.filter(g => halves || !g.street || g === S[0]), after: halves ? [] : S.slice(1), want, lost, bad: locks.bad, backs };
}

const dev = (c, mix) => { const n = c[0] + c[1] + c[2] + c[3]; return n ? T.reduce((s, t, k) => s + Math.abs(c[k] / n * 100 - mix[t]), 0) / 2 : 100; };

function solve(P, mix, mode) {
  const { groups, main, after, want } = P;
  let start = [0, 0, 0, 0]; for (const g of groups) for (const f of g.fixed) start[f.k] += g.n;
  const runs = main.flatMap(g => g.runs).sort((a, b) => b.w * b.n - a.w * a.n);
  const floorsN = Math.max(...main.map(g => g.n), 1);
  const extra = (r, c) => { // cost of a set, besides the mix
    const ends = (r.cl ? 1 : 0) + (r.cr ? 1 : 0); let q = 0;
    if (ends && want >= 0) q += Math.max(0, ends - c[want]) * 200;
    else if (ends && mode === "corners") q += Math.max(0, ends - c[3]) * 12;
    else if (ends) q += Math.max(0, ends - c[2] - c[3]) * 1.5;
    if (mode === "more") q -= (c[0] + c[1] + c[2] + c[3]) * 14 * r.n / floorsN;
    return q;
  };
  const score = (c, q) => { const d = dev(c, mix); return d + q + (mode === "more" ? Math.max(0, d - 15) * 6 : 0); }; // more units, but never far beyond 15 points
  const most = Math.max(1, ...runs.map(r => r.sets.length)), wide = Math.max(12, Math.min(260, Math.round(40000 / most)));
  let beam = [{ c: start, q: 0, pick: [] }];
  for (const r of runs) {
    const next = new Map();
    for (const b of beam) for (const s of r.sets) { const c = b.c.map((x, k) => x + s[k] * r.n), q = b.q + extra(r, s), key = c.join(), o = next.get(key); if (!o || q < o.q - EPS) next.set(key, { c, q, pick: [...b.pick, s] }); }
    beam = [...next.values()].map(b => ({ ...b, s: score(b.c, b.q) })).sort((a, b) => a.s - b.s || (a.c.join() < b.c.join() ? -1 : 1)).slice(0, wide);
  }
  // Local improvement: change one run at a time while it helps.
  const polish = b => { let cur = b, go = true, guard = 0; while (go && guard++ < 20) { go = false; runs.forEach((r, n) => { for (const s of r.sets) { const c = cur.c.map((x, k) => x + (s[k] - cur.pick[n][k]) * r.n), q = cur.q + extra(r, s) - extra(r, cur.pick[n]), z = score(c, q); if (z < score(cur.c, cur.q) - 1e-4) { cur = { c, q, pick: cur.pick.map((p, m) => m === n ? s : p) }; go = true; } } }); } return cur; };
  const b = polish(beam[0]), L = new Map(), lead = want >= 0 ? want : mode === "corners" ? 3 : -1, lay = (r, set) => place(r, order(set, r.cl, r.cr, lead, r.lift), r.g.R, r.cr && !r.cl);
  runs.forEach((r, n) => L.set(r, lay(r, b.pick[n])));
  const of = g => { const U = [...g.fixed, ...g.runs.flatMap(r => L.has(r) ? L.get(r).units : [])].sort((p, q) => p.x - q.x); return g.cut ? U.map(u => { const x = g.cut.real(u.x); return { ...u, s: u.x, sw: u.w, x, w: r3(g.cut.real(u.x + u.w) - x) }; }) : U; };
  // Street strips above the setback follow the walls below.
  const street = main.find(g => g.street), marks = street ? of(street).flatMap(u => [u.x, u.x + u.w]) : []; let c = [...b.c];
  for (const g of after) for (const r of g.runs) {
    let best = null;
    for (const p of PRICES) { const us = follow(r, g.R, g.cut ? marks.map(g.cut.flat) : marks, p, want); if (!us?.length) continue; const d = [...c]; us.forEach(u => d[u.k] += r.n); const off = us.slice(1).filter(u => !marks.some(m => Math.abs(m - (g.cut ? g.cut.real(u.x) : u.x)) < 0.3)).length, z = dev(d, mix) + off * 4 + (r.cl && us[0].k < 2 ? 2 : 0) + (r.cr && us[us.length - 1].k < 2 ? 2 : 0); if (!best || z < best.z - EPS) best = { z, us, d }; }
    if (best) { L.set(r, { units: best.us, left: null }); c = best.d; continue; }
    const pick = r.sets.map(s => ({ s, z: dev(c.map((x, k) => x + s[k] * r.n), mix) + extra(r, s) })).sort((a, b) => a.z - b.z)[0]; L.set(r, lay(r, pick.s)); c = c.map((x, k) => x + pick.s[k] * r.n);
  }
  return { L, of };
}

// Turns the solution into floors with units, doors and wet walls.
function build(P, sol, v) {
  const stores = [...P.backs], done = new Map(), name = (g, u) => { const k = Math.floor((u.x - (g.strip.turn ? g.strip.x : g.x0)) / 10 + EPS) + 1; return (g.strip.turn ? g.strip.id : g.S ? "S" : "N") + String(k).padStart(2, "0"); };
  const order2 = [...P.groups].sort((a, b) => (P.main.includes(b) ? 1 : 0) - (P.main.includes(a) ? 1 : 0)); let below = [];
  for (const g of order2) {
    const s = g.strip, us = sol.of(g), seen = new Set(), wets = [];
    const units = us.map((u, n) => {
      const cl = Math.abs(u.x - g.x0) < 0.01, cr = Math.abs(u.x + u.w - g.x1) < 0.01, sl = Math.abs(u.x - s.x) < 0.01, sr = Math.abs(u.x + u.w - s.x - s.w) < 0.01;
      const wl = cl ? EXT : sl ? CORE : HALF, wr = cr ? EXT : sr ? CORE : HALF, front = u.w - wl - wr, sx = u.s ?? u.x, sw = u.sw ?? u.w, run = g.runs.find(r => r.pl || r.pr ? sx > r.x - 0.01 && sx + sw < r.x + r.w + 0.01 : false), pz = [...(run?.pl && Math.abs(sx - run.x) < 0.01 ? [run.pl] : []), ...(run?.pr && Math.abs(sx + sw - run.x - run.w) < 0.01 ? [run.pr] : [])], more = pz.reduce((t, p) => t + p.area, 0), wide = pz.reduce((t, p) => t + p.front, 0); let id = name(g, u); while (seen.has(id)) id += "b"; seen.add(id);
      return { id, type: T[u.k], x: r3(u.x), y: r3(s.y), w: r3(u.w), d: r3(s.d), net: Math.round((front * g.dn + more) * 10) / 10, front: r3(front + wide), ...(pz.length ? { bays: pz.flatMap(p => p.zones), more: r3(more), wide: r3(wide) } : {}), at: r3(sx), long: r3(sw), ...(v.min_frontage.room ? { room: v.min_frontage.room } : {}), ...(v.unit_sizes[T[u.k]].office ? { office: v.unit_sizes[T[u.k]].office } : {}), facade: s.facade, door: [0, 0], wl: r3(wl), wr: r3(wr), corner: cl || cr, ends: [cl ? "W" : "", cr ? "E" : ""].join(""), lock: u.lock || "", strip: s.id, group: g.plates[0], ...(g.cut ? shaped(g, u.x, u.w, wl, wr, pz) : {}) };
    });
    // Space behind the core whose neighbour is a gap, not a unit, stays as storage.
    for (const r of g.runs) for (const [p, e] of [[r.pl, r.x], [r.pr, r.x + r.w]]) if (p && !us.some(u => Math.abs((p === r.pl ? u.x : u.x + u.w) - e) < 0.01)) p.zones.forEach(z => stores.push({ ...(g.strip.turn ? { ...z, x: z.y, y: z.x, w: z.d, d: z.w } : z), plates: g.plates }));
    // Baths and kitchens back to back on shared walls; above, on the wall that already carries them.
    const has = (l, x) => l.some(q => Math.abs(q - x) < 0.3);
    units.forEach((u, n) => { const L = u.x, R = u.x + u.w, prev = units[n - 1], shared = prev && prev.wet === "R" && Math.abs(prev.x + prev.w - L) < 0.02;
      u.wet = !P.main.includes(g) && g.street && has(below, L) !== has(below, R) ? (has(below, L) ? "L" : "R") : shared ? "L" : "R";
      if (u.ends === "E") u.wet = "L"; if (u.ends === "W") u.wet = "R"; wets.push(u.wet === "L" ? L : R); });
    if (P.main.includes(g) && g.street) below = wets; g.wets = wets;
    done.set(g, { units, spare: g.runs.map(r => sol.L.get(r)).filter(a => a && a.left).map(a => { const at = r3(a.left.x), long = r3(a.left.w); if (!g.cut) return { x: at, y: r3(s.y), w: long, d: r3(s.d), at, long, strip: s.id }; const x = g.cut.real(at), w = r3(g.cut.real(at + long) - x); return { x, y: r3(s.y), w, d: r3(s.d), pieces: Outline.join(Outline.clip(s.pieces, x, x + w)), at, long, strip: s.id }; }) });
  }
  // Doors next to the wet wall; the street door moves when it would face a rear door.
  for (const p of P.plates) for (const wing of new Set(P.groups.map(g => g.strip.turn ? g.strip.id[0] : ""))) { const gs = P.groups.filter(g => g.plates.includes(p.id) && (g.strip.turn ? g.strip.id[0] : "") === wing), rear = gs.filter(g => !g.S).flatMap(g => done.get(g).units), str = gs.filter(g => g.S).flatMap(g => done.get(g).units);
    const spot = u => { const a = u.x + u.wl + 2.5, b = u.x + u.w - u.wr - 2.5, in5 = b - a > 5; /* past the bath on the wet wall, where Rooms puts the entry */ return u.wet === "L" ? [in5 ? a + 5 : a, a, b, (a + b) / 2, a + 3, b - 3] : [in5 ? b - 5 : b, b, a, (a + b) / 2, b - 3, a + 3]; };
    rear.forEach(u => { if (!u.door[0]) u.door = [r3(spot(u)[0]), u.y]; });
    str.forEach(u => { if (!u.door[0]) { const s = spot(u).filter(x => x >= u.x + u.wl + 1.5 && x <= u.x + u.w - u.wr - 1.5), far = x => Math.min(99, ...rear.map(q => Math.abs(q.door[0] - x))); u.door = [r3(s.find(x => far(x) >= 4) ?? s.sort((a, b) => far(b) - far(a))[0] ?? u.x + u.w / 2), r3(u.y + u.d)]; } }); }
  // On a plan that follows the lot the corridor can end before the last unit does: its door stays on the corridor.
  const cor = v.footprint.corridor; for (const g of P.groups) if (g.cut || g.strip.x < cor.x - 0.01 || g.strip.x + g.strip.w > cor.x + cor.w + 0.01) if (!g.strip.turn) for (const u of done.get(g).units) { const a = Math.max(u.x + u.wl, cor.x) + 1.5, b = Math.min(u.x + u.w - u.wr, cor.x + cor.w) - 1.5; u.door = [r3(a > b ? (a + b) / 2 : Math.max(a, Math.min(b, u.door[0]))), g.S ? cor.y : r3(cor.y + cor.d)]; if (b - a < 0.2) u.shut = true; }
  // A room at the end of the corridor hides part of the last units: their entry has to stay on what is left. With 8 ft rooms the
  // door also moves to the entry of the layout.
  for (const g of P.groups) if (!g.strip.turn && !g.cut) for (const u of done.get(g).units) { if (P.halves && (u.x < cor.x - 0.01 || u.x + u.w > cor.x + cor.w + 0.01)) u.lane = [cor.x, r3(cor.x + cor.w)]; const e = u.room && !u.shut && Rooms.of(u).rooms.find(q => q.name === "Entry"); if (e) { const a = Math.max(e.x, cor.x), b = Math.min(e.x + e.w, cor.x + cor.w); if (b - a > 2.5) u.door = [r3((a + b) / 2), u.door[1]]; } }
  for (const g of P.groups) if (g.strip.turn) { const q = done.get(g), back = u => Object.assign(u, { x: u.y, y: u.x, w: u.d, d: u.w, turn: true }, u.bays && { bays: u.bays.map(z => ({ ...z, x: z.y, y: z.x, w: z.d, d: z.w })) }); q.units.forEach(u => { back(u); u.door = [u.door[1], u.door[0]]; u.facade = u.facade === "S" ? "W" : "E"; u.ends = u.ends ? "N" : ""; }); q.spare.forEach(back); }
  const floors = P.plates.map(p => { const gs = P.groups.filter(g => g.plates.includes(p.id)); return { type_id: p.id, from: p.from, to: p.to, ...(p.corridor ? { corridor: p.corridor } : {}), units: gs.flatMap(g => structuredClone(done.get(g).units)), spare: gs.flatMap(g => done.get(g).spare) }; });
  const up = P.after.filter(g => sol.of(g).length), walls = us => us.slice(1).map(u => u.x), base = P.main.find(g => g.street); let uw = 0, uh = 0, ww = 0, wh = 0;
  for (const g of up) { const b = base ? sol.of(base).flatMap(u => [u.x, u.x + u.w]) : []; walls(sol.of(g)).forEach(x => { uw++; if (b.some(q => Math.abs(q - x) < 0.3)) uh++; }); g.wets.forEach(x => { ww++; if ((base ? base.wets : []).some(q => Math.abs(q - x) < 0.3)) wh++; }); }
  return tally(P, v, floors, stores, { uw, uh, ww, wh });
}
// Totals of a list of floors, however they were made.
function tally(P, v, floors, stores, more) {
  const totals = { studio: 0, br1: 0, br2: 0, br3: 0, all: 0 }, open = v.footprint.open || []; let net = 0, gross = 0, corners = 0, blind = 0, big = 0, facing = 0;
  floors.forEach((f, n) => { const k = f.to - f.from + 1, q = P.plates[n]; gross += k * Shape.area(q.ring); f.units.forEach(u => { totals[u.type] += k; totals.all += k; net += u.net * k; if (u.corner && ![...u.ends].some(e => e === "N" || open.includes(e))) blind += k; else if (u.corner) { corners += k; if (BEDS[u.type] >= 2) big += k; } if (u.facade === "S" && f.units.some(w => w.facade === "N" && Math.abs(w.door[0] - u.door[0]) < 3.99)) facing += k; }); });
  return { stores, units: { floors, totals }, facts: { off: dev(T.map(t => totals[t]), v.unit_mix), blind, net, gross, eff: gross ? net / gross * 100 : 0, corners, big, facing, ...more, typesWide: new Set(floors.flatMap(f => f.units.map(u => u.type + r1(u.front)))).size, families: totals.br2 + totals.br3 } };
}

// Floors edited by hand replace the ones the search made. plates = the ones still made by the search.
function edited(P, v, i, make) {
  const plan = FloorPlan.blocked(v) ? null : FloorPlan.read(i.plan), rows = P.plates.map(p => { const f = FloorPlan.at(plan, p.from); return f ? { p, ...FloorPlan.place(f, plan.party, p, v) } : null; }), any = rows.some(Boolean); if (!any) return { any, whole: false, options: make() };
  const whole = rows.every(Boolean), swap = o => { const floors = P.plates.map((p, k) => rows[k] ? { type_id: p.id, from: p.from, to: p.to, corridor: rows[k].corridor, units: rows[k].units, spare: [], edited: true, rows: rows[k].rows } : o.units.floors[k]), stores = (o?.stores || []).map(z => ({ ...z, plates: z.plates.filter(id => !rows[P.plates.findIndex(p => p.id === id)]) })).filter(z => z.plates.length); return { ...(o ? { key: o.key } : { key: i.option }), ...tally(P, v, floors, stores, o ? { uw: o.facts.uw, uh: o.facts.uh, ww: o.facts.ww, wh: o.facts.wh } : { uw: 0, uh: 0, ww: 0, wh: 0 }) }; };
  return { any, whole, rooms: rows.filter(Boolean).flatMap(r => r.rooms), on: rows.filter(Boolean).map(r => r.p), options: whole ? [swap(null)] : make().map(swap) };
}
// Floors taken from a drawing: every unit is where the drawing has it.
function fromDrawing(P, v, i) { return { any: true, whole: true, drawn: true, rooms: Drawn.rooms(v.footprint.drawn), on: P.plates, options: [{ key: i.option, ...tally(P, v, Drawn.floors(v.footprint.drawn), [], { uw: 0, uh: 0, ww: 0, wh: 0 }) }] }; }
// Rooms of the building: the ones of Concept, without those of a floor edited by hand, and the edited ones.
const roomsOf = (F, E) => !E.any ? F.rooms || [] : [...(F.rooms || []).flatMap(q => { if (q.id === "trash" || (q.y >= F.corridor.y - 0.1 && q.y < F.corridor.y + F.corridor.d - 0.1)) return [q]; const free = []; for (let n = q.from; n <= q.to; n++) { if (E.on.some(p => p.from <= n && p.to >= n)) continue; const l = free.at(-1); if (l && l.to === n - 1) l.to = n; else free.push({ ...q, from: n, to: n, ...(free.length ? { id: q.id + "-" + n } : {}) }); } return free; }), ...E.rooms];

// A unit in a strip that follows the lot: outline, inside faces, net area and front measured on the real shape.
function shaped(g, x, w, wl, wr, pz) {
  const S = g.S, Q = Outline.join(Outline.clip(g.strip.pieces, x, x + w)), IN = Outline.inner(Q, wl, wr, () => S ? EXT : COR, () => S ? COR : EXT), Z = pz.flatMap(p => p.zones), L = Z.filter(z => z.x < x).sort((a, b) => a.x - b.x), R = Z.filter(z => z.x > x).sort((a, b) => a.x - b.x), pc = (x0, x1, a, b) => ({ x0, x1, a0: a, a1: a, b0: b, b1: b });
  const cut = [...L.map(z => pc(z.x, z.x + z.w, z.y, z.y + z.d)), ...Q, ...R.map(z => pc(z.x, z.x + z.w, z.y, z.y + z.d))], ins = [...L.map((z, n) => pc(z.x + (n ? 0 : HALF), z.x + z.w + (n === L.length - 1 ? wl : 0), z.y + CORE, z.y + z.d - EXT)), ...IN, ...R.map((z, n) => pc(z.x - (n ? 0 : wr), z.x + z.w - (n === R.length - 1 ? HALF : 0), z.y + CORE, z.y + z.d - EXT))];
  const m = x + w / 2, k = S ? "a" : "b", y0 = Outline.y(Q, m, "a"), y1 = Outline.y(Q, m, "b"); return { pieces: cut, inner: Outline.ring(ins), net: Math.round(Outline.area(ins) * 10) / 10, front: r3(Math.max(0, Outline.front(Q, k) - wl - wr) + Z.reduce((t, z) => t + (z.dark ? 0 : z.w), 0)), ...(Z.some(z => z.dark) ? { lit: Q } : {}), y: r3(y0), d: r3(y1 - y0) };
}
// Outline of a unit: its rectangle and the rooms behind the core. inset = follow the inside face of the walls.
function unitRing(u, inset, X0 = -1e9, X1 = 1e9) {
  if (u.outline) return inset ? u.inner : u.outline; // taken from a drawing
  if (u.turn) { const E = u.facade === "E", f = r => ({ ...r, x: r.y, w: r.d, d: r.w, y: E ? r.x : -r.x - r.w }), t = { ...u, ...f(u), turn: false, bays: (u.bays || []).map(f) }, R = unitRing(t, inset, -1e9, Math.max(...t.bays.map(z => z.x + z.w), -1e9)).map(([a, b]) => E ? [b, a] : [-b, a]); return E ? R.reverse() : R; } // a wing unit, seen as if its corridor were below it
  if (u.facade === "S" && u.bays?.length && !u.pieces) { const f = r => ({ ...r, y: -r.y - r.d }); return unitRing({ ...u, ...f(u), facade: "N", bays: u.bays.map(f) }, inset, X0, X1).map(([a, b]) => [a, -b]).reverse(); } // a unit around the stair of a split core
  if (u.pieces) return inset ? u.inner : Outline.ring(u.pieces); const x0 = u.x + (inset ? u.wl : 0), x1 = u.x + u.w - (inset ? u.wr : 0), y0 = u.y + (inset ? COR : 0), y1 = u.y + u.d - (inset ? EXT : 0), bays = u.bays || [], c = inset ? CORE : 0;
  const L = bays.filter(z => z.x < u.x).sort((a, b) => b.x - a.x), R = bays.filter(z => z.x > u.x).sort((a, b) => a.x - b.x), p = [[x0, y0], [x1, y0]];
  const side = (Z, dir) => { const out = []; Z.forEach((z, n) => { const near = dir > 0 ? (n ? z.x : x1) : (n ? z.x + z.w : x0), far = dir > 0 ? z.x + z.w : z.x, last = n === Z.length - 1, wall = !inset || !last ? 0 : Math.abs(far - (dir > 0 ? X1 : X0)) < 0.02 ? EXT : HALF, step = !last && Z[n + 1].y > z.y ? c : !last && Z[n + 1].y < z.y ? -c : 0; out.push([near + (n ? (Z[n - 1].y < z.y ? -c * dir : Z[n - 1].y > z.y ? c * dir : 0) : 0), z.y + c], [far - wall * dir + (last ? 0 : step ? (step > 0 ? -c * dir : c * dir) : 0), z.y + c]); }); return out; };
  if (R.length) p.push(...side(R, 1), [p2(R, 1), y1]); else p.push([x1, y1]);
  if (L.length) p.push([p2(L, -1), y1], ...side(L, -1).reverse()); else p.push([x0, y1]);
  function p2(Z, dir) { const z = Z.at(-1), far = dir > 0 ? z.x + z.w : z.x; return far - (inset ? (Math.abs(far - (dir > 0 ? X1 : X0)) < 0.02 ? EXT : HALF) : 0) * dir; }
  const q = p.map(a => a.map(r3)); return q.filter((a, k) => { const b = q[(k + 1) % q.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.002; }).filter((b, k, Q) => { const a = Q[(k + Q.length - 1) % Q.length], e = Q[(k + 1) % Q.length]; return Math.abs((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0])) > 1e-4; });
}
ArYe.unitRing = unitRing;
// One option, solved fast enough to follow the finger.
ArYe.quick = (v, i) => { const own = v.footprint.drawn, P = own ? { plates: v.footprint.plates } : setup(v, i), b = own ? fromDrawing(P, v, i).options[0] : edited(P, v, i, () => [{ key: i.option, ...build(P, solve(P, v.unit_mix, i.option), v) }]).options[0]; return { ...b, P, left: b.units.floors.reduce((t, f) => t + f.spare.reduce((a, s) => a + s.long, 0) * (f.to - f.from + 1), 0) }; };

ArYe.stage("blocking", {
  intro: "Place the units on each floor, compare the options, and lock what you want to keep.",
  inputs: {
    option: { label: "Option", type: "select", options: Object.entries(OPTIONS).map(([k, o]) => [k, o[0]]), value: "mix", show: () => false },
    corners: { label: "Lock units at the corners", type: "select", options: [["auto", "No lock"], ["br3", "3 bedrooms"], ["br2", "2 bedrooms"], ["br1", "1 bedroom"], ["studio", "Studio"]], value: "auto" },
    tolerance: { label: "Furthest from the target mix allowed", unit: "points", type: "number", min: 0, max: 50, step: 0.5, value: 10 },
    locks: { label: "Locked units", type: "hidden", value: "" },
    plan: { label: "Floors edited by hand", type: "hidden", value: "" }
  },
  compute(v, i) {
    const own = v.footprint.drawn, P = own ? { plates: v.footprint.plates, groups: [], lost: [], bad: [] } : setup(v, i), hand = own ? fromDrawing(P, v, i) : edited(P, v, i, () => Object.keys(OPTIONS).map(k => ({ key: k, ...build(P, solve(P, v.unit_mix, k), v) }))), options = hand.options, o = options.find(q => q.key === i.option), checks = [], F = v.footprint;
    options.forEach((q, n) => { q.same = (options.slice(0, n).find(p => JSON.stringify(p.units) === JSON.stringify(q.units)) || {}).key || ""; });
    const add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source }), ft = x => Math.round(x * 100) / 100 + " ft", SRC = "Unit size rules in use, to verify", FS = "Minimum frontage in use, to verify", span = f => f.from === f.to ? "Floor " + f.from : "Floors " + f.from + "-" + f.to;
    const all = o.units.floors.flatMap(f => f.units.map(u => ({ f, u })));
    if (!all.length) add("Units placed", "0", "At least 1", false, "No strip can hold a unit. See Concept");
    // Strips against the rules, before looking at the result. Strips of the same depth share one line.
    if (!hand.whole) for (const dn of [...new Set(P.groups.map(g => g.dn))]) {
      const gs = P.groups.filter(g => g.dn === dn), g = gs[0], where = "Depth of strip " + [...new Set(gs.map(q => q.strip.id))].join(", ") + " on " + [...new Set(gs.flatMap(q => q.plates))].map(id => span(P.plates.find(p => p.id === id)).toLowerCase()).join(", ");
      for (const t of T.filter((t, k) => !g.R[k].ok)) { const max = v.unit_sizes[t].max / v.min_frontage[t]; add(where + ", for " + U.types[t], ft(dn) + " inside", "Up to " + ft(Math.floor(max * 100) / 100) + " (" + v.unit_sizes[t].max + " sf / " + v.min_frontage[t] + " ft of front)", v.unit_mix[t] > 0 ? false : null, "Caused by Concept: building depth. Reduce it by about " + ft(Math.ceil((dn - max) * 4) / 2)); }
      if (dn < SHALLOW) add(where, ft(dn) + " inside", "At least " + SHALLOW + " ft", false, "Working rule of this mockup, to confirm. Caused by Concept: depth, street wall or setback");
    }
    const spare = o.units.floors.flatMap(f => f.spare.map(s => ({ f, s }))), seenS = new Set();
    for (const { f, s } of spare) { const k = [s.strip, s.at, s.long].join(); if (seenS.has(k)) continue; seenS.add(k); const g = P.groups.find(q => q.strip.id === s.strip && q.plates.includes(f.type_id)), ps = P.plates.filter(p => g.plates.includes(p.id)), on = span({ from: ps[0].from, to: ps[ps.length - 1].to }).toLowerCase(), run = g.runs.find(q => s.at >= q.x - 0.01 && s.at < q.x + q.w), fit = d => { const z = run.w + d - run.extra; return z > 0 && fills(z, g.R).full; };
      let near = 0; for (let d = 0.5; d <= 12 && !near; d += 0.5) near = fit(d) ? d : fit(-d) ? -d : 0;
      add("Strip " + s.strip + " filled, " + on, ft(s.long) + " left over of " + ft(run.w), "0 ft left over", false, (near ? (run.cl || run.cr ? "Units fit with " + ft(run.w + near) + " from the end wall to the stair" : "Units fit if this length is " + ft(run.w + near)) + ". " : "") + (g.fixed.length ? "Caused by a locked unit or by Concept: core position" : "Caused by Concept: units beyond the end stairs, core position or width")); }
    // Every unit, measured from its outline
    const bad = { a: [], f: [] }; let lo = {}, hi = {}, fr = {}; const n = {};
    for (const { f, u } of all) { const s = v.unit_sizes[u.type], w0 = u.long - u.wl - u.wr, net = u.pieces || u.outline ? u.net : w0 * ((u.turn ? u.w : u.d) - EXT - COR) + (u.more || 0), w = u.pieces || u.outline ? u.front : w0 + (u.wide || 0); n[u.type] = (n[u.type] || 0) + 1; lo[u.type] = Math.min(lo[u.type] ?? 1e9, net); hi[u.type] = Math.max(hi[u.type] ?? 0, net); fr[u.type] = Math.min(fr[u.type] ?? 1e9, w); if (net < s.min - 0.1 || net > s.max + 0.1) bad.a.push([f, u, net]); if (w < v.min_frontage[u.type] - 0.01) bad.f.push([f, u, w]); }
    for (const [f, u, net] of bad.a) add(f.type_id + " " + u.id + " net area", r1(net) + " sf", v.unit_sizes[u.type].min + "-" + v.unit_sizes[u.type].max + " sf", false, (u.lock ? "Locked unit, not moved. " : "") + SRC);
    for (const [f, u, w] of bad.f) add(f.type_id + " " + u.id + " frontage", ft(w), "At least " + v.min_frontage[u.type] + " ft", false, (u.lock ? "Locked unit, not moved. " : "") + FS);
    for (const t of T) if (n[t]) { if (!bad.a.some(b => b[1].type === t)) add(U.types[t] + " net area, all drawn", Math.round(lo[t]) + "-" + Math.round(hi[t]) + " sf", v.unit_sizes[t].min + "-" + v.unit_sizes[t].max + " sf", true, SRC); if (!bad.f.some(b => b[1].type === t)) add(U.types[t] + " frontage, narrowest", ft(fr[t]), "At least " + v.min_frontage[t] + " ft", true, FS); }
    for (const { f, u } of all) if (u.shut) add(f.type_id + " " + u.id + " door", "The corridor ends before this unit", "3 ft of corridor", false, "Caused by Concept: pull that wall back a little");
    for (const l of P.lost) add("Locked unit " + l.text, "Does not fit any more, so it is not drawn", "Kept in place", false, "Caused by an earlier change in Concept. Undo it or remove the lock");
    if (P.bad.length) add("Locked units that can be read", P.bad.length + " ignored: " + P.bad.join("; ").slice(0, 60), "0", false, "Locked units field");
    const cs = all.filter(q => q.u.corner), cw = P.groups.reduce((a, g) => a + g.plates.length * ((Math.abs(g.strip.x - g.x0) < 0.01 ? 1 : 0) + (Math.abs(g.strip.x + g.strip.w - g.x1) < 0.01 ? 1 : 0)), 0);
    if (i.corners !== "auto" && !hand.whole) { const y = cs.filter(q => q.u.type === i.corners).length; add("Corner lock: " + U.types[i.corners], y + " of " + cw + " corners drawn", cw + " of " + cw, y === cw, y === cw ? "Decision of the team" : "Does not fit there. Caused by Concept: core position or depth"); }
    add("Units per target mix", r1(o.facts.off) + " points away", "Up to " + i.tolerance + " points", all.length > 0 && o.facts.off <= i.tolerance + 1e-6, "Office limit set on this stage, to confirm. Points are the shares in the wrong type");
    const none = T.filter(t => v.unit_mix[t] > 0 && !o.units.totals[t]); if (none.length) add("Every unit type in the mix is placed", none.map(t => U.types[t]).join(", ") + ": none", "At least 1 of each", false, "Target mix. Caused by Concept: units beyond the end stairs or depth");
    const est = v.unit_mix.estimate; if (est) { add("Units placed against the estimates", o.units.totals.all + " placed", est.mix + " in the unit mix, " + est.feasibility + " in feasibility", null, "The estimates come from area alone"); add("Net area out of gross, measured", r1(o.facts.eff) + "%", est.net + "% assumed in the unit mix", null, "Measured on the plans. Change the assumption if it is far"); }
    const lane = u => u.turn ? F.wings.find(w => w.id === u.strip[0]).corridor : null, stairs = (v.cores || []).filter(c => c.stair).map(c => ({ wing: c.wing || "", x: c.stair.x + c.stair.w / 2, y: c.stair.y + c.stair.d / 2 })), way = (u, s) => { const a = lane(u), b = s.wing ? F.wings.find(w => w.id === s.wing).corridor : null, cy = F.corridor.y + F.corridor.d / 2, ax = a ? a.x + a.w / 2 : u.door[0], bx = b ? b.x + b.w / 2 : s.x; return a && b && a === b ? Math.abs(u.door[1] - s.y) : (a ? u.door[1] - cy : 0) + Math.abs(ax - bx) + (b ? s.y - cy : 0); }, walk = stairs.length && all.length ? Math.max(...all.map(q => Math.min(...stairs.map(s => way(q.u, s))))) : null;
    if (walk !== null) add("Unit door to the nearest stair, longest", ft(walk) + " along the corridor", "Limit not loaded", null, "NYC Building Code ch. 10, team to add. The walk inside the unit is not included");
    { const N = P.groups.filter(g => !g.S && !g.strip.turn), top = P.plates.at(-1).to, whole = N.filter(g => g.n >= top - 1), n = q => q.reduce((t, g) => t + g.strip.w, 0); if (N.length) add("Rear units repeat on every floor", U.n(n(whole) / n(N) * 100) + "% of the rear", "As much as possible", n(whole) >= n(N) - 0.1 ? true : null, "Office preference: pipes and ducts go straight down, so shafts and their deductions stay the same on every floor"); }
    add("Doors facing each other across the corridor", o.facts.facing + " units", "No limit set", null, "Office judgement");
    { const bad = Fit.tight(o), sum = o.units.totals.all, why = new Map(); all.forEach(q => { for (const s of Rooms.of(q.u).short) why.set(s, (why.get(s) || 0) + q.f.to - q.f.from + 1); }); const most = [...why].sort((a, b) => b[1] - a[1])[0];
      add("Rooms fit inside the units", bad ? `${bad} of ${sum} units do not fit. Most common: ${most[0].charAt(0).toLowerCase() + most[0].slice(1)}` : `All ${sum} units`, "All units", bad ? null : true, bad ? Rooms.SOURCE + ". A person confirms these limits" : Rooms.SOURCE); }
    { const n = (v.cores || []).reduce((t, c) => t + (c.lifts || 0), 0); if (n && all.length) add("Elevators for these units", `${n} for ${o.units.totals.all} units`, "Office to confirm", n < 2 && o.units.totals.all > 40 ? null : true, "Office preference: 2 from 40 units, to confirm with the elevator consultant"); }
    add("Light and air, accessibility", "", "", null, "Not measured yet. The rules are not loaded");
    const typical_floors = P.plates.map(p => ({ id: p.id, from: p.from, to: p.to, ring: p.ring, ...(p.plain ? { plain: p.plain, dormers: p.dormers, bumps: p.bumps } : {}), height: p.height, gross: Math.round(Shape.area(p.ring) * 10) / 10 }));
    return { units: { ...o.units, corridor: F.corridor, wings: F.wings || [], rooms: [...(own ? hand.rooms : roomsOf(F, hand)), ...o.stores.map((z, n) => ({ id: "store-" + (n + 1), name: z.dark ? "Mechanical room" : "Storage", x: z.x, y: z.y, w: z.w, d: z.d, from: Math.min(...P.plates.filter(p => z.plates.includes(p.id)).map(p => p.from)), to: Math.max(...P.plates.filter(p => z.plates.includes(p.id)).map(p => p.to)) }))] }, typical_floors, options, edited: own ? "drawn" : hand.whole ? "all" : hand.any ? "some" : "", checks };
  },
  // Areas follow the inside face of the walls, so the area Revit measures is the net area.
  revit(v, i, out) {
    const X0 = v.footprint.box.x0, X1 = v.footprint.box.x1, cy = v.footprint.corridor.y;
    // Service and ground floor rooms, so no floor space reaches Revit without a name.
    const rooms = (out.units.rooms || []).map(q => { const s = q.y < cy; if (q.inner) return { op: "area", id: "blocking.room." + q.id, floors: [q.from, q.to], ring: q.inner, name: q.name, type: "service", needs: ["massing"] }; if (q.pieces) return { op: "area", id: "blocking.room." + q.id, floors: [q.from, q.to], ring: Outline.ring(Outline.inner(q.pieces, HALF, HALF, () => s ? EXT : COR, () => s ? COR : EXT)), name: q.name + (q.id.endsWith("-W") ? ", west" : q.id.endsWith("-E") ? ", east" : ""), type: "service", needs: ["massing"] }; const a = r3(q.x + (Math.abs(q.x - X0) < 0.01 ? EXT : HALF)), b = r3(q.x + q.w - (Math.abs(q.x + q.w - X1) < 0.01 ? EXT : HALF)), c = r3(q.y + (s ? EXT : COR)), d = r3(q.y + q.d - (s ? COR : EXT)); return b - a < 0.5 || d - c < 0.5 ? null : { op: "area", id: "blocking.room." + q.id, floors: [q.from, q.to], ring: [[a, c], [b, c], [b, d], [a, d]], name: q.name + (q.id.endsWith("-W") ? ", west" : q.id.endsWith("-E") ? ", east" : ""), type: "service", needs: ["massing"] }; }).filter(Boolean);
    return rooms.concat(out.units.floors.flatMap(f => f.units.map(u => { if (u.turn) { const w = u.facade === "W", a = r3(u.x + (w ? EXT : COR)), b = r3(u.x + u.w - (w ? COR : EXT)), c = r3(u.y + u.wl), d = r3(u.y + u.d - u.wr); return { op: "area", id: "blocking." + f.type_id + "." + u.id, floors: [f.from, f.to], ring: [[a, c], [b, c], [b, d], [a, d]], name: u.id, type: u.type, needs: ["massing"] }; } if (u.bays || u.pieces || u.outline) return { op: "area", id: "blocking." + f.type_id + "." + u.id, floors: [f.from, f.to], ring: unitRing(u, true, f.corridor ? f.corridor.x : X0, f.corridor ? f.corridor.x + f.corridor.w : X1), name: u.id, type: u.type, needs: ["massing"] }; const a = r3(u.x + u.wl), b = r3(u.x + u.w - u.wr), s = u.facade === "S", c = r3(u.y + (s ? EXT : COR)), d = r3(u.y + u.d - (s ? COR : EXT)); return { op: "area", id: "blocking." + f.type_id + "." + u.id, floors: [f.from, f.to], ring: [[a, c], [b, c], [b, d], [a, d]], name: u.id, type: u.type, needs: ["massing"] }; })));
  },
  render(el, ctx) { draw(el, ctx); }
});

ArYe.planSheet = (f, v, extra) => sheet(f, v.footprint.plates.find(p => p.id === f.type_id), v, null, false, 0, extra);
const ui = { floor: "T2", unit: "" };
function sheet(f, plate, v, U, big, fit = 0, extra = [], rooms = v.units?.rooms) { // fit: the whole plan in this many pixels, for a phone; units by type only
  const F = v.footprint, X0 = F.box.x0, X1 = F.box.x1, c = f.corridor || plate.corridor || F.corridor, yb = plate.box.y0, ym = plate.box.y1, yt = Math.max(...F.ring.map(p => p[1])), full = Math.min(F.box.y0, ...F.ring.map(p => p[1])), outline = (more) => `<polygon points="${plate.ring.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" ${more}/>`, Wd = fit || (big ? 960 : 300), m = fit ? [4, 22, 4, 26] : big ? [46, 66, 14, 58] : [1.5, 1.5, 1.5, 1.5];
  const s = (Wd - m[0] - m[2]) / (X1 - X0), H = (yt - full) * s + m[1] + m[3], X = x => r1(m[0] + (x - X0) * s), Y = y => r1(m[1] + (yt - y) * s), L = x => r1(x * s), ink = "var(--ink)"; let g = "";
  const rect = (x, y, w, d, fill, more = "") => `<rect x="${X(x)}" y="${Y(y + d)}" width="${L(w)}" height="${L(d)}" fill="${fill}" ${more}/>`, line = (x1, y1, x2, y2, w, more = "") => `<path d="M${X(x1)} ${Y(y1)}L${X(x2)} ${Y(y2)}" stroke="${ink}" stroke-width="${w}" fill="none" ${more}/>`;
  const shape = (q, fill, more = "") => q.pieces || q.outline ? `<polygon points="${(q.outline || Outline.ring(q.pieces)).map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="${fill}" ${more}/>` : rect(q.x, q.y, q.w, q.d, fill, more);
  const text = (x, y, t, fs, fill = ink, more = "") => `<text x="${r1(x)}" y="${r1(y)}" font-size="${fs}" text-anchor="middle" style="fill:${fill}" ${more}>${U.esc(t)}</text>`;
  const sw = big ? 1.5 : 0.8;
  if (yb > full + 0.1 && F.ring.length < 5) { g += rect(X0, full, X1 - X0, yb - full, "none", `stroke="var(--soft)" stroke-width="1" stroke-dasharray="5 4"`); if (big) g += text((X(X0) + X(X1)) / 2, (Y(full) + Y(yb)) / 2 + 5, "Terrace: roof of the floor below", 13); }
  g += outline(`fill="var(--bg)"`);
  // Strips without units on this floor
  for (const q of F.strips) if (q.y + q.d > yb + 2 && !plate.strips.some(p => p.facade === q.facade && p.x < q.x + q.w - 0.01 && p.x + p.w > q.x + 0.01 && p.turn === q.turn)) { const y = Math.max(q.y, yb); g += rect(q.x, y, q.w, q.y + q.d - y, "url(#bk-hatch)", `stroke="${ink}" stroke-width="${sw}"`); if (big) { const cx = X(q.x + q.w / 2), cy = Y(y + (q.y + q.d - y) / 2), t = "No units here"; if (L(q.w) > 300) g += `<rect x="${cx - 140}" y="${cy - 14}" width="280" height="28" fill="var(--bg)"/>` + text(cx, cy + 5, t, 14); } }
  if (f.drawn) for (const q of (rooms || Drawn.rooms(F.drawn)).filter(q => q.outline && q.from <= f.from && q.to >= f.to)) { const m = PlanSet.wide(q.inner); g += shape(q, "var(--fill)", `stroke="var(--line)" stroke-width="1"${big ? ` data-tip="${U.esc(`${q.name}\nNet area: ${U.n(q.net)} sf`)}"` : ""}`); if (big && m.w * s > 60) g += text(X(m.at[0]), Y(m.at[1]) + 4, q.name, 12); }
  else for (const q of [...(rooms || F.rooms || []), ...extra].filter(q => q.from <= f.from && q.to >= f.to && q.y + q.d > yb + 2)) {
    g += shape(q, q.lost ? "var(--spare)" : "var(--fill)", `stroke="${ink}" stroke-width="${sw}"`); if (!big || fit) continue;
    const w = L(q.w), cx = X(q.x + q.w / 2), cy = Y(q.y + q.d / 2), words = q.name.split(" "), lines = []; for (const t of words) { const n = lines.length - 1; if (n >= 0 && (lines[n] + " " + t).length * 7.2 < w - 6) lines[n] += " " + t; else lines.push(t); }
    if (Math.max(...words.map(t => t.length)) * 7.2 < w - 4) lines.forEach((t, n) => g += text(cx, cy + 5 + (n - (lines.length - 1) / 2) * 17, t, 13)); else if (w > 15) g += `<text transform="translate(${cx + 4} ${cy}) rotate(-90)" font-size="13" text-anchor="middle">${U.esc(q.name.length * 7 < L(q.d) ? q.name : q.name.split(" ")[0])}</text>`;
  }
  if (big && f.edited) for (const q of (rooms || []).filter(q => q.cell && q.from <= f.from && q.to >= f.to)) g += `<polygon data-unit="${U.esc(q.id)}" data-at="${q.cell.join(":")}" data-tip="${U.esc(`${q.name}\nNet area: ${U.n(q.net)} sf`)}" tabindex="0" role="button" aria-pressed="${PlanEdit.sel === q.cell.join(":")}" aria-label="${U.esc(q.name)}" style="cursor:pointer" points="${Outline.ring(q.pieces).map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="transparent"/>`;
  for (const q of f.spare) { g += shape(q, "var(--spare)", `stroke="var(--unit)" stroke-width="${sw}" stroke-dasharray="4 3"`); if (big && !fit) g += `<text transform="translate(${X(q.x + q.w / 2) + 4} ${Y(q.y + q.d / 2)}) rotate(-90)" font-size="13" text-anchor="middle">Left over ${r1(q.w)} ft</text>`; }
  for (const u of f.units) {
    const on = big && ui.unit === u.id, q = v.unit_sizes[u.type], need = v.min_frontage[u.type]; let a = `<polygon points="${unitRing(u).map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="var(--${u.type})" stroke="var(--unit)" stroke-width="${big ? 1.1 : 0.7}"/>`;
    if (big) {
      const S = u.facade === "S", at = u.outline ? PlanSet.wide(u.outline).at : [u.x + u.w / 2, u.y + u.d / 2], cx = X(at[0]), cy = Y(at[1]), vs = Math.round((u.net / q.min - 1) * 100);
      if (fit) a += L(u.w) > 30 ? text(cx, cy + 5, SHORT[u.type], 13, ink, 'font-weight="600"') : `<text transform="translate(${cx + 4.5} ${cy}) rotate(-90)" font-size="13" font-weight="600" text-anchor="middle">${SHORT[u.type]}</text>`; else a += text(cx, cy, SHORT[u.type] + (u.corner ? "\u2605" : ""), 15, ink, 'font-weight="600"') + text(cx, cy + 17, U.n(u.net), 13);
      if (u.lock) a += rect(u.x + 0.8, u.y + 0.8, u.w - 1.6, u.d - 1.6, "none", `stroke="${ink}" stroke-width="1" stroke-dasharray="6 3"`);
      const facts = [`${u.id}, ${U.types[u.type]}`, `Net area: ${U.n(u.net)} sf`, `Target: ${q.min}-${q.max} sf`, `Net against minimum: ${vs > 0 ? "+" : ""}${vs}%`, `Frontage: ${r1(u.front)} ft`, `Frontage required: ${need} ft`, `Location: ${{ S: "street", N: "rear", W: "west", E: "east" }[u.facade]} side${u.corner ? ", corner" : ""}`, u.lock ? "Locked" : ""].filter(Boolean).join("\n");
      a = `<g data-unit="${U.esc(u.id)}"${u.cell ? ` data-at="${u.cell.join(":")}"` : ""} data-tip="${U.esc(facts)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${U.esc(`${u.id}, ${U.types[u.type]}, ${U.n(u.net)} square feet`)}" style="cursor:pointer">${a}</g>`;
    }
    g += a;
  }
  for (const q of v.cores) { g += rect(q.x, q.y, q.w, q.d, "var(--core)", `stroke="${ink}" stroke-width="${big ? 1.2 : 0.6}"`); if (!big || fit) continue;
    const t = [(q.lifts ?? 2) && "ELEV", (q.stairs ?? 1) && "STAIR"].filter(Boolean); t.forEach((n, k) => g += text(X(q.x + q.w / 2), Y(q.y + q.d / 2) + 5 + (k - (t.length - 1) / 2) * 17, n, 12, "#fff", 'font-weight="600"')); }
  g += f.drawn ? (c.outline ? shape(c, "var(--bg)", `stroke="${ink}" stroke-width="${sw}"`) : "") + outline(`fill="none" stroke="${ink}" stroke-width="${big ? 1.6 : 1}"`) : line(c.x, c.y, c.x + c.w, c.y, big ? 1 : 0.6) + line(c.x, c.y + c.d, c.x + c.w, c.y + c.d, big ? 1 : 0.6) + (F.wings || []).map(q => rect(q.corridor.x, q.corridor.y - 0.1, q.corridor.w, q.corridor.d + 0.1, "var(--bg)", `stroke="${ink}" stroke-width="${big ? 1 : 0.6}"`)).join("") + outline(`fill="none" stroke="${ink}" stroke-width="${big ? 1.6 : 1}"`);
  if (big && f.edited) { const q = [...f.units, ...(rooms || [])].find(q => q.cell && (q.from === undefined || q.from <= f.from && q.to >= f.to) && q.cell.join(":") === PlanEdit.sel); if (q) g += `<polygon pointer-events="none" points="${Outline.ring(q.pieces).map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="3"/>`; g += PlanEdit.walls(f, plate, v, X, Y).replaceAll("data-wall=", `data-scale="${s}" data-wall=`); }
  if (big && !fit) for (const u of f.units) g += `<circle cx="${X(u.door[0])}" cy="${Y(u.door[1])}" r="4" fill="${ink}" stroke="#fff" stroke-width="1.5" pointer-events="none"/>`;
  if (fit) g += text((X(X0) + X(X1)) / 2, 14, "Rear yard", 13) + text((X(X0) + X(X1)) / 2, H - 8, "Street, " + r1(X1 - X0) + " ft", 13); else if (big) {
    if (!f.drawn) g += text((X(X0) + X(X1)) / 2, Y(c.y + c.d / 2) + 4.5, "Corridor " + r1(c.d) + " ft", 13);
    // dimension strings
    const dim = (y, xs, dir) => { xs = [...new Set(xs.map(r3))].sort((a, b) => a - b); g += `<path d="M${X(xs[0])} ${y}H${X(xs[xs.length - 1])}" stroke="var(--soft)"/>` + xs.map(x => `<path d="M${X(x) - 4} ${y + 4}l8 -8" stroke="${ink}" stroke-width="1.5"/>`).join("") + xs.slice(1).map((x, n) => L(x - xs[n]) > 26 ? text((X(x) + X(xs[n])) / 2, y + dir, r1(x - xs[n]), 13) : "").join(""); };
    const xsOf = q => f.drawn ? [plate.box.x0, plate.box.x1] : [X0, X1, ...f.units.filter(u => u.facade === q).flatMap(u => [u.x, u.x + u.w]), ...f.spare.filter(u => (u.y > c.y) === (q === "N")).flatMap(u => [u.x, u.x + u.w]), ...(q === "N" ? v.cores.filter(k => k.y > c.y).flatMap(k => [k.x, k.x + k.w]) : []), ...(rooms || F.rooms || []).filter(r => (r.y > c.y) === (q === "N") && Math.abs(r.y - c.y) > 0.1 && r.from <= f.from && r.to >= f.to).flatMap(r => [r.x, r.x + r.w])];
    dim(m[1] - 18, xsOf("N"), -8); g += text((X(X0) + X(X1)) / 2, 13, "Rear yard (north)", 13);
    const by = Y(full) + 18; if (f.units.some(u => u.facade === "S")) dim(by, xsOf("S"), 17); else dim(by, xsOf("S"), 17); g += text((X(X0) + X(X1)) / 2, H - 6, "Street (south), " + r1(X1 - X0) + " ft", 13);
    const dx = m[0] - 16; g += `<path d="M${dx} ${Y(yb)}V${Y(yt)}" stroke="var(--soft)"/>` + [yb, yt].map(y => `<path d="M${dx - 4} ${Y(y) + 4}l8 -8" stroke="${ink}" stroke-width="1.5"/>`).join("") + `<text transform="translate(${dx - 8} ${(Y(yb) + Y(yt)) / 2}) rotate(-90)" font-size="13" text-anchor="middle">${r1(yt - yb)} ft</text>`;
  }
  return `<svg viewBox="0 0 ${Wd} ${r1(H)}" role="${big ? "group" : "img"}" aria-label="Floor plan" style="width:100%;${big && !fit ? "min-width:920px" : ""}"><defs><pattern id="bk-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V8" stroke="var(--line)" stroke-width="1"/></pattern></defs>${g}</svg>`;
}

function draw(el, ctx, focus) {
  const { v, i, out, U } = ctx, plates = v.footprint.plates, floors = out.units.floors, best = floors.reduce((a, b) => (b.to - b.from) > (a.to - a.from) ? b : a), f = floors.find(q => q.type_id === ui.floor) || best, plate = plates.find(p => p.id === f.type_id), u = f.units.find(q => q.id === ui.unit), sum = out.units.totals.all;
  ui.floor = f.type_id; const span = q => q.from === q.to ? "Floor " + q.from : "Floors " + q.from + " to " + q.to, left = el.querySelector("[data-plan]")?.scrollLeft || 0, sw = t => `<span style="white-space:nowrap"><span class="sw" style="background:var(--${t})"></span>${U.types[t]}</span>`;
  const facts = [["Units", q => q.units.totals.all], ["Points away from target mix", q => U.n(q.facts.off, 1)], ["Units with 2 or 3 bedrooms", q => q.facts.families], ["2 or 3 bedrooms with windows on two sides", q => q.facts.big], ["Corners with windows on one side only", q => q.facts.blind], ["Net area out of gross", q => U.n(q.facts.eff) + "%"], ["Different unit plans", q => q.facts.typesWide]];
  const cards = out.options.map(q => { const on = q.key === i.option, qf = q.units.floors.find(z => z.type_id === f.type_id); return `<div class="card${on ? " on" : ""}"><h3>${OPTIONS[q.key][0]}</h3>${sheet(qf, plate, v, U, false)}<p class="grow">${OPTIONS[q.key][1]}${q.same ? ` <b>Here it gives the same plan as ${OPTIONS[q.same][0]}.</b>` : ""}</p><table>${facts.slice(0, 3).map(([n, g]) => `<tr><td>${n}</td><td>${g(q)}</td></tr>`).join("")}</table><details data-more="bk-facts-${q.key}"><summary>More</summary><table>${facts.slice(3).map(([n, g]) => `<tr><td>${n}</td><td>${g(q)}</td></tr>`).join("")}</table></details><button class="btn${on ? " main" : ""}" data-opt="${q.key}" aria-pressed="${on}">${on ? "Selected" : "Choose"}</button></div>`; }).join("");
  const o = out.options.find(q => q.key === i.option).facts, locks = String(i.locks).split(";").map(s => s.trim()).filter(Boolean);
  const info = u ? `<div><b>${u.id}, ${U.types[u.type]}</b><p style="font-size:15px">${U.n(u.net, 1)} sf net, ${U.n(u.front, 2)} ft of front, ${U.n(u.d - EXT - COR, 2)} ft deep inside. ${u.corner ? "Building corner. " : ""}Range ${v.unit_sizes[u.type].min}-${v.unit_sizes[u.type].max} sf, front at least ${v.min_frontage[u.type]} ft, to verify.</p></div>${f.drawn ? "" : `<button class="btn" data-lock>${u.lock ? "Unlock this unit" : "Lock this unit"}</button>`}` : `<p style="font-size:15px">Select a unit on the plan to see its measures or lock it. A locked unit stays where it is when the rest is recalculated.</p>`;
  const narrow = el.clientWidth < 700;
  el.innerHTML = `
    <h3 class="sub">${out.edited === "drawn" ? "Taken from " + U.esc(v.footprint.drawn.source) : out.edited === "all" ? "Edited by hand" : OPTIONS[i.option][0]}: ${sum} units</h3>
    <div class="vals" role="group" aria-label="Floor">${floors.map(q => `<button class="btn${q === f ? " main" : ""}" data-floor="${q.type_id}" aria-pressed="${q === f}">${span(q)}</button>`).join("")}</div>
    <div class="scroll" data-plan style="margin-top:14px" tabindex="0" role="group" aria-label="Floor plan">${sheet(f, plate, v, U, true, narrow ? el.clientWidth : 0, out.units.rooms.filter(q => q.id.startsWith("store-")))}</div>
    <div class="vals" style="gap:6px 18px;margin-top:10px;font-size:14px">${T.map(sw).join("")}${narrow ? "" : "<span>\u2605 Corner unit</span><span>\u25CF Door to corridor</span><span>Number: net sf</span>"}</div>
    ${f.edited ? '<p class="soft" data-wallsay aria-live="polite"></p>' : ""}${f.drawn ? `<div class="bar pedit"><p>Every unit is where the drawing has it.</p>${Drawn.button}</div>` : PlanEdit.panel(ctx, f, span(f))}
    ${f.edited || f.drawn && !u ? "" : `<div class="bar" style="background:var(--fill);border-radius:12px;padding:12px 16px;justify-content:space-between"><div style="display:contents">${info}</div>${locks.length ? `<button class="btn" data-free>Unlock all (${locks.length})</button>` : ""}</div>`}
    ${out.edited === "all" || out.edited === "drawn" ? "" : `<h3 class="sub">Other ways to divide it</h3><div class="cards">${cards}</div>`}
    <h3 class="sub">Unit mix by floor</h3><div class="scroll"><table class="num1" style="min-width:560px"><thead><tr><th>Floor</th><th>Plan</th>${T.map(t => `<th>${U.types[t]}</th>`).join("")}<th>Units</th><th>Net sf</th><th>Avg sf</th></tr></thead><tbody>${floors.map((q, k) => { const net = q.units.reduce((a, u) => a + u.net, 0), n = q.units.length; return `<tr><td>${q.from === q.to ? q.from : q.from + "-" + q.to}</td><td>${String.fromCharCode(65 + k)}</td>${T.map(t => `<td>${q.units.filter(u => u.type === t).length}</td>`).join("")}<td>${n}</td><td>${U.n(net)}</td><td>${n ? U.n(net / n) : ""}</td></tr>`; }).join("")}<tr class="sum"><td>Total</td><td></td>${T.map(t => `<td>${out.units.totals[t]}</td>`).join("")}<td>${sum}</td><td>${U.n(o.net)}</td><td>${sum ? U.n(o.net / sum) : ""}</td></tr></tbody></table></div>
    <h3 class="sub">Total by unit type against the request</h3><div class="scroll"><table class="num1" style="min-width:600px"><thead><tr><th>Type</th><th>Units</th><th>Share</th><th>Net sf</th><th>Avg sf</th><th>Range sf</th><th>Requested</th><th>Difference</th></tr></thead><tbody>${T.map(t => { const n = out.units.totals[t], A = floors.flatMap(q => q.units.filter(u => u.type === t).map(u => [u.net, q.to - q.from + 1])), net = A.reduce((a, q) => a + q[0] * q[1], 0), ns = A.map(q => q[0]), want = Math.round(v.unit_mix[t] * sum / 100), d = n - want; return `<tr><td>${sw(t)}</td><td>${n}</td><td>${sum ? U.n(n / sum * 100, 1) : 0}%</td><td>${U.n(net)}</td><td>${n ? U.n(net / n) : ""}</td><td>${n ? U.n(Math.min(...ns)) + "-" + U.n(Math.max(...ns)) : ""}</td><td>${want}</td><td>${d > 0 ? "+" : ""}${d}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="note">Each row is one floor plan; its counts are for one floor. ${o.uw || o.ww ? `Above the setback, ${o.uh} of ${o.uw} street side walls and ${o.wh} of ${o.ww} bath and kitchen walls sit over one below. ` : ""}${out.edited === "drawn" ? "Net area is the inside of each unit on the drawing.</p>" : `Rear units repeat on every floor, so their walls and wet walls stack. Net area leaves out 1 ft outside walls, ${out.edited ? U.n(FloorPlan.read(i.plan).party * 12) : 8} in walls between units and 6 in at corridor and cores: sketch thicknesses, to verify.</p>`}`;
  const box = el.querySelector("[data-plan]"); box.scrollLeft = left; const on = (q, fn) => el.querySelectorAll(q).forEach(b => { b.onclick = () => fn(b); });
  on("[data-opt]", b => ctx.set("option", b.dataset.opt)); on("[data-floor]", b => { ui.floor = b.dataset.floor; PlanEdit.pick(""); draw(el, ctx, `[data-floor="${ui.floor}"]`); });
  on("[data-unit]", b => { if (b.dataset.at) PlanEdit.pick(PlanEdit.sel === b.dataset.at ? "" : b.dataset.at); ui.unit = ui.unit === b.dataset.unit ? "" : b.dataset.unit; draw(el, ctx, `[data-unit="${b.dataset.unit}"]`); });
  el.querySelectorAll("[data-unit]").forEach(b => { b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.onclick(); } }; });
  on("[data-lock]", () => ctx.set("locks", u.lock ? locks.filter(l => l !== u.lock).join("; ") : [...locks, `${u.group}/${u.strip}:${u.type}:${r3(u.at - (q => q.turn ? q.y : q.x)(v.footprint.plates.find(p => p.id === u.group).strips.find(s => s.id === u.strip)))}:${u.long}`].join("; ")));
  on("[data-free]", () => ctx.set("locks", ""));
  Drawn.bind(el, ctx); if (!f.drawn) PlanEdit.bind(el, ctx, f, plate, focus => draw(el, ctx, focus)); Compare.panel(el, ctx); if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
}
