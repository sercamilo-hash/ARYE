// Stacks the floors, measures them against the zoning envelope and lists the levels.
const r3 = n => Math.round(n * 1000) / 1000, two = n => String(n).padStart(2, '0'), E = 0.01;
const areaOf = r => Math.abs(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0) / 2);
const onSegment = (p, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L <= E && p[0] >= Math.min(a[0], b[0]) - E && p[0] <= Math.max(a[0], b[0]) + E && p[1] >= Math.min(a[1], b[1]) - E && p[1] <= Math.max(a[1], b[1]) + E };
const inside = (p, r) => { let c = false; for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; if (onSegment(p, a, b)) return true; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c };
// Outlines read from a drawing differ by some inches from floor to floor: true when no point of ring a is more than 0.3 ft outside ring b.
const about = (a, b) => a.every((p, k) => { const q = a[(k + 1) % a.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]))); return Array.from({ length: n }, (_, j) => [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]).every(z => { let inn = false, d = 1e9; b.forEach((c, i) => { const e = b[(i + 1) % b.length], x = e[0] - c[0], y = e[1] - c[1], t = Math.max(0, Math.min(1, ((z[0] - c[0]) * x + (z[1] - c[1]) * y) / (x * x + y * y || 1))); d = Math.min(d, Math.hypot(z[0] - c[0] - t * x, z[1] - c[1] - t * y)); if ((c[1] > z[1]) !== (e[1] > z[1]) && z[0] < c[0] + x * (z[1] - c[1]) / y) inn = !inn; }); return inn || d <= 0.3; }); });
// True when ring a lies within ring b. Every edge of a is cut where it meets b, then each piece is tested.
const within = (a, b) => a.every((p, k) => {
  const q = a[(k + 1) % a.length], dx = q[0] - p[0], dy = q[1] - p[1], cut = [0, 1];
  b.forEach((s, j) => { const t = b[(j + 1) % b.length], ex = t[0] - s[0], ey = t[1] - s[1], D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) return; const f = ((s[0] - p[0]) * ey - (s[1] - p[1]) * ex) / D; if (f > 0 && f < 1) cut.push(f) });
  cut.sort((x, y) => x - y); const at = f => [p[0] + dx * f, p[1] + dy * f];
  return inside(p, b) && cut.slice(1).every((f, j) => inside(at((f + cut[j]) / 2), b));
});
const box = r => { const x = r.map(p => p[0]), y = r.map(p => p[1]); return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) } };
// Distance of a point from the street line, towards the back of the lot.
const fromStreet = b => { const e = b?.streets?.[0]; if (!e) return p => p[1]; const a = b.ring[e.edge], c = b.ring[(e.edge + 1) % b.ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); return p => ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) / L };

// Zoning passes every lot side with the setbacks, so the lot line can be drawn and measured here. Rectangles only.
const withLot = v => { const q = v.setbacks.sides || [], at = n => q[n].at; return v.boundary || q.length !== 4 ? v : { ...v, boundary: { ring: [[at(3), at(0)], [at(1), at(0)], [at(1), at(2)], [at(3), at(2)]], streets: q.map((t, edge) => ({ edge, name: t.street })).filter(t => t.name) } } };
const off = (q, r) => { const b = box(r); return q.side === 'S' ? b.y0 - q.at : q.side === 'E' ? q.at - b.x1 : q.side === 'N' ? q.at - b.y1 : b.x0 - q.at };

