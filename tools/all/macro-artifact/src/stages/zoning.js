const NO = "ZR section missing";
const num = (label, unit, min, max, step, value) => ({ label, unit, type: "number", min, max, step, value });

const sidesOf = ({ ring, streets }, s) => {
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), at = [Math.min(...ys), Math.max(...xs), Math.max(...ys), Math.min(...xs)], w = at[1] - at[3], d = at[2] - at[0];
  if (ring.length !== 4 || Math.abs(ArYe.site.area(ring) - w * d) > 1) return []; // only rectangles are solved today
  return ["S", "E", "N", "W"].map((side, n) => { const t = streets.find(q => q.edge === n); return { side, at: at[n], street: t ? t.name : "", need: t ? s.front : n === 2 ? s.rear : s.side, upper: t ? s.upper : 0 }; });
};

ArYe.stage("zoning", {
  intro: "Type the values from the team's reviewed analysis. This stage draws them and checks that they agree. It does not redo the analysis.",
  inputs: {
    version: { label: "Analysis version", type: "text", value: "Sample 1" },
    reviewer: { label: "Reviewed by, initials", type: "text", value: "" },
    zr: { label: "ZR sections cited", type: "text", value: "" },
    program: { label: "Program", type: "select", options: [["UAP", "UAP"], ["MIH", "MIH"], ["Market", "Market"]], value: "UAP" },
    a_district: { label: "District in the analysis", type: "select", options: ["R6", "R6A", "R6B", "R7-1", "R7-2", "R7A", "R7D", "R7X", "R8", "R8A", "R8X"].map(d => [d, d]), value: "R7A" },
    a_area: num("Lot area in the analysis", "sf", 1000, 200000, 1, 20000),
    far: num("FAR", "", 0.5, 15, 0.01, 5.01),
    a_zfa: num("Permitted ZFA in the analysis", "sf", 1000, 2000000, 1, 100200),
    max_height: num("Maximum height", "ft", 35, 400, 1, 115),
    base_height: num("Maximum base height", "ft", 20, 300, 1, 85),
    upper: num("Front setback above the base", "ft", 0, 30, 1, 15),
    front: num("Front yard", "ft", 0, 20, 1, 0),
    rear: num("Rear yard", "ft", 0, 50, 1, 30),
    side: num("Side yard, each side", "ft", 0, 20, 1, 0)
  },
  compute(v, i) {
    const { r3, area, buildable } = ArYe.site, s = { front: i.front, rear: i.rear, side: i.side, base_height: i.base_height, upper: i.upper };
    const low = buildable(v.boundary, s, false), high = buildable(v.boundary, s, true), zfa = r3(i.far * v.lot_area), src = `Team analysis ${i.version || "(no version)"}, to verify`, tall = i.max_height > i.base_height;
    // Largest floor the yards allow, in sf. The feasibility stage does not read the boundary, so it gets this from here.
    s.floor_plate = { base: low ? area(low) : 0, upper: high ? area(high) : 0 };
    // Permitted ZFA and every lot side, so Concept and Massing measure each street, not only the first one. need = yard on that side.
    s.zfa = zfa;
    s.sides = sidesOf(v.boundary, s);
    const lost = [!i.version.trim() && "version", !i.reviewer.trim() && "reviewer", !i.zr.trim() && "ZR sections"].filter(Boolean);
    return {
      far: i.far, max_height: i.max_height, setbacks: s, program: i.program,
      low, high, zfa,
      checks: [
        { rule: "Analysis has a version, a reviewer and its ZR sections", measured: lost.length ? "Missing: " + lost.join(", ") : "All filled in", limit: "All filled in", ok: !lost.length, source: "Office process" },
        { rule: "FAR x lot area gives the permitted ZFA", measured: `${i.far} x ${U.n(v.lot_area, 1)} = ${U.n(zfa, 1)} sf`, limit: U.n(i.a_zfa) + " sf in the analysis", ok: Math.abs(zfa - i.a_zfa) <= 1, source: src },
        { rule: "Lot area is the one analysed", measured: U.n(v.lot_area, 1) + " sf", limit: U.n(i.a_area) + " sf in the analysis", ok: Math.abs(v.lot_area - i.a_area) <= 1, source: src },
        { rule: "District is the one analysed", measured: v.district, limit: i.a_district + " in the analysis", ok: v.district === i.a_district, source: src },
        { rule: "Base is not higher than the maximum height", measured: i.base_height + " ft", limit: i.max_height + " ft", ok: i.base_height <= i.max_height, source: src },
        { rule: "Yards leave room to build", measured: `${U.n(s.floor_plate.base)} sf per floor in the base, ${tall ? U.n(s.floor_plate.upper) + " sf above" : "no floors above"}`, limit: "More than 0 sf", ok: !!low && (!!high || !tall), source: "Measured on the boundary" },
        { rule: `Values are the ones for ${i.program} in ${i.a_district}`, measured: "Code does not read the Zoning Resolution", limit: "", ok: null, source: i.zr.trim() ? `ZR ${i.zr}, to verify` : NO },
        { rule: "Front setback is right for the street width", measured: v.boundary.streets.map(t => `${i.upper} ft on ${t.name} (${t.width} ft wide)`).join("; "), limit: "", ok: null, source: i.zr.trim() ? `ZR ${i.zr}, to verify` : NO },
        ...(v.boundary.streets.length > 1 ? [{ rule: "Yards on a corner lot", measured: "Rear yard drawn along the north line, side yard along the west line", limit: "", ok: null, source: "The team confirms, " + NO }] : [])
      ]
    };
  },
  revit(v, i, out) {
    const p = (id, name, value) => ({ op: "param", id: "zoning." + id, target: "project", name, value });
    return [
      ...(out.low ? [{ op: "line", id: "zoning.yards", style: "setback", ring: out.low }] : []),
      ...(out.high && i.max_height > i.base_height && i.upper > 0 ? [{ op: "line", id: "zoning.upper_setback", style: "setback", ring: out.high }] : []),
      p("far", "FAR", i.far), p("zfa", "Permitted ZFA", out.zfa), p("max_height", "Maximum height", i.max_height), p("base_height", "Maximum base height", i.base_height), p("program", "Program", i.program), p("version", "Zoning analysis version", i.version || "missing")
    ];
  },
  render(el, { v, i, out }) {
    const ft = x => U.n(x, 1) + " ft", sec = i.zr.trim() || "Missing", rows = [["Program", i.program], ["FAR", i.far], ["Permitted ZFA", U.n(out.zfa) + " sf"], ["Maximum height", ft(i.max_height)], ["Maximum base height", ft(i.base_height)], ["Front setback above the base", ft(i.upper)], ["Front yard", ft(i.front)], ["Rear yard", ft(i.rear)], ["Side yard", ft(i.side)]];
    el.innerHTML = `<div style="${ArYe.site.grid}"><div><h3>Permitted envelope, plan</h3><div style="margin-top:10px"></div></div><div><h3>Permitted envelope, section</h3><div style="margin-top:10px"></div></div></div>
      <p class="note">This is the most the typed values allow, not a building. Lighter: base. Darker: above the base.</p>
      <div class="scroll" style="margin-top:22px"><table><thead><tr><th>Value</th><th>From the analysis</th><th>ZR section</th><th>Status</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${U.esc(r[1])}</td><td >${sec === "Missing" ? "<b>Missing</b>" : U.esc(sec)}</td><td>To verify</td></tr>`).join("")}</tbody></table></div>`;
    const [plan, cut] = [...el.firstElementChild.children].map(x => x.lastElementChild), ring = v.boundary.ring, w = ring[2][0], d = ring[2][1], corner = v.boundary.streets.length > 1, L = out.low, H = i.max_height > i.base_height ? out.high : null;
    const none = "Nothing left to build";
    ArYe.site.fit(plan, W => {
      const S = ArYe.site.sheet(W, { x0: 0, x1: w, y0: 0, y1: d }, { l: 6, r: corner ? 30 : 6, t: 34, b: 34 }, 340, "Plan of the permitted envelope");
      S.rect(0, 0, w, d, { stroke: "var(--ink)", sw: 3 });
      if (L) {
        S.rect(L[0][0], L[0][1], L[2][0], L[2][1], { fill: "var(--mass1)", stroke: "var(--ink)" });
        if (H) S.rect(H[0][0], H[0][1], H[2][0], H[2][1], { fill: "var(--mass2)", stroke: "var(--ink)", dash: 1 });
        const m = H || L, wide = w * S.s > 130, big = (m[2][1] - m[0][1]) * S.s > 44, x = (m[0][0] + m[2][0]) / 2, y = (m[0][1] + m[2][1]) / 2;
        S.text(x, y, H ? `Above ${ft(i.base_height)}` : "Base", { b: 1, dy: big ? -9 : 0 });
        if (big) S.text(x, y, `${U.n(m[1][0] - m[0][0], 1)} x ${ft(m[2][1] - m[1][1])}`, { dy: 9 });
        if (H && i.upper * S.s > 15) S.text(x, (L[0][1] + H[0][1]) / 2, (wide ? "Setback " : "") + ft(i.upper));
        if (i.front * S.s > 15) S.text(x, i.front / 2, (wide ? "Front yard " : "") + ft(i.front));
      } else S.text(w / 2, d / 2, none, { b: 1, ink: "var(--redtext)" });
      if (L && i.rear * S.s > 15) S.text(w / 2, d - i.rear / 2, (w * S.s > 130 ? "Rear yard " : "") + ft(i.rear));
      S.dim(0, d, w, d, -12, ft(w)).text(w / 2, 0, "South street", { dy: 20 });
      if (corner) S.text(w, d / 2, "East street", { dx: 18, turn: 1 });
      return S.end();
    });
    ArYe.site.fit(cut, W => {
      const top = i.max_height, base = Math.min(i.base_height, top), y0 = L ? L[0][1] : 0, y1 = L ? L[2][1] : 0, up = H ? H[0][1] : 0;
      const S = ArYe.site.sheet(W, { x0: -20, x1: d, y0: 0, y1: top }, { l: 66, r: 58, t: 34, b: 50 }, 340, "Section of the permitted envelope, from the street to the rear");
      if (L) S.rect(y0, 0, y1, base, { fill: "var(--mass1)", stroke: "var(--ink)" });
      if (H) S.rect(up, base, H[2][1], top, { fill: "var(--mass2)", stroke: "var(--ink)" });
      S.line(-20, 0, d, 0, { sw: 3 }).line(d, 0, d, top, { stroke: "var(--soft)", dash: 1, sw: 1 }).line(0, 0, 0, top, { stroke: "var(--soft)", dash: 1, sw: 1 });
      if (L) {
        S.text((y0 + y1) / 2, base / 2, "Base", { b: 1 });
        if (H && (top - base) * S.s > 20) S.text((up + H[2][1]) / 2, (top + base) / 2, "Above base", { b: 1 });
        if (H && i.upper > 0) S.dim(y0, top, up, top, -8, ft(i.upper));
        S.dim(-20, 0, -20, base, -4, ft(base)).dim(d, 0, d, top, 12, ft(top));
        if (i.rear > 0) S.dim(y1, 0, d, 0, 12, ft(i.rear));
        S.dim(y0, 0, y1, 0, 12, ft(y1 - y0));
      } else S.text(d / 2, top / 2, none, { b: 1, ink: "var(--redtext)" });
      return S.text(-20, 0, "South street", { a: "start", dx: -40, dy: 42 }).text(d, 0, "Rear lot line", { a: "end", dx: 40, dy: 42 }).end();
    });
  }
});
