// Plans that follow an irregular lot. A plan is a row of pieces along the street: each has a low and a high edge, both
// straight lines: { x0, x1, a0, a1, b0, b1 } = low edge a, high edge b, at x0 and x1. The walls are pulled past the straight
// rectangle and the lot, less its yards, cuts them. Pull them back and the plan is regular again.
const Outline = (() => {
  const E = 1e-6, r = x => Math.round(x * 1000) / 1000;
  const at = (p, x, k) => p[k + "0"] + (p[k + "1"] - p[k + "0"]) * (p.x1 - p.x0 < E ? 0 : (x - p.x0) / (p.x1 - p.x0));
  const cutAt = (P, xs) => P.flatMap(p => { const X = [p.x0, ...xs.filter(x => x > p.x0 + 1e-4 && x < p.x1 - 1e-4).sort((a, b) => a - b), p.x1]; return X.slice(1).map((x, n) => ({ x0: X[n], x1: x, a0: at(p, X[n], "a"), a1: at(p, x, "a"), b0: at(p, X[n], "b"), b1: at(p, x, "b") })); });
  const clip = (P, x0, x1) => cutAt(P, [x0, x1]).filter(p => p.x0 >= x0 - 1e-3 && p.x1 <= x1 + 1e-3);
  const same = (p, q) => Math.abs(p.a1 - q.a0) < 1e-3 && Math.abs(p.b1 - q.b0) < 1e-3 && ["a", "b"].every(k => Math.abs((p[k + "1"] - p[k + "0"]) * (q.x1 - q.x0) - (q[k + "1"] - q[k + "0"]) * (p.x1 - p.x0)) < 1e-3);
  const join = P => P.reduce((L, q) => { const p = L.at(-1); if (p && Math.abs(p.x1 - q.x0) < 1e-3 && same(p, q)) L[L.length - 1] = { ...p, x1: q.x1, a1: q.a1, b1: q.b1 }; else L.push({ ...q }); return L; }, []);
  const area = P => P.reduce((t, p) => t + (p.x1 - p.x0) * (p.b0 - p.a0 + p.b1 - p.a1) / 2, 0);
  const ring = P => { const L = []; for (const p of P) L.push([p.x0, p.a0], [p.x1, p.a1]); for (const p of [...P].reverse()) L.push([p.x1, p.b1], [p.x0, p.b0]);
    let q = L.map(p => p.map(r)); for (let go = true; go;) { go = false; q = q.filter((b, k, Q) => { if (go) return true; const a = Q[(k + Q.length - 1) % Q.length], c = Q[(k + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.004 || Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 2e-3 * Math.max(1, l)) { go = true; return false; } return true; }); if (q.length < 4) break; } return q; };
  // Both edges changed piece by piece. f(piece) returns the new piece, or null to drop it.
  const map = (P, f) => P.map(p => f({ ...p })).filter(p => p && p.x1 - p.x0 > 1e-4);
  // Where the depth of a piece crosses a value.
  const cross = (P, deep) => cutAt(P, P.flatMap(p => { const u = p.b0 - p.a0 - deep, w = p.b1 - p.a1 - deep; return u * w < 0 ? [p.x0 + (p.x1 - p.x0) * u / (u - w)] : []; }));
  let last = null;
  // The part of the lot around the corridor, less the yards. need(k) = open space that side k of the lot asks for.
  function lot(boundary, y, need, flats) {
    const key = JSON.stringify([boundary.ring, y, flats, boundary.ring.map((_, k) => need(k))]); if (last?.key === key) return last.P;
    const R = boundary.ring, L = R.map((a, k) => { const b = R[(k + 1) % R.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), d = need(k); return { a, b, dx, dy, d, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), up: Math.abs(dx) < 1e-6, m: dy / dx, s: d * len / Math.abs(dx) }; });
    const line = (e, x) => e.a[1] + e.m * (x - e.a[0]), F = L.filter(e => !e.up), lines = [...F.map(e => [e.m, line(e, 0)]), ...F.filter(e => e.d).map(e => [e.m, line(e, 0) + (e.dx > 0 ? e.s : -e.s)]), ...flats.map(f => [0, f])];
    const X0 = Math.min(...R.map(p => p[0])), X1 = Math.max(...R.map(p => p[0])), xs = [X0, X1, ...L.flatMap(e => [e.lo, e.hi, ...(e.d ? [e.lo - e.d, e.hi + e.d] : [])])];
    lines.forEach((p, k) => { for (let n = k + 1; n < lines.length; n++) { const q = lines[n]; if (Math.abs(p[0] - q[0]) > 1e-9) xs.push((q[1] - p[1]) / (p[0] - q[0])); } });
    const X = [...xs].filter(x => x >= X0 && x <= X1).sort((a, b) => a - b).filter((x, k, A) => !k || x - A[k - 1] > 1e-3);
    const probe = x => { const c = F.filter(e => x > e.lo && x < e.hi).map(e => line(e, x)).sort((a, b) => a - b); let best = null; for (let k = 0; k + 1 < c.length; k += 2) { const far = y < c[k] ? c[k] - y : y > c[k + 1] ? y - c[k + 1] : 0; if (!best || far < best.far) best = { far, lo: c[k], hi: c[k + 1] }; } if (!best) return null; let { lo, hi } = best; const mid = Math.max(lo, Math.min(hi, y));
      for (const e of L) { if (!e.d) continue; if (e.up) { const X = e.a[0], inside = e.dy > 0 ? X - x : x - X; if (inside < 0 || inside > e.d) continue; const p = Math.min(e.a[1], e.b[1]), q = Math.max(e.a[1], e.b[1]); if (p < mid && q > mid) return null; if (p >= mid) hi = Math.min(hi, p); else lo = Math.max(lo, q); }
        else if (x > e.lo - e.d && x < e.hi + e.d) { const z = line(e, x); if (e.dx > 0 && z <= mid + E) lo = Math.max(lo, z + e.s); if (e.dx < 0 && z >= mid - E) hi = Math.min(hi, z - e.s); } }
      return hi - lo > 1e-4 ? [lo, hi] : null; };
    const P = []; for (let k = 0; k + 1 < X.length; k++) { const w = X[k + 1] - X[k], p = probe(X[k] + w / 4), q = probe(X[k] + w * 3 / 4); if (!p || !q) continue; const e = n => [p[n] - (q[n] - p[n]) / 2, q[n] + (q[n] - p[n]) / 2], a = e(0), b = e(1); P.push({ x0: X[k], x1: X[k + 1], a0: a[0], a1: a[1], b0: b[0], b1: b[1] }); }
    last = { key, P }; return P;
  }
  // What lies behind the bar on a lot that is not a rectangle: how far a wing can go at each x, from the rear wall yb. l0, l1 = the
  // lot line at both ends, yard = open space it asks for. Where the lot reaches a street at the back, mid = the open area that
  // ZR 23-343 asks for between both streets, and stop = where a wing has to end to leave it.
  const land = (b, yb, s, tall) => {
    const corner = ArYe.site.fronts(b).some(t => t.side === "E" || t.side === "W"), R = b.ring, at2 = new Set(b.streets.map(t => t.edge)), N = k => ArYe.site.side(R, k) === "N", need = k => at2.has(k) ? s.front || 0 : N(k) ? Math.min(30, s.rear || 0) : s.side || 0, street = R.map((p, k) => ({ k, x0: Math.min(p[0], R[(k + 1) % R.length][0]), x1: Math.max(p[0], R[(k + 1) % R.length][0]), y: (p[1] + R[(k + 1) % R.length][1]) / 2 })).filter(q => at2.has(q.k) && N(q.k) && q.x1 - q.x0 > 12);
    // The rear yard goes straight back from its own lot line, so it never spreads into the arm of an L.
    const tops = R.map((p, k) => { const q = R[(k + 1) % R.length]; return { k, lo: Math.min(p[0], q[0]), hi: Math.max(p[0], q[0]), p, q }; }).filter(e => e.hi - e.lo > 0.01 && e.q[0] < e.p[0]);
    return lot(b, yb - 1, () => 0, []).map(p => { const m = (p.x0 + p.x1) / 2, t = street.find(q => m > q.x0 && m < q.x1), line = at(p, m, "b"), own = tops.filter(e => m > e.lo && m < e.hi).map(e => ({ k: e.k, off: Math.abs(e.p[1] + (e.q[1] - e.p[1]) * (m - e.p[0]) / (e.q[0] - e.p[0]) - at(p, m, "b")) })).sort((c, d) => c.off - d.off)[0], yard = own ? need(own.k) : 0, deep = t ? t.y : 0, back = !!t && Math.abs(line - t.y) < 12, open = back && !corner && deep >= 110 ? Math.max(20, 40 - Math.max(0, 190 - deep)) + (tall && deep >= 190 ? 20 : 0) : 0, stop = open ? deep / 2 + 10 - open / 2 : null; return { x0: r(p.x0), x1: r(p.x1), l0: r(p.b0), l1: r(p.b1), yard, stop, open, mid: open ? r(deep / 2) : 0, street: back ? b.streets.find(z => z.edge === t.k).name : "" }; });
  };
  // Shallowest value of one of those measures between x and x + w. 0 where the lot does not go all the way.
  const least = (L, x, w, k) => { const Q = L.filter(p => p.x1 > x + 0.05 && p.x0 < x + w - 0.05), wide = Q.reduce((t, p) => t + Math.min(p.x1, x + w) - Math.max(p.x0, x), 0); return Q.length && wide > w - 0.2 ? Math.min(...Q.map(p => { const g = z => p.l0 + (p.l1 - p.l0) * (Math.max(p.x0, Math.min(p.x1, z)) - p.x0) / Math.max(1e-6, p.x1 - p.x0), l = Math.min(g(x), g(x + w)); return k === "line" ? l : Math.min(l - p.yard, k === "legal" && p.stop !== null ? p.stop : 1e9); })) : -1e9; };
  // Open ground beside a wall at x, between two heights of the lot: the nearest lot line on that side.
  const beside = (ring, x, dir, y0, y1) => { let d = 1e9; for (let n = 0; n <= 20; n++) { const y = y0 + 0.05 + (y1 - y0 - 0.1) * n / 20; ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]; if ((a[1] > y) === (b[1] > y)) return; const z = (a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) - x) * dir; if (z > -0.7) d = Math.min(d, Math.max(0, z)); }); } return d; };
  // How far each wall could go past the rectangle of a straight building before it only meets the lot lines.
  const can = (b, s, B) => { const x = b.ring.map(p => p[0]), y = b.ring.map(p => p[1]), f = (d, most) => d > 1 ? Math.min(most, Math.ceil(d * 2) / 2) : 0; return { S: f(B.Y0 - Math.min(...y), 14), E: f(Math.max(...x) - B.X1, 400), N: f(Math.max(...y) - B.Y1, 14), W: f(B.X0 - Math.min(...x), 400) }; };
  // Positions along a strip measured by area, so a unit keeps its size where the strip gets deeper or shallower.
  // s runs from the west end of the strip over the same length as x, as if every foot had the mean depth.
  const warp = P => { const D = area(P) / (P.at(-1).x1 - P[0].x0), x0 = P[0].x0, T = []; let s = x0; for (const p of P) { const w = p.x1 - p.x0, A = w * (p.b0 - p.a0 + p.b1 - p.a1) / 2 / D; T.push({ p, s0: s, s1: s += A }); }
    const real = v => { const t = T.find(q => v <= q.s1 + 1e-6) || T.at(-1), { p } = t, w = p.x1 - p.x0, h0 = p.b0 - p.a0, h1 = p.b1 - p.a1, A = Math.max(0, v - t.s0) * D, k = (h1 - h0) / w / 2; let x = Math.abs(k) < 1e-7 ? A / Math.max(h0, 1e-6) : (-h0 + Math.sqrt(Math.max(0, h0 * h0 + 4 * k * A))) / (2 * k); return r(Math.min(p.x1, p.x0 + Math.max(0, x))); };
    const flat = x => { const t = T.find(q => x <= q.p.x1 + 1e-6) || T.at(-1), { p } = t, z = Math.max(p.x0, Math.min(x, p.x1)), h = at(p, z, "b") - at(p, z, "a"); return r(t.s0 + (z - p.x0) * (p.b0 - p.a0 + h) / 2 / D); };
    return { D, real, flat, deepest: Math.max(...P.flatMap(p => [p.b0 - p.a0, p.b1 - p.a1])) }; };
  // Inside faces: low and high edges moved in by their wall, the ends too. Points thinner than 1 ft are left out.
  const inner = (P, wl, wr, low, high) => { const x0 = P[0].x0 + wl, x1 = P.at(-1).x1 - wr, sec = (p, k) => Math.hypot(p.x1 - p.x0, p[k + "1"] - p[k + "0"]) / (p.x1 - p.x0), Q = map(clip(P, x0, x1), p => { const a = low(p) * sec(p, "a"), b = high(p) * sec(p, "b"); p.a0 += a; p.a1 += a; p.b0 -= b; p.b1 -= b; return p; }); return cross(Q, 1).filter(p => p.b0 - p.a0 + p.b1 - p.a1 > 1.999); };
  // Length of an edge that can have windows: steep parts are side walls.
  const front = (P, k) => P.reduce((t, p) => { const dx = p.x1 - p.x0, dy = Math.abs(p[k + "1"] - p[k + "0"]); return dy > dx ? t : t + Math.hypot(dx, dy); }, 0);
  const plain = P => P.length === 1 && Math.abs(P[0].a0 - P[0].a1) < 0.01 && Math.abs(P[0].b0 - P[0].b1) < 0.01;
  const y = (P, x, k) => { const p = P.find(q => x <= q.x1 + E) || P.at(-1); return at(p, Math.max(p.x0, Math.min(x, p.x1)), k); };
  return { land, least, beside, can, at, cutAt, clip, join, area, ring, map, cross, lot, warp, inner, front, plain, y };
})();
globalThis.Outline = Outline;
