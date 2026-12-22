// The shape a person draws on top of the plain bar: dormers, rear wings and moved cores. One line of text in Concept,
// so every stage reads the same shape. Example: "dormer 30 40 0 0; wing 0 60 80; core-C 90". Feet, from the west wall.
//   dormer x w floors project   floors 0 = up to the roof, project 0 = out to the street wall
//   wing   x w length           length from the rear wall of the bar
//   core-W x                    west side of that core piece: W and E stairs, C elevators, LW and LE elevators at the ends, S scissor stair
//   past-E x                    feet that wall goes past the straight rectangle; the lot and its yards cut it (S, E, N, W)
const Shape = (() => {
  const r = x => Math.round(x * 1000) / 1000, half = x => Math.round(x * 2) / 2, SEE = 20, COURT = 30, BOTH = 45;
  const read = t => { const o = { dormers: [], wings: [], cores: {}, past: { S: 0, E: 0, N: 0, W: 0 } };
    for (const p of String(t || "").split(";")) { const [k, ...a] = p.trim().split(/\s+/), n = a.map(Number); if (!k || !n.length || n.some(x => !isFinite(x))) continue;
      if (k === "dormer" && n[1] > 0) o.dormers.push({ x: n[0], w: n[1], n: n[2] || 0, d: n[3] || 0 }); else if (k === "wing" && n[1] > 0 && n[2] > 0) o.wings.push({ x: n[0], w: n[1], d: n[2] }); else if (/^past-[SENW]$/.test(k)) o.past[k.slice(5)] = Math.max(0, n[0]); else if (/^core-[A-Z]{1,2}$/.test(k)) o.cores[k.slice(5)] = n[0]; }
    return o; };
  const tenth = x => Math.round(x * 100) / 100, write = o => [...Object.entries(o.past || {}).filter(q => q[1] > 0.04).map(([k, x]) => `past-${k} ${tenth(x)}`), ...o.dormers.filter(q => !q.auto).map(q => `dormer ${tenth(q.x)} ${tenth(q.w)} ${q.n || 0} ${half(q.d || 0)}`), ...o.wings.map(q => `wing ${half(q.x)} ${half(q.w)} ${half(q.d)}`), ...Object.entries(o.cores).map(([k, x]) => `core-${k} ${half(x)}`)].join("; ");
  // The dormer proposed first: 40% of the street wall, away from the side that steps back on a second street.
  const start = f => { const w = Math.floor(f.W * 0.4); return { x: Math.max(f.cutW || 0, Math.min(Math.floor(f.W * 0.6), Math.floor(f.W - (f.cutE || 0) - w))), w, n: 0, d: 0 }; };
  // Pieces in a row: each keeps its place, moves to the nearest free one, or shrinks at the end of the wall.
  const row = (list, W, gap, min) => { const L = list.map(q => ({ ...q, w: Math.max(min, Math.min(q.w, W)) })).sort((a, b) => a.x - b.x), out = []; let at = 0;
    for (const q of L) { const x = Math.max(at, Math.min(q.x, W - q.w)), w = Math.min(q.w, W - x); if (w < min - 0.01) continue; out.push({ ...q, x: r(x), w: r(w) }); at = x + w + gap; } return out; };
  // Outline of a bar with bumps on the street side and wings at the rear, counter-clockwise.
  const outline = (x0, W, low, high, bumps, wings) => { const p = [], put = (x, y) => { const q = [r(x), r(y)], l = p.at(-1); if (!l || l[0] !== q[0] || l[1] !== q[1]) p.push(q); };
    put(x0, bumps[0] && bumps[0].x < 0.01 ? bumps[0].y : low);
    for (const b of bumps) { put(x0 + b.x, low); put(x0 + b.x, b.y); put(x0 + b.x + b.w, b.y); if (b.x + b.w < W - 0.01) put(x0 + b.x + b.w, low); }
    if (!(bumps.length && bumps.at(-1).x + bumps.at(-1).w > W - 0.01)) put(x0 + W, low);
    if (!(wings.length && wings.at(-1).x + wings.at(-1).w > W - 0.01)) put(x0 + W, high);
    for (const g of [...wings].reverse()) { if (g.x + g.w < W - 0.01) put(x0 + g.x + g.w, high); put(x0 + g.x + g.w, g.y); put(x0 + g.x, g.y); if (g.x > 0.01) put(x0 + g.x, high); }
    if (!(wings.length && wings[0].x < 0.01)) put(x0, high);
    const same = (a, b) => Math.abs(a[0] - b[0]) < 0.001 && Math.abs(a[1] - b[1]) < 0.001, q = p.filter((a, k) => !same(a, p[(k + 1) % p.length]));
    return q.filter((b, k) => { const a = q[(k + q.length - 1) % q.length], c = q[(k + 1) % q.length]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6; }); };
  const area = g => Math.abs(g.reduce((t, a, k) => { const b = g[(k + 1) % g.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
  // Dormers, ZR 23-413: together up to 40% of the street wall. The office works with this rule alone, not with the 60% taper.
  const MOST = 0.4, cap = (L, W, min) => { let left = W * MOST + 0.005; return L.flatMap(q => { const w = Math.min(q.w, Math.floor(left * 100) / 100); if (w < min) return []; left -= w; return [{ ...q, w: r(w) }]; }); }, spare = (L, W, but = -1) => Math.max(0, Math.floor((W * MOST - L.reduce((t, q, n) => t + (n === but ? 0 : q.w), 0)) * 100) / 100);
  const dormers = (plates, W, top) => { const L = plates.map(p => ({ up: p.z1 - top, share: p.dormers.reduce((t, q) => t + q.w, 0) / W * 100 })).filter(q => q.share); if (!L.length) return null;
    const worst = L.reduce((a, b) => b.share > a.share ? b : a); return { ok: worst.share <= 40.05, share: worst.share, up: worst.up }; };
  return { start, read, write, cap, spare, row, outline, area, dormers, half, SEE, COURT, BOTH };
})();
globalThis.Shape = Shape;
