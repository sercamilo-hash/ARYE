// Blocking and Massing are one building seen twice. This panel sits on both: the area used against the most the
// zoning allows, the two measures that move both stages at once, and the search for the maximum floor area (ZFA).
const Linked = (() => {
  const N = x => Math.round(x).toLocaleString("en-US"), r = x => Math.round(x * 100) / 100;
  // The most floor area: tries plan shapes, dormers, depth and side opening, and keeps the most ZFA that adds no failing check.
  function best(values, inputs) {
    const c = inputs.concept, limit = values.setbacks.zfa, plate = inputs.feasibility.plate, target = Math.floor(inputs.feasibility.goal === "max" ? values.target_area : Math.max(values.target_area, Math.min(limit, values.target_area * 100 / plate))), v = { ...values, target_area: target };
    const failing = o => o.checks.filter(q => q.ok === false).map(q => q.rule), now = Editor.run(v, c), was = new Set(failing(now)), need = values.setbacks.side || 0, sides = [...new Set([c.side, need, 12, 20, 30])].filter(s => s === c.side || s >= need), mine = Editor.shapeOf(now);
    let top = { zfa: now.f.zfa, depth: c.depth, side: c.side, shape: c.shape, far: 0 };
    const test = (shape, depth, side, extra) => { const o = Editor.run(v, { ...c, shape, depth, side }), z = o.f.zfa; if (z > limit + 1 || failing(o).some(q => !was.has(q))) return; const far = extra + Math.abs(depth - c.depth) / 50 + Math.abs(side - c.side) / 60; if (z > top.zfa + limit * 0.004 || (z > top.zfa - limit * 0.002 && far < top.far)) top = { zfa: z, depth, side, shape, far }; };
    // Units of every size in the mix still have to fit in the depth.
    const fits = Editor.deepest(values, c.corridor), deep = Math.max(c.depth, Math.min(72, fits));
    const full = () => top.zfa > limit * 0.995, sweep = (f, step) => { for (const side of sides) for (let depth = 45; depth <= deep; depth += step) f(depth, side); };
    // The simplest building first: only when it falls short, dormers; then wings.
    sweep((d, s) => test(c.shape, d, s, 0), 0.5);
    const dorm = o => o.f.up > 0 && o.f.floors > o.f.split && o.f.split ? [Shape.start(o.f)] : [];
    if (!full() && !mine.dormers.length) sweep((d, s) => { const o = Editor.run(v, { ...c, depth: d, side: s }), q = dorm(o); if (q.length) test(Shape.write({ ...mine, dormers: q }), d, s, 1); }, 3);
    if (!full()) for (const [n, k] of ["L", "T", "U", "E"].entries()) { sweep((d, s) => { const o = Editor.run(v, { ...c, shape: "", depth: d, side: s }), w = Editor.plan(k, o.f, c.corridor, fits); if (w) for (const q of [[], dorm(o)]) test(Shape.write({ dormers: q, wings: w, cores: {} }), d, s, 2 + n + q.length / 2); }, 3); if (full()) break; }
    // An irregular lot: the walls follow it when that gives more.
    if (!full() && Object.values(now.f.can || {}).some(x => x > 1) && v.unit_mix && v.unit_sizes && v.min_frontage) { const it = Flow.follow(v, inputs, { ...c, shape: top.shape, depth: top.depth, side: top.side }); let q; do q = it.next(); while (!q.done); test(q.value.c.shape, top.depth, top.side, 8); }
    return { ...top, limit, target, plate: target > values.target_area + 1 ? 100 : plate, goal: target > values.target_area + 1 ? "max" : inputs.feasibility.goal };
  }
  // Beside the viewer: the area used, the way to the maximum, the two measures both stages share, and in Blocking the units
  // by type. preview draws a trial in the viewer; live is called for every trial, also the ones made by hand.
  function side(el, ctx) {
    const { values: v, inputs, setIn, preview, stage } = ctx, limit = v.setbacks.zfa, c = inputs.concept, D = ArYe.mods.concept.inputs; let raf = 0; const used = ctx.all.massing?.sum?.zfa || 0;
    const slide = (k, name) => `<label><span>${name}</span><input type="number" data-both="${k}" min="${D[k].min}" max="${D[k].max}" step="${D[k].step}" value="${c[k]}"><em>ft</em><input type="range" data-both="${k}" aria-label="${name}" min="${D[k].min}" max="${D[k].max}" step="${D[k].step}" value="${c[k]}"></label>`;
    el.innerHTML = `<div class="meter"><p><b data-now></b> <span data-diff></span><br><span>of ${N(limit)} sf ZFA, <span data-pc></span></span></p><div class="track" role="img"><i></i></div><p class="edread" aria-live="polite"></p>${stage === "massing" && ctx.all.massing?.deduct ? (D => `<p class="soft" data-measured>Measured on the plans: <b>${N(D.zfa)} sf</b> after ${N(D.gross - D.zfa)} sf of deductions</p>`)(ctx.all.massing.deduct.total) : ""}</div><button class="btn main" data-max>Reach max ZFA</button><div class="offer" role="status"></div>${stage === "concept" ? "" : `<div class="fields">${slide("depth", "Building depth")}${slide("side", "Open space at the side")}</div>`}${stage === "blocking" ? '<div class="edlive"></div>' : ""}`;
    // Plans taken from a drawing do not move, so there is nothing to slide or to search.
    const own = Drawn.read(c.drawn); if (own) el.querySelectorAll("[data-max], .fields, .offer").forEach(q => q.remove());
    const $ = q => el.querySelector(q), offer = $(".offer");
    function live(t, zfa) {
      const o = Drawn.wait(v, Editor.run(v, t || c)), f = o.f, z = zfa ?? used, pc = limit ? z / limit * 100 : 0, diff = Math.round(z - used), d = own && !(f.dormers || []).length ? null : f.dormerRule, bad = o.checks.filter(q => q.ok === false);
      $("[data-now]").textContent = N(z) + " sf"; $("[data-now]").className = z > limit + 1 ? "bad" : ""; $("[data-diff]").textContent = t && diff ? `(${diff > 0 ? "+" : ""}${N(diff)})` : ""; $("[data-pc]").textContent = U.n(pc, 1) + "%"; $(".track").setAttribute("aria-label", `${U.n(pc, 1)} percent of the permitted floor area`); $(".track i").style.width = Math.min(100, pc) + "%";
      $(".edread").innerHTML = bad.length ? `<span class="bad">${U.esc(`${bad[0].rule}: ${bad[0].measured}, ${String(bad[0].limit).toLowerCase()}`)}${bad.length > 1 ? `, and ${bad.length - 1} more` : ""}</span>` : `${f.floors} floors, ${r(f.depth)} ft deep${d ? `, dormers <span class="${d.ok ? "" : "bad"}">${Math.round(d.share * 10) / 10}% of the street wall</span>` : ""}`;
      if ($(".edlive") && !own && v.unit_mix && v.unit_sizes && v.min_frontage) { const u = Flow.units(v, o, inputs.blocking); if (u) $(".edlive").innerHTML = Flow.reading(u, v, U); }
      if (t) el.querySelectorAll("[data-both]").forEach(q => { if (q !== document.activeElement) { q.value = t[q.dataset.both]; if (q.type === "range") fillRange(q); } });
    }
    live(); if (own) return live;
    el.addEventListener("input", e => { const k = e.target.dataset.both; if (!k) return; e.stopPropagation(); el.querySelectorAll(`[data-both="${k}"]`).forEach(q => { if (q !== e.target) { q.value = e.target.value; if (q.type === "range") fillRange(q); } }); if (!e.target.checkValidity() || raf) return; raf = requestAnimationFrame(() => { raf = 0; if (el.isConnected) preview({ ...c, [k]: +$(`[data-both="${k}"]`).value }); }); });
    el.addEventListener("change", e => { const k = e.target.dataset.both; if (!k) return; e.stopPropagation(); cancelAnimationFrame(raf); raf = 0; if (!e.target.checkValidity()) return e.target.reportValidity(); setIn({ concept: { [k]: +e.target.value } }, `${D[k].label}: ${e.target.value} ft`); });
    // The maximum is shown first, with what it changes; the person decides.
    $("[data-max]").onclick = () => {
      const b = best(v, inputs), end = b.zfa / limit * 100, why = end > 99 ? "" : `The shapes this page knows reach ${U.n(end, 1)}% here. The rest needs a second building or a design by hand.`, plate = inputs.feasibility.plate;
      if (Math.abs(b.depth - c.depth) < .01 && Math.abs(b.side - c.side) < .01 && b.shape === c.shape && b.plate === plate) return offer.innerHTML = `<p>This is already the most: ${N(b.zfa)} sf. ${why}</p>`;
      const t = { ...c, depth: b.depth, side: b.side, shape: b.shape }, S = Shape.read(b.shape), say = [], goal = b.plate !== plate ? { goal: "max" } : null;
      if (b.depth !== c.depth) say.push(`Building depth ${r(c.depth)} to ${r(b.depth)} ft`); if (b.side !== c.side) say.push(`Open side ${r(c.side)} to ${r(b.side)} ft`); if (b.shape !== c.shape) say.push(`Shape: ${S.wings.length ? U.n(S.wings.length) + (S.wings.length > 1 ? " wings" : " wing") : "no wings"}, ${Object.values(S.past).some(x => x > 0) ? "walls that follow the lot, " : ""}${S.dormers.length ? S.dormers.length + (S.dormers.length > 1 ? " dormers" : " dormer") : "no dormers"}`); if (goal) say.push("In Feasibility, floor area to study: Max FAR");
      preview(t, goal); offer.innerHTML = `<ul>${say.map(x => `<li>${U.esc(x)}</li>`).join("")}</ul>${why ? `<p>${why}</p>` : ""}<div class="edbtn"><button class="btn main" data-use>Use it</button><button class="btn" data-keep>Keep mine</button></div>`; $("[data-use]").focus({ preventScroll: true });
      $("[data-keep]").onclick = () => { offer.innerHTML = ""; preview(null); $("[data-max]").focus({ preventScroll: true }); };
      $("[data-use]").onclick = () => { Editor.past.push({ ...Object.fromEntries(["shape", "depth", "side", "street", "side_at"].map(k => [k, c[k]])), goal: inputs.feasibility.goal }); setIn({ concept: { depth: b.depth, side: b.side, shape: b.shape }, ...(goal ? { feasibility: goal } : {}) }, `Max ZFA: ${N(b.zfa)} sf`); };
    };
    return live;
  }
  return { best, side };
})();
globalThis.Linked = Linked;
