const num = (label, unit, min, max, step, value) => ({ label, unit, type: "number", min, max, step, value });
const T = ["studio", "br1", "br2", "br3"], OFFICE = "Office assumption, to verify", TEAM = "Team analysis, to verify";

ArYe.stage("feasibility", {
  intro: "How much can be built, and what stops it from being more. The floor heights set here are used by every later stage.",
  inputs: {
    ground: num("Ground floor height", "ft", 9, 20, 0.25, 15),
    typical: num("Typical floor height", "ft", 8.5, 14, 0.25, 10),
    plate: num("Share of the permitted floor that is built", "%", 40, 100, 1, 85),
    counted: num("Gross area that counts as ZFA", "%", 80, 100, 1, 95),
    net: num("Gross area inside units", "%", 50, 90, 1, 64)
  },
  compute(v, i) {
    const s = v.setbacks, eps = 1e-6, k = i.plate / 100 * i.counted / 100, top = n => i.ground + (n - 1) * i.typical;
    const p = s.floor_plate, allowed = Math.max(0, 1 + Math.floor((v.max_height - i.ground) / i.typical + eps)), limit = v.far * v.lot_area;
    const at = n => (top(n) <= s.base_height + eps ? p.base : p.upper) * k, all = Array.from({ length: allowed }, (_, n) => at(n + 1)), hold = all.reduce((a, b) => a + b, 0), open = v.lot_area * k * allowed;
    const target = Math.floor(Math.min(limit, hold) + eps);
    const floors = []; let sum = 0;
    all.forEach((zfa, n) => { const used = Math.max(0, Math.min(zfa, target - sum)); sum += used; floors.push({ n: n + 1, z0: n ? top(n) : 0, z1: top(n + 1), zfa, used: used < 1 ? 0 : used }); });
    // A last floor that is almost empty is not a real floor: spread its area below when the permitted floor has room.
    const last = floors.filter(f => f.used).pop(); let spread = 0;
    if (last && last.n > 1 && last.used < last.zfa / 4 && target / (target - last.used) <= 100 / i.plate) {
      const grow = target / (target - last.used); spread = last.used; last.used = 0; floors.forEach(f => { f.used *= grow; });
    }
    const count = floors.filter(f => f.used).length;
    // FAR governs when the envelope holds it. If not: would the same floors hold it with no yards or setbacks?
    const governs = hold >= limit - 1 ? "far" : open >= limit - 1 ? "yards" : "height";
    const inside = target / (i.counted / 100) * i.net / 100, mean = q => T.reduce((a, t) => a + q(v.unit_sizes[t]), 0) / 4, units = q => Math.floor(inside / mean(q));
    return {
      target_area: target, floor_heights: { ground: i.ground, typical: i.typical }, floor_estimate: count, unit_estimate: units(x => (x.min + x.max) / 2),
      range: [units(x => x.max), units(x => x.min)], average: mean(x => (x.min + x.max) / 2), governs, spread, limit, hold, open, allowed, floors, inside,
      checks: [
        { rule: "Target ZFA is within the FAR", measured: U.n(target) + " sf", limit: U.n(limit) + " sf", ok: target <= limit + 1, source: TEAM },
        { rule: "Height and yards leave room for all the FAR", measured: U.n(hold) + " sf fits", limit: U.n(limit) + " sf", ok: hold >= limit - 1, source: `${TEAM}. ${OFFICE} for floor height and size` },
        { rule: "Top floor is under the maximum height", measured: count ? U.n(top(count), 2) + " ft" : "No floor fits", limit: v.max_height + " ft", ok: count > 0 && top(count) <= v.max_height + eps, source: TEAM },
        { rule: "Maximum number of units (density)", measured: `${units(x => (x.min + x.max) / 2)} estimated`, limit: v.max_units ? v.max_units + " units" : "Missing from the zoning sheet", ok: v.max_units ? units(x => (x.min + x.max) / 2) <= v.max_units : null, source: "ZR 23-52, zoning sheet" },
        { rule: "Floor heights and percentages used here", measured: `${i.plate}% built, ${i.counted}% counted, ${i.net}% inside units`, limit: "", ok: null, source: OFFICE }
      ]
    };
  },
  revit(v, i, out) {
    const p = (id, name, value) => ({ op: "param", id: "feasibility." + id, target: "project", name, value });
    return [p("target_area", "Target ZFA", out.target_area), p("floors", "Estimated floors", out.floor_estimate), p("units", "Estimated units", out.unit_estimate)];
  },
  render(el, { v, i, out }) {
    const g = out.governs, pct = x => out.limit ? Math.round(x / out.limit * 100) : 0, spare = out.allowed - out.floor_estimate;
    const head = { far: "FAR is the limit", height: "Height is the limit", yards: "Yards and setbacks are the limit" }[g];
    const why = { far: `The FAR is used up on floor ${out.floor_estimate}. ${spare > 0 ? `Height allows ${spare} more floor${spare === 1 ? "" : "s"}, but no area is left.` : "It also reaches the last floor the height allows."}${out.spread ? ` The last ${U.n(out.spread)} sf would not fill another floor, so they are shared among the floors below.` : ""}`,
      height: `The ${out.allowed} floor${out.allowed === 1 ? "" : "s"} under ${v.max_height} ft hold ${pct(out.hold)}% of the FAR. Even with no yards they would hold ${pct(out.open)}%.`,
      yards: `With no yards or setbacks, the same ${out.allowed} floors would hold all the FAR. With them, they hold ${pct(out.hold)}%.` }[g];
    const big = (a, b) => `<span><b>${a}</b>${b}</span>`;
    el.innerHTML = `<div class="facts">${big(U.n(out.target_area) + " sf", "target ZFA")}${big(out.floor_estimate, `floors, of ${out.allowed} the height allows`)}${big(out.unit_estimate, `units, likely ${out.range[0]} to ${out.range[1]}`)}</div>
      <div style="margin-top:26px;border-left:6px solid var(--ink);padding-left:14px"><h3>${head}</h3><p>${why}</p></div>
      <div style="${ArYe.site.grid};margin-top:26px"><div><h3>ZFA on each floor</h3><div style="margin-top:10px"></div><p class="note">Bar length is floor area, not building width. Solid: used. Dashed: height allows it, FAR does not reach it.</p></div><div><h3>How much each limit allows</h3><div style="margin-top:10px"></div><p class="note">The project takes the smaller of the first two. The third shows what the yards cost.</p></div></div>
      <p class="note">Units: ${U.n(out.inside)} sf inside units, divided by ${U.n(out.average)} sf. That is the average of the four unit types in equal numbers, only to get an estimate. The Unit mix stage decides the real mix.</p>`;
    const [stack, bars] = [...el.querySelectorAll(":scope > div")][2].children;
    ArYe.site.fit(stack.children[1], W => {
      const m = Math.max(1, ...out.floors.map(f => Math.max(f.zfa, f.used)));
      const L = 30, R = 104, H = Math.max(240, Math.min(560, out.allowed * 27)), t0 = 24, Y = z => t0 + H * (1 - z / v.max_height), X = a => L + a / m * (W - L - R), a = [], step = Math.ceil(17 / (H * i.typical / v.max_height));
      for (const f of out.floors) {
        const y = Y(f.z1), h = Y(f.z0) - y - 2, full = X(f.zfa), used = X(f.used), n = v => v.toFixed(1), show = f.n === 1 || f.n === out.allowed || (f.n % step === 0 && out.allowed - f.n >= step), mid = n(y + h / 2 + 4.5);
        if (f.zfa && f.used < f.zfa - 1) a.push(`<rect x="${L}" y="${n(y)}" width="${n(full - L)}" height="${n(h)}" fill="none" stroke="var(--soft)" stroke-dasharray="5 4"/>`);
        if (f.used) a.push(`<rect x="${L}" y="${n(y)}" width="${n(used - L)}" height="${n(h)}" fill="var(--mass1)" stroke="var(--ink)"/>`);
        if (show) a.push(`<text x="${L - 8}" y="${mid}" font-size="13" text-anchor="end">${f.n}</text>` + (f.used ? `<text x="${L + 10}" y="${mid}" font-size="13">${U.n(f.used)} sf</text>` : ""));
      }
      const line = (z, x, y) => a.push(`<line x1="${L}" x2="${W}" y1="${Y(z).toFixed(1)}" y2="${Y(z).toFixed(1)}" stroke="var(--ink)" stroke-width="2"/><text x="${W}" y="${(Y(z) + y).toFixed(1)}" font-size="13" text-anchor="end">${x}</text>`);
      line(v.max_height, `Maximum height ${v.max_height} ft`, -8);
      if (v.setbacks.base_height < v.max_height) line(v.setbacks.base_height, `Base ${v.setbacks.base_height} ft`, 17);
      a.push(`<line x1="${L}" x2="${W}" y1="${t0 + H}" y2="${t0 + H}" stroke="var(--ink)" stroke-width="3"/>`);
      return `<svg viewBox="0 0 ${W} ${t0 + H + 4}" width="${W}" height="${t0 + H + 4}" role="img" aria-label="Floors used and floors allowed. ${head}">${a.join("")}</svg>`;
    });
    ArYe.site.fit(bars.children[1], W => {
      const rows = [["FAR", out.limit, g === "far"], ["Height, with yards and setbacks", out.hold, g !== "far"], ["Height, with no yards or setbacks", out.open, false]], m = Math.max(1, ...rows.map(r => r[1])), x = (out.target_area / m * (W - 4)).toFixed(1);
      return `<svg viewBox="0 0 ${W} 222" width="${W}" height="222" role="img" aria-label="Area each limit allows">${rows.map(([n, a, on], k) => { const y = k * 62; return `<text x="0" y="${y + 16}" font-size="14" font-weight="${on ? 600 : 400}">${n}${on ? " (limit)" : ""}</text><text x="${W}" y="${y + 16}" font-size="14" text-anchor="end">${U.n(a)} sf</text><rect x="1" y="${y + 25}" width="${(a / m * (W - 4)).toFixed(1)}" height="20" fill="${on ? "var(--ink)" : "var(--mass1)"}" stroke="var(--ink)"/>`; }).join("")}<path d="M${x} 85v24M${x} 147v48" fill="none" stroke="var(--ink)" stroke-width="2.5"/><text x="${Math.min(+x, W)}" y="211" font-size="13" text-anchor="${+x > W / 2 ? "end" : "start"}">Target ${U.n(out.target_area)} sf</text></svg>`;
    });
  }
});