function massing(v, i) {
  v = withLot(v);
  const SRC = 'Zoning analysis, to verify', plan = new Map(), checks = [], add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source });
  // A floor laid out in Blocking wins over the first volume from Concept.
  for (const f of v.first_volume) for (let n = f.from; n <= f.to; n++) plan.set(n, { id: 'open-' + two(f.from), ring: f.ring, plain: f.plain, bumps: f.bumps, laid: false, gross: areaOf(f.ring) });
  for (const f of v.typical_floors) for (let n = f.from; n <= f.to; n++) plan.set(n, { id: String(f.id), ring: f.ring, plain: f.plain, bumps: f.bumps, laid: true, gross: areaOf(f.ring), said: f.gross, height: f.height });
  // Feasibility owns the floor heights; Concept already used them for the floors it laid out.
  const tall = n => (v.floor_heights.upper ? null : plan.get(n)?.height) ?? Heights.one(v.floor_heights, n);
  const nums = [...plan.keys()].sort((a, b) => a - b), top = nums.at(-1) || 0, floors = [];
  let z = 0; const base0 = []; for (let n = 1; n <= top; n++) { const h = tall(n), f = plan.get(n); base0.push(r3(z)); if (f) floors.push({ n, z0: r3(z), z1: r3(z + h), ...f }); z += h }
  const gaps = top - floors.length, height = r3(z), base = v.setbacks.base_height;
  const volume = []; for (const f of floors) { const l = volume.at(-1); if (l && l.key === f.id && l.to === f.n - 1 && JSON.stringify(l.ring) === JSON.stringify(f.ring)) { l.to = f.n; l.z1 = f.z1 } else volume.push({ key: f.id, id: volume.some(q => q.key === f.id) ? `${f.id}-from-${two(f.n)}` : f.id, from: f.n, to: f.n, ring: f.ring, ...(f.bumps ? { bumps: f.bumps } : {}), z0: f.z0, z1: f.z1 }) }
  volume.forEach(q => delete q.key);
  const levels = floors.length ? [...Array(top)].map((_, k) => ({ name: 'Floor ' + two(k + 1), elevation: base0[k] })).concat({ name: 'Roof', elevation: height }) : [];
  const gross = floors.reduce((a, f) => a + f.gross, 0), counted = v.first_volume[0]?.counted ?? 100, zfa = r3(gross * counted / 100), dist = fromStreet(v.boundary);
  if (!floors.length) add('A building to stack', 'No floors received', 'At least 1 floor', false, 'Concept and Blocking');
  else {
    if (gaps) add('Floors without a gap', gaps + ' missing', 'None', false, 'Measured on the volume');
    // Floor area: permitted ZFA from Zoning, percentage from Concept, so neither is typed twice.
    if (v.setbacks.zfa != null) { const lim = v.setbacks.zfa; add('Zoning floor area', `${U.n(zfa)} sf (${counted}% of ${U.n(gross)} gross)`, `${U.n(lim)} sf (${v.setbacks.own ? 'its part of the zoning lot' : `FAR ${v.far}`})`, zfa <= lim + 1, SRC + '. Percentage from Concept, an office assumption') }
    else add(`Zoning floor area against FAR ${v.far}`, `${U.n(zfa)} sf`, 'Permitted area does not reach this stage', null, SRC);
    add('Height to the roof', U.n(height, 2) + ' ft', U.n(v.max_height, 2) + ' ft', height <= v.max_height + 1e-6, SRC);
    // Setback above the base, measured from the street wall that is actually built below it.
    const low = floors.filter(f => f.z1 <= base + 1e-6), high = floors.filter(f => f.z1 > base + 1e-6), plain = f => f.plain || f.ring, front = f => Math.min(...plain(f).map(dist)), wall = low.length ? Math.min(...low.map(front)) : null;
    if (high.length && wall === null) add('Street wall at or below the base height', `First floor already reaches ${U.n(high[0].z1, 2)} ft`, base + ' ft', false, SRC);
    // One of several buildings of a lot can stand behind the others, on another street.
    else if (high.length && v.first_volume[0]?.drawn && wall > 20) add(`Front setback above ${U.n(base, 2)} ft on ${v.boundary?.streets[0]?.name || 'the street'}`, 'This building does not stand on it', U.n(v.setbacks.upper, 2) + ' ft', true, SRC);
    else if (high.length) { const got = r3(Math.min(...high.map(front)) - wall); add(`Front setback above ${U.n(base, 2)} ft on ${v.boundary?.streets[0]?.name || 'the street'}, floor${high.length > 1 ? 's' : ''} ${high[0].n}${high.length > 1 ? '-' + top : ''}`, U.n(got, 2) + ' ft behind the street wall', U.n(v.setbacks.upper, 2) + ' ft', got >= v.setbacks.upper - E, SRC) }
    else add(`Front setback above ${U.n(base, 2)} ft`, `Not needed: roof at ${U.n(height, 2)} ft`, U.n(v.setbacks.upper, 2) + ' ft', true, SRC);
    if (high.some(f => f.plain)) add('Dormers in the setback', `${U.n(floors.reduce((a, f) => a + (f.bumps || []).reduce((t, q) => t + q.w * q.d, 0), 0))} sf, share of the wall measured in Concept`, '40% of the street wall, or 60% less 1% a foot', null, 'ZR 23-413, to verify');
    // The other streets and the side lot lines, one by one.
    const drawn = v.first_volume[0]?.drawn, go = drawn ? { S: 1, E: 1, N: 1, W: 1 } : v.first_volume[0]?.follows || {}; if (drawn) add('Yards and side gaps', 'Measured in Concept, side by side', 'See Concept', null, 'The plans come from a drawing'); else if (Object.values(go).some(x => x > 0)) add('Walls that follow the lot', Object.entries(go).filter(q => q[1] > 0).map(q => ({ S: 'street', E: 'east', N: 'rear', W: 'west' })[q[0]]).join(', '), 'Cut by the lot lines and their yards', true, 'Concept, from city lot data');
    for (const q of v.setbacks.sides || []) {
      if (go[q.side] > 0) continue;
      const all = Math.min(...floors.map(f => off(q, f.ring)));
      if (q.street ? q.need > 0 : q.side !== 'N' && q.need > 0) add(q.street ? `Front yard on ${q.street}` : `Side yard, ${q.side === 'E' ? 'east' : 'west'}`, U.n(all, 2) + ' ft', U.n(q.need, 2) + ' ft', all >= q.need - E, SRC);
      if (q.street && q.side !== 'S' && q.upper > 0 && high.length && low.length) { const got = r3(Math.min(...high.map(f => off(q, plain(f)))) - Math.min(...low.map(f => off(q, f.ring)))); add(`Front setback above ${U.n(base, 2)} ft on ${q.street}`, U.n(got, 2) + ' ft behind the street wall', U.n(q.upper, 2) + ' ft', got >= q.upper - E, SRC) }
    }
    if (v.boundary) {
      const depth = v.setbacks.sides?.[2]?.at ?? Math.max(...v.boundary.ring.map(dist)), yard = v.first_volume[0]?.rear ?? r3(depth - Math.max(...floors.flatMap(f => f.ring.map(dist))));
      const lo = v.setbacks.rear_low, to = v.setbacks.rear_to, yardOf = L => r3(depth - Math.max(...L.flatMap(f => f.ring.map(dist)))), under = lo ? floors.filter(f => f.z1 <= to + 1e-6) : [], over75 = lo ? floors.filter(f => f.z1 > to + 1e-6) : [];
      if (!(go.N > 0) && lo && !v.first_volume[0]?.rear && under.length && yard < v.setbacks.rear - E) { const a = yardOf(under), b = over75.length ? yardOf(over75) : null; add(`Rear yard up to ${U.n(to, 2)} ft high`, U.n(a, 2) + ' ft', U.n(lo, 2) + ' ft', a >= lo - E, SRC); if (b !== null) add(`Rear yard above ${U.n(to, 2)} ft`, U.n(b, 2) + ' ft', U.n(v.setbacks.rear, 2) + ' ft', b >= v.setbacks.rear - E, SRC); }
      else if (!(go.N > 0)) add('Rear yard', U.n(yard, 2) + ' ft', U.n(v.setbacks.rear, 2) + ' ft', yard >= v.setbacks.rear - E, SRC);
      const own = v.setbacks.ring || v.boundary.ring, whole = v.setbacks.whole?.ring, past = drawn && whole ? floors.filter(f => f.n > 1 && !within(f.ring, own)) : [], loose = past.filter(f => !within(f.ring, whole));
      if (past.length && !loose.length && within(floors[0].ring, own)) { volume.forEach(q => { if (!within(q.ring, own)) q.over = true }); add('Floors over a lot that stays', `Floors ${past[0].n}-${past.at(-1).n}`, 'Inside the zoning lot, with an easement', null, 'The plans come from a drawing. Confirm the recorded easement and the structure') }
      else add('Every floor inside the lot', floors.filter(f => !within(f.ring, v.setbacks.ring || v.boundary.ring)).length + ' outside', 'None', floors.every(f => within(f.ring, v.setbacks.ring || v.boundary.ring)), 'Lot boundary');
    } else add('Rear yard', 'Needs the lot boundary, which does not reach this stage', U.n(v.setbacks.rear, 2) + ' ft', null, SRC);
    const over = floors.filter((f, k) => k && !within(f.ring, floors[k - 1].ring) && !(drawn && about(f.ring, floors[k - 1].ring)));
    add('Every floor stands on the floor below', over.length ? 'Floor ' + over.map(f => f.n).join(', ') + ' overhangs' : `${floors.length} floors compared`, 'No overhang', !over.length || (over.every(f => volume.some(q => q.over && q.from === f.n)) ? null : false), 'Measured on the volume');
    const wrong = floors.filter(f => f.laid && Math.abs(f.gross - f.said) > 1);
    if (wrong.length) add('Floor area matches Blocking', wrong.length + ' floors differ', 'Within 1 sf', false, 'Measured on the outline');
    const open = floors.filter(f => !f.laid); if (open.length) add('Floors without a unit layout', open.map(f => f.n).join(', '), 'Lobby and common floors only', null, 'A person confirms what they hold');
    add('Bulkhead, parapet and mechanical space', '', '', null, 'Not modelled yet');
  }
  // Cores and unit plans were sent with Concept's heights: this volume waits until both agree.
  const hold = floors.some(f => Number.isFinite(f.height) && Math.abs(f.height - tall(f.n)) > E) ? 'its floor heights differ from Concept' : '';
  // Dormer area floor by floor: what each dormer adds in front of the setback line.
  const by_floor = floors.map(f => { const list = (f.bumps || []).map(q => ({ id: q.id, area: r3(q.w * q.d), w: q.w, d: q.d })), dormer = r3(list.reduce((a, q) => a + q.area, 0)); return { n: f.n, z1: f.z1, gross: r3(f.gross), dormer, zfa: r3(f.gross * counted / 100), list }; }), dormer = r3(by_floor.reduce((a, f) => a + f.dormer, 0));
  // The same floors with their real deductions, measured on the unit plans.
  const deduct = v.units && !gaps ? Deduct.measure(v, v.area_share?.low, i) : null;
  if (deduct && v.setbacks.zfa != null) { const lim = v.setbacks.zfa, z = deduct.total.zfa; add('Zoning floor area measured from the layouts', `${U.n(z)} sf (${U.n(deduct.share, 1)}% of the gross)`, `${U.n(lim)} sf. ${U.n(counted, 1)}% is used until now`, z <= lim + 1 && Math.abs(deduct.share - counted) < 2 ? true : null, 'Wet walls, corridor, laundry, trash and amenities measured on the plans. ZR 12-10, 23-231, 23-232, 23-233, to verify') }
  return { volume, levels, checks, hold, by_floor, deduct, sum: { dormer, gross: r3(gross), zfa, height, floors: floors.length } };
}

