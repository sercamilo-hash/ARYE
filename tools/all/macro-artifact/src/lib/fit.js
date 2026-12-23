// First values of a building for the lot it stands on, instead of the same ones for every lot. Real plans with real units
// are measured and the best one is kept, so the same lot always starts the same. A person changes it from there.
const Fit = (() => {
  const KEYS = ["shape", "scheme", "depth", "front_more", "side", "side_at", "end_bay", "lifts", "lobby", "bikes", "laundry", "holding", "meters"];
  const mark = c => JSON.stringify(KEYS.map(k => c[k]));
  // Units whose bedrooms, bath or entry do not fit in the plan the page draws.
  const tight = b => b.units.floors.reduce((t, f) => t + f.units.filter(u => Rooms.of(u).short.length).length * (f.to - f.from + 1), 0);
  // Lower is better. The same cost as the search of cores, plus floor area not reached and units whose rooms do not fit.
  // One elevator for more than 40 units is slow to use: an office preference, to confirm.
  function worth(v, inputs, c) {
    const o = Editor.run(v, c), b = Flow.units(v, o, inputs.blocking), all = b.units.totals.all, bad = tight(b), goal = Math.max(1, Math.min(v.target_area, v.setbacks.zfa || v.target_area));
    return { c, o, units: all, tight: bad, cost: Flow.cost(o, b) + Math.max(0, 1 - o.f.zfa / goal) * 400 + (all ? bad / all * 80 : 0) + (c.lifts < 2 && all > 40 ? 30 : 0) };
  }
  // Ground floor rooms take narrower widths on a narrow lot; what still has no front goes to the cellar, laundry and bikes first.
  function ground(v, c) {
    const short = q => { const s = Editor.run(v, q).f.short; return s === null ? 0 : s; }, W = Editor.run(v, c).f.W, less = (k, off = []) => { const q = { ...c, lobby: Math.max(8, Math.min(c.lobby, Math.round(W * (k < 0.6 ? 0.3 : 0.4)))) }; for (const n of ["bikes", "laundry", "holding", "meters"]) q[n] = off.includes(n) ? 0 : Math.max(8, Math.round(c[n] * k)); return q; };
    for (const off of [[], ["laundry"], ["laundry", "bikes"], ["laundry", "bikes", "meters"], ["laundry", "bikes", "meters", "holding"]]) for (const k of [1, 0.75, 0.5, 0.35]) { const q = k === 1 && !off.length ? c : less(k, off); if (short(q) < 0.01) return { c: q, off }; }
    return { c, off: [] };
  }
  function start(values, inputs) {
    const v = values, c0 = { ...inputs.concept, shape: "", front_more: 0 }, room = Editor.run(v, c0).f.room, top = Math.max(40, Math.min(75, room, Editor.deepest(v, c0.corridor))), seen = new Map();
    const go = c => { const k = mark(c); if (!seen.has(k)) seen.set(k, worth(v, inputs, c)); return seen.get(k); }, on = x => Math.max(40, Math.min(top, Math.round(x * 2) / 2)), need = v.setbacks.side || 0, wide0 = Editor.run(v, { ...c0, side: need }).f.W, slim = wide0 < 80, big = wide0 > 180; // a long building takes longer to measure, and its ends matter less
    const L = []; for (const scheme of Object.keys(Cores.SCHEMES).filter(k => k !== "corner")) for (const depth of new Set(big ? [on(56), on(top)] : [on(50), on(56), on(top)])) for (const side of new Set(big ? [need] : [need, Math.max(need, 8)])) for (const end_bay of scheme === "central" || scheme === "offset" ? (big ? [30] : [0, 30]) : [30]) for (const lifts of slim ? [2, 1] : [2]) L.push(go({ ...c0, scheme, depth, side, end_bay, lifts }));
    const best = () => [...seen.values()].reduce((a, b) => b.cost < a.cost - 1e-6 ? b : a), first = [...L].sort((a, b) => a.cost - b.cost).filter((q, n, A) => A.findIndex(p => p.c.scheme === q.c.scheme) === n).slice(0, 2);
    for (const q of first) for (const d of [-3, -1.5, 1.5, 3]) go({ ...q.c, depth: on(q.c.depth + d) });
    for (let turn = 0; turn < (big ? 1 : 2); turn++) { const c = best().c; go({ ...c, lifts: 1 }); go({ ...c, lifts: 2 }); for (const side of [need, 8, 12, 20]) if (side >= need) go({ ...c, side }); for (const end_bay of [0, 15, 22, 30, 40]) go({ ...c, end_bay }); for (const d of [-1, 1]) go({ ...c, depth: on(c.depth + d) }); }
    // Floor area still missing: wings behind the bar, each plan shape once.
    { const b = best(), goal = Math.min(v.target_area, v.setbacks.zfa || v.target_area); if (b.o.f.zfa < goal * 0.95) for (const depth of new Set([b.c.depth, on(56)])) { const c = { ...b.c, depth }, f = Editor.run(v, c).f; for (const k of ["L", "T", "U", "E"]) { const w = Editor.plan(k, f, c.corridor, Editor.deepest(v, c.corridor)); if (w) for (const scheme of new Set([c.scheme, "corner"])) { const q = { ...c, scheme, shape: Shape.write({ dormers: [], wings: w, cores: {} }) }; if (scheme !== "corner" || Editor.run(v, q).f.packed) go(q); } } } }
    const b = best(), g = ground(v, b.c), o = Editor.run(v, g.c); return { concept: Object.fromEntries(KEYS.map(k => [k, g.c[k]])), units: b.units, zfa: o.f.zfa, tight: b.tight, cellar: g.off, tried: seen.size };
  }
  const NAMES = { laundry: "laundry", bikes: "bike room", meters: "meters", holding: "trash holding" };
  const say = q => `Building fitted to this lot: ${q.units} unit${q.units === 1 ? "" : "s"}${q.cellar.length ? `. No room on the street for: ${q.cellar.map(k => NAMES[k]).join(", ")}, to place in the cellar` : ""}`;
  return { start, mark, tight, say, KEYS };
})();
globalThis.Fit = Fit;
