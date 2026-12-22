// Last stage: the order in which the files go to Revit, what waits, and a check that the pieces fit together.
const near = (a, b) => Math.abs(a - b) < 0.01;
const segment = (p, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L < 0.01 && p[0] > Math.min(a[0], b[0]) - 0.01 && p[0] < Math.max(a[0], b[0]) + 0.01 && p[1] > Math.min(a[1], b[1]) - 0.01 && p[1] < Math.max(a[1], b[1]) + 0.01 };
const holds = (r, p) => { let c = false; for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; if (segment(p, a, b)) return true; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c };
// Rectangle inside ring: a 5 x 5 grid of its points is inside, and no corner of the ring lies within it.
const rectIn = (f, r) => {
  const pts = []; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) pts.push([f.x + f.w * a / 4, f.y + f.d * b / 4]);
  return pts.every(p => holds(r, p)) && !r.some(p => p[0] > f.x + 0.01 && p[0] < f.x + f.w - 0.01 && p[1] > f.y + 0.01 && p[1] < f.y + f.d - 0.01);
};
// Fixed order. "after" is what must already be in Revit.
const ORDER = [
  { stage: 'lot', after: [], puts: 'Property lines' },
  { stage: 'zoning', after: ['lot'], puts: 'Setback lines and zoning values' },
  { stage: 'rules', after: [], puts: 'Rule values, if any' },
  { stage: 'feasibility', after: [], puts: 'Target values, if any' },
  { stage: 'concept', after: ['lot'], puts: 'Cores, corridor and first volume' },
  { stage: 'mix', after: [], puts: 'Unit mix values, if any' },
  { stage: 'massing', after: ['concept'], puts: 'Levels and final volume; hides the first volume' },
  { stage: 'blocking', after: ['massing'], puts: 'One area per unit on each floor' },
  { stage: 'pyrevit', after: ['massing', 'blocking'], puts: 'Totals for the title sheet' }
];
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
        const n = all.reduce((a, { f }) => a + f.to - f.from + 1, 0); add('Unit total matches the units to draw', `${n} drawn, ${v.units.totals.all} in the total`, 'Equal', n === v.units.totals.all);
      }
    }
    add('Applied inside Revit', 'The reader has not been run in Revit yet', 'Test on a copy of a model', null, 'apply_stage.py');
    const model = { schema: 'arye-revit/1', order: ORDER.map(({ stage, after }) => ({ stage, after })), counts: { levels: v.levels.length, volumes: v.volume.length, cores: v.cores.length, floors, units: v.units.totals.all, unit_types: v.units.floors.length } };
    return { model, checks };
  },
  revit(v, i, out) {
    const c = out.model.counts, p = (id, name, value) => ({ op: 'param', id: 'pyrevit.' + id, target: 'project', name, value, needs: ['massing', 'blocking'] });
    return [p('schema', 'Instruction format', out.model.schema), p('floors', 'Floors', c.floors), p('units', 'Dwelling units', c.units)];
  },
  render(el, ctx) {
    const { v, out } = ctx, c = out.model.counts, name = id => (typeof PROCESS !== 'undefined' && PROCESS.stages.find(t => t.id === id)?.name) || id, waiting = new Set(ctx.pending), open = ORDER.filter(o => waiting.has(name(o.stage))).length;
    const holdsIt = { lot: quantity(v.boundary.ring.length, 'property line'), concept: quantity(c.cores, 'core'), massing: `${quantity(c.levels, 'level')}, ${quantity(c.volumes, 'volume')}`, blocking: quantity(c.units, 'unit area') };
    el.innerHTML = `<style>.pr-top{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:28px;align-items:center}.pr-top figure{margin:0}.pr-top figcaption{font-size:14px;color:var(--soft);margin-top:8px}.pr-key{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:14px}.pr-key i{display:inline-block;width:14px;height:14px;border:1px solid var(--ink);vertical-align:-2px;margin-right:6px}.pr-n{font-variant-numeric:tabular-nums}.pr-top dl{display:grid;grid-template-columns:auto 1fr;margin:0}.pr-top dt,.pr-top dd{margin:0;padding:7px 0;border-top:1px solid var(--line)}.pr-top dt{font-weight:600;text-align:right;padding-right:16px}
      .pr-steps{list-style:none;margin:0;padding:0}.pr-steps li{display:grid;grid-template-columns:28px minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) 130px;gap:4px 14px;padding:11px 0;border-top:1px solid var(--line);font-size:15px}.pr-steps b{font-weight:600}.pr-steps small{display:block;font-size:14px;color:var(--soft)}
      @media(max-width:820px){.pr-top{grid-template-columns:minmax(0,1fr)}.pr-steps li{grid-template-columns:24px minmax(0,1fr)}.pr-steps li>*{grid-column:2}.pr-steps li>:first-child{grid-column:1;grid-row:1}}</style>
      <div class="pr-top"><figure><div class="ax"></div><div class="pr-key">${Object.keys(U.types).filter(k => v.units.totals[k]).map(k => `<span><i style="background:var(--${k})"></i>${U.types[k]}</span>`).join('')}<span><i style="background:var(--core)"></i>Core</span></div><figcaption>What Revit will hold, seen from the south west. Unit fronts are drawn on the facades; Revit receives them as areas.</figcaption></figure>
      <dl>${[[c.levels, 'levels, roof included'], [c.volumes, c.volumes === 1 ? 'volume' : 'volumes'], [c.cores, c.cores === 1 ? 'core' : 'cores'], [c.units, 'unit areas'], [c.unit_types, c.unit_types === 1 ? 'typical floor plan' : 'typical floor plans']].map(([n, t]) => `<dt class="pr-n">${U.n(n)}</dt><dd>${t}</dd>`).join('')}</dl></div>
      <h3 style="margin-top:32px">Order of application</h3><p class="note" style="margin:4px 0 12px">${open ? `${quantity(open, 'earlier stage')} not approved. A stage goes to Revit only after a person approves it.` : 'Every earlier stage is approved.'}</p>
      <ol class="pr-steps">${ORDER.map((o, k) => { const own = o.stage === 'pyrevit', ok = !waiting.has(name(o.stage)), left = o.after.filter(a => waiting.has(name(a))); return `<li><span class="pr-n">${k + 1}</span><span>${own ? `<b>${name(o.stage)}</b>` : `<button class="link" style="font-size:15px" data-v="${o.stage}">${U.esc(name(o.stage))}</button>`}<small>${o.puts}</small></span><span>${holdsIt[o.stage] || ''}</span><span>${o.after.length ? 'After ' + o.after.map(name).join(' and ') : 'Any time'}</span><span>${own ? 'This stage' : ok ? (left.length ? 'Approved, waits' : 'Approved') : 'Not approved'}</span></li>` }).join('')}</ol>
      <h3 style="margin-top:28px">Where it lands in Revit</h3><p style="margin-top:4px">The lot's own zero point goes on the model's internal origin: x runs along the street, y towards the rear, and elevation 0 is Floor 01. A person sets the survey point, true north and the real ground elevation once, before the first stage is applied.</p>`;
    const draw = () => { const a = el.querySelector('.ax'); if (a?.clientWidth && ArYe.axon) a.innerHTML = ArYe.axon(v.volume, { width: a.clientWidth, label: 'The assembled model with unit fronts and cores', levels: v.levels, lot: v.boundary.ring, units: v.units, cores: v.cores }) };
    draw(); let w = el.clientWidth; new ResizeObserver(() => { if (el.isConnected && Math.abs(w - el.clientWidth) > 1) { w = el.clientWidth; draw() } }).observe(el);
  }
});
