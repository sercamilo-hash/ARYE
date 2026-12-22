// Unit mix: target percentages and the counts they mean. 3 bedrooms always takes what is left to reach 100%.
const T = ["studio", "br1", "br2", "br3"];
const PRESETS = [["More families", 10, 25, 40], ["Balanced", 20, 30, 35], ["More small units", 35, 35, 20]];
// Largest remainder: whole units that add up exactly.
function share(n, mix) {
  const raw = T.map(t => n * mix[t] / 100), c = raw.map(Math.floor);
  T.map((_, k) => k).sort((a, b) => (raw[b] - c[b]) - (raw[a] - c[a]) || a - b).slice(0, Math.max(0, n - c.reduce((a, b) => a + b, 0))).forEach(k => c[k]++);
  return Object.fromEntries(T.map((t, k) => [t, c[k]]));
}
// Net area comes out of the gross floor area, not out of the zoning floor area: part of the building does not count.
const grossOf = v => v.target_area / ((v.area_share.counted || 100) / 100);
function study(a, v, eff) {
  const sum = a[0] + a[1] + a[2], k = sum > 100 ? 100 / sum : 1, p = a.map(x => Math.round(x * k * 100) / 100);
  const mix = { studio: p[0], br1: p[1], br2: p[2] }; mix.br3 = Math.max(0, Math.round((100 - p[0] - p[1] - p[2]) * 100) / 100);
  if (sum > 100) { mix.br3 = 0; mix.br2 = Math.round((100 - p[0] - p[1]) * 100) / 100; if (a[2] === 0) { mix.br2 = 0; mix.br1 = Math.round((100 - p[0]) * 100) / 100; } }
  const mid = t => (v.unit_sizes[t].min + v.unit_sizes[t].max) / 2, avg = T.reduce((s, t) => s + mix[t] / 100 * mid(t), 0), n = Math.max(0, Math.floor(grossOf(v) * eff / 100 / avg)), counts = share(n, mix);
  return { mix, avg, n, counts, sum, net: T.reduce((s, t) => s + counts[t] * mid(t), 0), bedrooms: counts.br1 + 2 * counts.br2 + 3 * counts.br3, family: mix.br2 + mix.br3 };
}
ArYe.stage("mix", {
  intro: "Decide what share of the units is each size. Blocking then tries to reach it.",
  inputs: {
    studio: { label: "Studio", unit: "%", type: "number", min: 0, max: 100, step: 1, value: 20 },
    br1: { label: "1 bedroom", unit: "%", type: "number", min: 0, max: 100, step: 1, value: 30 },
    br2: { label: "2 bedrooms", unit: "%", type: "number", min: 0, max: 100, step: 1, value: 35 }
  },
  compute(v, i) {
    const eff = Math.round(v.area_share.net * 10) / 10, s = study([i.studio, i.br1, i.br2], v, eff), N = x => Math.round(x).toLocaleString("en-US"), gap = v.unit_estimate ? (s.n - v.unit_estimate) / v.unit_estimate * 100 : 0;
    return {
      unit_mix: { ...s.mix, estimate: { mix: s.n, feasibility: Math.round(v.unit_estimate), net: eff } }, study: s, presets: PRESETS.map(([name, ...a]) => ({ name, set: a, ...study(a, v, eff) })),
      checks: [
        { rule: "Studio, 1 and 2 bedrooms together", measured: s.sum + "%", limit: "Up to 100%", ok: s.sum <= 100, source: s.sum > 100 ? "The three were scaled down to 100% and 3 bedrooms is 0%. Lower one of them." : "3 bedrooms takes the rest, " + s.mix.br3 + "%" },
        { rule: "Net area these units need", measured: N(s.net) + " sf", limit: "Up to " + N(grossOf(v) * eff / 100) + " sf (" + eff + "% of " + N(grossOf(v)) + " sf gross)", ok: null, source: "The percentage comes from the core in Feasibility. Blocking measures the real one. Middle of each unit size range, to verify" },
        { rule: "Units compared with the feasibility estimate", measured: s.n + " (" + (gap >= 0 ? "+" : "") + Math.round(gap) + "%)", limit: "Estimate " + Math.round(v.unit_estimate) + ", no limit set", ok: null, source: "Feasibility study" },
        { rule: "Mix required by the program (" + v.program + ")", measured: "2 and 3 bedrooms: " + Math.round(s.family) + "%", limit: "Requirement not loaded", ok: null, source: "HPD term sheet, team to add" }
      ]
    };
  },
  revit(v, i, out) {
    return T.map(t => ({ op: "param", id: "mix." + t, target: "project", name: "Target share, " + U.types[t] + " (%)", value: out.unit_mix[t] }));
  },
  render(el, ctx) {
    const { v, i, out, U } = ctx, real = ctx.all?.blocking?.units?.totals, s = out.study, P = out.presets, isNow = p => p.set[0] === i.studio && p.set[1] === i.br1 && p.set[2] === i.br2;
    const bar = (m, h) => `<div style="display:flex;height:${h}px;border:1px solid var(--unit);overflow:hidden;color-scheme:light;color:#161616" role="img" aria-label="${T.map(t => U.types[t] + " " + U.n(m[t]) + "%").join(", ")}">` + T.filter(t => m[t] > 0).map((t, k) => `<div style="width:${m[t]}%;background:var(--${t});${k ? "border-left:1px solid var(--unit);" : ""}display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;overflow:hidden">${h > 30 && m[t] >= 9 ? U.n(m[t]) + "%" : ""}</div>`).join("") + "</div>";
    el.innerHTML = `${real?.all ? `<div class="facts"><span><b>${real.all}</b>units drawn in Blocking</span><span class="soft"><b>${s.n}</b>estimate from area alone</span></div>` : ""}${bar(s.mix, 56)}
      <div class="scroll"><table style="margin-top:14px;min-width:480px"><thead><tr><th>Unit</th><th>Target</th><th>Estimate</th>${real?.all ? "<th>Drawn</th>" : ""}<th>Net size</th><th>Net area</th></tr></thead><tbody>${T.map(t => `<tr><td><span class="sw" style="background:var(--${t})"></span>${U.types[t]}${t === "br3" ? " (takes the rest)" : ""}</td><td>${U.n(s.mix[t], 1)}%</td><td>${s.counts[t]}</td>${real?.all ? `<td><b>${real[t]}</b></td>` : ""}<td>${v.unit_sizes[t].min}-${v.unit_sizes[t].max} sf</td><td>${U.n(s.counts[t] * (v.unit_sizes[t].min + v.unit_sizes[t].max) / 2)} sf</td></tr>`).join("")}<tr><th style="border-top:2px solid var(--ink)">Total</th><th style="border-top:2px solid var(--ink)">100%</th><th style="border-top:2px solid var(--ink)">${s.n}</th>${real?.all ? `<th style="border-top:2px solid var(--ink)">${real.all}</th>` : ""}<th style="border-top:2px solid var(--ink)">${U.n(s.avg)} sf average</th><th style="border-top:2px solid var(--ink)">${U.n(s.net)} sf</th></tr></tbody></table></div>
      <p class="note">You set studio, 1 and 2 bedrooms. 3 bedrooms takes whatever is left to reach 100%. Unit sizes are to verify. The count here comes from area alone; blocking gives the real one.</p>
      <h3 class="sub">What each mix gains and loses</h3>
      <div class="cards">${P.map((p, k) => `<div class="card${isNow(p) ? " on" : ""}"><h3>${p.name}</h3>${bar(p.mix, 24)}<p class="grow">${T.map(t => U.types[t] + " " + U.n(p.mix[t]) + "%").join(", ")}</p><p>About <b>${p.n}</b> units, <b>${p.bedrooms}</b> bedrooms, <b>${U.n(p.family)}%</b> with 2 or more</p><button class="btn${isNow(p) ? " main" : ""}" data-p="${k}" aria-pressed="${isNow(p)}">${isNow(p) ? "Selected" : "Choose"}</button></div>`).join("")}</div>`;
    el.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const a = P[b.dataset.p].set; ctx.set({ studio: a[0], br1: a[1], br2: a[2] }, `Mix: ${P[b.dataset.p].name}`); });
  }
});
