const num = (label, unit, min, max, step, value) => ({ label, unit, type: "number", min, max, step, value });
const T = ["studio", "br1", "br2", "br3"], OFFICE = "Office assumption, to verify", TEAM = "Team analysis, to verify";

let show = "low"; // which of the two heights is drawn; not a decision
// The same floor area over every floor the height allows, none above what its yards permit.
const level = (floors, target) => { let lo = 0, hi = Math.max(1, ...floors.map(f => f.zfa)); for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (floors.reduce((t, f) => t + Math.min(f.zfa, m), 0) < target) lo = m; else hi = m; } return floors.map(f => ({ ...f, used: Math.min(f.zfa, hi) })); };
ArYe.stage("feasibility", {
  intro: "How much can be built, and what stops it from being more. The floor heights set here are used by every later stage.",
  inputs: {
    ground: num("Ground floor height", "ft", 9, 20, 0.25, 15),
    typical: num("Typical floor height", "ft", 8.5, 14, 0.25, 10),
    upper: { ...num("Upper floors, height. 0 = the same", "ft", 0, 14, 0.25, 0), fresh: true },
    upper_from: { ...num("Upper floors start at floor", "", 2, 60, 1, 8), fresh: true, show: i => i.upper > 0 },
    goal: { label: "Floor area to study", type: "select", options: [["max", "Max FAR: all the floor area allowed"], ["share", "A share of the floor that I type"], ["typed", "A floor area that I type"]], value: "max" },
    target: { ...num("Zoning floor area to study", "sf", 0, 2000000, 1, 0), show: i => i.goal === "typed" },
    plate: { ...num("Share of the permitted floor that is built", "%", 40, 100, 1, 85), show: i => i.goal === "share" },
    lifts: num("Elevators, to size the core", "", 1, 3, 1, 2),
    low: { label: "Ultra low energy building", type: "select", options: [["no", "No"], ["yes", "Yes, 5% does not count"]], value: "no" },
    areas: { label: "Core, corridor and walls", type: "select", options: [["core", "Sized with a real core"], ["typed", "Percentages that I type"]], value: "core" },
    counted: { ...num("Gross area that counts as ZFA", "%", 75, 100, 0.1, 95), show: i => i.areas === "typed" },
    net: { ...num("Gross area inside units", "%", 50, 90, 1, 64), show: i => i.areas === "typed" }
  },
  compute(v, i) {
    const s = v.setbacks, eps = 1e-6, said = i.goal === "typed" && i.target > 0 ? i.target : 0, max = i.goal !== "share", plate = max ? 100 : i.plate, H = { ground: i.ground, typical: i.typical, ...(i.upper > 0 && i.upper !== i.typical ? { upper: i.upper, from: i.upper_from } : {}) }, height0 = Math.max(1, Heights.fit(H, v.max_height)), core = Cores.floor(Math.max(1, Math.min(s.floor_plate.base * plate / 100, (s.own?.zfa ?? v.far * v.lot_area) / 0.9 / height0)), 58, { lifts: i.lifts, low: i.low === "yes", average: T.reduce((a, t) => a + (v.unit_sizes[t].min + v.unit_sizes[t].max) / 2, 0) / 4 });
    // The typical floor is the one a building of full height would have. The street side of the ground floor has no units.
    // Real core first; typed percentages only when a person asks for them.
    const r1 = x => Math.round(x * 10) / 10, area_share = { ...(i.areas === "typed" ? { counted: i.counted, net: i.net } : { counted: r1(core.counted), net: Math.max(1, r1(core.net * (1 - 0.55 / height0))) }), ...(i.low === "yes" ? { low: true } : {}) }, k0 = plate / 100 * area_share.counted / 100, top = n => Heights.top(H, n);
    const p = s.floor_plate, allowed = Heights.fit(H, v.max_height), ground = s.own?.area || v.lot_area, limit = s.own?.zfa ?? v.far * v.lot_area;
    // A typed area is for floors a person already drew: when they hold more than the straight floor used here, every floor grows alike.
    let k = k0; const at = n => (p.low && top(n) <= Math.min(s.rear_to, s.base_height) + eps ? p.low : top(n) <= s.base_height + eps ? p.base : p.upper + (p.dormer || 0)) * k, sum0 = L => L.reduce((a, b) => a + b, 0), fits = sum0(Array.from({ length: allowed }, (_, n) => at(n + 1))), open = ground * k0 * allowed; if (said && fits > 0) k *= Math.max(1, Math.min(limit, said) / fits);
    const all = Array.from({ length: allowed }, (_, n) => at(n + 1));
    const target = Math.floor(Math.min(limit, said || fits, said ? sum0(all) : fits) + eps);
    const floors = []; let sum = 0;
    all.forEach((zfa, n) => { const used = Math.max(0, Math.min(zfa, target - sum)); sum += used; floors.push({ n: n + 1, z0: n ? top(n) : 0, z1: top(n + 1), zfa, used: used < 1 ? 0 : used }); });
    // A last floor that is almost empty is not a real floor: spread its area below when the permitted floor has room.
    const last = floors.filter(f => f.used).pop(); let spread = 0;
    if (last && last.n > 1 && last.used < last.zfa / 4 && target / (target - last.used) <= 100 / plate) {
      const grow = target / (target - last.used); spread = last.used; last.used = 0; floors.forEach(f => { f.used *= grow; });
    }
    const count = floors.filter(f => f.used).length;
    // FAR governs when the envelope holds it. If not: would the same floors hold it with no yards or setbacks?
    const governs = fits >= limit - 1 ? "far" : open >= limit - 1 ? "yards" : "height";
    // Occupation: how much of the lot each floor covers to use the whole target. Lowest building = the permitted floor; tallest = every floor the height allows.
    const gross = target / (area_share.counted / 100), low = { floors: count, plate: count ? gross / count : 0 }, tall = { floors: allowed, plate: allowed ? gross / allowed : 0 };
    const inside = gross * area_share.net / 100, mean = q => T.reduce((a, t) => a + q(v.unit_sizes[t]), 0) / 4, units = q => Math.floor(inside / mean(q));
    return {
      target_area: target, floor_heights: H, floor_estimate: count, unit_estimate: units(x => (x.min + x.max) / 2),
      area_share, core, plate, gross, low, tall, range: [units(x => x.max), units(x => x.min)], average: mean(x => (x.min + x.max) / 2), governs, spread, limit, fits, open, allowed, floors, inside,
      checks: [
        { rule: s.own ? "Target ZFA is within the floor area of this building" : "Target ZFA is within the FAR", measured: U.n(target) + " sf", limit: U.n(limit) + " sf", ok: target <= limit + 1, source: TEAM },
        { rule: "Height and yards leave room for all the FAR", measured: U.n(fits) + " sf fits", limit: U.n(limit) + " sf", ok: fits >= limit - 1 ? true : said ? null : false, source: said ? "Estimate with one straight floor. The area to study is typed, and Massing measures the building" : `${TEAM}. ${OFFICE} for floor height and size` },
        { rule: "Top floor is under the maximum height", measured: count ? U.n(top(count), 2) + " ft" : "No floor fits", limit: v.max_height + " ft", ok: count > 0 && top(count) <= v.max_height + eps, source: TEAM },
        { rule: "Maximum number of units (density)", measured: `${units(x => (x.min + x.max) / 2)} estimated`, limit: v.max_units ? v.max_units + " units" : "Missing from the zoning sheet", ok: v.max_units ? units(x => (x.min + x.max) / 2) <= v.max_units : null, source: "ZR 23-52, zoning sheet" },
        { rule: "Floor heights and percentages used here", measured: `${plate}% built, ${area_share.counted}% counted, ${area_share.net}% inside units`, limit: "", ok: null, source: i.areas === "typed" ? OFFICE : `${Cores.SOURCE}. ZR 23-232, 23-233` }
      ]
    };
  },
  revit(v, i, out) {
    const p = (id, name, value) => ({ op: "param", id: "feasibility." + id, target: "project", name, value });
    return [p("target_area", "Target ZFA", out.target_area), p("floors", "Estimated floors", out.floor_estimate), p("units", "Estimated units", out.unit_estimate)];
  },
  render(el, ctx) {
    const { v, i } = ctx; let { out } = ctx;
    const real = ctx.all?.concept?.options?.find(q => q.key === ctx.inputs?.concept?.scheme)?.facts?.floors, tallOn = show === "tall" && out.low.floors < out.tall.floors; if (tallOn) out = { ...out, floors: level(out.floors, out.target_area) };
    const g = out.governs, pct = x => out.limit ? Math.round(x / out.limit * 100) : 0, spare = out.allowed - out.floor_estimate;
    const head = { far: "FAR is the limit", height: "Height is the limit", yards: "Yards and setbacks are the limit" }[g];
    const why = { far: `The FAR is used up on floor ${out.floor_estimate}. ${spare > 0 ? `Height allows ${spare} more floor${spare === 1 ? "" : "s"}, but no area is left.` : "It also reaches the last floor the height allows."}${out.spread ? ` The last ${U.n(out.spread)} sf would not fill another floor, so they are shared among the floors below.` : ""}`,
      height: `The ${out.allowed} floor${out.allowed === 1 ? "" : "s"} under ${v.max_height} ft hold ${pct(out.fits)}% of the FAR. Even with no yards they would hold ${pct(out.open)}%.`,
      yards: `With no yards or setbacks, the same ${out.allowed} floors would hold all the FAR. With them, they hold ${pct(out.fits)}%.` }[g];
    const pcLot = a => U.n(a / (v.setbacks.own?.area || v.lot_area) * 100) + (v.setbacks.own ? "% of its ground" : "% of the lot"), o = out, one = q => `<b>${q.floors} floors</b> of ${U.n(q.plate)} sf, ${pcLot(q.plate)}`;
    const occ = !o.floor_estimate ? "No floor fits." : o.low.floors >= o.tall.floors ? `${one(o.tall)}. The height allows no more floors.` : `Lowest: ${one(o.low)}. Tallest: ${one(o.tall)}. Everything between uses the same floor area.`;
    const typed = i.areas === "typed", C = o.core, shade = ["var(--bg)", "var(--mass1)", "var(--core)", "var(--core)", "var(--mass2)", "var(--spare)"], floorBar = typed ? `<p>${o.area_share.counted}% counts as ZFA and ${o.area_share.net}% is inside units, typed by hand.</p>` : `<div class="split" role="img" aria-label="${C.parts.map(([n, a]) => `${n} ${U.n(a / C.gross * 100)}%`).join(", ")}">${C.parts.map(([n, a], k) => `<i style="flex:${Math.max(0.01, a)} 1 0;background:${shade[k]}" title="${n}, ${U.n(a)} sf"></i>`).join("")}</div>
      <div class="scroll"><table class="num1 wrap1"><thead><tr><th>${U.n(C.gross)} sf gross</th><th>sf</th><th>Share</th></tr></thead><tbody>${C.parts.map(([n, a], k) => { return `<tr><td>${n}</td><td>${U.n(a)}</td><td>${U.n(a / C.gross * 100, 1)}%</td></tr>`; }).join("")}${C.out.map(([n, a]) => `<tr><td>Does not count: ${n.toLowerCase()}</td><td>−${U.n(a)}</td><td>${U.n(a / C.gross * 100, 1)}%</td></tr>`).join("")}<tr class="sum"><td>Counts as ZFA</td><td>${U.n(C.zfa)}</td><td>${U.n(C.counted, 1)}%</td></tr></tbody></table></div>`;
    const big = (a, b) => `<span><b>${a}</b>${b}</span>`;
    el.innerHTML = `<div class="facts">${big(U.n(out.target_area) + " sf", i.goal !== "max" ? "target ZFA" : v.setbacks.own ? "ZFA of this building" : "max ZFA by FAR")}${big(tallOn ? out.allowed : out.floor_estimate, `floors, of ${out.allowed} the height allows`)}${ctx.all?.blocking?.units?.totals?.all ? big(ctx.all.blocking.units.totals.all, "units drawn in Blocking") : ""}<span${ctx.all?.blocking?.units?.totals?.all ? ' class="soft"' : ""}><b>${out.unit_estimate}</b>units estimated from area, ${out.range[0]} to ${out.range[1]}</span></div>
      <div style="margin-top:26px;border-left:6px solid var(--ink);padding-left:14px"><h3>${head}</h3><p>${why}</p></div>
      <h3 class="sub">Occupation that uses it all</h3>${o.floor_estimate && o.low.floors < o.tall.floors ? `<div class="vals" role="group" aria-label="Height of the building"><button class="btn" data-h="low" aria-pressed="${show !== "tall"}">Lowest</button><button class="btn" data-h="tall" aria-pressed="${show === "tall"}">Tallest</button></div>` : ""}<p>${occ}</p>${real ? `<p>The building in Concept has <b>${real} floors</b> now.</p>` : ""}
      <h3 class="sub">A typical floor with its real core</h3>${floorBar}
      <div class="fz" style="${ArYe.site.grid};margin-top:26px"><div><h3>ZFA on each floor</h3><div style="margin-top:10px"></div><p class="note">Bar length is floor area, not building width. Solid: used. Dashed: height allows it, FAR does not reach it.</p></div><div><h3>How much each limit allows</h3><div style="margin-top:10px"></div><p class="note">The project takes the smaller of the first two. The third shows what the yards cost.</p></div></div>
      <p class="note">Units: ${U.n(out.inside)} sf inside units, divided by ${U.n(out.average)} sf. That is the average of the four unit types in equal numbers, only to get an estimate. The Unit mix stage decides the real mix.</p>`;
    el.querySelectorAll("[data-h]").forEach(b => { b.onclick = () => { show = b.dataset.h; this.render(el, ctx); el.querySelector(`[data-h="${show}"]`)?.focus({ preventScroll: true }); }; });
    const [stack, bars] = el.querySelector(".fz").children;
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
      const rows = [["FAR", out.limit, g === "far"], ["Height, with yards and setbacks", out.fits, g !== "far"], ["Height, with no yards or setbacks", out.open, false]], m = Math.max(1, ...rows.map(r => r[1])), x = (out.target_area / m * (W - 4)).toFixed(1);
      return `<svg viewBox="0 0 ${W} 222" width="${W}" height="222" role="img" aria-label="Area each limit allows">${rows.map(([n, a, on], k) => { const y = k * 62; return `<text x="0" y="${y + 16}" font-size="14" font-weight="${on ? 600 : 400}">${n}${on ? " (limit)" : ""}</text><text x="${W}" y="${y + 16}" font-size="14" text-anchor="end">${U.n(a)} sf</text><rect x="1" y="${y + 25}" width="${(a / m * (W - 4)).toFixed(1)}" height="20" fill="${on ? "var(--ink)" : "var(--mass1)"}" stroke="var(--ink)"/>`; }).join("")}<path d="M${x} 85v24M${x} 147v48" fill="none" stroke="var(--ink)" stroke-width="2.5"/><text x="${Math.min(+x, W)}" y="211" font-size="13" text-anchor="${+x > W / 2 ? "end" : "start"}">Target ${U.n(out.target_area)} sf</text></svg>`;
    });
  }
});
