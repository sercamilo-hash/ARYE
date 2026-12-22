// Last stage: the order in which the files go to Revit, what waits, and a check that the pieces fit together.
const near = (a, b) => Math.abs(a - b) < 0.01;
const segment = (p, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L < 0.01 && p[0] > Math.min(a[0], b[0]) - 0.01 && p[0] < Math.max(a[0], b[0]) + 0.01 && p[1] > Math.min(a[1], b[1]) - 0.01 && p[1] < Math.max(a[1], b[1]) + 0.01 };
const holds = (r, p) => { let c = false; for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; if (segment(p, a, b)) return true; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c };
// Rectangle inside ring: a 5 x 5 grid of its points is inside, and no corner of the ring lies within it.
const rectIn = (f, r) => {
  const pts = []; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) pts.push([f.x + f.w * a / 4, f.y + f.d * b / 4]);
  return pts.every(p => holds(r, p)) && !r.some(p => p[0] > f.x + 0.01 && p[0] < f.x + f.w - 0.01 && p[1] > f.y + 0.01 && p[1] < f.y + f.d - 0.01);
};
// What must be in Revit before each stage. Stages added later wait for nothing.
const AFTER = { zoning: ['lot'], concept: ['lot'], massing: ['concept'], blocking: ['massing'], pyrevit: ['massing', 'blocking'] };
// Page order, except that a stage waits until everything it needs is placed.
const order = () => {
  const ids = PROCESS.stages.map(t => t.id), left = ids.map(stage => ({ stage, after: (AFTER[stage] || []).filter(a => ids.includes(a)) })), out = [];
  while (left.length) { const k = left.findIndex(o => o.after.every(a => out.some(q => q.stage === a))); out.push(...left.splice(Math.max(k, 0), 1)) }
  return out;
};
const quantity = (n, one, many) => `${U.n(n)} ${n === 1 ? one : many || one + 's'}`;

