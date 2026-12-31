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
  function streets(ring, whole, list, near = 1.5) {
    const out = []; ring.forEach((a, k) => { const b = next(ring, k), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 5) return; const t = list.find(s => { const p = whole[s.edge], q = next(whole, s.edge), L = Math.hypot(q[0] - p[0], q[1] - p[1]); return ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1])) / l / L > 0.98 && gapTo([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p, q) < near; }); if (t) out.push({ l, s: { ...t, edge: k } }); });
    return out.sort((a, b) => b.l - a.l).map(q => q.s);
  }
  const clean = r => { let q = r.map(p => p.map(r3)); for (let go = true; go && q.length > 3;) { go = false; for (let k = 0; k < q.length; k++) { const a = q[(k + q.length - 1) % q.length], p = q[k], b = next(q, k), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 0.05 || Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 0.05 * Math.max(1, l)) { q.splice(k, 1); go = true; break; } } } return q; };
  const cut = (ring, i, at, low) => { const keep = p => low ? p[i] >= at : p[i] <= at, out = []; ring.forEach((a, k) => { const b = next(ring, k); if (keep(a)) out.push(a); if (keep(a) !== keep(b)) { const t = (at - a[i]) / (b[i] - a[i]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return out; };

  // built = a lot of the zoning lot that is not developed. stays = the building on the development lot is kept, and the new one goes beside it.
  // The tax lots of the chosen lot, each with its role. null when the lot is a single one, or was saved without their outlines.
  function parts(lot, i) {
    const P = lot.parts || []; if (P.length < 2 || !P.every(p => p.ring)) return null; return read(P, lot, i);
  }
  function read(P, lot, i) {
    const B = lot.buildings || [];
    return P.map(p => { const own = B.filter(b => inside(mid(b.ring), p.ring)), q = i.roles?.[p.id] || {}, built = q.role === "built", stays = !built && !!q.stays && own.length > 0, kept = built || stays, foot = own.reduce((t, b) => t + area(b.ring), 0), guess = p.floor_area > 0 ? p.floor_area : own.reduce((t, b) => t + area(b.ring) * Math.max(1, Math.round(b.height / 10)), 0);
      return { id: p.id, no: +p.id.slice(6) || p.id, name: p.name || "", ring: p.ring, area: q.area > 0 ? q.area : area(p.ring), built, ...(stays ? { stays } : {}), buildings: own, footprint: kept && q.foot > 0 ? q.foot : foot, zfa: kept ? (q.zfa >= 0 ? q.zfa : Math.round(guess)) : 0, units: kept ? q.units || 0 : 0, source: !kept ? "" : q.zfa >= 0 ? "typed" : p.floor_area > 0 ? "record" : "estimate" }; });
  }
  // The building of a single lot, when it stays.
  const stay1 = (lot, i) => { const p = lot.parts?.length === 1 ? lot.parts[0] : { id: lot.id }; return i.roles?.[p.id]?.stays ? read([{ ...p, ring: lot.ring, floor_area: p.floor_area || lot.record?.BldgArea || 0 }], lot, i).filter(q => q.stays) : []; };
  // Seismic gap, office rule: 1 in for every 50 ft of height, a started 50 ft counts whole. In feet.
  const seismic = h => r3(Math.ceil(h / 50 - 1e-6) / 12);
  // The ground of the new buildings, on the lot turned so its main street runs along x. Streets on opposite sides are both used:
  // each building takes the lot up to the middle. n = how many, touch = side by side, else 40 ft apart.
  // at = the street of each building, in order; without it the longest free front takes the next one.
  // gaps = { building: { l, r, b } }: feet to what is on its left, on its right, and to a building that stays behind it. Left and
  // right as on the site plan. Between two new buildings only the r of the left one counts.
  // seis = the seismic gap in feet, kept between buildings side by side and at each lot line without a street. wide = { front: feet },
  // the length of a front as the survey gives it, when the tax map is a little off. deeps = the depth of the ground, the same way.
  function split(ring, list, n, touch, widths, keep, at, gaps = {}, seis = 0, wide = {}, deeps = {}) {
    const f = ArYe.siteFile.frame({ ring, streets: list.length ? list : [{ edge: 0, name: "No street", width: 0 }] }), R = f.ring, a = -f.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), o = ring[list[0]?.edge ?? 0], back = p => [r3(p[0] * c + p[1] * s + o[0]), r3(-p[0] * s + p[1] * c + o[1])], K = keep.map(r => r.map(f.to));
    const on = new Set(f.streets.map(t => t.edge)), street = k => f.streets.find(t => t.edge === k)?.name || "", hits = x => R.flatMap((p, k) => { const q = next(R, k); return (p[0] <= x) !== (q[0] <= x) ? [{ y: p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]), k }] : []; }).sort((p, q) => p.y - q.y);
    let F = R.flatMap((p, k) => { const q = next(R, k), dx = q[0] - p[0]; return on.has(k) && Math.abs(dx) > 12 && Math.abs(q[1] - p[1]) < Math.abs(dx) * 0.6 ? [{ k, up: dx > 0, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), ks: new Set([k]) }] : []; });
    // A street that curves is one front, not one for each piece of its line.
    for (let go = true; go;) { go = false; for (const a of F) { const b = F.find(b => b !== a && b.up === a.up && street(b.k) === street(a.k) && Math.abs(b.x0 - a.x1) < 15); if (b) { a.x1 = Math.max(a.x1, b.x1); a.x0 = Math.min(a.x0, b.x0); b.ks.forEach(k => a.ks.add(k)); F = F.filter(q => q !== b); go = true; break; } } }
    // Free depth behind a front, up to the middle when the lot reaches a street on the other side.
    const deep = (e, x) => { const H = hits(x), n = H.findIndex(h => e.ks.has(h.k)); if (n < 0) return null; const z = H[e.up ? n + 1 : n - 1]; if (!z) return null; const d = Math.abs(z.y - H[n].y); return { x, y: H[n].y, d: on.has(z.k) ? d / 2 : d, through: on.has(z.k) }; };
    // A building that stays keeps its distance: the front ends where the 40 ft begin.
    F = F.flatMap(e => { let { x0, x1 } = e, kl = false, kr = false; for (const r of K) { const X = r.map(p => p[0]), Y = r.map(p => p[1]), a = Math.min(...X), b = Math.max(...X), z = deep(e, (x0 + x1) / 2); if (!z) continue; const lo = e.up ? z.y : z.y - z.d, hi = e.up ? z.y + z.d : z.y; if (Math.min(...Y) > hi + GAP || Math.max(...Y) < lo - GAP) continue; if (a >= x1 - 1 && a - GAP < x1) { x1 = a - GAP; kr = true; } else if (b <= x0 + 1 && b + GAP > x0) { x0 = b + GAP; kl = true; } } return x1 - x0 > 12 ? [{ ...e, x0, x1, kl, kr, n: 0, span: {} }] : []; });
    // One building without room for the 40 ft stands against the ones that stay, as row houses do.
    const against = () => Object.assign(split(ring, list, n, touch, widths, [], at, gaps, seis, wide, deeps), { against: true, ...(widths?.[0] > 0 || gaps[0] || Object.keys({ ...wide, ...deeps }).length ? {} : { 0: ring }) }), alone = n === 1 && keep.length > 0;
    if (!F.length && alone) return against();
    if (!F.length) return Object.assign([], { fronts: [], back: new Set() }); F.sort((a, b) => b.x1 - b.x0 - a.x1 + a.x0);
    { const seen = {}; for (const e of F) { const t = street(e.k); seen[t] = (seen[t] || 0) + 1; e.key = seen[t] > 1 ? `${t} (${seen[t]})` : t; e.own = []; } }
    for (let k = 0; k < n; k++) { const said = F.find(e => at?.[k] && e.key === at[k]), e = said || (k < F.length && !at ? F[k] : F.reduce((a, b) => (b.x1 - b.x0) / (b.n + 1) > (a.x1 - a.x0) / (a.n + 1) + 1e-6 ? b : a)); e.n++; e.own.push(k); }
    if (!at) { let k = 0; for (const e of F) e.own = e.own.map(() => k++); } // by itself: numbered along one street, then the next
    const out = Array(n).fill(null), gap = touch ? seis : GAP, set = x => x >= 0 && x !== null, behind = new Set();
    for (const e of F.filter(e => e.n)) {
      const said = wide[e.key]; if (said > 12 && Math.abs(said / (e.x1 - e.x0) - 1) < 0.1) { const m = (e.x0 + e.x1) / 2; e.wide = said; e.x0 = m - said / 2; e.x1 = m + said / 2; }
      const side = x => R.some((p, k) => { const q = next(R, k); return on.has(k) && Math.abs(q[0] - p[0]) < Math.abs(q[1] - p[1]) * 0.6 && Math.min(Math.abs(p[0] - x), Math.abs(q[0] - x)) < 3; }), sl = seis && !e.kl && !side(e.x0) ? seis : 0, sr = seis && !e.kr && !side(e.x1) ? seis : 0;
      const gl = gaps[e.own[0]]?.l, gr = gaps[e.own.at(-1)]?.r, X0 = e.x0 + (set(gl) ? gl - (e.kl ? GAP : 0) : sl), X1 = e.x1 - (set(gr) ? gr - (e.kr ? GAP : 0) : sr), G = e.own.map((k, j) => j === e.n - 1 ? 0 : set(gaps[k]?.r) ? +gaps[k].r : gap), free = Math.max(0, X1 - X0 - G.reduce((a, b) => a + b, 0)), own = Array.from({ length: e.n }, (_, k) => widths?.[e.own[k]] > 0 ? widths[e.own[k]] : 0), typed = own.reduce((a, b) => a + b, 0), rest = own.filter(w => !w).length, each = rest ? Math.max(0, free - typed) / rest : 0, scale = (typed > free || !rest) && typed ? free / typed : 1; let x = X0;
      for (const [nth, w0] of own.entries()) { const w = w0 ? w0 * scale : each * (typed > free ? 0 : 1), a = x, b = x + w; x = b + G[nth]; e.span[e.own[nth]] = [a, b]; if (w < 12) continue;
        const D = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map(t => deep(e, a + (b - a) * t)).filter(Boolean); if (!D.length) continue;
        let q = cut(cut(R, 0, a, true), 0, b, false); if (e.wide && q.length > 2) { const X = q.map(p => p[0]), l = Math.min(...X), h = Math.max(...X); if (h - l > 1) q = q.map(p => [a + (p[0] - l) * (b - a) / (h - l), p[1]]); } if (n > 1 || F.length > 1) { const y = e.up ? Math.min(...D.map(z => z.y)) + Math.max(...D.map(z => z.d)) : Math.max(...D.map(z => z.y)) - Math.max(...D.map(z => z.d)); q = cut(q, 1, y, !e.up);
          // Two streets that are not parallel: both sides stop at the same slanted middle line, so no land counts twice.
          const T = D.filter(z => z.through), g = z => e.up ? z.y + z.d : z.y - z.d; if (T.length > 1) { const s = (g(T.at(-1)) - g(T[0])) / (T.at(-1).x - T[0].x); if (Math.abs(s) < 0.5) q = cut(q.map(p => [p[0], p[1] - s * (p[0] - T[0].x)]), 1, g(T[0]), !e.up).map(p => [p[0], p[1] + s * (p[0] - T[0].x)]); } }
        { const dp = deeps[e.key]; if (dp > 20 && q.length > 2) { const Y = q.map(p => p[1]), l = Math.min(...Y), h = Math.max(...Y); if (Math.abs(dp / (h - l) - 1) < 0.1) q = e.up ? [[a, l], [b, l], [b, l + dp], [a, l + dp]] : [[a, h - dp], [b, h - dp], [b, h], [a, h]]; } }
        // A building that stays behind this ground: stop 40 ft before it.
        for (const r of K) { const rx = r.map(p => p[0]), me = gaps[e.own[nth]] || {}, beside = Math.max(...rx) <= a + 1 ? "l" : Math.min(...rx) >= b - 1 ? "r" : "b", typed = beside === "b" ? me.b : (beside === "l" ? nth === 0 : nth === e.n - 1) ? me[beside] : null, need = set(typed) ? +typed : GAP; if (beside === "b" && q.length > 2 && apart(q, r) < Math.max(need, GAP) - 0.05) behind.add(e.own[nth]); if (q.length > 2 && apart(q, r) < need - 0.05) { const Y = r.map(p => p[1]); q = cut(q, 1, e.up ? Math.min(...Y) - need : Math.max(...Y) + need, !e.up); } }
        q = q.length > 2 ? clean(q) : q; const Y = q.map(p => p[1]); out[e.own[nth]] = q.length > 2 && Math.max(...Y) - Math.min(...Y) >= 20 ? { q, up: e.up, said: deeps[e.key] > 20 } : null; }
    }
    // Two grounds back to back that still share land stop at one common line.
    for (const a of out) for (const b of out) if (a && b && a.up && !b.up && shared(a.q, b.q) > 5) { const ya = Math.max(...a.q.map(p => p[1])), yb = Math.min(...b.q.map(p => p[1])), y = a.said && !b.said ? ya : b.said && !a.said ? yb : (ya + yb) / 2; a.q = clean(cut(a.q, 1, y, false)); b.q = clean(cut(b.q, 1, y, true)); }
    if (alone && !(out[0]?.q.length > 2)) return against();
    return Object.assign(out.map(o => o && o.q.length > 2 ? clean(o.q.map(back)) : null), { fronts: F.map(e => ({ key: e.key, n: e.n, own: e.own, width: e.x1 - e.x0, up: e.up, x0: e.x0, x1: e.x1, kl: e.kl, kr: e.kr, span: e.span })), back: behind });
  }
  // One front as it is now: G = the free feet before, between and after its buildings, W = the width of each ground.
  const row = e => { const o = e.own; if (!o.length || !o.every(k => e.span[k])) return null; const s = o.map(k => e.span[k]); return { G: [s[0][0] - e.x0 + (e.kl ? GAP : 0), ...s.slice(1).map((q, j) => q[0] - s[j][1]), e.x1 - s.at(-1)[1] + (e.kr ? GAP : 0)], W: s.map(q => q[1] - q[0]) }; };
  const write = (plan, e, { G, W }) => { const w = { ...plan.w }, gaps = structuredClone(plan.gaps || {}); e.own.forEach((k, j) => { w[k] = r3(W[j]); gaps[k] = { ...gaps[k], r: r3(Math.max(0, G[j + 1])) }; delete gaps[k].l; }); gaps[e.own[0]].l = r3(Math.max(0, G[0])); return { ...plan, w, gaps }; };
  // A new distance on one side ("l", "r") of a building, or a new width ("w"). The rest of the front stays where it is: a distance
  // is taken from the building itself, a width from its neighbor, or from the open ground when it is alone.
  function reshape(plan, e, k, side, x) {
    const q = row(e), j = e.own.indexOf(k), LEAST = 20; if (!q || j < 0) return null; const { G, W } = q;
    if (side === "w") { const t = j + 1 < W.length ? j + 1 : j - 1, d = x - W[j]; if (t >= 0) { const m = Math.max(LEAST - W[j], Math.min(W[t] - LEAST, d)); W[j] += m; W[t] -= m; } else { let m = Math.max(LEAST - W[0], Math.min(G[0] + G[1], d)); W[0] += m; const r = Math.min(G[1], m); G[1] -= r; G[0] -= m - r; } }
    else { const g = side === "l" ? j : j + 1, d = Math.max(-G[g], Math.min(W[j] - LEAST, x - G[g])); G[g] += d; W[j] -= d; }
    return write(plan, e, q);
  }
  // One width x for the buildings in keys. The others keep their size and every gap stays: they slide along the front. Open ground at
  // the ends is used first; only then do the buildings that were not chosen give land. most() = the widest x that fits.
  const ends = e => [e.kl ? GAP : 0, e.kr ? GAP : 0], room = (e, q, keys) => { const [a, b] = ends(e), G = q.G, inner = G.slice(1, -1).reduce((t, x) => t + x, 0), all = G.concat(q.W).reduce((t, x) => t + x, 0); return all - inner - Math.min(a, G[0]) - Math.min(b, G.at(-1)); };
  const most = (fronts, keys) => Math.min(...fronts.map(e => { const m = e.own.filter(k => keys.includes(k)).length, q = m && row(e); return q ? (room(e, q, keys) - 20 * (e.own.length - m)) / m : 1 / 0; }));
  function sizes(plan, fronts, keys, x) {
    x = Math.max(20, Math.min(x, most(fronts, keys))); if (!Number.isFinite(x)) return null;
    for (const e of fronts) { if (!e.own.some(k => keys.includes(k))) continue; const q = row(e); if (!q) return null; const { G, W } = q, [a, b] = ends(e), n = G.length - 1, m = e.own.map(k => keys.includes(k)); let need = 0; W.forEach((w, j) => { if (m[j]) { need += x - w; W[j] = x; } });
      if (need <= 0) G[n] -= need; else { let t = Math.min(need, Math.max(0, G[n] - b)); G[n] -= t; need -= t; t = Math.min(need, Math.max(0, G[0] - a)); G[0] -= t; need -= t; if (need > 0) { const free = W.reduce((s, w, j) => s + (m[j] ? 0 : w - 20), 0); W.forEach((w, j) => { if (!m[j] && free > 0) W[j] = w - need * (w - 20) / free; }); } }
      plan = write(plan, e, q); }
    return plan;
  }
  // The same width for every building of the lot. What a longer front does not need stays open at its right end.
  function equal(plan, fronts, most = 1 / 0) {
    const L = fronts.filter(e => e.own.length).map(e => ({ e, q: row(e) })); if (!L.length || L.some(o => !o.q)) return null;
    const sum = a => a.reduce((t, x) => t + x, 0), w = Math.max(20, Math.min(most, ...L.map(({ q }) => (sum(q.W) + q.G.at(-1)) / q.W.length)));
    for (const { e, q } of L) { const all = sum(q.W) + q.G.at(-1); q.W = q.W.map(() => Math.min(w, all / q.W.length)); q.G[q.G.length - 1] = all - sum(q.W); plan = write(plan, e, q); } return plan;
  }
  // Land that two outlines share, measured on a grid.
  const shared = (A, B) => { const X = [A, B].map(r => r.map(p => p[0])), Y = [A, B].map(r => r.map(p => p[1])), x0 = Math.max(...X.map(q => Math.min(...q))), x1 = Math.min(...X.map(q => Math.max(...q))), y0 = Math.max(...Y.map(q => Math.min(...q))), y1 = Math.min(...Y.map(q => Math.max(...q))), N = 30; if (x1 - x0 < 0.1 || y1 - y0 < 0.1) return 0; let k = 0; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const p = [x0 + (x1 - x0) * (a + 0.5) / N, y0 + (y1 - y0) * (b + 0.5) / N]; if (inside(p, A) && inside(p, B) && A.every((q, n) => gapTo(p, q, next(A, n)) > 0.3)) k++; // a common wall is not shared land
      } return k / N / N * (x1 - x0) * (y1 - y0); };
  const apart2 = (r, L) => Math.min(...L.map(o => apart(r, o)));
  // The lot area that counts: the survey's when it is typed, else the outline of the city. said = "all" or "some" lots have it.
  function size(i, lot) {
    const P = lot.parts?.length ? lot.parts : [{ id: lot.id, ring: lot.ring }], one = P.length < 2, own = p => i.roles?.[p.id]?.area > 0 ? +i.roles[p.id].area : 0, city = p => one ? area(lot.ring) : p.ring ? area(p.ring) : +p.area || 0, n = P.filter(own).length;
    return { area: n ? P.reduce((t, p) => t + (own(p) || city(p)), 0) : area(lot.ring), city: area(lot.ring), said: n ? n === P.length ? "all" : "some" : "", lots: P.map(p => ({ id: p.id, survey: own(p), city: city(p) })) };
  }
  // The front or the depth of the survey, typed for the ground of the building.
  const told = i => Object.keys({ ...i.plan?.wide, ...i.plan?.deep }).length > 0;
  const count = i => Math.max(1, Math.min(6, +i.plan?.n || 1)), on = i => i.source === "map" && (count(i) > 1 || Object.values(i.roles || {}).some(q => q.role === "built" || q.stays) || told(i));

  // plan.whole = the buildings are placed one by one by their drawings: every one has the whole development lot as its ground,
  // also when it goes from street to street. With a front or a depth of the survey, it is that rectangle.
  // Everything about the zoning lot, in the coordinates of the map. null for the usual case: one lot, one building.
  function of(i, lot) {
    if (!on(i)) return null; const key = JSON.stringify([lot.id, lot.ring, lot.parts, i.roles, i.plan, i.now]); if (of.last?.key === key) return of.last.z;
    const T = parts(lot, i), dev = T ? T.filter(p => !p.built) : [], stay = T ? T.filter(p => p.built) : [], plan = i.plan || {}, n = count(i); let ring = lot.ring, problem = "";
    if (T && !stay.length) ring = lot.ring; else if (T) { if (!dev.length) problem = "Every tax lot is marked as zoning lot. Mark the one to develop."; else { ring = dev.length > 1 ? CityMap.union(dev.map(p => p.ring)) : dev[0].ring; if (!ring) { problem = "The lots to develop do not touch. Only the largest one is used."; ring = dev.reduce((a, b) => b.area > a.area ? b : a).ring; } } }
    const land = streets(ring, lot.ring, lot.streets); if (!land.length) problem ||= "The lot to develop has no street front.";
    const keep = stay.flatMap(p => p.buildings.map(b => b.ring)), one = plan.whole && n > 1 ? !Object.keys({ ...plan.wide, ...plan.deep }).length ? [ring] : split(ring, land, 1, true, null, [], [plan.at?.[0]].filter(Boolean).length ? plan.at : null, {}, 0, plan.wide, plan.deep) : null, G = one ? Object.assign(Array(n).fill(one[0]), { fronts: [], back: new Set() }) : split(ring, land, n, plan.touch !== false, plan.w, keep, plan.at, plan.gaps, plan.seismic > 0 ? seismic(plan.seismic) : 0, plan.wide, plan.deep), warn = [], alone = n === 1 && !keep.length && !told(i);
    const plots = Array.from({ length: n }, (_, k) => { const q = alone ? ring : G[k]; return { k, id: "B" + (k + 1), name: "Building " + (k + 1), front: G.fronts.find(e => e.own.includes(k))?.key || "", ring: q || null, foot: (one && plan.foot?.["B" + (k + 1)]) || q || null, area: q ? area(q) : 0, streets: q ? streets(q, lot.ring, lot.streets, one ? 8 : 1.5) : [] }; }); // the front of the survey can be some feet away from the line of the city
    if (plots.some(p => !p.ring)) problem ||= `${plots.filter(p => p.ring).length} building${plots.filter(p => p.ring).length === 1 ? " fits" : "s fit"} with this width and spacing, not ${n}.`;
    if (!one) plots.forEach((a, k) => plots.slice(k + 1).forEach(b => { if (a.ring && b.ring && shared(a.ring, b.ring) > 25) problem ||= `${a.name} and ${b.name} use the same land. Build fewer, or change a width.`; }));
    if (!one) for (const p of plots) if (p.ring && keep.length && apart2(p.ring, keep) < GAP - 0.1) warn.push(G.against ? `${p.name} stands against a building that stays. ZR 23-371 asks for 40 ft between walls that do not touch: to verify.` : `${p.name} is ${Math.round(apart2(p.ring, keep))} ft from a building that stays. ZR 23-371 asks for 40 ft.`);
    const between = G.fronts.flatMap(e => e.own.slice(1).map((k, j) => ({ a: e.own[j], b: k, ft: e.span[k] && e.span[e.own[j]] ? r3(e.span[k][0] - e.span[e.own[j]][1]) : 0 }))); for (const q of between) if (q.ft > 1.1 && q.ft < GAP - 0.1) warn.push(`Buildings ${q.a + 1} and ${q.b + 1} are ${Math.round(q.ft)} ft apart. ZR 23-371 asks for 40 ft, unless they touch.`);
    // Shares of the floor area: typed ones first, the rest by ground area.
    const typed = plots.map(p => p.ring && plan.share?.[p.k] >= 0 ? +plan.share[p.k] : null), sum = typed.reduce((t, x) => t + (x || 0), 0), free = plots.filter((p, k) => p.ring && typed[k] === null), ground = free.reduce((t, p) => t + p.area, 0);
    plots.forEach((p, k) => { p.typed = typed[k] !== null; p.share = !p.ring ? 0 : p.typed ? typed[k] : ground ? Math.max(0, 100 - sum) * p.area / ground : 0; }); if (sum > 100.05 || (!free.length && Math.abs(sum - 100) > 0.05)) problem ||= `The shares add up to ${Math.round(sum * 10) / 10}%, not 100%.`;
    { const none = plots.filter(p => p.ring && p.share < 0.05); if (none.length) problem ||= `${none.map(p => p.name).join(", ")}: no floor area left. Lower another share or build fewer.`; }
    const now = plots[Math.min(n - 1, +i.now || 0)].ring ? plots[Math.min(n - 1, +i.now || 0)] : plots.find(p => p.ring) || { ...plots[0], ring, area: area(ring), streets: land };
    const z = { tax: T || [{ id: lot.id, no: +String(lot.id).slice(6) || lot.id, name: lot.name, ring: lot.ring, area: size(i, lot).area, built: false, buildings: lot.buildings || [], footprint: 0, zfa: 0, units: 0, source: "", ...stay1(lot, i)[0], ...(stay1(lot, i).length ? { area: size(i, lot).area } : {}) }], ring, streets: land, plots, now, n, touch: between.length ? between.every(q => q.ft < 1.1) : plan.touch !== false, spaced: between.length ? between.every(q => Math.abs(q.ft - GAP) < 0.6) : plan.touch === false, between, warn, back: G.back || new Set(), keep, problem, fronts: G.fronts, against: !!G.against }; of.last = { key, z }; return z;
  }
  // The same for the usual case, so every lot can be drawn and edited in one way.
  const all = (i, lot) => of(i, lot) || (p => ({ tax: [{ id: lot.id, no: +String(lot.id).slice(6) || lot.id, ring: lot.ring, built: false, buildings: [], zfa: 0 }], ring: lot.ring, streets: lot.streets, plots: [p], now: p, n: 1, touch: true, spaced: false, between: [], warn: [], back: new Set(), keep: [], problem: "", solo: true, fronts: split(lot.ring, lot.streets, 1, true, null, [], i.plan?.at).fronts }))({ k: 0, id: "B1", name: "Building 1", ring: lot.ring, area: area(lot.ring), streets: lot.streets, share: 100 });
  // Closest distance from a new building's ground, or from what it already has drawn, to the buildings that stay.
  // Fronts whose length and depth can be typed from the survey: what the city says and what is used. The depth only on square ground.
  function survey(i, lot) {
    if (i.source !== "map") return []; const { wide, deep, ...plan } = i.plan || {}, now = all(i, lot), city = all({ ...i, plan }, lot), one = city.fronts.filter(e => e.own.length); if (!on({ ...i, plan }) && city.fronts.length !== 1) return [];
    return one.map(e => { const Q = (Z, k) => { const p = Z.plots[k]; if (!p?.ring) return null; const f = ArYe.siteFile.frame(p).ring, X = f.map(q => q[0]), Y = f.map(q => q[1]); return { w: Math.max(...X) - Math.min(...X), d: Math.max(...Y) - Math.min(...Y), a: area(f) }; }, c = Q(city, e.own[0]), u = now.fronts.find(q => q.key === e.key), main = e.own.length === 1 && city.plots[e.own[0]]?.streets[0]?.name === e.key.replace(/ \(\d+\)$/, "");
      return { key: e.key, wide: { city: r3(e.width), used: r3(u?.width ?? e.width), typed: wide?.[e.key] }, deep: c && main && c.a > c.w * c.d * 0.94 ? { city: r3(c.d), used: r3(Q(now, e.own[0])?.d ?? c.d), typed: deep?.[e.key] } : null }; });
  }
  const clear = (ring, others) => others.length ? Math.min(...others.map(o => apart(ring, o))) : null;

  // ---- several buildings, each with its own decisions from Feasibility on ----
  const SHARED = ["lot", "zoning", "rules"], KEEP = ["approved", "sent", "before", "file", "seen", "reasons", "paper", "fitted", "practice"];
  const tag = t => { let h = 0x811c9dc5; for (let k = 0; k < t.length; k++) h = Math.imul(h ^ t.charCodeAt(k), 16777619) >>> 0; return h.toString(36); };
  const own = S => { const o = { inputs: {} }; for (const k in S.inputs) if (!SHARED.includes(k)) o.inputs[k] = S.inputs[k]; for (const k of KEEP) if (S[k] !== undefined) o[k] = S[k]; return structuredClone(o); };
  const view = (S, k) => { const id = "B" + (k + 1), i = structuredClone(S.inputs), o = S.buildings?.[id]?.inputs; i.lot.now = k; if (o) for (const s in o) i[s] = { ...i[s], ...structuredClone(o[s]) }; return i; };
  // What the others need to know of a building: its volumes on the map, its floor area and its units.
  function mass(R, i) {
    const z = all(i.lot, i.lot.site.lots.find(l => l.id === i.lot.pick)), p0 = z.now.ring[z.now.streets[0]?.edge ?? 0], f = ArYe.siteFile.frame(z.now), a = f.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), back = p => [r3(p[0] * c - p[1] * s + p0[0]), r3(p[0] * s + p[1] * c + p0[1])], m = R.outs.massing;
    return m?.error || !m?.volume ? null : { parts: m.volume.map(q => ({ ring: q.ring.map(back), z0: q.z0, z1: q.z1 })), zfa: m.sum.zfa, height: m.sum.height, floors: m.sum.floors, units: R.values.units?.totals.all || 0, mix: R.values.units ? Object.fromEntries(Object.keys(U.types).map(t => [t, R.values.units.totals[t] || 0])) : {}, fails: ["concept", "blocking"].flatMap(s => (R.outs[s]?.checks || []).filter(q => q.ok === false).map(q => `${q.rule}: ${q.measured}${q.limit ? `, limit ${q.limit}` : ""}`)), plate: Math.max(...m.volume.map(q => area(q.ring))) };
  }
  // Calculates every building that is not open and leaves its volume for the open one. A new one gets a building fitted to its ground.
  // Puts the decisions, approvals and record of Revit of one building on screen.
  function take(S, id) {
    const o = S.buildings[id], had = S.approved || {}; for (const s in o.inputs) S.inputs[s] = { ...Engine.defaults()[s], ...structuredClone(o.inputs[s]) };
    for (const q of KEEP) if (o[q] !== undefined) S[q] = structuredClone(o[q]); else delete S[q]; S.approved ||= {}; S.sent ||= {};
    for (const s of ["lot", "rules"]) if (had[s]) S.approved[s] = had[s]; else delete S.approved[s]; // the lot and the unit sizes are one decision for all
    delete S.buildings[id];
  }
  function sync(S, again) {
    const i = S.inputs.lot, n = on(i) ? count(i) : 1, at = +i.now || 0;
    if (S.buildings || S.parked) { // fewer buildings: the ones left out are kept aside, and come back if they are needed again
      S.buildings ||= {}; S.parked ||= {}; if (S.site && S.site !== i.pick) { S.buildings = {}; S.parked = {}; i.now = Math.min(at, n - 1); }
      else { if (at >= n) { S.buildings["B" + (at + 1)] = own(S); if (S.buildings["B" + n]) take(S, "B" + n); }
        for (const id in S.buildings) if (+id.slice(1) > n) { S.parked[id] = S.buildings[id]; delete S.buildings[id]; }
        for (const id in S.parked) if (+id.slice(1) <= n && on(i)) { if (+id.slice(1) !== Math.min(at, n - 1) + 1) S.buildings[id] ||= S.parked[id]; delete S.parked[id]; } } }
    const now = Math.min(n - 1, +i.now || 0); if (n < 2) { delete S.synced; if (i.masses && Object.keys(i.masses).length) i.masses = {}; if (now !== (+i.now || 0)) i.now = now; return; }
    i.now = now; S.site = i.pick; S.buildings ||= {}; delete S.buildings["B" + (now + 1)]; // the open one is on screen
    const key = tag(JSON.stringify([{ ...i, masses: 0 }, S.inputs.zoning, S.inputs.rules, S.buildings])); if (S.synced === key) return;
    // A new plan starts with the gap of the height allowed, so the buildings are placed once and not twice.
    if (i.plan?.seismic === 1) { const h = Engine.run(S.inputs).values.max_height; if (h > 1) i.plan = { ...i.plan, seismic: h }; }
    const M = {}, like = [], lot = i.site.lots.find(l => l.id === i.pick), z = of(i, lot);
    if (!z.plots[now].ring && z.now.k !== now && z.now.ring && S.buildings[z.now.id]) { S.buildings["B" + (now + 1)] = own(S); take(S, z.now.id); i.now = z.now.k; return sync(S); } // the open building no longer fits: the first that does is opened
    for (const p of z.plots) { if (!p.ring || p.k === now) continue; const old = S.buildings[p.id], size = Math.round(p.area), still = old && !old.approved?.concept && old.fitted === Fit.mark(old.inputs.concept); if (!old || (still && old.ground !== size)) { const q = structuredClone(S.inputs), D = Engine.defaults(); for (const k in q) if (!SHARED.includes(k)) q[k] = D[k]; q.lot.now = p.k; q.lot.masses = {}; if (old) for (const k in old.inputs) q[k] = { ...q[k], ...structuredClone(old.inputs[k]) };
        // Grounds of the same size start with the same building.
        const o = { inputs: {}, approved: {}, sent: {}, ...old, ground: size }, twin = like.find(t => Math.abs(t.p.area / p.area - 1) < 0.01 && t.p.streets.length === p.streets.length); try { const c = twin ? twin.c : Fit.start(Engine.run(q).values, q).concept; if (!twin) like.push({ p, c }); Object.assign(q.concept, structuredClone(c)); o.fitted = Fit.mark(q.concept); } catch {} o.inputs = {}; for (const k in q) if (!SHARED.includes(k)) o.inputs[k] = q[k]; S.buildings[p.id] = o; }
      if (p.share < 0.05) continue; const v = view(S, p.k); v.lot.masses = {}; const m = mass(Engine.run(v), v); if (m) M[p.id] = m; }
    // The seismic gap follows the tallest of the new buildings.
    if (i.plan?.seismic > 0) { const m = mass(Engine.run(S.inputs), S.inputs), H = Math.max(0, m?.height || 0, ...Object.values(M).map(q => q.height || 0)); if (H && seismic(H) !== seismic(i.plan.seismic) && !again) { i.plan = { ...i.plan, seismic: H }; return sync(S, true); } if (H) i.plan.seismic = H; }
    // Buildings placed by their drawing share one ground: each is shown by the outline of its first floor.
    if (i.plan?.whole) { const F = {}, m = mass(Engine.run(S.inputs), S.inputs); for (const [id, q] of [...Object.entries(M), [z.now.id, m]]) if (q) F[id] = q.parts.reduce((a, p) => p.z0 < a.z0 ? p : a).ring; i.plan = { ...i.plan, foot: F }; }
    i.masses = M; S.synced = tag(JSON.stringify([{ ...i, masses: 0 }, S.inputs.zoning, S.inputs.rules, S.buildings]));
  }
  // One building more, or one less, on one street front. The others keep their decisions, approvals and record of Revit.
  function place(S, front, more, which) {
    const i = S.inputs.lot, lot = i.site.lots.find(l => l.id === i.pick); sync(S); const z = all(i, lot), at = z.fronts.length ? Array.from({ length: z.n }, (_, k) => z.fronts.find(e => e.own.includes(k)).key) : []; if (!at.length || (more ? at.length > 5 : at.length < 2 || !at.includes(front))) return false;
    const gone = more ? -1 : at[which] === front ? which : at.lastIndexOf(front), was = [...at], move = (o, side) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => +k !== gone && (!side || was[k] !== front)).map(([k, x]) => [gone >= 0 && +k > gone ? k - 1 : k, x]));
    let now = +i.now || 0; if (now === gone) { go(S, gone ? gone - 1 : 1); now = +i.now || 0; if (now === gone) return false; }
    if (more) at.push(front); else { at.splice(gone, 1); const B = S.buildings || {}, left = B["B" + (gone + 1)]; delete B["B" + (gone + 1)]; for (let k = gone + 1; k <= at.length; k++) { if (B["B" + (k + 1)]) { B["B" + k] = B["B" + (k + 1)]; delete B["B" + (k + 1)]; } } if (now > gone) i.now = now - 1; if (left) (S.parked ||= {})["B" + (at.length + 1)] = left; }
    const { share, ...plan } = i.plan || {}; i.plan = { ...plan, n: at.length, touch: plan.touch !== false, seismic: was.length > 1 ? plan.seismic : 1, at, w: move(plan.w, true), gaps: move(plan.gaps, true) }; i.masses = {}; delete S.synced; return true; // the widths of this street and the shares are divided again
  }
  // The buttons for it, the same in every page. Only when the lot has more than one front.
  const steppers = (z, one) => z.fronts.length < (one ? 1 : 2) ? "" : `<div class="fronts" role="group" aria-label="New buildings on each street">${z.fronts.map(e => `<div><span>${U.esc(e.key)}</span><button type="button" class="btn" data-front="${U.esc(e.key)}" data-more="" aria-label="One building less on ${U.esc(e.key)}"${e.n && z.n > 1 ? "" : " disabled"}>−</button><b>${e.n}</b><button type="button" class="btn" data-front="${U.esc(e.key)}" data-more="1" aria-label="One building more on ${U.esc(e.key)}"${z.n > 5 ? " disabled" : ""}>+</button></div>`).join("")}</div>`;
  // Opens another building. The one on screen is put away with its approvals and what Revit has of it.
  function go(S, k) {
    const i = S.inputs.lot, was = "B" + ((+i.now || 0) + 1), to = "B" + (k + 1); if (was === to) return; sync(S); if (!S.buildings[to]) return; S.buildings[was] = own(S); take(S, to); i.now = k; sync(S);
  }

  // The table of the zoning lot: one column for each tax lot and the total. far(p, k) = the maximum of a lot by itself.
  function table(z) {
    const T = z.lots, n0 = x => Math.round(x), sum = f => T.reduce((t, p) => t + f(p), 0), row = (id, name, f, zr, o = {}) => ({ id, name, zr, cells: T.map(p => f(p)), total: o.total ?? sum(p => f(p) ?? 0), ...o }), after = p => p.built || p.stays ? p.zfa : null;
    const left = Math.max(0, z.max - z.existing), base = Math.max(0, z.std - z.existing), other = Math.max(0, z.most - z.existing), W = T.filter(p => !p.built).reduce((t, p) => t + p.area, 0) || 1, give = (x, p) => p.zfa + (p.built ? 0 : x * p.area / W);
    return [
      row("area", "Lot area", p => p.area, ""), row("std", "Maximum residential, standard", p => p.std, "23-22"), ...(z.max > z.std + 1 ? [row("max", `Maximum residential, ${z.program}`, p => p.max, "23-22")] : []),
      row("built", "Existing floor area, stays", after, "", { total: z.existing }), row("spare", "Unused on its own lot", p => p.max - p.zfa, ""),
      row("give", "Residential after the split", p => give(left, p), "12-10", { sum: true, total: z.existing + left }), ...(z.max > z.std + 1 ? [row("aff", "New floor area that must be affordable", p => p.built ? null : Math.max(0, left - base) * p.area / W, "27-132", { total: Math.max(0, left - base) })] : []),
      ...(z.most > z.max + 1 ? [row("most", "Maximum for all uses together", p => p.most, "35-31"), row("cf", "New building, all uses together", p => p.built ? null : other * p.area / W, "35-31", { total: other })] : [])
    ].map(r => ({ ...r, cells: r.cells.map(x => x === null ? null : n0(x)), total: n0(r.total) }));
  }
  return { survey, size, reshape, sizes, most, equal, row, place, steppers, of, all, on, parts, count, sync, go, view, mass, clear, table, streets, split, area, apart, seismic, GAP, SHARED };
})();
globalThis.ZoningLot = ZoningLot;
