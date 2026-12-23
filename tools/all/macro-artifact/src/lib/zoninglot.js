// One zoning lot made of several tax lots: which are already built and stay, which are developed, how much floor area is
// left, and the ground of each new building. Pure: it reads the decisions of the stage Lot and returns geometry and numbers.
const ZoningLot = (() => {
  const r3 = x => Math.round(x * 1000) / 1000, next = (r, k) => r[(k + 1) % r.length], GAP = 40; // ZR 23-371, buildings lower than 125 ft
  const signed = r => r.reduce((t, p, k) => { const q = next(r, k); return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, area = r => Math.abs(signed(r));
  const inside = (p, r) => r.reduce((o, a, k) => { const b = next(r, k); return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
  const mid = r => [r.reduce((t, p) => t + p[0], 0) / r.length, r.reduce((t, p) => t + p[1], 0) / r.length];
  const gapTo = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  // Closest distance between two outlines that do not cross.
  const apart = (A, B) => { let d = 1 / 0; for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) { if (inside(p, Q)) return 0; Q.forEach((a, k) => { d = Math.min(d, gapTo(p, a, next(Q, k))); }); } return d; };
  // The sides of a piece of land that lie on a street of the whole lot.
  function streets(ring, whole, list) {
    const out = []; ring.forEach((a, k) => { const b = next(ring, k), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 5) return; const t = list.find(s => { const p = whole[s.edge], q = next(whole, s.edge), L = Math.hypot(q[0] - p[0], q[1] - p[1]); return ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1])) / l / L > 0.98 && gapTo([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p, q) < 1.5; }); if (t) out.push({ l, s: { ...t, edge: k } }); });
    return out.sort((a, b) => b.l - a.l).map(q => q.s);
  }
  const clean = r => { let q = r.map(p => p.map(r3)); for (let go = true; go && q.length > 3;) { go = false; for (let k = 0; k < q.length; k++) { const a = q[(k + q.length - 1) % q.length], p = q[k], b = next(q, k), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 0.05 || Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 0.05 * Math.max(1, l)) { q.splice(k, 1); go = true; break; } } } return q; };
  const cut = (ring, i, at, low) => { const keep = p => low ? p[i] >= at : p[i] <= at, out = []; ring.forEach((a, k) => { const b = next(ring, k); if (keep(a)) out.push(a); if (keep(a) !== keep(b)) { const t = (at - a[i]) / (b[i] - a[i]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return out; };

  // The tax lots of the chosen lot, each with its role. null when the lot is a single one, or was saved without their outlines.
  function parts(lot, i) {
    const P = lot.parts || []; if (P.length < 2 || !P.every(p => p.ring)) return null;
    const B = lot.buildings || [];
    return P.map(p => { const own = B.filter(b => inside(mid(b.ring), p.ring)), q = i.roles?.[p.id] || {}, built = q.role === "built", foot = own.reduce((t, b) => t + area(b.ring), 0), guess = p.floor_area > 0 ? p.floor_area : own.reduce((t, b) => t + area(b.ring) * Math.max(1, Math.round(b.height / 10)), 0);
      return { id: p.id, no: +p.id.slice(6) || p.id, name: p.name || "", ring: p.ring, area: q.area > 0 ? q.area : area(p.ring), built, buildings: own, footprint: foot, zfa: built ? (q.zfa >= 0 ? q.zfa : Math.round(guess)) : 0, units: built ? q.units || 0 : 0, source: !built ? "" : q.zfa >= 0 ? "typed" : p.floor_area > 0 ? "record" : "estimate" }; });
  }
  // The ground of the new buildings, on the lot turned so its main street runs along x. Streets on opposite sides are both used:
  // each building takes the lot up to the middle. n = how many, touch = side by side, else 40 ft apart.
  function split(ring, list, n, touch, widths, keep) {
    const f = ArYe.siteFile.frame({ ring, streets: list.length ? list : [{ edge: 0, name: "No street", width: 0 }] }), R = f.ring, a = -f.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), o = ring[list[0]?.edge ?? 0], back = p => [r3(p[0] * c + p[1] * s + o[0]), r3(-p[0] * s + p[1] * c + o[1])], K = keep.map(r => r.map(f.to));
    const on = new Set(f.streets.map(t => t.edge)), hits = x => R.flatMap((p, k) => { const q = next(R, k); return (p[0] <= x) !== (q[0] <= x) ? [{ y: p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]), k }] : []; }).sort((p, q) => p.y - q.y);
    let F = R.flatMap((p, k) => { const q = next(R, k), dx = q[0] - p[0]; return on.has(k) && Math.abs(dx) > 12 && Math.abs(q[1] - p[1]) < Math.abs(dx) * 0.6 ? [{ k, up: dx > 0, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]) }] : []; });
    // Free depth behind a front, up to the middle when the lot reaches a street on the other side.
    const deep = (e, x) => { const H = hits(x), n = H.findIndex(h => h.k === e.k); if (n < 0) return null; const z = H[e.up ? n + 1 : n - 1]; if (!z) return null; const d = Math.abs(z.y - H[n].y); return { x, y: H[n].y, d: on.has(z.k) ? d / 2 : d, through: on.has(z.k) }; };
    // A building that stays keeps its distance: the front ends where the 40 ft begin.
    F = F.flatMap(e => { let { x0, x1 } = e; for (const r of K) { const X = r.map(p => p[0]), Y = r.map(p => p[1]), a = Math.min(...X), b = Math.max(...X), z = deep(e, (x0 + x1) / 2); if (!z) continue; const lo = e.up ? z.y : z.y - z.d, hi = e.up ? z.y + z.d : z.y; if (Math.min(...Y) > hi + GAP || Math.max(...Y) < lo - GAP) continue; if (a >= x1 - 1 && a - GAP < x1) x1 = a - GAP; else if (b <= x0 + 1 && b + GAP > x0) x0 = b + GAP; } return x1 - x0 > 12 ? [{ ...e, x0, x1, n: 0 }] : []; });
    if (!F.length) return []; F.sort((a, b) => b.x1 - b.x0 - a.x1 + a.x0);
    for (let k = 0; k < n; k++) { const e = k < F.length ? F[k] : F.reduce((a, b) => (b.x1 - b.x0) / (b.n + 1) > (a.x1 - a.x0) / (a.n + 1) + 1e-6 ? b : a); e.n++; }
    const out = [], gap = touch ? 0 : GAP;
    for (const e of F.filter(e => e.n)) {
      const free = e.x1 - e.x0 - gap * (e.n - 1), own = Array.from({ length: e.n }, (_, k) => widths?.[out.length + k] > 0 ? widths[out.length + k] : 0), typed = own.reduce((a, b) => a + b, 0), rest = own.filter(w => !w).length, each = rest ? Math.max(0, free - typed) / rest : 0, scale = (typed > free || !rest) && typed ? free / typed : 1; let x = e.x0;
      for (const w0 of own) { const w = w0 ? w0 * scale : each * (typed > free ? 0 : 1), a = x, b = x + w; x = b + gap; if (w < 12) { out.push(null); continue; }
        const D = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map(t => deep(e, a + (b - a) * t)).filter(Boolean); if (!D.length) { out.push(null); continue; }
        let q = cut(cut(R, 0, a, true), 0, b, false); if (n > 1 || F.length > 1) { const y = e.up ? Math.min(...D.map(z => z.y)) + Math.max(...D.map(z => z.d)) : Math.max(...D.map(z => z.y)) - Math.max(...D.map(z => z.d)); q = cut(q, 1, y, !e.up);
          // Two streets that are not parallel: both sides stop at the same slanted middle line, so no land counts twice.
          const T = D.filter(z => z.through), g = z => e.up ? z.y + z.d : z.y - z.d; if (T.length > 1) { const s = (g(T.at(-1)) - g(T[0])) / (T.at(-1).x - T[0].x); if (Math.abs(s) < 0.5) q = cut(q.map(p => [p[0], p[1] - s * (p[0] - T[0].x)]), 1, g(T[0]), !e.up).map(p => [p[0], p[1] + s * (p[0] - T[0].x)]); } }
        // A building that stays behind this ground: stop 40 ft before it.
        for (const r of K) if (q.length > 2 && apart(q, r) < GAP - 0.05) { const Y = r.map(p => p[1]); q = cut(q, 1, e.up ? Math.min(...Y) - GAP : Math.max(...Y) + GAP, !e.up); }
        q = q.length > 2 ? clean(q) : q; const Y = q.map(p => p[1]); out.push(q.length > 2 && Math.max(...Y) - Math.min(...Y) >= 20 ? { q, up: e.up } : null); }
    }
    // Two grounds back to back that still share land stop at one common line.
    for (const a of out) for (const b of out) if (a && b && a.up && !b.up && shared(a.q, b.q) > 5) { const y = (Math.max(...a.q.map(p => p[1])) + Math.min(...b.q.map(p => p[1]))) / 2; a.q = clean(cut(a.q, 1, y, false)); b.q = clean(cut(b.q, 1, y, true)); }
    return out.map(o => o && o.q.length > 2 ? clean(o.q.map(back)) : null);
  }
  // Land that two outlines share, measured on a grid.
  const shared = (A, B) => { const X = [A, B].map(r => r.map(p => p[0])), Y = [A, B].map(r => r.map(p => p[1])), x0 = Math.max(...X.map(q => Math.min(...q))), x1 = Math.min(...X.map(q => Math.max(...q))), y0 = Math.max(...Y.map(q => Math.min(...q))), y1 = Math.min(...Y.map(q => Math.max(...q))), N = 30; if (x1 - x0 < 0.1 || y1 - y0 < 0.1) return 0; let k = 0; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const p = [x0 + (x1 - x0) * (a + 0.5) / N, y0 + (y1 - y0) * (b + 0.5) / N]; if (inside(p, A) && inside(p, B)) k++; } return k / N / N * (x1 - x0) * (y1 - y0); };
  const apart2 = (r, L) => Math.min(...L.map(o => apart(r, o)));
  const count = i => Math.max(1, Math.min(6, +i.plan?.n || 1)), on = i => i.source === "map" && (count(i) > 1 || Object.values(i.roles || {}).some(q => q.role === "built"));

  // Everything about the zoning lot, in the coordinates of the map. null for the usual case: one lot, one building.
  function of(i, lot) {
    if (!on(i)) return null; const key = JSON.stringify([lot.id, lot.ring, lot.parts, i.roles, i.plan, i.now]); if (of.last?.key === key) return of.last.z;
    const T = parts(lot, i), dev = T ? T.filter(p => !p.built) : [], stay = T ? T.filter(p => p.built) : [], plan = i.plan || {}, n = count(i); let ring = lot.ring, problem = "";
    if (T && !stay.length) ring = lot.ring; else if (T) { if (!dev.length) problem = "Every tax lot is marked as already built. Mark the one to develop."; else { ring = dev.length > 1 ? CityMap.union(dev.map(p => p.ring)) : dev[0].ring; if (!ring) { problem = "The lots to develop do not touch. Only the largest one is used."; ring = dev.reduce((a, b) => b.area > a.area ? b : a).ring; } } }
    const land = streets(ring, lot.ring, lot.streets); if (!land.length) problem ||= "The lot to develop has no street front.";
    const keep = stay.flatMap(p => p.buildings.map(b => b.ring)), G = split(ring, land, n, plan.touch !== false, plan.w, keep), alone = n === 1 && !keep.length;
    const plots = Array.from({ length: n }, (_, k) => { const q = alone ? ring : G[k]; return { k, id: "B" + (k + 1), name: "Building " + (k + 1), ring: q || null, area: q ? area(q) : 0, streets: q ? streets(q, lot.ring, lot.streets) : [] }; });
    if (plots.some(p => !p.ring)) problem ||= `${plots.filter(p => p.ring).length} building${plots.filter(p => p.ring).length === 1 ? " fits" : "s fit"} with this width and spacing, not ${n}.`;
    plots.forEach((a, k) => plots.slice(k + 1).forEach(b => { if (a.ring && b.ring && shared(a.ring, b.ring) > 25) problem ||= `${a.name} and ${b.name} use the same land. Build fewer, or change a width.`; }));
    for (const p of plots) if (p.ring && keep.length && apart2(p.ring, keep) < GAP - 0.1) problem ||= `${p.name} is ${Math.round(apart2(p.ring, keep))} ft from a building that stays. It needs 40 ft.`;
    // Shares of the floor area: typed ones first, the rest by ground area.
    const typed = plots.map(p => p.ring && plan.share?.[p.k] >= 0 ? +plan.share[p.k] : null), sum = typed.reduce((t, x) => t + (x || 0), 0), free = plots.filter((p, k) => p.ring && typed[k] === null), ground = free.reduce((t, p) => t + p.area, 0);
    plots.forEach((p, k) => { p.typed = typed[k] !== null; p.share = !p.ring ? 0 : p.typed ? typed[k] : ground ? Math.max(0, 100 - sum) * p.area / ground : 0; }); if (sum > 100.05 || (!free.length && Math.abs(sum - 100) > 0.05)) problem ||= `The shares add up to ${Math.round(sum * 10) / 10}%, not 100%.`;
    { const none = plots.filter(p => p.ring && p.share < 0.05); if (none.length) problem ||= `${none.map(p => p.name).join(", ")}: no floor area left. Lower another share or build fewer.`; }
    const now = plots[Math.min(n - 1, +i.now || 0)].ring ? plots[Math.min(n - 1, +i.now || 0)] : plots.find(p => p.ring) || { ...plots[0], ring, area: area(ring), streets: land };
    const z = { tax: T || [{ id: lot.id, no: +String(lot.id).slice(6) || lot.id, name: lot.name, ring: lot.ring, area: area(lot.ring), built: false, buildings: lot.buildings || [], footprint: 0, zfa: 0, units: 0, source: "" }], ring, streets: land, plots, now, n, touch: plan.touch !== false, keep, problem }; of.last = { key, z }; return z;
  }
  // The same for the usual case, so every lot can be drawn and edited in one way.
  const all = (i, lot) => of(i, lot) || (p => ({ tax: [{ id: lot.id, no: +String(lot.id).slice(6) || lot.id, ring: lot.ring, built: false, buildings: [], zfa: 0 }], ring: lot.ring, streets: lot.streets, plots: [p], now: p, n: 1, touch: true, keep: [], problem: "" }))({ k: 0, id: "B1", name: "Building 1", ring: lot.ring, area: area(lot.ring), streets: lot.streets, share: 100 });
  // Closest distance from a new building's ground, or from what it already has drawn, to the buildings that stay.
  const clear = (ring, others) => others.length ? Math.min(...others.map(o => apart(ring, o))) : null;

  // ---- several buildings, each with its own decisions from Feasibility on ----
  const SHARED = ["lot", "zoning", "rules"], KEEP = ["approved", "sent", "before", "file", "seen", "reasons", "paper", "fitted", "practice"];
  const tag = t => { let h = 0x811c9dc5; for (let k = 0; k < t.length; k++) h = Math.imul(h ^ t.charCodeAt(k), 16777619) >>> 0; return h.toString(36); };
  const own = S => { const o = { inputs: {} }; for (const k in S.inputs) if (!SHARED.includes(k)) o.inputs[k] = S.inputs[k]; for (const k of KEEP) if (S[k] !== undefined) o[k] = S[k]; return structuredClone(o); };
  const view = (S, k) => { const id = "B" + (k + 1), i = structuredClone(S.inputs), o = S.buildings?.[id]?.inputs; i.lot.now = k; if (o) for (const s in o) i[s] = { ...i[s], ...structuredClone(o[s]) }; return i; };
  // What the others need to know of a building: its volumes on the map, its floor area and its units.
  function mass(R, i) {
    const z = all(i.lot, i.lot.site.lots.find(l => l.id === i.lot.pick)), p0 = z.now.ring[z.now.streets[0]?.edge ?? 0], f = ArYe.siteFile.frame(z.now), a = f.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), back = p => [r3(p[0] * c - p[1] * s + p0[0]), r3(p[0] * s + p[1] * c + p0[1])], m = R.outs.massing;
    return m?.error || !m?.volume ? null : { parts: m.volume.map(q => ({ ring: q.ring.map(back), z0: q.z0, z1: q.z1 })), zfa: m.sum.zfa, height: m.sum.height, floors: m.sum.floors, units: R.values.units?.totals.all || 0, plate: Math.max(...m.volume.map(q => area(q.ring))) };
  }
  // Calculates every building that is not open and leaves its volume for the open one. A new one gets a building fitted to its ground.
  // Puts the decisions, approvals and record of Revit of one building on screen.
  function take(S, id) {
    const o = S.buildings[id], had = S.approved || {}; for (const s in o.inputs) S.inputs[s] = { ...Engine.defaults()[s], ...structuredClone(o.inputs[s]) };
    for (const q of KEEP) if (o[q] !== undefined) S[q] = structuredClone(o[q]); else delete S[q]; S.approved ||= {}; S.sent ||= {};
    for (const s of ["lot", "rules"]) if (had[s]) S.approved[s] = had[s]; else delete S.approved[s]; // the lot and the unit sizes are one decision for all
    delete S.buildings[id];
  }
  function sync(S) {
    const i = S.inputs.lot, n = on(i) ? count(i) : 1, at = +i.now || 0;
    if (S.buildings || S.parked) { // fewer buildings: the ones left out are kept aside, and come back if they are needed again
      S.buildings ||= {}; S.parked ||= {}; if (S.site && S.site !== i.pick) { S.buildings = {}; S.parked = {}; i.now = Math.min(at, n - 1); }
      else { if (at >= n) { S.buildings["B" + (at + 1)] = own(S); if (S.buildings["B" + n]) take(S, "B" + n); }
        for (const id in S.buildings) if (+id.slice(1) > n) { S.parked[id] = S.buildings[id]; delete S.buildings[id]; }
        for (const id in S.parked) if (+id.slice(1) <= n && on(i)) { if (+id.slice(1) !== Math.min(at, n - 1) + 1) S.buildings[id] ||= S.parked[id]; delete S.parked[id]; } } }
    const now = Math.min(n - 1, +i.now || 0); if (n < 2) { delete S.synced; if (i.masses && Object.keys(i.masses).length) i.masses = {}; if (now !== (+i.now || 0)) i.now = now; return; }
    i.now = now; S.site = i.pick; S.buildings ||= {}; delete S.buildings["B" + (now + 1)]; // the open one is on screen
    const key = tag(JSON.stringify([{ ...i, masses: 0 }, S.inputs.zoning, S.inputs.rules, S.buildings])); if (S.synced === key) return;
    const M = {}, like = [], lot = i.site.lots.find(l => l.id === i.pick), z = of(i, lot);
    if (!z.plots[now].ring && z.now.k !== now && z.now.ring && S.buildings[z.now.id]) { S.buildings["B" + (now + 1)] = own(S); take(S, z.now.id); i.now = z.now.k; return sync(S); } // the open building no longer fits: the first that does is opened
    for (const p of z.plots) { if (!p.ring || p.k === now) continue; const old = S.buildings[p.id], size = Math.round(p.area), still = old && !old.approved?.concept && old.fitted === Fit.mark(old.inputs.concept); if (!old || (still && old.ground !== size)) { const q = structuredClone(S.inputs), D = Engine.defaults(); for (const k in q) if (!SHARED.includes(k)) q[k] = D[k]; q.lot.now = p.k; q.lot.masses = {}; if (old) for (const k in old.inputs) q[k] = { ...q[k], ...structuredClone(old.inputs[k]) };
        // Grounds of the same size start with the same building.
        const o = { inputs: {}, approved: {}, sent: {}, ...old, ground: size }, twin = like.find(t => Math.abs(t.p.area / p.area - 1) < 0.01 && t.p.streets.length === p.streets.length); try { const c = twin ? twin.c : Fit.start(Engine.run(q).values, q).concept; if (!twin) like.push({ p, c }); Object.assign(q.concept, structuredClone(c)); o.fitted = Fit.mark(q.concept); } catch {} o.inputs = {}; for (const k in q) if (!SHARED.includes(k)) o.inputs[k] = q[k]; S.buildings[p.id] = o; }
      if (p.share < 0.05) continue; const v = view(S, p.k); v.lot.masses = {}; const m = mass(Engine.run(v), v); if (m) M[p.id] = m; }
    i.masses = M; S.synced = tag(JSON.stringify([{ ...i, masses: 0 }, S.inputs.zoning, S.inputs.rules, S.buildings]));
  }
  // Opens another building. The one on screen is put away with its approvals and what Revit has of it.
  function go(S, k) {
    const i = S.inputs.lot, was = "B" + ((+i.now || 0) + 1), to = "B" + (k + 1); if (was === to) return; sync(S); if (!S.buildings[to]) return; S.buildings[was] = own(S); take(S, to); i.now = k; sync(S);
  }

  // The table of the zoning lot: one column for each tax lot and the total. far(p, k) = the maximum of a lot by itself.
  function table(z) {
    const T = z.lots, n0 = x => Math.round(x), sum = f => T.reduce((t, p) => t + f(p), 0), row = (id, name, f, zr, o = {}) => ({ id, name, zr, cells: T.map(p => f(p)), total: o.total ?? sum(p => f(p) ?? 0), ...o }), after = p => p.built ? p.zfa : null;
    const left = Math.max(0, z.max - z.existing), base = Math.max(0, z.std - z.existing), other = Math.max(0, z.most - z.existing), W = T.filter(p => !p.built).reduce((t, p) => t + p.area, 0) || 1, give = (x, p) => p.built ? p.zfa : x * p.area / W;
    return [
      row("area", "Lot area", p => p.area, ""), row("std", "Maximum residential, standard", p => p.std, "23-22"), ...(z.max > z.std + 1 ? [row("max", `Maximum residential, ${z.program}`, p => p.max, "23-22")] : []),
      row("built", "Existing floor area, stays", after, "", { total: z.existing }), row("spare", "Unused on its own lot", p => p.max - p.zfa, ""),
      row("give", "Residential after the split", p => give(left, p), "12-10", { sum: true, total: z.existing + left }), ...(z.max > z.std + 1 ? [row("aff", "New floor area that must be affordable", p => p.built ? null : Math.max(0, left - base) * p.area / W, "27-132", { total: Math.max(0, left - base) })] : []),
      ...(z.most > z.max + 1 ? [row("most", "Maximum for all uses together", p => p.most, "35-31"), row("cf", "New building, all uses together", p => p.built ? null : other * p.area / W, "35-31", { total: other })] : [])
    ].map(r => ({ ...r, cells: r.cells.map(x => x === null ? null : n0(x)), total: n0(r.total) }));
  }
  return { of, all, on, parts, count, sync, go, view, mass, clear, table, streets, split, area, apart, GAP, SHARED };
})();
globalThis.ZoningLot = ZoningLot;