// Axonometric seen from the south west. Shared with the last stage. o: {width, label, units, levels, envelope, around}. Faces are neutral; unit colours only for units.
const facing = (a, b) => (b[1] - a[1]) - (b[0] - a[0]) < -E;
function axon(volume, o) {
  if (!volume.length) return '<p>No volume to draw.</p>';
  const C = Math.cos(Math.PI / 6), P = (x, y, z) => [(x - y) * C, -(x + y) / 2 - z], pts = [], env = o.envelope;
  volume.forEach(q => q.ring.forEach(p => pts.push(P(...p, q.z0), P(...p, q.z1)))); if (o.lot) o.lot.forEach(p => pts.push(P(...p, 0)));
  if (env) [[env.x0, env.y0, 0], [env.x1, env.y0, 0], [env.x0, env.y1, env.base], [env.x0, env.y1, env.top], [env.x1, env.y1, env.top], [env.x0, env.y0 + env.upper, env.top], [env.x1, env.y0 + env.upper, env.top], [env.x1, env.y0, env.base]].forEach(p => pts.push(P(...p)));
  const b = box(pts), pad = 10, tag = o.levels ? 74 : 0, s = Math.min((o.width - 2 * pad - tag) / (b.x1 - b.x0), (o.tall || 470) / (b.y1 - b.y0)), W = o.width, H = (b.y1 - b.y0) * s + 2 * pad, ox = (W - tag - (b.x1 - b.x0) * s) / 2 - b.x0 * s;
  const T = (x, y, z) => { const p = P(x, y, z); return (p[0] * s + ox).toFixed(1) + ',' + ((p[1] - b.y0) * s + pad).toFixed(1) };
  const poly = (q, fill, more = '') => `<polygon points="${q.map(p => T(...p)).join(' ')}" fill="${fill}" stroke="var(--ink)" stroke-width="1.2" stroke-linejoin="round" ${more}/>`, line = (q, more) => `<polyline points="${q.map(p => T(...p)).join(' ')}" fill="none" ${more}/>`;
  const limit = 'stroke="var(--ink)" stroke-width="1.8" stroke-dasharray="7 4"', main = box(volume.flatMap(q => q.ring)); let g = '';
  // Neighbours behind are drawn as blocks; those in front only as footprints, so they never cover the building.
  const middle = r => r.ring.reduce((t, p) => t + p[0] + p[1], 0) / r.ring.length;
  for (const n of [...(o.around || [])].sort((a, c) => middle(c) - middle(a))) {
    const k = box(n.ring), h = k.y0 >= main.y1 - 1 || k.x0 >= main.x1 - 1 ? n.height : 0, face = (q, f) => `<polygon points="${q.map(p => T(...p)).join(' ')}" fill="${f}" stroke="var(--line)" stroke-linejoin="round"/>`;
    if (h) n.ring.map((a, j) => [a, n.ring[(j + 1) % n.ring.length]]).filter(e => facing(...e)).forEach(([a, c]) => g += face([[...a, 0], [...c, 0], [...c, h], [...a, h]], 'var(--fill)'));
    g += face(n.ring.map(p => [...p, h]), h ? 'var(--bg)' : 'none');
  }
  if (o.lot) g += `<polygon points="${o.lot.map(p => T(...p, 0)).join(' ')}" fill="var(--fill)" stroke="var(--soft)"/>`;
  if (env) { const { x0, x1, y0, y1, base, top, upper } = env, u = y0 + upper; g += line([[x1, y0, 0], [x1, y0, base], [x1, u, base], [x1, u, top], [x1, y1, top], [x1, y1, 0]], limit) + line([[x0, y1, 0], [x0, y1, top], [x1, y1, top]], limit); if (env.low) { const { y, z } = env.low; g += line([[x1, y1, z], [x1, y, z], [x1, y, 0], [x0, y, 0], [x0, y, z], [x0, y1, z]], limit) + line([[x0, y, z], [x1, y, z]], limit) } }
  for (const q of volume) {
    g += `<g data-vol="${U.esc(q.id)}"><title>${U.esc(`Floors ${q.from}-${q.to}, ${U.n(areaOf(q.ring))} sf each`)}</title>`;
    const n = q.to - q.from + 1, zs = [...Array(n + 1)].map((_, k) => o.levels?.[q.from - 1 + k]?.elevation ?? q.z0 + (q.z1 - q.z0) * k / n);
    q.ring.map((a, k) => [a, q.ring[(k + 1) % q.ring.length]]).filter(e => facing(...e)).sort((e, f) => f[0][0] + f[0][1] + f[1][0] + f[1][1] - e[0][0] - e[0][1] - e[1][0] - e[1][1]).forEach(([a, c]) => {
      const south = Math.abs(c[0] - a[0]) > Math.abs(c[1] - a[1]);
      const dm = (q.bumps || []).some(k => south ? Math.abs(a[1] - k.y) < E && Math.min(a[0], c[0]) >= k.x - E && Math.max(a[0], c[0]) <= k.x + k.w + E : Math.abs(a[0] - k.x) < E && Math.min(a[1], c[1]) >= k.y - E && Math.max(a[1], c[1]) <= k.y + k.d + E);
      g += poly([[...a, q.z0], [...c, q.z0], [...c, q.z1], [...a, q.z1]], dm ? 'var(--dorm)' : south ? 'var(--mass1)' : 'var(--mass2)');
      if (o.units) for (const f of o.units.floors) for (let k = Math.max(f.from, q.from); k <= Math.min(f.to, q.to); k++) for (const w of f.units) if (w.outline ? false : w.pieces) { if (south && w.facade === 'S') for (const t of w.pieces) { const e = Math.min(a[0], c[0]), h = Math.max(a[0], c[0]), l = Math.max(e, t.x0), m = Math.min(h, t.x1); if (m - l < .05) continue; const y = x => a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]), mid = (l + m) / 2; if (Math.abs(Outline.at(t, mid, 'a') - y(mid)) > 3) continue; const za = zs[k - q.from], zb = zs[k - q.from + 1]; g += `<polygon points="${[[l, y(l), za], [m, y(m), za], [m, y(m), zb], [l, y(l), zb]].map(p => T(...p)).join(' ')}" fill="var(--${w.type})" stroke="var(--unit)" stroke-width=".6"/>` } } else if (w.facade === (south ? 'S' : 'W') && Math.abs(south ? w.y - a[1] : w.x - a[0]) < 3) {
        const [p, r] = south ? [[w.x, a[1]], [w.x + w.w, a[1]]] : [[a[0], w.y], [a[0], w.y + w.d]], za = zs[k - q.from], zb = zs[k - q.from + 1]; g += `<polygon points="${[[...p, za], [...r, za], [...r, zb], [...p, zb]].map(t => T(...t)).join(' ')}" fill="var(--${w.type})" stroke="var(--unit)" stroke-width=".6"/>` }
      zs.slice(1, -1).forEach(z => g += line([[...a, z], [...c, z]], 'stroke="var(--ink)" stroke-width=".7" opacity=".55"'));
      g += poly([[...a, q.z0], [...c, q.z0], [...c, q.z1], [...a, q.z1]], 'none', 'class="edge"') });
    g += poly(q.ring.map(p => [...p, q.z1]), 'var(--bg)', 'class="edge"') + (q.bumps || []).map(k => poly([[k.x, k.y, q.z1], [k.x + k.w, k.y, q.z1], [k.x + k.w, k.y + k.d, q.z1], [k.x, k.y + k.d, q.z1]], 'var(--dorm)')).join('') + '</g>';
    for (const c of o.cores || []) if (q === volume.at(-1)) g += poly([[c.x, c.y, q.z1], [c.x + c.w, c.y, q.z1], [c.x + c.w, c.y + c.d, q.z1], [c.x, c.y + c.d, q.z1]], 'var(--core)');
  }
  if (env) { const { x0, x1, y0, y1, base, top, upper } = env, u = y0 + upper; g += line([[x0, y0, 0], [x1, y0, 0]], limit) + line([[x0, y0, 0], [x0, y0, base], [x0, u, base], [x0, u, top], [x0, y1, top]], limit) + line([[x0, y0, base], [x1, y0, base]], limit) + line([[x0, u, top], [x1, u, top]], limit) }
  if (o.levels) { // ground, base break and roof only: more tags would collide
    const zs = [...new Set([0, ...volume.map(q => q.z1)])].sort((a, c) => a - c), at = z => T(0, 0, z).split(',')[1] - T(0, 0, 0).split(',')[1], q0 = volume[0], corner = q0.ring.reduce((m, p) => p[0] - p[1] > m[0] - m[1] ? p : m); let last = 1e9;
    zs.forEach((z, k) => { const q = k ? volume.find(w => w.z1 === z) : q0, c = k ? q.ring.reduce((m, p) => p[0] - p[1] > m[0] - m[1] ? p : m) : corner, [x, y] = T(...c, z).split(',').map(Number); if (last - y < 15) return; last = y; g += `<path d="M${x + 3} ${y}H${W - tag + 10}" stroke="var(--soft)"/><text x="${W - 4}" y="${y + 4.5}" font-size="13" text-anchor="end" style="paint-order:stroke;stroke:var(--bg);stroke-width:5px">${z ? '+' + U.n(z, 1) : '0'} ft</text>` }) }
  return `<svg viewBox="0 0 ${W} ${H.toFixed(1)}" role="img" aria-label="${U.esc(o.label)}">${g}</svg>`;
}
ArYe.axon = axon; ArYe.envelopeOf = (...a) => envelopeOf(...a);

