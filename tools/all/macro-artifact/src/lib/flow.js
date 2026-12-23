// The plan as something that flows: move a core and the units rearrange around it at once, inside the same rules.
// Also the live reading of units (how many, which type, what range of area) and of the rules, and the search for good core places.
const Flow = (() => {
  const T = ["studio", "br1", "br2", "br3"], N = x => Math.round(x).toLocaleString("en-US"), r1 = x => Math.round(x * 10) / 10;
  // Units for a concept that is not saved yet. One option only, so it keeps up with the finger.
  const units = (v, o, i) => ArYe.quick({ ...v, footprint: o.footprint, cores: o.cores }, i);
  const bad = o => o.checks.filter(q => q.ok === false);
  // Lower is better: broken rules first, then front left over, distance to the mix and area lost.
  const cost = (o, b) => bad(o).length * 100 + (b.units.totals.all ? 0 : 500) + b.left / Math.max(1, o.f.floors) * 2 + b.facts.off * 1.5 - b.facts.eff * 3;
  const at = (v, c, k, x) => { const S = Shape.read(c.shape); S.cores[k] = x; return { ...c, shape: Shape.write(S) }; };
  // Every place along the corridor for one core piece, measured with its units. A generator, so the page stays quick.
  function* rail(v, inputs, c, k) {
    const o0 = Editor.run(v, c), q = o0.cores.find(z => z.id === "core-" + k); if (!q) return;
    const W = o0.f.W, end = Math.max(0, W - q.w), step = Math.max(2, Math.ceil(end / 36)), seen = new Set(), list = [];
    for (let x = 0; ; x += step) { const c2 = at(v, c, k, Math.min(end, x)), o = Editor.run(v, c2), z = o.cores.find(p => p.id === "core-" + k), real = Math.round((z.x - o.f.x0) * 10) / 10; if (!seen.has(real)) { seen.add(real); const b = units(v, o, inputs.blocking); list.push({ x: real, w: z.w, cost: cost(o, b), units: b.units.totals.all, eff: b.facts.eff, bad: bad(o).length, shape: c2.shape }); yield list; } if (x >= end) break; }
  }
  // 1 = the best place measured, 0 = the worst. The three best places, at least a core apart.
  function rank(list) {
    const lo = Math.min(...list.map(q => q.cost)), hi = Math.min(Math.max(...list.map(q => q.cost)), lo + 60), best = [];
    list.forEach(q => { q.good = hi - lo < 0.5 ? 1 : Math.max(0, 1 - (q.cost - lo) / (hi - lo)); });
    for (const q of [...list].sort((a, b) => a.cost - b.cost || a.x - b.x)) if (best.length < 3 && best.every(p => Math.abs(p.x - q.x) >= q.w)) best.push(q);
    return best;
  }
  // Moves every core piece in turn to its best place until nothing improves, like a piece settling in water.
  function* settle(v, inputs, c0) {
    let c = c0, o = Editor.run(v, c), now = cost(o, units(v, o, inputs.blocking));
    for (let turn = 0; turn < 3; turn++) { let moved = false;
      for (const k of o.cores.filter(q => !q.wing && !q.corner).map(q => q.id.slice(5))) { let last = []; for (const l of rail(v, inputs, c, k)) { last = l; yield { c, o }; } const b = last.reduce((a, q) => !a || q.cost < a.cost ? q : a, null); if (b && b.cost < now - 0.5) { c = { ...c, shape: b.shape }; o = Editor.run(v, c); now = b.cost; moved = true; yield { c, o, moved: k }; } }
      if (!moved) break; }
    return { c, o };
  }
  // How far each wall should follow an irregular lot: tries every side on its own, twice, and keeps what gives more floor area
  // and better units without breaking more rules.
  function* follow(v, inputs, c0) {
    const worth = c => { const o = Editor.run(v, c), b = units(v, o, inputs.blocking); return { c, o, cost: cost(o, b) - o.f.zfa / (v.setbacks.zfa || 1) * 400 }; }, put = (c, k, x) => { const S = Shape.read(c.shape); S.past[k] = x; return { ...c, shape: Shape.write(S) }; };
    let best = worth(c0); const can = best.o.f.can;
    for (let turn = 0; turn < 2; turn++) { const was = best;
      for (const k of ["E", "W", "S", "N"]) { if (!can[k]) continue; const n = Math.min(12, Math.max(4, Math.round(can[k] / 5))); for (let j = 0; j <= n; j++) { const q = worth(put(best.c, k, Math.round(can[k] * j / n * 2) / 2)); yield best; if (q.cost < best.cost - 0.5) best = q; } }
      if (best === was) break; }
    return best;
  }
  // Counts, shares against the mix, and the range of area of each type against the range allowed.
  function reading(b, v, U) {
    const all = b.units.floors.flatMap(f => f.units.map(u => ({ t: u.type, a: u.net, n: f.to - f.from + 1 }))), sum = b.units.totals.all, top = Math.max(...T.map(t => v.unit_sizes[t].max)) * 1.05, low = Math.min(...T.map(t => v.unit_sizes[t].min)) * 0.85, X = a => Math.max(0, Math.min(100, (a - low) / (top - low) * 100)).toFixed(1);
    const row = t => { const A = all.filter(q => q.t === t).map(q => q.a), n = b.units.totals[t], s = v.unit_sizes[t], lo = Math.min(...A), hi = Math.max(...A), pc = sum ? n / sum * 100 : 0, out = A.length && (lo < s.min - 0.6 || hi > s.max + 0.6);
      return `<tr><th scope="row"><span class="sw" style="background:var(--${t})"></span>${U.types[t]}</th><td><b>${n}</b></td><td class="lshare"><span class="lbar"><i style="width:${Math.min(100, pc).toFixed(1)}%;background:var(--${t})"></i><u style="left:${Math.min(100, v.unit_mix[t])}%"></u></span>${U.n(pc)}%</td><td class="lrange"><span class="lbar"><s style="left:${X(s.min)}%;width:${(X(s.max) - X(s.min)).toFixed(1)}%"></s>${A.length ? `<i style="left:${X(lo)}%;width:${Math.max(1.5, X(hi) - X(lo)).toFixed(1)}%;background:var(--${t})"></i>` : ""}</span><span class="${out ? "bad" : ""}">${A.length ? (N(lo) === N(hi) ? N(lo) : `${N(lo)}-${N(hi)}`) + " sf" : `none, ${s.min}-${s.max} allowed`}</span></td></tr>`; };
    return `<div class="lhead"><span><b>${sum}</b> units</span><span><b>${U.n(b.facts.eff)}%</b> of gross is units</span><span><b>${U.n(b.facts.off, 1)}</b> points from the mix</span>${b.left > 0.5 ? `<span class="bad"><b>${U.n(b.left)}</b> ft of front unused</span>` : ""}</div>
      <table class="live"><thead><tr><th>Type</th><th>Units</th><th>Share, line is the target</th><th>Net area, box is the range allowed</th></tr></thead><tbody>${T.map(row).join("")}</tbody></table>`;
  }
  // The rules this plan touches, failing ones first, each with its section.
  function rules(checks, U, open) {
    const L = checks.filter(q => /ZR|Zoning|Code|code|core study/.test(q.source) && q.measured && q.limit), rank = q => q.ok === false ? 0 : q.ok === null ? 2 : 1, S = [...L].sort((a, b) => rank(a) - rank(b)), key = S.filter(q => q.ok !== true), rest = S.filter(q => q.ok === true), sec = q => { const m = /\b(\d\d-\d+)/.exec(q.source); return m ? `<a href="${ZR.link(m[1])}" target="_blank" rel="noopener">ZR ${m[1]}</a>` : /Building Code/.test(q.source) ? "Building Code" : "Zoning sheet"; };
    const line = q => `<li class="${q.ok === false ? "bad" : ""}"><span class="mark" aria-label="${q.ok === false ? "Fails" : q.ok ? "Complies" : "To confirm"}">${q.ok === false ? "✕" : q.ok ? "✓" : "?"}</span><span>${U.esc(q.rule)}</span><span>${U.esc(q.measured)}<small>${U.esc(q.limit)}</small></span><span>${sec(q)}</span></li>`;
    return `<ul class="lrules">${key.map(line).join("")}</ul>${rest.length ? `<details${open ? " open" : ""}><summary>${rest.length} ${key.length ? "more " : ""}rules pass</summary><ul class="lrules">${rest.map(line).join("")}</ul></details>` : ""}`;
  }
  return { units, cost, rail, rank, settle, follow, reading, rules, bad };
})();
globalThis.Flow = Flow;
