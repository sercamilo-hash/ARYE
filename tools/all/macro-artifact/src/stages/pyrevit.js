// Last stage: the order in which the files go to Revit, what waits, and a check that the pieces fit together.
const near = (a, b) => Math.abs(a - b) < 0.01;
const segment = (p, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L < 0.01 && p[0] > Math.min(a[0], b[0]) - 0.01 && p[0] < Math.max(a[0], b[0]) + 0.01 && p[1] > Math.min(a[1], b[1]) - 0.01 && p[1] < Math.max(a[1], b[1]) + 0.01 };
const holds = (r, p) => { let c = false; for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; if (segment(p, a, b)) return true; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c };
// Rectangle inside ring: a 5 x 5 grid of its points is inside, and no corner of the ring lies within it.
const rectIn = (f, r) => {
  const pts = []; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) pts.push([f.x + f.w * a / 4, f.y + f.d * b / 4]);
  return pts.every(p => holds(r, p)) && !r.some(p => p[0] > f.x + 0.01 && p[0] < f.x + f.w - 0.01 && p[1] > f.y + 0.01 && p[1] < f.y + f.d - 0.01);
};
// What each stage puts in Revit and what must be there before. Stages added later get the general text.
const KNOWN = {
  lot: { puts: 'Property lines and existing buildings' }, zoning: { after: ['lot'], puts: 'Setback lines and zoning values' }, rules: { puts: 'Rule values' }, feasibility: { puts: 'Target values' },
  concept: { after: ['lot'], puts: 'Cores, corridor and first volume' }, mix: { puts: 'Target share of each unit type' }, massing: { after: ['concept'], puts: 'Levels and final volume; hides the first volume' },
  blocking: { after: ['massing'], puts: 'One area per unit and service room on each floor' }, pyrevit: { after: ['massing', 'blocking'], puts: 'Totals for the title sheet' }
};
// Page order, except that a stage waits until everything it needs is placed.
const order = () => {
  const ids = PROCESS.stages.map(t => t.id), left = ids.map(stage => ({ stage, after: (KNOWN[stage]?.after || []).filter(a => ids.includes(a)), puts: KNOWN[stage]?.puts || 'Its own elements, if any' })), out = [];
  while (left.length) { const k = left.findIndex(o => o.after.every(a => out.some(q => q.stage === a))); out.push(...left.splice(Math.max(k, 0), 1)) }
  return out;
};
const quantity = (n, one, many) => `${U.n(n)} ${n === 1 ? one : many || one + 's'}`;