function envelopeOf(v, volume) {
  const b = box((v.boundary?.ring) || volume.flatMap(q => q.ring)), s = v.setbacks, lot = !!v.boundary;
  return { x0: b.x0 + (lot ? s.side : 0), x1: b.x1 - (lot ? s.side : 0), y0: b.y0 + (lot ? s.front : 0), y1: b.y1 - (lot ? s.rear : 0), base: s.base_height, top: v.max_height, upper: s.upper, lot, low: lot && s.rear_low ? { y: b.y1 - s.rear_low, z: Math.min(s.rear_to, v.max_height) } : null };
}
// Section with the permitted envelope in blue and every Revit level on the right.
function section(v, out, width) {
  const e = envelopeOf(v, out.volume), dist = fromStreet(v.boundary), D = out.volume.map(q => { const d = q.ring.map(dist); return { ...q, a: Math.min(...d), b: Math.max(...d) } });
  const back = v.boundary ? Math.max(...v.boundary.ring.map(dist)) : e.y1, x0 = Math.min(0, e.y0) - 12, x1 = back + 4, top = Math.max(e.top, out.sum.height) + 6, L = 58, R = 124, W = width;
  const s = Math.min((W - L - R) / (x1 - x0), 460 / top), H = top * s + 28, ox = L + (W - L - R - (x1 - x0) * s) / 2 - x0 * s, X = d => +(ox + d * s).toFixed(1), Y = z => +((top - z) * s).toFixed(1), end = X(x1);
  const txt = (x, y, t, a = 'middle', c = '') => `<text x="${x}" y="${y}" font-size="13" text-anchor="${a}" ${c}>${U.esc(t)}</text>`, halo = 'style="paint-order:stroke;stroke:var(--mass1);stroke-width:6px"';
  let g = `<path d="M${X(x0)} ${Y(0)}H${end}" stroke="var(--ink)" stroke-width="2"/>`;
  for (const q of D) {
    const x = X(q.a), w = (X(q.b) - x).toFixed(1), c = (x + X(q.b)) / 2, m = Y((q.z0 + q.z1) / 2);
    g += `<rect x="${x}" y="${Y(q.z1)}" width="${w}" height="${(Y(q.z0) - Y(q.z1)).toFixed(1)}" fill="var(--mass1)" stroke="var(--ink)" stroke-width="1.5"/>`;
    if (q.bumps?.length) { const a = Math.min(...q.bumps.map(k => dist([k.x, k.y]))), d2 = Math.max(...q.bumps.map(k => dist([k.x, k.y + k.d]))); g += `<rect x="${X(a)}" y="${Y(q.z1)}" width="${((d2 - a) * s).toFixed(1)}" height="${(Y(q.z0) - Y(q.z1)).toFixed(1)}" fill="var(--dorm)" stroke="var(--ink)" stroke-width="1"/>`; }
    if (q.z1 > e.top + 1e-6) g += `<rect x="${x}" y="${Y(q.z1)}" width="${w}" height="${(Y(Math.max(e.top, q.z0)) - Y(q.z1)).toFixed(1)}" fill="var(--redfill)" stroke="var(--red)" stroke-width="2"/>`;
    for (const l of out.levels.slice(q.from, q.to)) g += `<path d="M${x} ${Y(l.elevation)}H${X(q.b)}" stroke="var(--ink)" stroke-width=".7" opacity=".6"/>`;
    if ((q.z1 - q.z0) * s > 34) g += txt(c, m - 3, q.to > q.from ? `Floors ${q.from}-${q.to}` : `Floor ${q.from}`, 'middle', halo) + txt(c, m + 14, U.n(areaOf(q.ring)) + ' sf', 'middle', halo);
  }
  let last = 1e9; out.levels.forEach((l, k) => {
    const y = Y(l.elevation), q = D.find(w => k + 1 >= w.from && k + 1 <= w.to) || D.at(-1), red = l.elevation > e.top + 1e-6 ? 'style="fill:var(--red)"' : '';
    g += `<path d="M${X(q.b)} ${y}H${end + 8}" stroke="var(--line)"/>`; if (last - y < 15) return; last = y;
    g += txt(end + 14, y + 4.5, l.name.replace('Floor ', ''), 'start', 'font-weight="600" ' + red) + txt(W - 2, y + 4.5, `${l.elevation ? '+' : ''}${U.n(l.elevation, 2)} ft`, 'end', red);
  });
  g += `<path d="M${X(e.y0)} ${Y(0)}V${Y(e.base)}H${X(e.y0 + e.upper)}V${Y(e.top)}H${X(e.y1)}${e.low ? `V${Y(e.low.z)}H${X(e.low.y)}` : ''}V${Y(0)}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray="8 5"/>`;
  const tag = (z, x) => `<path d="M${L - 4} ${Y(z)}H${x}" stroke="var(--ink)" stroke-dasharray="2 4"/>` + txt(L - 8, Y(z) + 4.5, U.n(z, 1) + ' ft', 'end', 'style="fill:var(--ink)"');
  g += tag(e.top, X(e.y0 + e.upper)) + (Math.abs(Y(e.base) - Y(e.top)) < 15 ? '' : tag(e.base, X(e.y0)));
  g += txt(X(x0), Y(0) + 19, 'Street', 'start') + txt(end, Y(0) + 19, e.lot ? (e.low ? U.n(back - e.low.y, 1) + ' and ' : '') + U.n(back - e.y1, 1) + ' ft yard' : 'Rear', 'end');
  return `<svg viewBox="0 0 ${W} ${H.toFixed(1)}" role="img" aria-label="Section through the building, the permitted envelope and the levels">${g}</svg>`;
}

