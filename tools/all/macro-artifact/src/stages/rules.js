const T = ["studio", "br1", "br2", "br3"], frontOf = i => i.room === "8" ? FRONT8 : FRONT;
const HPD = { studio: [300, 350], br1: [500, 550], br2: [650, 725], br3: [850, 950] };
const UAP = { studio: 400, br1: 575, br2: 775, br3: 950 };
const FRONT = { studio: 10, br1: 19, br2: 28, br3: 37 };
const FRONT8 = { studio: 10, br1: 16.4, br2: 24.8, br3: 33.4 }; // rooms 8 ft wide between walls, as in the office layouts of 2026
const HS = "HPD sizes used in office studies", US = "ZR 27-16, MIH and UAP sites", FS = "Frontages used in office studies";
const names = l => l.map(t => U.types[t]).join(", ");

// The ranges before any home office, the least area of the program and which types are under it.
const base = (v, i) => {
  const zr = v.program === "UAP" || v.program === "MIH", good = (a, b) => a > 0 && b >= a, own = i.set === "own" && T.every(t => good(...(i.own?.[t] || [0, 0]))), copied = i.set === "copied" && T.every(t => good(i.copied?.sizes?.[t]?.min, i.copied?.sizes?.[t]?.max)), kind = own ? "own" : copied ? "copied" : i.set === "uap" ? "uap" : "hpd";
  const sizes = Object.fromEntries(T.map(t => [t, own ? i.own[t].slice() : copied ? [i.copied.sizes[t].min, i.copied.sizes[t].max] : kind === "uap" ? [UAP[t], Math.round(UAP[t] * (1 + i.over / 100))] : HPD[t].slice()])), floor = Object.fromEntries(T.map(t => [t, zr ? UAP[t] : HPD[t][0]]));
  return { zr, kind, sizes, floor, low: T.filter(t => sizes[t][0] < floor[t]) };
};
const LO = 200, HI = 1500, STEP = 5;

