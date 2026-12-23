// Floor area deductions measured on the plans, floor by floor, in the order the office uses: gross, wet walls, ground floor
// rooms, half of the corridor, laundry closets, trash, and last 5% of the net for an ultra low energy building. Pure.
const Deduct = (() => {
  const WET = 1, REFUSE = 3, AMENITY = 0.05, KIND = { laundry: "amenity", "common-W": "amenity", "common-E": "amenity", bikes: "bikes", meters: "mech" };
  const COLS = [["shafts", "Wet walls", "ZR 12-10, 1 ft along each bath"], ["amenity", "Amenities", "ZR 23-231, up to 5% of the residential floor area"], ["bikes", "Bikes", "ZR 25-80 and on, to verify"], ["corridor", "Corridor, 50%", "ZR 23-232, 100 ft or less from the elevator to the last door"], ["mech", "Mechanical", "ZR 12-10, laundry closets and meter room"], ["refuse", "Trash", "ZR 23-233, 3 sf a unit"]];
  const areaOf = r => r.pieces ? Math.abs(Outline.area(r.pieces)) : r.w * r.d;
  // floors: [{ from, to, gross }] as Blocking gives them. low = ultra low energy or fully electric building.
  function measure(v, low) {
    const F = v.units?.floors || [], rows = []; if (!F.length) return null; const rooms = v.units.rooms || [], corridor = v.units.corridor;
    for (const p of v.typical_floors) {
      const f = F.find(q => q.type_id === p.id) || { units: [] }, n = p.to - p.from + 1, r = { from: p.from, to: p.to, n, gross: p.gross, units: f.units.length, shafts: 0, amenity: 0, bikes: 0, corridor: 0, mech: 0 }, lanes = [f.corridor || corridor, ...(v.units.wings || []).map(q => q.corridor)].filter(Boolean);
      for (const u of f.units) if (u.drawn) r.shafts += u.drawn.wet.reduce((t, q) => t + Drawn.area(q), 0); // as the drawing has them
      for (const u of f.units) for (const q of Rooms.of(u, v.unit_types?.units?.[f.type_id + "." + u.id]?.id).rooms) { if (q.kind === "bath" && !u.drawn) r.shafts += Math.max(q.along, q.deep) * WET; if (q.name === "W/D") r.mech += q.area; }
      for (const q of rooms) if (q.from <= p.from && q.to >= p.to && (q.use ?? KIND[q.id])) r[q.use ?? KIND[q.id]] += q.net ?? areaOf(q);
      r.corridor = (r.corridor + lanes.reduce((t, q) => t + (q.outline ? q.net : q.w * q.d), 0)) / 2; r.refuse = REFUSE * f.units.length; rows.push(r);
    }
    const sum = k => rows.reduce((t, r) => t + r[k] * r.n, 0), gross = sum("gross"), before = gross - ["shafts", "corridor", "mech", "refuse", "bikes"].reduce((t, k) => t + sum(k), 0), part = AMENITY * (low ? 0.95 : 1), cap = before * part / (1 + part), // 5% of what is left after every deduction, the energy one too
      am = sum("amenity"), kept = am > cap ? cap / am : 1;
    for (const r of rows) { r.amenity *= kept; r.net = r.gross - COLS.reduce((t, c) => t + r[c[0]], 0); r.energy = low ? r.net * 0.05 : 0; r.zfa = r.net - r.energy; }
    const total = Object.fromEntries(["gross", ...COLS.map(c => c[0]), "net", "energy", "zfa", "units"].map(k => [k, sum(k)]));
    return { rows, total, low: !!low, share: total.zfa / total.gross * 100, inside: F.reduce((t, f) => t + f.units.reduce((a, u) => a + u.net, 0) * (f.to - f.from + 1), 0) / gross * 100, capped: kept < 1 };
  }
  const span = r => r.from === r.to ? `Floor ${r.from}` : `Floors ${r.from} to ${r.to}`;
  function table(D, U) {
    const cell = x => `<td>${Math.round(x) ? U.n(x) : ""}</td>`, C = COLS.filter(c => Math.round(D.total[c[0]])), row = (name, r, k, cls = "") => `<tr${cls}><td>${name}</td>${k}${cell(r.gross)}${C.map(c => cell(r[c[0]])).join("")}${cell(r.net)}${D.low ? cell(r.energy) : ""}<td><b>${U.n(r.zfa)}</b></td></tr>`;
    return `<div class="scroll"><table class="num1 deduct"><thead><tr><th>One floor, sf</th><th>Floors</th><th>Gross</th>${C.map(c => `<th data-tip="${c[2]}">${c[1]}</th>`).join("")}<th>Net</th>${D.low ? '<th data-tip="ZR 12-10, ultra low energy or fully electric building">Energy, 5%</th>' : ""}<th>ZFA</th></tr></thead><tbody>${D.rows.map(r => row(span(r), r, `<td>${r.n}</td>`)).join("")}${row("Whole building", D.total, `<td>${D.rows.reduce((t, r) => t + r.n, 0)}</td>`, ' class="sum"')}</tbody></table></div>`;
  }
  return { measure, table, COLS };
})();
globalThis.Deduct = Deduct;