const span = l => { const o = []; for (const n of l) { const q = o.at(-1); if (q && q[1] === n - 1) q[1] = n; else o.push([n, n]) } return o.map(q => q[0] === q[1] ? q[0] : q.join('-')).join(', ') };
ArYe.stage('massing', {
  intro: 'Push and pull the building until it works. The page stacks the floors, measures them against the permitted envelope and lists the Revit levels.',
  // The rates of the deductions. fresh = a value newer than some saved projects: at its first value it does not ask to approve again.
  inputs: {
    hall: { label: 'Corridor that does not count', unit: '%', type: 'number', min: 0, max: 100, step: 5, value: 50, fresh: true },
    hall3: { label: 'The same, where it ends at a home of 3 bedrooms', unit: '%', type: 'number', min: 0, max: 100, step: 5, value: 100, fresh: true, show: (i, v) => !!v.units?.floors.some(f => f.drawn) },
    laundry: { label: 'Laundry closet of a unit, washer and dryer', unit: 'sf', type: 'number', min: 0, max: 30, step: 0.5, value: 8, fresh: true, show: (i, v) => !!v.units?.floors.some(f => f.drawn) },
    trash: { label: 'Trash, for each unit', unit: 'sf', type: 'number', min: 0, max: 12, step: 0.5, value: 3, fresh: true },
    common: { label: 'Amenities, most that does not count', unit: '%', type: 'number', min: 0, max: 10, step: 0.5, value: 5, fresh: true }
  },
  compute: massing,
  // Level ids follow the floor number, so apply_stage.py finds the level of any unit.
  revit(v, i, out) {
    if (!out.volume.length) return [];
    return [
      ...out.levels.map((l, k, all) => ({ op: 'level', id: k === all.length - 1 ? 'massing.ROOF' : 'massing.L' + two(k + 1), name: l.name, z: l.elevation })),
      ...out.volume.map(q => ({ op: 'mass', id: 'massing.volume.' + q.id, name: q.from === q.to ? `Volume floor ${two(q.from)}` : `Volume floors ${two(q.from)}-${two(q.to)}`, ring: q.ring.map(p => p.map(r3)), z0: q.z0, z1: q.z1 })),
      { op: 'hide', id: 'massing.hide-first-volume', target: 'concept.volume*' },
      { op: 'param', id: 'massing.gross', target: 'project', name: 'Gross floor area', value: r3(out.sum.gross) },
      { op: 'param', id: 'massing.height', target: 'project', name: 'Roof height', value: out.sum.height }
    ];
  },
  render(el, ctx) {
    const { i, out } = ctx, v = withLot(ctx.v), s = out.sum;
    if (!out.volume.length) { el.innerHTML = '<p>There are no floors to stack. Check Concept and Blocking.</p>'; return }
    const left = v.max_height - s.height;
    el.innerHTML = `<div class="facts"><span><b>${s.floors}</b>floors</span><span><b>${U.n(s.height, 2)} ft</b>${left >= 0 ? `to the roof, ${U.n(left, 2)} ft below the limit` : `<span class="bad">to the roof, ${U.n(-left, 2)} ft over the limit</span>`}</span><span><b>${U.n(s.gross)} sf</b>gross</span>${s.dormer ? `<span><b>${U.n(s.dormer)} sf</b>in dormers, floors ${span(out.by_floor.filter(f => f.dormer).map(f => f.n))}</span>` : ''}</div>
      <div><figure style="margin:18px 0 0"><div class="se"></div><figcaption>Section from street to rear, with the Revit levels.</figcaption></figure></div>
      <div class="legend"><span><svg width="26" height="8" style="display:inline-block;margin-right:6px" aria-hidden="true"><path d="M0 4H26" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray="7 4"/></svg>${v.boundary ? 'Permitted envelope' : 'Height limits, drawn over the building footprint'}, to verify</span>${s.dormer ? '<span><i style="background:var(--dorm)"></i>Dormer</span>' : ''}</div>
      <h3 class="sub">Floor area by floor</h3><div class="scroll"><table class="num1 byfloor"><thead><tr><th>Floor</th><th>Top, ft</th><th>Gross sf</th><th>Of it, dormer sf</th><th>ZFA sf</th></tr></thead><tbody>${[...out.by_floor].reverse().map(f => `<tr${f.dormer ? ' class="hasd"' : ''}><td>${f.n}</td><td>${U.n(f.z1, 1)}</td><td>${U.n(f.gross)}</td><td>${f.dormer ? `${U.n(f.dormer)}${f.list.length > 1 ? ` (${f.list.map(q => U.n(q.area)).join(' + ')})` : ''}` : ''}</td><td>${U.n(f.zfa)}</td></tr>`).join('')}<tr class="sum"><td>Total</td><td></td><td>${U.n(s.gross)}</td><td>${s.dormer ? U.n(s.dormer) : ''}</td><td>${U.n(s.zfa)}</td></tr></tbody></table></div>`;
    if (out.deduct) { const D = out.deduct, now = v.first_volume[0]?.counted ?? 100, gap = Math.abs(D.share - now) >= 0.1; el.insertAdjacentHTML('beforeend', `<h3 class="sub">Deductions measured on the plans</h3>${Deduct.table(D, U)}<div class="bar">${gap && ctx.setIn ? `<button type="button" class="btn" data-counted="${Math.round(D.share * 10) / 10}">Use ${U.n(D.share, 1)}% in Feasibility, instead of ${U.n(now, 1)}%</button>` : ''}</div><p class="note">First pass, to verify. Exterior walls are not deducted.${D.capped ? ' Amenities stop at 5% of the floor area.' : ''}${D.low ? '' : ' An ultra low energy building takes off 5% more: turn it on in Feasibility.'}</p>`); const b = el.querySelector('[data-counted]'); if (b) b.onclick = () => ctx.setIn({ feasibility: { areas: 'typed', counted: +b.dataset.counted, net: Math.round(D.inside) } }, `${b.dataset.counted}% of the gross counts, measured`); }
    const draw = () => { const b = el.querySelector('.se'); if (!b?.clientWidth) return; b.innerHTML = section(v, out, b.clientWidth) };
    draw(); Compare.panel(el, ctx); let w = el.clientWidth; new ResizeObserver(() => { if (el.isConnected && Math.abs(w - el.clientWidth) > 1) { w = el.clientWidth; draw() } }).observe(el);
  }
});
