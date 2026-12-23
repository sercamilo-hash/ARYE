// Walls, slabs and rooms for Revit, taken from the plan of each floor. Pure: reads values, returns short operations.
// A wall between two spaces is found once, on the line both outlines share, and carries what it separates.
const Walls = (() => {
  const r3 = x => Math.round(x * 1000) / 1000, WIDE = { exterior: 1, core: 1, corridor: 1, unit: r3(2 / 3) }, MIN = 0.5;
  const area = r => r.reduce((t, p, k) => { const q = r[(k + 1) % r.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, ccw = r => area(r) < 0 ? [...r].reverse() : r;
  const poly = q => ccw(q.outline ? q.outline : q.pieces ? Outline.ring(q.pieces) : [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.d], [q.x, q.y + q.d]]);
  const inside = (p, r) => r.reduce((o, a, k) => { const b = r[(k + 1) % r.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
  const far = (p, r) => Math.min(...r.map((a, k) => { const b = r[(k + 1) % r.length], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); }));
  // The outline moved inwards by d: the axis of the outside wall.
  function axis(ring, d) {
    const r = ccw(ring).filter((p, k, L) => { const a = L[(k + L.length - 1) % L.length], b = L[(k + 1) % L.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-3; });
    const E = r.map((a, k) => { const b = r[(k + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { p: [a[0] - u[1] * d, a[1] + u[0] * d], u }; });
    return E.map((e, k) => { const f = E[(k + E.length - 1) % E.length], c = f.u[0] * e.u[1] - f.u[1] * e.u[0], t = ((e.p[0] - f.p[0]) * e.u[1] - (e.p[1] - f.p[1]) * e.u[0]) / c; return [r3(f.p[0] + f.u[0] * t), r3(f.p[1] + f.u[1] * t)]; });
  }
  // The spaces of one floor: { kind, id, ring }.
  function cells(v, n) {
    const F = v.units.floors.find(f => f.from <= n && f.to >= n), L = []; if (!F) return L;
    for (const w of [F.corridor || v.units.corridor, ...(v.units.wings || []).map(q => q.corridor)]) if (w?.w) L.push({ kind: "hall", id: "hall", name: "Corridor", ring: poly(w) });
    for (const w of (v.units.rooms || []).filter(r => r.from <= n && r.to >= n)) L.push({ kind: "room", id: w.id, name: w.name, ring: poly(w) });
    F.spare.forEach((w, k) => L.push({ kind: "spare", id: "spare" + k, name: "Left over", ring: poly(w) }));
    for (const u of F.units) L.push({ kind: "unit", id: u.id, name: v.unit_types?.units[F.type_id + "." + u.id]?.name || U.types[u.type], ring: ccw(ArYe.unitRing(u)) });
    for (const c of v.cores) L.push({ kind: "core", id: c.id, name: c.lifts ? "Elevators" : "Stair", ring: poly(c) });
    return L;
  }
  function inner(C, ring) {
    const lines = new Map(); // same direction and same distance to the origin = same line
    for (const c of C) c.ring.forEach((a, k) => { const b = c.ring[(k + 1) % c.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) return; let u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; if (u[0] < -1e-6 || (Math.abs(u[0]) < 1e-6 && u[1] < 0)) u = [-u[0], -u[1]]; const o = a[0] * -u[1] + a[1] * u[0], s = a[0] * u[0] + a[1] * u[1], e = b[0] * u[0] + b[1] * u[1]; let line = null; for (const q of lines.values()) if (Math.abs(q.u[0] - u[0]) + Math.abs(q.u[1] - u[1]) < 2e-3 && Math.abs(q.o - o) < 0.06) line = q; if (!line) lines.set(lines.size, line = { u, o, L: [] }); line.L.push({ s: Math.min(s, e), e: Math.max(s, e), c }); });
    const out = [];
    for (const { u, o, L } of lines.values()) {
      const X = L.flatMap(q => [q.s, q.e]).sort((a, b) => a - b).filter((x, k, A) => !k || x - A[k - 1] > 0.02), P = t => [u[0] * t - u[1] * o, u[1] * t + u[0] * o]; let run = null;
      const end = () => { if (run && run.e - run.s >= MIN) { let { s, e } = run; if (far(P(s), ring) < 0.1) s += WIDE.exterior / 2; if (far(P(e), ring) < 0.1) e -= WIDE.exterior / 2; if (e - s >= MIN) out.push({ kind: run.kind, line: [...P(s), ...P(e)].map(r3) }); } run = null; };
      for (let k = 0; k + 1 < X.length; k++) {
        const m = (X[k] + X[k + 1]) / 2, on = L.filter(q => q.s < m && q.e > m).map(q => q.c), ids = new Set(on.map(c => c.id)), p = P(m);
        if (!on.length || (on.length > 1 && ids.size === 1) || !inside(p, ring) || far(p, ring) < 0.3) { end(); continue; }
        const has = q => on.some(c => c.kind === q), kind = has("core") ? "core" : has("hall") ? "corridor" : "unit"; if (run && (run.kind !== kind || Math.abs(run.e - X[k]) > 0.03)) end(); run = run ? { ...run, e: X[k + 1] } : { kind, s: X[k], e: X[k + 1] };
      }
      end();
    }
    return out;
  }
  // A point inside a space, for its Revit room: the middle of the widest free stretch.
  function heart(r) {
    let best = { w: -1 }; const Y = [...new Set(r.map(p => p[1]))].sort((a, b) => a - b); for (let k = 0; k + 1 < Y.length; k++) { const y = (Y[k] + Y[k + 1]) / 2, X = r.flatMap((a, j) => { const b = r[(j + 1) % r.length]; return (a[1] > y) !== (b[1] > y) ? [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])] : []; }).sort((a, b) => a - b); for (let j = 0; j + 1 < X.length; j += 2) { const w = Math.min(X[j + 1] - X[j], Y[k + 1] - Y[k]); if (w > best.w) best = { w, p: [r3((X[j] + X[j + 1]) / 2), r3(y)] }; } } return best.p;
  }
  // Floors that share outline and plan travel once, as [first, last].
  function ops(v) {
    const groups = []; for (const q of v.volume) for (let n = q.from; n <= q.to; n++) { const u = v.units.floors.find(f => f.from <= n && f.to >= n), rooms = (v.units.rooms || []).filter(r => r.from <= n && r.to >= n).map(r => r.id).join(), key = `${q.id}/${u?.type_id || ""}/${rooms}`, g = groups.at(-1); if (g?.key === key) g.to = n; else groups.push({ key, from: n, to: n, ring: ccw(q.ring) }); }
    if (!groups.length) return []; const L = [], needs = ["massing", "blocking"], last = groups.at(-1).to, two = n => String(n).padStart(2, "0");
    const holes = ring => v.cores.map(c => axis(poly(c), WIDE.core / 2)).filter(h => h.every(p => inside(p, ring)));
    for (const g of groups) {
      const C = cells(v, g.from), at = two(g.from), floors = [g.from, g.to], A = axis(g.ring, WIDE.exterior / 2), own = v.units.floors.find(f => f.from <= g.from && f.to >= g.from)?.walls, W = own ? own.map(w => ({ ...w })) : inner(C, g.ring);
      W.push(...A.map((a, k) => ({ kind: "exterior", line: [...a, ...A[(k + 1) % A.length]] })));
      for (const kind in WIDE) { const lines = W.filter(w => w.kind === kind).map(w => w.line); if (lines.length) L.push({ op: "wall", id: `pyrevit.wall.${kind}-${at}`, floors, kind, width: WIDE[kind], lines, needs }); }
      const slab = (id, floors, open) => L.push({ op: "slab", id: "pyrevit.slab." + id, floors, ring: g.ring.map(p => p.map(r3)), holes: open ? holes(g.ring) : [], needs });
      if (g.from === 1) { slab("01", [1, 1], false); if (g.to > 1) slab("02", [2, g.to], true); } else slab(at, floors, true);
      const rooms = C.filter((c, k) => c.kind !== "spare" && (c.kind !== "hall" || C.findIndex(q => q.kind === "hall") === k)).map(c => [...heart(c.ring), c.name, c.kind === "unit" ? c.id : ""]); if (rooms.length) L.push({ op: "room", id: "pyrevit.room." + at, floors, points: rooms, needs: [...needs, "types"] });
    }
    L.push({ op: "slab", id: "pyrevit.slab.roof", floors: [last + 1, last + 1], ring: groups.at(-1).ring.map(p => p.map(r3)), holes: [], needs });
    return L;
  }
  return { ops, axis, cells, inner, heart };
})();
globalThis.Walls = Walls;