ArYe.stage("rules", {
  intro: "Choose which unit rules apply to the program. Every rule shows its source and stays \"to verify\" until a person approves it.",
  inputs: {
    set: { label: "Unit size rules", type: "select", options: [["open", "Not chosen yet"], ["hpd", "HPD sizes"], ["uap", "ZR 27-16 minimums, MIH and UAP"], ["own", "Set by us"], ["copied", "Copied from another project"]], value: "open" },
    copied: { type: "hidden", value: {} },
    own: { type: "hidden", value: {} }, // {type: [min, max]}, net sf, without the home office
    office: { type: "hidden", value: {} }, // {type: sf of the home office}
    room: { label: "Narrowest room", type: "select", options: [["9", "9 ft, office frontage rule"], ["8", "8 ft, newer office layouts"]], value: "9" },
    over: { label: "Largest unit above a ZR 27-16 minimum, office assumption", show: i => i.set === "uap", unit: "%", type: "number", min: 0, max: 40, step: 1, value: 10 }
  },
  compute(v, i) {
    const B = base(v, i), { low, zr } = B, unit_sizes = {}, checks = [], N = v.program;
    for (const t of T) { const [min, max] = B.sizes[t], o = i.office?.[t] || 0; unit_sizes[t] = o > 0 ? { min: min + o, max: max + o, office: o } : { min, max }; }
    checks.push({ rule: "A person chose the unit size rules", measured: B.kind === "own" ? "Ranges set by us" : B.kind === "copied" ? `Copied from ${i.copied.from}` : i.set === "copied" ? "Nothing copied yet. HPD sizes used for now" : i.set === "own" ? "No range set yet. HPD sizes used for now" : B.kind === "uap" ? "ZR 27-16 minimums chosen" : i.set === "hpd" ? "HPD sizes chosen" : "Not chosen. HPD sizes used for now", limit: "Chosen", ok: i.set !== "open", source: "Office process" });
    if (B.kind === "own" || B.kind === "copied") checks.push({ rule: `${B.kind === "own" ? "Our" : "Copied"} ranges reach the minimum of this program`, measured: low.length ? `Too small: ${low.map(t => `${U.types[t]} ${B.sizes[t][0]}, ${B.floor[t]} needed`).join("; ")}` : "All types reach it", limit: T.map(t => B.floor[t]).join(", ") + " sf", ok: !low.length, source: (zr ? US : HS + ", page missing") + ", to verify" });
    else if (zr && B.kind !== "uap") checks.push({ rule: "Smallest HPD size reaches the ZR 27-16 minimum", measured: low.length ? `Too small: ${low.map(t => `${U.types[t]} ${B.sizes[t][0]}, ${B.floor[t]} needed`).join("; ")}` : "All types reach it", limit: T.map(t => UAP[t]).join(", ") + " sf", ok: !low.length, source: `${US}, to verify. The two may measure differently` });
    if (zr && B.kind === "uap") checks.push({ rule: "HPD sizes also apply to this project", measured: "Depends on the financing. Not known here", limit: T.map(t => HPD[t].join("-")).join(", ") + " sf", ok: null, source: HS + ", page missing, to verify" });
    if (!zr && B.kind === "uap") checks.push({ rule: "Rules match the program", measured: `ZR 27-16 minimums used for ${N}`, limit: `Rules for ${N}`, ok: false, source: US + ", to verify" });
    if (N === "Market") checks.push({ rule: "Rules for market-rate units", measured: "HPD and ZR 27-16 may not apply", limit: "Missing", ok: null, source: "The team confirms" });
    const O = T.filter(t => unit_sizes[t].office); if (O.length) checks.push({ rule: "Home office is not counted as a bedroom", measured: O.map(t => `${U.types[t]}: ${unit_sizes[t].office} sf added`).join("; "), limit: "The team confirms how HPD and DOB read it", ok: null, source: "Office practice, to verify" });
    checks.push({ rule: "Minimum frontage by unit type", measured: "Checked on each unit in Blocking", limit: T.map(t => frontOf(i)[t]).join(", ") + " ft", ok: null, source: i.room === "8" ? "Rooms 8 ft wide, office layouts of December 2026, to verify" : FS + ", page missing, to verify" });
    return { unit_sizes, min_frontage: { ...frontOf(i), ...(i.room === "8" ? { room: 8 } : {}) }, checks };
  },
  revit(v, i, out) {
    const p = (id, name, value) => ({ op: "param", id: "rules." + id, target: "project", name, value });
    return [p("source", "Unit size source", { own: "Set by the office", copied: "Copied from another project", uap: "ZR 27-16, MIH and UAP, to verify" }[base(v, i).kind] || (i.set === "hpd" ? "HPD, to verify" : "Not chosen, HPD used")),
      ...T.flatMap(t => [p(t + ".min", U.types[t] + " net minimum", out.unit_sizes[t].min), p(t + ".max", U.types[t] + " net maximum", out.unit_sizes[t].max), p(t + ".frontage", U.types[t] + " minimum frontage", out.min_frontage[t]), ...(out.unit_sizes[t].office ? [p(t + ".office", U.types[t] + " home office area", out.unit_sizes[t].office)] : [])])];
  },
  render(el, { v, i, out, set }) {
    const B = base(v, i), name = t => U.types[t], X = a => (Math.max(LO, Math.min(HI, a)) - LO) / (HI - LO) * 100, used = t => { const q = out.unit_sizes[t]; return q.office ? `${q.min}-${q.max} sf with the home office` : ""; };
    const rule = (what, value, how, source, on) => `<tr><td>${what}</td><td style="white-space:nowrap">${value}</td><td>${how}</td><td>${source}</td><td>To verify</td><td>${on ? "Yes" : "No"}</td></tr>`;
    const warn = (t, lo) => lo < B.floor[t] ? `Under the ${B.floor[t]} sf of ${B.zr ? "ZR 27-16" : "HPD"}` : "";
    const row = t => { const [lo, hi] = B.sizes[t], o = i.office?.[t] || 0, field = (k, x, say) => `<input type="number" inputmode="numeric" data-r="${t}.${k}" min="${LO}" max="${HI}" step="${STEP}" value="${x}" aria-label="${name(t)}, ${say} net area in sf">`, slide = (k, x, say) => `<input type="range" data-r="${t}.${k}" min="${LO}" max="${HI}" step="${STEP}" value="${x}" aria-label="${name(t)}, ${say} net area">`;
      return `<div class="rng" data-t="${t}"><div class="rhead"><b><span class="sw" style="background:var(--${t})"></span>${name(t)}</b><span class="rnum">${field(0, lo, "smallest")}<span>to</span>${field(1, hi, "largest")}<span>sf</span></span></div>
        <div class="two" style="--a:${X(lo)}%;--b:${X(hi)}%;--c:var(--${t})"><i class="tr"></i><i class="hpd" style="left:${X(HPD[t][0])}%;width:${X(HPD[t][1]) - X(HPD[t][0])}%" data-tip="HPD ${HPD[t].join("-")} sf\nPage missing, to verify"></i><i class="zr" style="left:${X(UAP[t])}%" data-tip="ZR 27-16 asks for ${UAP[t]} sf or more\nMIH and UAP sites"></i>${slide(0, lo, "smallest")}${slide(1, hi, "largest")}</div>
        <div class="rfoot"><span class="bad" data-w>${warn(t, lo)}</span><label class="check"><input type="checkbox" data-o="${t}"${o ? " checked" : ""}>Home office</label>${o ? `<span class="rnum"><input type="number" inputmode="numeric" data-oa="${t}" min="60" max="200" step="5" value="${o}" aria-label="${name(t)}, home office area in sf"><span>sf</span></span>` : ""}<span class="note">${used(t)}</span></div></div>`; };
    el.innerHTML = `<div style="${ArYe.site.grid}"><div><h3>Unit sizes, net sf ${`<button type="button" class="tip" data-tip="Drag either end, or type it. Unit mix, Blocking and Unit types follow.\nA home office adds its area to the unit. It is not a legal bedroom." aria-label="About these ranges">i</button>`}</h3>
      <div class="rkey"><span><i class="hpd"></i>HPD</span><span><i class="zr"></i>ZR 27-16, MIH and UAP minimum</span></div>${T.map(row).join("")}
      <div class="bar"><button type="button" class="btn" data-set="hpd" aria-pressed="${i.set === "hpd"}">Use HPD sizes</button><button type="button" class="btn" data-set="uap" aria-pressed="${i.set === "uap"}">Use ZR 27-16 minimums</button></div></div>
      <div><h3>Smallest unit of each type, to scale</h3><div style="margin-top:10px"></div><p class="note">Width is the minimum frontage. Not a unit plan.</p></div></div>
      <details data-more="rules-src"><summary>Where each number comes from</summary><div class="scroll"><table style="min-width:640px"><thead><tr><th>Rule</th><th>Value</th><th>Measured</th><th>Source</th><th>Status</th><th>In use</th></tr></thead><tbody>${T.map(t => rule(name(t) + " size", HPD[t].join("-") + " sf", "Net, wall face missing", HS + ". Page missing", B.kind === "hpd")).join("")}${T.map(t => rule(name(t) + " minimum", UAP[t] + " sf", "Net, inside walls", US, B.kind === "uap")).join("")}${T.map(t => rule(name(t) + " frontage", out.min_frontage[t] + " ft minimum", "Along the facade", FS + ". Page missing", true)).join("")}</tbody></table></div>
      ${B.kind === "uap" ? `<p class="note">ZR 27-16 gives no maximum here. The page uses the minimum plus ${i.over}%, an office assumption.</p>` : ""}</details>`;
    el.querySelectorAll("[data-set]").forEach(b => { b.onclick = () => set("set", b.dataset.set); });
    const now = structuredClone(B.sizes), round = x => Math.round(x / STEP) * STEP, move = (t, k, x) => { const q = now[t]; q[k] = Math.max(LO, Math.min(HI, x)); if (q[1] < q[0] + STEP) { q[1 - k] = k ? q[1] - STEP : q[0] + STEP; if (q[0] < LO) now[t] = [LO, LO + STEP]; if (q[1] > HI) now[t] = [HI - STEP, HI]; } }; // one end pushes the other
    const show = t => { const r = el.querySelector(`.rng[data-t="${t}"]`), [lo, hi] = now[t], w = r.querySelector(".two"); w.style.setProperty("--a", X(lo) + "%"); w.style.setProperty("--b", X(hi) + "%"); [lo, hi].forEach((x, k) => r.querySelectorAll(`[data-r="${t}.${k}"]`).forEach(q => { if (q !== document.activeElement || q.type === "range") q.value = x; })); r.querySelector("[data-w]").textContent = warn(t, lo); };
    const keep = (t, what) => set({ set: "own", own: structuredClone(now) }, `${name(t)}: ${now[t].join(" to ")} sf${what || ""}`);
    el.querySelectorAll("[data-r]").forEach(q => { const [t, k] = q.dataset.r.split("."), take = () => { const x = parseFloat(q.value); if (Number.isFinite(x)) move(t, +k, q.type === "range" ? round(x) : x); show(t); };
      q.oninput = e => { e.stopPropagation(); if (q.type === "range") take(); }; q.onchange = e => { e.stopPropagation(); take(); if (now[t].join() !== B.sizes[t].join()) keep(t); else q.value = now[t][k]; }; });
    const office = (t, x) => { const o = { ...(i.office || {}) }; if (x) o[t] = x; else delete o[t]; set({ office: o }, x ? `${name(t)}: home office of ${x} sf` : `${name(t)}: no home office`); };
    el.querySelectorAll("[data-o]").forEach(q => { q.onchange = e => { e.stopPropagation(); office(q.dataset.o, q.checked ? 80 : 0); }; });
    el.querySelectorAll("[data-oa]").forEach(q => { q.onchange = e => { e.stopPropagation(); const x = parseFloat(q.value); office(q.dataset.oa, Number.isFinite(x) ? Math.max(60, Math.min(200, Math.round(x))) : i.office[q.dataset.oa]); }; });
    const plans = [...el.querySelectorAll(":scope > div")].find(x => x.style.display === "grid").children[1];
    ArYe.site.fit(plans.children[1], W => {
      const D = T.map(t => out.unit_sizes[t].min / out.min_frontage[t]), max = Math.max(...D), cols = W < 430 ? 2 : 4, cell = W / cols, s = Math.min((cell - 18) / 37, 150 / max), RH = max * s + 78, g = [];
      T.forEach((t, k) => {
        const cx = (k % cols + 0.5) * cell, base = Math.floor(k / cols) * RH + max * s + 6, w = out.min_frontage[t] * s, h = D[k] * s;
        g.push(`<rect x="${(cx - w / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--${t})" stroke="var(--unit)"/><path d="M${(cx - w / 2).toFixed(1)} ${base.toFixed(1)}h${w.toFixed(1)}" stroke="var(--ink)" stroke-width="2"/>` + [U.types[t], `${out.unit_sizes[t].min} sf`, `${out.min_frontage[t]} x ${U.n(D[k], 1)} ft`].map((x, n) => `<text x="${cx.toFixed(1)}" y="${(base + 20 + n * 17).toFixed(1)}" font-size="13" font-weight="${n ? 400 : 600}" text-anchor="middle">${x}</text>`).join(""));
      });
      const H = (RH * 4 / cols).toFixed(1);
      return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Smallest outline of each unit type">${g.join("")}</svg>`;
    });
  }
});
