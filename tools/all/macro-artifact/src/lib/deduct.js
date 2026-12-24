// Floor area deductions measured on the plans, floor by floor, in the order the office uses: gross, wet walls, ground floor
// rooms, half of the corridor, laundry closets, trash, and last 5% of the net for an ultra low energy building. Pure.
const Deduct = (() => {
  const WET = 1, KIND = { laundry: "amenity", "common-W": "amenity", "common-E": "amenity", bikes: "bikes", meters: "mech" };
  const COLS = [["shafts", "Wet walls", "ZR 12-10, 1 ft along each bath"], ["amenity", "Amenities", "ZR 23-231, up to 5% of the residential floor area"], ["bikes", "Bikes", "ZR 25-80 and on, to verify"], ["corridor", "Corridor, 50%", "ZR 23-232, 100 ft or less from the elevator to the last door"], ["mech", "Mechanical", "ZR 12-10, laundry closets and meter room"], ["refuse", "Trash", "ZR 23-233, 3 sf a unit"]];
  const areaOf = r => r.pieces ? Math.abs(Outline.area(r.pieces)) : r.w * r.d;
  // A corridor that ends at a home of three bedrooms takes the other half too: ZR 23-232 (a) and (b) can be combined. Only on
  // plans that came from a drawing, where the door and the end of the corridor are the real ones.
  const ends3 = (q, U) => !!q.outline && U.some(u => u.type === "br3" && u.drawn && u.outline.some((a, k) => { const b = u.outline[(k + 1) % u.outline.length]; return Math.abs(a[0] - b[0]) < 0.3 && [q.x, q.x + q.w].some(x => Math.abs(a[0] - x) < 1) && Math.min(Math.max(a[1], b[1]), q.y + q.d) - Math.max(Math.min(a[1], b[1]), q.y) > q.d / 2; }));
  // floors: [{ from, to, gross }] as Blocking gives them. low = ultra low energy or fully electric building.
  // o = the rates of Massing, all editable: sf for a laundry closet, sf of trash for a unit, and percentages.
  function measure(v, low, o = {}) {
    const { laundry = 8, trash = 3, hall = 50, hall3 = 100, common = 5 } = o;
    const F = v.units?.floors || [], rows = []; if (!F.length) return null; const rooms = v.units.rooms || [], corridor = v.units.corridor;
    for (const p of v.typical_floors) {
      const f = F.find(q => q.type_id === p.id) || { units: [] }, n = p.to - p.from + 1, r = { from: p.from, to: p.to, n, gross: p.gross, units: f.units.length, shafts: 0, amenity: 0, bikes: 0, corridor: 0, mech: 0 }, lanes = [f.corridor || corridor, ...(v.units.wings || []).map(q => q.corridor)].filter(Boolean);
      for (const u of f.units) if (u.drawn) r.shafts += u.drawn.wet.reduce((t, q) => t + Drawn.area(q), 0); // as the drawing has them
      for (const u of f.units) for (const q of Rooms.of(u, v.unit_types?.units?.[f.type_id + "." + u.id]?.id).rooms) { if (q.kind === "bath" && !u.drawn) r.shafts += Math.max(q.along, q.deep) * WET; if (q.name === "W/D") r.mech += q.area; else if (q.name === "Laundry") r.mech += Math.min(q.area, laundry); }
      for (const q of rooms) if (q.from <= p.from && q.to >= p.to && (q.use ?? KIND[q.id])) r[q.use ?? KIND[q.id]] += q.net ?? areaOf(q);
      r.full = lanes.some(q => ends3(q, f.units)); r.corridor = r.corridor * hall / 100 + lanes.reduce((t, q) => t + (q.outline ? q.net : q.w * q.d) * (ends3(q, f.units) ? hall3 : hall) / 100, 0); r.refuse = trash * f.units.length; rows.push(r);
    }
    const sum = k => rows.reduce((t, r) => t + r[k] * r.n, 0), gross = sum("gross"), before = gross - ["shafts", "corridor", "mech", "refuse", "bikes"].reduce((t, k) => t + sum(k), 0), part = common / 100 * (low ? 0.95 : 1), cap = before * part / (1 + part), // 5% of what is left after every deduction, the energy one too
      am = sum("amenity"), kept = am > cap ? cap / am : 1;
    for (const r of rows) { r.amenity *= kept; r.net = r.gross - COLS.reduce((t, c) => t + r[c[0]], 0); r.energy = low ? r.net * 0.05 : 0; r.zfa = r.net - r.energy; }
    const total = Object.fromEntries(["gross", ...COLS.map(c => c[0]), "net", "energy", "zfa", "units"].map(k => [k, sum(k)]));
    return { rows, total, low: !!low, hall, hall3, full: rows.some(r => r.full), share: total.zfa / total.gross * 100, inside: F.reduce((t, f) => t + f.units.reduce((a, u) => a + u.net, 0) * (f.to - f.from + 1), 0) / gross * 100, capped: kept < 1 };
  }
  const span = r => r.from === r.to ? `Floor ${r.from}` : `Floors ${r.from} to ${r.to}`;
  function table(D, U) {
    const cell = x => `<td>${Math.round(x) ? U.n(x) : ""}</td>`, C = COLS.filter(c => Math.round(D.total[c[0]])), row = (name, r, k, cls = "") => `<tr${cls}><td>${name}</td>${k}${cell(r.gross)}${C.map(c => cell(r[c[0]])).join("")}${cell(r.net)}${D.low ? cell(r.energy) : ""}<td><b>${U.n(r.zfa)}</b></td></tr>`;
    return `<div class="scroll"><table class="num1 deduct"><thead><tr><th>One floor, sf</th><th>Floors</th><th>Gross</th>${C.map(c => `<th data-tip="${c[0] === "corridor" && D.full && D.hall3 !== D.hall ? c[2] + `. ${D.hall3}% where it ends at a home of 3 bedrooms` : c[2]}">${c[0] === "corridor" ? `Corridor, ${D.hall}${D.full && D.hall3 !== D.hall ? ` or ${D.hall3}` : ""}%` : c[1]}</th>`).join("")}<th>Net</th>${D.low ? '<th data-tip="ZR 12-10, ultra low energy or fully electric building">Energy, 5%</th>' : ""}<th>ZFA</th></tr></thead><tbody>${D.rows.map(r => row(span(r), r, `<td>${r.n}</td>`)).join("")}${row("Whole building", D.total, `<td>${D.rows.reduce((t, r) => t + r.n, 0)}</td>`, ' class="sum"')}</tbody></table></div>`;
  }
  return { measure, table, COLS };
})();
globalThis.Deduct = Deduct;