ArYe.stage('pyrevit', {
  intro: 'See the whole model and confirm that the pieces fit together. Then choose what to send in Changes for Revit.',
  inputs: {},
  compute(v) {
    const checks = [], add = (rule, measured, limit, ok, source) => checks.push({ rule, measured, limit, ok, source: source || 'Measured on the values received' });
    const z = v.levels.map(l => l.elevation), floors = Math.max(0, v.levels.length - 1), has = (what, n) => { if (!n) add(what, 'Nothing received', 'At least 1', false) ; return n > 0 };
    const all = v.units.floors.flatMap(f => f.units.map(u => ({ f, u }))), volumeAt = n => v.volume.find(q => n >= q.from && n <= q.to);
    if (has('Levels', floors)) {
      add('Levels go up with no repeated name', `${v.levels.length} levels`, 'Each above the last', z.every((q, k) => !k || q > z[k - 1]) && new Set(v.levels.map(l => l.name)).size === v.levels.length);
      if (has('Volume', v.volume.length)) {
        const off = v.volume.filter(q => !near(q.z0, z[q.from - 1]) || !near(q.z1, z[q.to]));
        add('Volume starts and ends on a level', `${off.length} of ${v.volume.length} parts off`, 'None', !off.length);
        const outside = v.volume.filter(q => !q.ring.every(p => holds(v.boundary.ring, p)));
        add('Volume corners inside the lot', `${outside.length} of ${v.volume.length} parts outside`, 'None', !outside.length);
        const cores = v.cores.filter(c => !v.volume.every(q => rectIn(c, q.ring)));
        if (has('Cores', v.cores.length)) add('Cores inside the volume on every floor', cores.length ? cores.map(c => c.id).join(', ') + ' outside' : quantity(v.cores.length, 'core') + ' inside', 'All inside', !cores.length);
      }
      if (has('Units', all.length)) {
        const lost = v.units.floors.filter(f => f.from < 1 || f.to > floors);
        add('Every unit floor has a level', lost.length ? lost.map(f => `${f.from}-${f.to}`).join(', ') + ' without level' : `${v.units.floors.length} floor types`, `Floors 1-${floors}`, !lost.length);
        let bad = 0; for (const { f, u } of all) for (let n = f.from; n <= f.to; n++) { const q = volumeAt(n); if (!q || ![u, ...(u.bays || [])].every(z => rectIn(z, q.ring))) bad++ }
        add('Every unit inside the volume of its floor', quantity(bad, 'unit') + ' outside', 'None', !bad);
        const lane = v.units.corridor, rooms = v.units.rooms || [], levels = Array.from({ length: floors }, (_, k) => k + 1);
        if (lane) { const lanes = [lane, ...(v.units.wings || []).map(q => q.corridor)], cut = levels.filter(n => { const q = volumeAt(n); return !q || !lanes.every(z => rectIn(z, q.ring)) }); add('Corridor inside the volume on every floor', cut.length ? `Cut on floor${cut.length > 1 ? 's' : ''} ${cut.join(', ')}` : quantity(floors, 'floor') + ' compared', 'All inside', !cut.length) }
        if (rooms.length) { const out2 = rooms.filter(r => { for (let n = r.from; n <= r.to; n++) { const q = volumeAt(n); if (!q || !rectIn(r, q.ring)) return true } return false }); add('Service rooms inside the volume of their floors', quantity(out2.length, 'room') + ' outside', 'None', !out2.length) }
        const n = all.reduce((a, { f }) => a + f.to - f.from + 1, 0); add('Unit total matches the units to draw', `${n} drawn, ${v.units.totals.all} in the total`, 'Equal', n === v.units.totals.all);
      }
    }
    add('Applied inside Revit', 'The reader has not been run in Revit yet', 'Test on a copy of a model', null, 'apply_stage.py');
    const model = { schema: 'arye-revit/1', order: order().map(({ stage, after }) => ({ stage, after })), counts: { surroundings: (v.surroundings?.buildings || []).length, levels: v.levels.length, volumes: v.volume.length, cores: v.cores.length, floors, units: v.units.totals.all, unit_types: v.units.floors.length } };
    return { model, checks };
  },
  revit(v, i, out) {
    const c = out.model.counts, p = (id, name, value) => ({ op: 'param', id: 'pyrevit.' + id, target: 'project', name, value, needs: ['massing', 'blocking'] });
    return [p('schema', 'Instruction format', out.model.schema), p('floors', 'Floors', c.floors), p('units', 'Dwelling units', c.units)];
  },
  render(el, ctx) {
    const { v, out } = ctx, c = out.model.counts, open = ctx.pending.filter(n => n !== PROCESS.stages.find(t => t.id === 'pyrevit').name).length;
    const big = [[c.floors, 'floors'], [c.units, 'unit areas'], [c.unit_types, c.unit_types === 1 ? 'floor plan' : 'different floor plans'], [c.cores, c.cores === 1 ? 'core' : 'cores']]; if (c.surroundings) big.push([c.surroundings, 'existing buildings around']);
    el.innerHTML = `<style>.pr-fig{margin:0}.pr-fig figcaption{font-size:14px;color:var(--soft);margin-top:10px}</style>
      <div class="facts">${big.map(([n, t]) => `<span><b>${U.n(n)}</b>${t}</span>`).join('')}</div>
      <figure class="pr-fig"><div class="ax"></div><div class="legend">${Object.keys(U.types).filter(k => v.units.totals[k]).map(k => `<span><span class="sw" style="background:var(--${k})"></span>${U.types[k]}</span>`).join('')}<span><i style="background:var(--core)"></i>Core</span></div><figcaption>The model seen from the south west. Units are painted on the south and west facades; the rear is not visible. Revit receives units as areas.</figcaption></figure>
      ${open ? `<p style="margin-top:14px"><b>${quantity(open, 'earlier stage')} still to approve.</b> Only approved stages go to Revit.</p>` : ''}
      <p class="note">Where it lands: the lot's zero point goes on the model's internal origin, x along the street, y towards the rear, and elevation 0 at Floor 01. A person sets true north, the survey point and the real ground elevation once.</p>`;
    const draw = () => { const a = el.querySelector('.ax'); if (a?.clientWidth && ArYe.axon) a.innerHTML = ArYe.axon(v.volume, { width: a.clientWidth, label: 'The assembled model with unit fronts, cores and existing buildings', levels: v.levels, lot: v.boundary.ring, units: v.units, cores: v.cores, around: v.surroundings?.buildings }) };
    draw(); let w = el.clientWidth; new ResizeObserver(() => { if (el.isConnected && Math.abs(w - el.clientWidth) > 1) { w = el.clientWidth; draw() } }).observe(el);
  }
});