ArYe.stage('pyrevit', {
  intro: 'Review the order in which each stage goes to Revit and confirm that the pieces fit together before a person signs.',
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
        let bad = 0; for (const { f, u } of all) for (let n = f.from; n <= f.to; n++) { const q = volumeAt(n); if (!q || !rectIn(u, q.ring)) bad++ }
        add('Every unit inside the volume of its floor', quantity(bad, 'unit') + ' outside', 'None', !bad);
        const lane = v.units.corridor, rooms = v.units.rooms || [], levels = Array.from({ length: floors }, (_, k) => k + 1);
        if (lane) { const cut = levels.filter(n => { const q = volumeAt(n); return !q || !rectIn(lane, q.ring) }); add('Corridor inside the volume on every floor', cut.length ? `Cut on floor${cut.length > 1 ? 's' : ''} ${cut.join(', ')}` : quantity(floors, 'floor') + ' compared', 'All inside', !cut.length) }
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
    const { v, out } = ctx, c = out.model.counts, name = id => PROCESS.stages.find(t => t.id === id)?.name || id, waiting = new Set(ctx.pending), steps = order(), open = steps.filter(o => waiting.has(name(o.stage))).length;
    const holdsIt = { lot: c.surroundings ? quantity(c.surroundings, 'existing building') : '', concept: quantity(c.cores, 'core'), massing: `${quantity(c.levels, 'level')}, ${quantity(c.volumes, 'volume')}`, blocking: quantity(c.units, 'unit area') };
    const step = (o, k) => {
      const own = o.stage === 'pyrevit', ok = !waiting.has(name(o.stage)), left = o.after.filter(a => waiting.has(name(a)));
      const body = `<span class="dot${own ? ' next' : ok ? ' approved' : ''}">${k + 1}</span><b>${U.esc(name(o.stage))}</b><span>${o.puts}</span>${holdsIt[o.stage] ? `<span>${holdsIt[o.stage]}</span>` : ''}<em>${o.after.length ? 'Goes after ' + o.after.map(name).join(' and ') : 'Waits for nothing'}</em><span><span class="chip${ok && !own ? ' approved' : ''}">${own ? 'This stage' : ok ? 'Approved' : 'Not approved'}</span>${!own && ok && left.length ? ` waits for ${left.map(name).join(' and ')}` : ''}</span>`;
      return `<li>${own ? `<div class="own">${body}</div>` : `<button data-v="${o.stage}">${body}</button>`}</li>`;
    };
    const big = [[c.floors, 'floors'], [c.units, 'unit areas'], [c.unit_types, c.unit_types === 1 ? 'floor plan' : 'different floor plans'], [c.cores, c.cores === 1 ? 'core' : 'cores']]; if (c.surroundings) big.push([c.surroundings, 'existing buildings around']);
    el.innerHTML = `<style>.pr-fig{margin:0}.pr-fig figcaption{font-size:14px;color:var(--soft);margin-top:10px}
      .pr-steps{list-style:none;margin:14px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}.pr-steps button,.pr-steps .own{display:grid;grid-template-columns:26px minmax(0,1fr);gap:3px 10px;align-content:start;width:100%;height:100%;text-align:left;background:var(--bg);border:1.5px solid var(--line);border-radius:10px;padding:12px;font-size:14px;line-height:1.35}.pr-steps button:hover{border-color:var(--blue)}.pr-steps button>*,.pr-steps .own>*{grid-column:2}.pr-steps li .dot{grid-column:1;grid-row:1}.pr-steps b{font-weight:600;font-size:16px;align-self:center}.pr-steps em{font-style:normal;color:var(--soft)}</style>
      <div class="facts">${big.map(([n, t]) => `<span><b>${U.n(n)}</b>${t}</span>`).join('')}</div>
      <figure class="pr-fig"><div class="ax"></div><div class="legend">${Object.keys(U.types).filter(k => v.units.totals[k]).map(k => `<span><i style="background:var(--${k})"></i>${U.types[k]}</span>`).join('')}<span><i style="background:var(--core)"></i>Core</span></div><figcaption>The model seen from the south west. Units are painted on the south and west facades; the rear is not visible. Revit receives units as areas.</figcaption></figure>
      <h3 style="margin-top:32px">Order in Revit</h3><p class="note" style="margin-top:4px">${open ? `${quantity(open, 'earlier stage')} still to approve. Only approved stages go to Revit.` : 'Every earlier stage is approved.'}</p>
      <ol class="pr-steps">${steps.map(step).join('')}</ol>
      <h3 style="margin-top:28px">Where it lands in Revit</h3><p style="margin-top:4px">The lot's zero point goes on the model's internal origin: x along the street, y towards the rear, and elevation 0 at Floor 01. A person sets true north, the survey point and the real ground elevation once.</p>`;
    const draw = () => { const a = el.querySelector('.ax'); if (a?.clientWidth && ArYe.axon) a.innerHTML = ArYe.axon(v.volume, { width: a.clientWidth, label: 'The assembled model with unit fronts, cores and existing buildings', levels: v.levels, lot: v.boundary.ring, units: v.units, cores: v.cores, around: v.surroundings?.buildings }) };
    draw(); let w = el.clientWidth; new ResizeObserver(() => { if (el.isConnected && Math.abs(w - el.clientWidth) > 1) { w = el.clientWidth; draw() } }).observe(el);
  }
});
