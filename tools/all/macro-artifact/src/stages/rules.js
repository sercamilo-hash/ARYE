const T = ["studio", "br1", "br2", "br3"];
const HPD = { studio: [300, 350], br1: [500, 550], br2: [650, 725], br3: [850, 950] };
const UAP = { studio: 400, br1: 575, br2: 775, br3: 950 };
const FRONT = { studio: 10, br1: 19, br2: 28, br3: 37 };
const HS = "HPD sizes used in office studies", US = "Zoning Resolution, ZR 27-16", FS = "Frontages used in office studies";
const names = l => l.map(t => U.types[t]).join(", ");

ArYe.stage("rules", {
  intro: "Choose which unit rules apply to the program. Every rule shows its source and stays \"to verify\" until a person approves it.",
  inputs: {
    set: { label: "Unit size rules", type: "select", options: [["open", "Not chosen yet"], ["hpd", "HPD sizes"], ["uap", "UAP minimums, ZR 27-16"], ["copied", "Copied from another project"]], value: "open" },
    copied: { type: "hidden", value: {} },
    over: { label: "Largest unit above a UAP minimum, office assumption", unit: "%", type: "number", min: 0, max: 40, step: 1, value: 10 }
  },
  compute(v, i) {
    const own = i.set === "copied" && T.every(t => i.copied?.sizes?.[t]?.min > 0 && i.copied.sizes[t].max >= i.copied.sizes[t].min) ? i.copied : null;
    const uap = i.set === "uap", unit_sizes = {}, isU = v.program === "UAP", checks = [];
    for (const t of T) unit_sizes[t] = own ? { min: own.sizes[t].min, max: own.sizes[t].max } : uap ? { min: UAP[t], max: Math.round(UAP[t] * (1 + i.over / 100)) } : { min: HPD[t][0], max: HPD[t][1] };
    const short = T.filter(t => HPD[t][1] < UAP[t]);
    checks.push({ rule: "A person chose the unit size rules", measured: i.set === "open" ? "Not chosen. HPD sizes used for now" : own ? `Copied from ${own.from}` : i.set === "copied" ? "Nothing copied yet. HPD sizes used for now" : uap ? "UAP minimums chosen" : "HPD sizes chosen", limit: "Chosen", ok: i.set !== "open", source: "Office process" });
    if (own) { const low = T.filter(t => own.sizes[t].min < (isU ? UAP[t] : HPD[t][0])); checks.push({ rule: "Copied ranges reach the minimum of this program", measured: low.length ? `Too small: ${names(low)}` : "All types reach it", limit: T.map(t => isU ? UAP[t] : HPD[t][0]).join(", ") + " sf", ok: !low.length, source: (isU ? US : HS) + ", page missing, to verify" }); }
    if (isU && !uap && !own) checks.push({ rule: "Largest HPD size reaches the UAP minimum", measured: short.length ? `Too small: ${names(short)}` : "All types reach it", limit: T.map(t => UAP[t]).join(", ") + " sf", ok: !short.length, source: `${US}, page missing, to verify. The two may measure differently` });
    if (isU && uap) checks.push({ rule: "HPD sizes also apply to this project", measured: "Depends on the financing. Not known here", limit: T.map(t => HPD[t].join("-")).join(", ") + " sf", ok: null, source: HS + ", page missing, to verify" });
    if (!isU && uap) checks.push({ rule: "Rules match the program", measured: `UAP minimums used for ${v.program}`, limit: `Rules for ${v.program}`, ok: false, source: US + ", to verify" });
    if (v.program === "MIH") checks.push({ rule: "MIH minimum unit sizes", measured: "Rule not loaded", limit: "Missing", ok: null, source: "MIH source missing" });
    if (v.program === "Market") checks.push({ rule: "Rules for market-rate units", measured: "HPD and UAP may not apply", limit: "Missing", ok: null, source: "The team confirms" });
    checks.push({ rule: "Minimum frontage by unit type", measured: "Checked on each unit in Blocking", limit: T.map(t => FRONT[t]).join(", ") + " ft", ok: null, source: FS + ", page missing, to verify" });
    return { unit_sizes, min_frontage: { ...FRONT }, checks };
  },
  revit(v, i, out) {
    const p = (id, name, value) => ({ op: "param", id: "rules." + id, target: "project", name, value });
    return [p("source", "Unit size source", i.set === "uap" ? "UAP ZR 27-16, to verify" : i.set === "hpd" ? "HPD, to verify" : "Not chosen, HPD used"),
      ...T.flatMap(t => [p(t + ".min", U.types[t] + " net minimum", out.unit_sizes[t].min), p(t + ".max", U.types[t] + " net maximum", out.unit_sizes[t].max), p(t + ".frontage", U.types[t] + " minimum frontage", out.min_frontage[t])])];
  },
  render(el, { v, i, out, set }) {
    const uap = i.set === "uap", isU = v.program === "UAP", tick = x => x ? "Yes" : "No";
    const rule = (name, value, how, source, used) => `<tr><td>${name}</td><td style="white-space:nowrap">${value}</td><td>${how}</td><td>${source}. Page missing</td><td>To verify</td><td>${tick(used)}</td></tr>`;
    el.innerHTML = `${isU ? `<div class="alert" style="margin-top:0"><b>HPD and UAP ask for different unit sizes.</b><p>Someone on the team must choose. The two are never averaged.</p><div class="bar" style="margin-top:12px"><button class="btn${i.set === "hpd" ? " main" : ""}" data-set="hpd" aria-pressed="${i.set === "hpd"}">Use HPD sizes</button><button class="btn${uap ? " main" : ""}" data-set="uap" aria-pressed="${uap}">Use UAP minimums</button></div></div>` : ""}
      <div style="${ArYe.site.grid};margin-top:22px"><div><h3>Unit sizes, net sf</h3><div style="margin-top:10px"></div><p class="note">Solid: used in later stages. Grey: the other source.</p></div><div><h3>Smallest unit of each type, to scale</h3><div style="margin-top:10px"></div><p class="note">Width is the minimum frontage. Depth is the minimum area divided by it. Not a unit plan.</p></div></div>
      <div class="scroll" style="margin-top:22px"><table style="min-width:640px"><thead><tr><th>Rule</th><th>Value</th><th>Measured</th><th>Source</th><th>Status</th><th>In use</th></tr></thead><tbody>${T.map(t => rule(U.types[t] + " size", HPD[t].join("-") + " sf", "Net, wall face missing", HS, !uap)).join("")}${T.map(t => rule(U.types[t] + " minimum", UAP[t] + " sf", "Net, inside walls", US, uap)).join("")}${T.map(t => rule(U.types[t] + " frontage", FRONT[t] + " ft minimum", "Along the facade", FS, true)).join("")}</tbody></table></div>
      ${uap ? `<p class="note">UAP gives no maximum here. The page uses the minimum plus ${i.over}%, an office assumption.</p>` : ""}`;
    el.querySelectorAll("[data-set]").forEach(b => { b.onclick = () => set("set", b.dataset.set); });
    const [chart, plans] = [...el.querySelectorAll(":scope > div")].find(x => x.style.display === "grid").children;
    ArYe.site.fit(chart.children[1], W => {
      const lo = 250, hi = 1100, X = a => (a - lo) / (hi - lo) * W, RH = 82, g = [];
      const lane = (y, a, b, text, on) => {
        const x0 = X(a), x1 = b ? X(b) : Math.min(W - 9, x0 + 34), left = x0 > W * 0.55, c = on ? "var(--ink)" : "var(--mass2)";
        g.push(b ? `<rect x="${x0.toFixed(1)}" y="${y - 7}" width="${(x1 - x0).toFixed(1)}" height="14" fill="${c}"/>` : `<path d="M${x0.toFixed(1)} ${y - 8}V${y + 8}M${x0.toFixed(1)} ${y}H${x1.toFixed(1)}M${(x1 - 6).toFixed(1)} ${y - 5}L${x1.toFixed(1)} ${y}L${(x1 - 6).toFixed(1)} ${y + 5}" fill="none" stroke="${c}" stroke-width="3"/>`);
        g.push(`<text x="${(left ? x0 - 9 : x1 + 9).toFixed(1)}" y="${y + 4.5}" font-size="13" font-weight="${on ? 600 : 400}" text-anchor="${left ? "end" : "start"}">${text}</text>`);
      };
      T.forEach((t, k) => { const y = k * RH; g.push(`<line x1="0" x2="${W}" y1="${y + 0.5}" y2="${y + 0.5}" stroke="var(--line)"/><text x="0" y="${y + 19}" font-size="14" font-weight="600">${U.types[t]}</text>`); lane(y + 37, HPD[t][0], HPD[t][1], `HPD ${HPD[t].join("-")}`, !uap); lane(y + 61, UAP[t], 0, `UAP ${UAP[t]} or more`, uap); });
      return `<svg viewBox="0 0 ${W} ${RH * 4}" width="${W}" height="${RH * 4}" role="img" aria-label="Unit sizes from HPD and UAP by unit type">${g.join("")}</svg>`;
    });
    ArYe.site.fit(plans.children[1], W => {
      const D = T.map(t => out.unit_sizes[t].min / FRONT[t]), max = Math.max(...D), cols = W < 430 ? 2 : 4, cell = W / cols, s = Math.min((cell - 18) / 37, 150 / max), RH = max * s + 78, g = [];
      T.forEach((t, k) => {
        const cx = (k % cols + 0.5) * cell, base = Math.floor(k / cols) * RH + max * s + 6, w = FRONT[t] * s, h = D[k] * s;
        g.push(`<rect x="${(cx - w / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--${t})" stroke="var(--unit)"/><path d="M${(cx - w / 2).toFixed(1)} ${base.toFixed(1)}h${w.toFixed(1)}" stroke="var(--ink)" stroke-width="2"/>` + [U.types[t], `${out.unit_sizes[t].min} sf`, `${FRONT[t]} x ${U.n(D[k], 1)} ft`].map((x, n) => `<text x="${cx.toFixed(1)}" y="${(base + 20 + n * 17).toFixed(1)}" font-size="13" font-weight="${n ? 400 : 600}" text-anchor="middle">${x}</text>`).join(""));
      });
      const H = (RH * 4 / cols).toFixed(1);
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Smallest outline of each unit type">${g.join("")}</svg>`;
    });
  }
});
