// Shared by lot, zoning, rules and feasibility. This file loads first. Drawing helpers run only in render().
const r3 = x => Math.round(x * 1000) / 1000;
const area = r => r3(Math.abs(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2));

ArYe.site = {
  r3, area,
  // Which way side k of a counter-clockwise outline looks, with the main street at the south.
  side(ring, k) { const a = ring[k], b = ring[(k + 1) % ring.length], x = b[1] - a[1], y = a[0] - b[0]; return Math.abs(x) > Math.abs(y) ? (x > 0 ? "E" : "W") : y > 0 ? "N" : "S"; },
  // The streets of a lot, once each, with the length of lot along them. Main street first.
  fronts({ ring, streets }) {
    const out = []; for (const t of streets) { const side = ArYe.site.side(ring, t.edge), a = ring[t.edge], b = ring[(t.edge + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), same = out.find(q => q.name === t.name && q.side === side); if (same) same.len = r3(same.len + len); else out.push({ ...t, side, len: r3(len) }); }
    const main = Math.max(...out.map(q => q.len)); return out.filter(q => q.len > 12 || q.len === main).sort((a, b) => (b.edge === 0) - (a.edge === 0));
  },
  // True when a street on the far side lies right behind the rectangle of a straight building.
  behind(boundary, t) { const B = ArYe.site.core(boundary), a = boundary.ring[t.edge], b = boundary.ring[(t.edge + 1) % boundary.ring.length]; return Math.max(a[1], b[1]) - B.y1 < 25 && Math.min(B.x1, Math.max(a[0], b[0])) - Math.max(B.x0, Math.min(a[0], b[0])) > (B.x1 - B.x0) * 0.4; },
  // Part of the lot area within so many feet of the streets that pass the test, 0 to 1.
  within({ ring, streets }, feet, test) {
    let rest = ring; for (const t of streets.filter(test)) { const a = ring[t.edge], b = ring[(t.edge + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), far = p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L - feet, out = [];
      rest.forEach((p, k) => { const q = rest[(k + 1) % rest.length], u = far(p), w = far(q); if (u >= 0) out.push(p); if ((u > 0 && w < 0) || (u < 0 && w > 0)) out.push([p[0] + (q[0] - p[0]) * u / (u - w), p[1] + (q[1] - p[1]) * u / (u - w)]); }); rest = out; if (!rest.length) return 1; }
    return 1 - area(rest) / area(ring);
  },
  // The rectangle one straight building can use: the lot itself when it is a rectangle, or the largest one inside, square to the main street.
  core({ ring }) {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), all = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    if (area(ring) > (all.x1 - all.x0) * (all.y1 - all.y0) * .9995) return all;
    const key = JSON.stringify(ring); if (this.last?.key === key) return this.last.box;
    const cut = [...new Set([...xs, ...Array.from({ length: 41 }, (_, k) => all.x0 + (all.x1 - all.x0) * k / 40)].map(r3))].sort((a, b) => a - b), band = x => { // lowest piece of the lot at x
      const y = ring.flatMap((p, k) => { const q = ring[(k + 1) % ring.length]; return (p[0] > x) !== (q[0] > x) ? [p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])] : []; }).sort((a, b) => a - b); return y.length ? [y[0], y[1]] : [0, 0]; };
    const lo = [], hi = []; for (let k = 0; k + 1 < cut.length; k++) { const a = band(cut[k] + .002), b = band(cut[k + 1] - .002); lo.push(Math.max(a[0], b[0])); hi.push(Math.min(a[1], b[1])); }
    let best = null; for (let a = 0; a < lo.length; a++) { let l = -1 / 0, h = 1 / 0; for (let b = a; b < lo.length; b++) { l = Math.max(l, lo[b]); h = Math.min(h, hi[b]); if (h <= l) break; const w = cut[b + 1] - cut[a], s = w * Math.min(h - l, 105) + (h - l) * .01; if (!best || s > best.s) best = { s, x0: cut[a], x1: cut[b + 1], y0: r3(l + .01), y1: r3(h - .01) }; } }
    this.last = { key, box: best || all }; return this.last.box;
  },
  // What the yards leave of that rectangle. null when nothing is left.
  buildable(boundary, s, above) {
    const B = ArYe.site.core(boundary), at = new Set(ArYe.site.fronts(boundary).filter(t => t.side !== "N" || ArYe.site.behind(boundary, t)).map(t => t.side)), front = s.front + (above ? s.upper : 0), inset = q => at.has(q) ? front : q === "N" ? s.rear : s.side;
    const x0 = r3(B.x0 + inset("W")), x1 = r3(B.x1 - inset("E")), y0 = r3(B.y0 + inset("S")), y1 = r3(B.y1 - (at.has("N") ? Math.max(front, s.rear) : s.rear));
    return x1 > x0 && y1 > y0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : null;
  },
  // Draws at real pixel size, so text never shrinks on a phone. Redraws when the width changes.
  fit(el, draw) {
    let last = 0;
    const go = () => { const w = Math.floor(el.clientWidth); if (w && w !== last) { last = w; el.innerHTML = draw(w); } };
    go();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(go).observe(el);
  },
  // box in feet, pad in pixels {l, r, t, b}. y grows upwards.
  sheet(W, box, pad, maxH, label) {
    const s = Math.min((W - pad.l - pad.r) / (box.x1 - box.x0), maxH / (box.y1 - box.y0)), H = (box.y1 - box.y0) * s + pad.t + pad.b;
    const left = pad.l + (W - pad.l - pad.r - (box.x1 - box.x0) * s) / 2, X = x => +(left + (x - box.x0) * s).toFixed(1), Y = y => +(pad.t + (box.y1 - y) * s).toFixed(1), out = [];
    const S = {
      X, Y, s,
      rect(x0, y0, x1, y1, o = {}) { out.push(`<rect x="${X(x0)}" y="${Y(y1)}" width="${Math.max(0, X(x1) - X(x0)).toFixed(1)}" height="${Math.max(0, Y(y0) - Y(y1)).toFixed(1)}" fill="${o.fill || "none"}" stroke="${o.stroke || "none"}" stroke-width="${o.sw || 1.5}"${o.dash ? ' stroke-dasharray="6 4"' : ""}/>`); return S; },
      line(x0, y0, x1, y1, o = {}) { out.push(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${o.stroke || "var(--ink)"}" stroke-width="${o.sw || 1.5}"${o.dash ? ' stroke-dasharray="6 4"' : ""}/>`); return S; },
      // dx, dy in pixels
      text(x, y, t, o = {}) { const px = (X(x) + (o.dx || 0)).toFixed(1), py = (Y(y) + (o.dy || 0) + 4.5).toFixed(1); out.push(`<text x="${px}" y="${py}" font-size="${o.fs || 13}" font-weight="${o.b ? 600 : 400}" text-anchor="${o.a || "middle"}"${o.turn ? ` transform="rotate(-90 ${px} ${(+py - 4.5).toFixed(1)})"` : ""} style="fill:${o.ink || "var(--ink)"}${o.halo ? ";paint-order:stroke;stroke:" + o.halo + ";stroke-width:5px" : ""}">${U.esc(t)}</text>`); return S; },
      // Dimension line with ticks, moved off pixels away from the points measured. t sits beside the line.
      dim(x0, y0, x1, y1, off, t) {
        const v = x0 === x1, ax = X(x0) + (v ? off : 0), ay = Y(y0) + (v ? 0 : off), bx = X(x1) + (v ? off : 0), by = Y(y1) + (v ? 0 : off), k = (x, y) => `M${x - 4} ${y + 4}L${x + 4} ${y - 4}`;
        out.push(`<path d="M${ax} ${ay}L${bx} ${by}${k(ax, ay)}${k(bx, by)}" fill="none" stroke="var(--soft)" stroke-width="1.2"/>`);
        const mx = ((ax + bx) / 2).toFixed(1), my = (ay + by) / 2, side = off < 0 ? -1 : 1;
        out.push(v ? `<text x="${+mx + side * 7}" y="${(my + 4.5).toFixed(1)}" font-size="13" text-anchor="${side < 0 ? "end" : "start"}">${U.esc(t)}</text>` : `<text x="${mx}" y="${(my + (side < 0 ? -7 : 17)).toFixed(1)}" font-size="13" text-anchor="middle">${U.esc(t)}</text>`);
        return S;
      },
      north(x, y) { out.push(`<g transform="translate(${x} ${y})"><path d="M0 14V-6M-5 1L0 -8L5 1" fill="none" stroke="var(--ink)" stroke-width="1.6"/><text y="-12" font-size="13" font-weight="600" text-anchor="middle">N</text></g>`); return S; },
      raw(x) { out.push(x); return S; },
      end: () => `<svg viewBox="0 0 ${W} ${H.toFixed(1)}" width="${W}" height="${H.toFixed(1)}" role="img" aria-label="${U.esc(label)}">${out.join("")}</svg>`
    };
    return S;
  },
  grid: "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:28px;align-items:start"
};

// An invented block. Same shape as the file written by tools/lot/nyc-lot (schema arye-site/1): feet, true orientation.
const SAMPLE = (() => {
  const b = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]], S = "South street", N = "North street", W = "West avenue", E = "East avenue", lots = [];
  const row = (y, north, list) => {
    let x = 0;
    list.forEach(([w, h, dep, district = "R7A"], k) => {
      const r = b(x, y, w, 100), ring = north ? [r[2], r[3], r[0], r[1]] : r, first = k === 0, last = k === list.length - 1, streets = [{ edge: 0, name: north ? N : S, width: 60 }];
      if (first) streets.push({ edge: north ? 1 : 3, name: W, width: 80 });
      if (last) streets.push({ edge: north ? 3 : 1, name: E, width: 80 });
      const id = (north ? "N" : "S") + (k + 1), g = 1.5;
      lots.push({ id, name: "Lot " + id, ring, streets, district, buildings: h ? [{ ring: north ? b(x + g, y + 100 - dep, w - 2 * g, dep) : b(x + g, y, w - 2 * g, dep), height: h, height_source: "invented" }] : [] });
      x += w;
    });
  };
  row(0, false, [[100, 65, 95], [50, 48, 70], [25, 35, 60], [25, 35, 58], [200, 0, 0], [50, 55, 70], [50, 42, 65], [100, 75, 95]]);
  row(100, true, [[100, 75, 90, "R8A"], [40, 45, 60], [40, 45, 62], [40, 38, 55], [80, 60, 65], [60, 55, 60], [40, 35, 55], [100, 62, 70], [100, 85, 95, "R8A"]]);
  lots.find(l => l.id === "S5").record = { ZoneDist1: "R7A", LotType: "5", SplitZone: "N", ResidFAR: 4, AffResFAR: 5.01, CommFAR: 0, FacilFAR: 4, ManuFAR: 0, TrnstZone: "Inner Transit Zone", MIH: "", version: "invented" };
  return { schema: "arye-site/1", label: "Sample block", note: "Invented block, not a real place", subject: "S5", lots, streets: [{ name: S, ring: b(-80, -60, 760, 60) }, { name: N, ring: b(-80, 200, 760, 60) }, { name: W, ring: b(-80, 0, 80, 200) }, { name: E, ring: b(600, 0, 80, 200) }] };
})();

ArYe.siteFile = {
  sample: SAMPLE,
  problem(s) {
    if (!s || s.schema !== "arye-site/1") return "This is not a lot file. Use the file written by the NYC lot reader.";
    const ring = r => Array.isArray(r) && r.length > 2 && r.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    if (!Array.isArray(s.lots) || !s.lots.length) return "The file has no lots.";
    if (new Set(s.lots.map(l => l.id)).size !== s.lots.length) return "Two lots in the file have the same id.";
    for (const l of s.lots) if (!ring(l.ring) || !Array.isArray(l.streets) || !(l.buildings || []).every(b => ring(b.ring) && Number.isFinite(b.height))) return `Lot ${l.id} is incomplete.`;
    const twice = r => r.some((p, k) => { const q = r[(k + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01; });
    for (const l of s.lots) {
      if (twice(l.ring) || turn(l.ring) <= 0) return `Lot ${l.id}: its outline repeats a point or runs clockwise.`;
      if (l.streets.some(t => !Number.isInteger(t.edge) || t.edge < 0 || t.edge >= l.ring.length)) return `Lot ${l.id}: a street is on a side the lot does not have.`;
      for (const b of l.buildings || []) if (twice(b.ring) || turn(b.ring) <= 0 || b.height <= 0) return `Lot ${l.id}: a building has a repeated point, a clockwise outline or no height.`;
    }
    return s.lots.some(l => l.id === s.subject) ? "" : "The file does not say which lot is the project.";
  },
  // Building outlines may arrive closed or clockwise. The shape is the same, so they are put in order, not refused.
  // City data also has buildings with no height or no area: they are left out, and never stop a lot from loading.
  clean(s) {
    const tidy = r => { let q = r.filter((p, k) => { const n = r[(k + 1) % r.length]; return Math.hypot(p[0] - n[0], p[1] - n[1]) >= 0.01; }); return turn(q) < 0 ? q.reverse() : q; };
    if (!Array.isArray(s?.lots)) return s; let left = 0; const shape = r => Array.isArray(r) && r.every(Array.isArray), good = b => { if (!shape(b?.ring)) return true; const ok = b.ring.length > 2 && area(b.ring) > 1 && b.height > 0; if (!ok) left++; return ok; };
    const lots = s.lots.filter(l => l.id === s.subject || !shape(l?.ring) || area(l.ring) > 1).map(l => ({ ...l, ...(l.id !== s.subject && shape(l.ring) && Array.isArray(l.streets) && !l.streets.length ? { ring: tidy(l.ring) } : {}), buildings: (l.buildings || []).map(b => shape(b?.ring) ? { ...b, ring: tidy(b.ring) } : b).filter(good) }));
    return { ...s, lots, ...(left ? { left } : {}) };
  },
  // Turns the site so the project's main street edge runs along x, with its first corner at 0,0.
  frame(lot) {
    const e = lot.streets[0]?.edge ?? 0, n = lot.ring.length, a = lot.ring[e], b = lot.ring[(e + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L;
    const to = p => [r3((p[0] - a[0]) * c + (p[1] - a[1]) * s) + 0, r3(-(p[0] - a[0]) * s + (p[1] - a[1]) * c) + 0];
    return { to, turn: r3(Math.atan2(s, c) * 180 / Math.PI), ring: [...lot.ring.slice(e), ...lot.ring.slice(0, e)].map(to), streets: lot.streets.map(t => ({ ...t, edge: (t.edge - e + n) % n })) };
  }
};
const turn = r => r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const kindOf = b => { const s = new Set(ArYe.site.fronts(b).map(t => t.side)), a = s.has("S") || s.has("N"), c = s.has("E") || s.has("W"); return a && c ? 3 : s.size > 1 ? 2 : 1; };
const onMap = i => i.source === "map", typed = i => i.source === "typed", chosen = i => i.site.lots.find(l => l.id === i.pick) || i.site.lots.find(l => l.id === i.site.subject);
let look = "3d"; // only how it is seen; not a decision
let city, refresh, current, takeSite; // the city map is drawn once and moved into each new drawing of the page

ArYe.stage("lot", {
  first: true, // the result goes above the decisions
  intro: "Find the lot on the map. Its boundary starts the project, and the buildings around it become the surroundings in Revit.",
  inputs: {
    source: { label: "Where the lot comes from", type: "select", options: [["map", "Choose it on the map"], ["typed", "Type the dimensions"]], value: "map" },
    site: { type: "hidden", value: SAMPLE },
    pick: { type: "hidden", value: SAMPLE.subject },
    reach: { label: "Surroundings to model, distance from the lot", unit: "ft", type: "number", min: 0, max: 600, step: 25, value: 300, show: onMap },
    width: { label: "Lot width, along South street", unit: "ft", type: "number", min: 50, max: 400, step: 0.5, value: 200, show: typed },
    depth: { label: "Lot depth", unit: "ft", type: "number", min: 80, max: 200, step: 0.5, value: 100, show: typed },
    kind: { label: "Lot type", type: "select", options: [["interior", "Interior: one street"], ["corner", "Corner: two streets"]], value: "interior", show: typed },
    street: { label: "South street width", unit: "ft", type: "number", min: 30, max: 150, step: 1, value: 60, show: typed },
    street2: { label: "East street width", unit: "ft", type: "number", min: 30, max: 150, step: 1, value: 60, show: i => typed(i) && i.kind === "corner" },
    district: { label: "Zoning district", type: "select", options: ["R6", "R6A", "R6B", "R7-1", "R7-2", "R7A", "R7D", "R7X", "R8", "R8A", "R8X"].map(d => [d, d]), value: "R7A", show: typed }
  },
  compute(v, i) {
    let ring, streets, district, surroundings = { buildings: [], turn: 0 }, checks = [], lotParts = [];
    if (typed(i)) {
      const w = r3(i.width), d = r3(i.depth);
      ring = [[0, 0], [w, 0], [w, d], [0, d]]; streets = [{ edge: 0, name: "South street", width: i.street }]; district = i.district;
      if (i.kind === "corner") streets.push({ edge: 1, name: "East street", width: i.street2 });
      checks.push({ rule: "Surroundings", measured: "None: dimensions were typed", limit: "", ok: null, source: "Choose the lot on the map to include them" });
    } else {
      const lot = chosen(i), f = ArYe.siteFile.frame(lot); ring = f.ring; streets = f.streets; district = lot.district || "missing"; lotParts = lot.record?.city?.district || [];
      const x0 = Math.min(...ring.map(p => p[0])) - i.reach, x1 = Math.max(...ring.map(p => p[0])) + i.reach, y0 = Math.min(...ring.map(p => p[1])) - i.reach, y1 = Math.max(...ring.map(p => p[1])) + i.reach;
      const near = i.site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ id: `${l.id}.${k + 1}`, lot: l.name, ring: b.ring.map(f.to), height: r3(b.height), height_source: b.height_source || "missing" }))).filter(b => b.ring.some(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1));
      surroundings = { buildings: near, turn: f.turn };
      const B = ArYe.site.core({ ring }), used = (B.x1 - B.x0) * (B.y1 - B.y0) / area(ring);
      checks.push({ rule: "One straight building can use the lot", measured: used > .995 ? "The whole lot" : `${U.n(used * 100)}% of it: a rectangle of ${U.n(B.x1 - B.x0)} x ${U.n(B.y1 - B.y0)} ft`, limit: "The rest needs a wing or a second building, not drawn here yet", ok: used > .95 ? true : null, source: "Measured on the boundary" });
      checks.push({ rule: "Existing building on the lot", measured: lot.buildings?.length ? `${lot.buildings.length}, to be demolished` : "None in the file", limit: "", ok: null, source: "The team confirms" });
      const guess = near.filter(b => b.height_source === "estimated").length;
      if (near.length) checks.push({ rule: "Heights of surrounding buildings", measured: `${near.length} buildings, ${guess} with estimated height`, limit: "", ok: null, source: i.site.note });
    }
    const a = area(ring), told = typed(i) ? 0 : chosen(i).recorded_area;
    checks.push({ rule: "Lot area matches the record", measured: U.n(a, 1) + " sf", limit: told ? U.n(told, 1) + " sf, within 1%" : typed(i) ? "No recorded area to compare with" : "No recorded area in the file", ok: told ? Math.abs(a - told) <= told * 0.01 : null, source: typed(i) ? "Width x depth, typed here" : i.site.note },
      { rule: "Boundary matches the survey", measured: "No survey loaded", limit: "", ok: null, source: "The team confirms" },
      { rule: "District, and that the lot is not split between two", measured: lotParts.length > 1 ? lotParts.map(p => `${p.name} ${U.n(p.share * 100)}%`).join(", ") : district, limit: "One district", ok: lotParts.length === 1 ? true : null, source: City.word(chosen(i).record?.city) || "Zoning map, to verify" });
    return { boundary: { ring, streets }, lot_area: a, district, surroundings, record: typed(i) ? null : chosen(i).record || null, checks };
  },
  revit(v, i, out) {
    return [
      { op: "line", id: "lot.boundary", style: "property", ring: out.boundary.ring },
      { op: "param", id: "lot.area", target: "project", name: "Lot area", value: out.lot_area },
      { op: "param", id: "lot.district", target: "project", name: "Zoning district", value: out.district },
      { op: "param", id: "lot.turn", target: "project", name: "Rotation from true orientation (degrees)", value: out.surroundings.turn },
      ...out.surroundings.buildings.map(b => ({ op: "mass", id: `lot.context.${b.id}`, name: `Existing building, ${b.lot}`, ring: b.ring, z0: 0, z1: b.height }))
    ];
  },
  render(el, ctx) {
    const { i, out, set } = ctx, big = `<p><b style="font-size:22px">${U.n(out.lot_area, 0)} sf</b> in ${U.esc(out.district)}, ${{ 1: "interior", 2: "through", 3: "corner" }[kindOf(out.boundary)]} lot on ${ArYe.site.fronts(out.boundary).map(t => U.esc(t.name)).filter((n, k, all) => all.indexOf(n) === k).join(" and ")}.</p>`;
    if (typed(i)) {
      el.innerHTML = big + `<div style="margin-top:14px"></div>`;
      return ArYe.site.fit(el.children[1], W => {
        const w = i.width, d = i.depth, S = ArYe.site.sheet(W, { x0: 0, x1: w + (i.kind === "corner" ? i.street2 : 0), y0: -i.street, y1: d }, { l: 70, r: 6, t: 32, b: 4 }, 460, `Lot plan, ${w} by ${d} feet`);
        S.rect(0, -i.street, w, 0, { fill: "var(--fill)" }).text(w / 2, -i.street / 2, `South street, ${i.street} ft`);
        if (i.kind === "corner") S.rect(w, -i.street, w + i.street2, d, { fill: "var(--fill)" }).text(w + i.street2 / 2, d / 2, `East street, ${i.street2} ft`, { turn: 1 });
        return S.rect(0, 0, w, d, { fill: "var(--bg)", stroke: "var(--unit)", sw: 2.5 }).text(w / 2, d / 2, U.n(out.lot_area) + " sf", { fs: 17, b: 1 }).dim(0, d, w, d, -8, U.n(w, 1) + " ft").dim(0, 0, 0, d, -8, U.n(d, 1) + " ft").end();
      });
    }
    const site = i.site, lot = chosen(i), n = out.surroundings.buildings.length;
    el.innerHTML = `<div data-city></div><div style="margin-top:26px">${big}</div><div class="bar"><button class="btn" data-look="3d" aria-pressed="${look === "3d"}">3D</button><button class="btn" data-look="plan" aria-pressed="${look === "plan"}">Plan</button><label>Project lot <select data-lot-list class="btn">${site.lots.map(l => `<option value="${U.esc(l.id)}"${l === lot ? " selected" : ""}>${U.esc(l.name)}, ${U.n(area(l.ring))} sf</option>`).join("")}</select></label></div>
      <div data-map style="margin-top:12px;border:1px solid var(--line);overflow:hidden"></div>
      <div class="legend"><span><i style="background:var(--bg);border:2px solid var(--unit)"></i>Project lot</span><span><i style="background:var(--mass2)"></i>Goes to Revit: ${n} building${n === 1 ? "" : "s"}</span><span><i style="background:var(--fill);border:1px solid var(--soft)"></i>Too far, left out</span></div>${site.left ? `<p class="note">${site.left} neighboring building${site.left > 1 ? "s have" : " has"} no height or outline in the city data, so ${site.left > 1 ? "they are" : "it is"} not drawn.</p>` : ""}
      <p class="note">Tap a neighbor to choose it instead. ${U.esc(site.label)}: ${U.esc(site.note)}.</p>
      <details><summary>Load a lot file, or the sample</summary><p>For a file written by the NYC lot reader. The file stays in this page.</p><div class="bar"><input type="file" accept=".json,application/json" aria-label="Lot file"><button class="btn" data-sample>Use the sample block</button></div><p class="bad" role="alert" data-err></p></details>`;
    const near = new Set(out.surroundings.buildings.map(b => b.id)), map = el.querySelector("[data-map]");
    const paint = () => {
      const flat = look === "plan", P = (x, y, z = 0) => flat ? [x, -y] : [.87 * x + .5 * y, .3 * x - .45 * y - z], pg = (pts, fill, o = "") => `<polygon points="${pts.map(p => p.map(n => n.toFixed(1)).join()).join(" ")}" fill="${fill}" stroke-linejoin="round" vector-effect="non-scaling-stroke" ${o}/>`, all = [], put = a => (all.push(...a), a), G = r => put(r.map(p => P(...p)));
      const mid = r => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length], far = r => .5 * mid(r)[0] - .87 * mid(r)[1];
      const ground = (site.streets || []).map(t => pg(G(t.ring), "var(--bg)")).join("") + site.lots.map(l => pg(G(l.ring), l === lot ? "var(--bg)" : "var(--fill)", `data-lot="${U.esc(l.id)}" style="cursor:pointer" stroke="${l === lot ? "var(--unit)" : "var(--line)"}" stroke-width="${l === lot ? 4 : 1}"`)).join("");
      const blocks = site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ l, b, f: near.has(`${l.id}.${k + 1}`) ? "var(--mass2)" : "var(--fill)" }))).sort((a, b) => far(a.b.ring) - far(b.b.ring)).map(({ l, b, f }) => {
        const r = b.ring, st = 'stroke="var(--ink)" stroke-width="1"';
        const walls = flat ? "" : r.map((a, k) => [a, r[(k + 1) % r.length]]).filter(([a, q]) => (q[1] - a[1]) * .5 + (q[0] - a[0]) * .87 > 0).map(([a, q]) => { const w = put([P(...a), P(...q), P(...q, b.height), P(...a, b.height)]); return pg(w, f, st) + pg(w, "var(--ink)", `opacity="${q[1] - a[1] > Math.abs(q[0] - a[0]) ? .28 : .12}"`); }).join("");
        const front = !flat && far(r) > far(lot.ring) + 1; return `<g data-lot="${U.esc(l.id)}" style="cursor:pointer"${front ? ' opacity=".45"' : ""}><title>${U.esc(l.name)}, building ${U.n(b.height)} ft high (${U.esc(b.height_source || "missing")})</title>${walls}${pg(put(r.map(p => P(...p, flat ? 0 : b.height))), f, st)}</g>`;
      }).join("");
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, px = Math.max(280, map.clientWidth), fs = 13 * w / px;
      const tag = (p, t, b) => `<text x="${p[0].toFixed(1)}" y="${(p[1] + fs / 3).toFixed(1)}" font-size="${(b ? fs * 1.1 : fs).toFixed(1)}" text-anchor="middle" ${b ? 'font-weight="600"' : ""} style="pointer-events:none;paint-order:stroke;stroke:var(--${b ? "bg" : "bg"});stroke-width:${(fs / 3).toFixed(1)}px">${U.esc(t)}</text>`;
      const names = (site.streets || []).filter(t => { const a = t.ring.map(p => p[0]), b = t.ring.map(p => p[1]); return Math.max(...a) - Math.min(...a) > (Math.max(...b) - Math.min(...b)) || flat; }).sort((a, b) => area(b.ring) - area(a.ring)).filter((t, k, all) => all.findIndex(q => q.name === t.name) === k).map(t => [P(...mid(t.ring)), t.name]).filter(([p]) => { const q = P(...mid(lot.ring)); return Math.abs(p[1] - q[1]) > 1.5 * fs || Math.abs(p[0] - q[0]) > 7 * fs; }).map(t => tag(...t)).join("");
      map.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" style="width:100%" role="img" aria-label="Block with ${site.lots.length} lots; ${U.esc(lot.name)} is the project">${ground}${names}${blocks}${tag(P(...mid(lot.ring)), U.n(out.lot_area) + " sf", 1)}</svg>`;
    };
    paint();
    const pick = id => id && id !== lot.id && set("pick", id, "Another lot chosen");
    map.onclick = e => pick(e.target.closest("[data-lot]")?.dataset.lot);
    el.querySelector("[data-lot-list]").onchange = e => { e.stopPropagation(); pick(e.target.value); };
    el.querySelectorAll("[data-look]").forEach(b => b.onclick = () => { look = b.dataset.look; el.querySelectorAll("[data-look]").forEach(q => q.setAttribute("aria-pressed", q === b)); paint(); });
    const open = q => { const s = ArYe.siteFile.clean(q), bad = ArYe.siteFile.problem(s); if (bad) { el.querySelector("[data-err]").textContent = bad; return bad; } set({ site: s, pick: s.subject }, `Project lot: ${s.lots.find(l => l.id === s.subject)?.name || "new block"}`); };
    current = () => i.pick; takeSite = open;
    const slot = el.querySelector("[data-city]"); slot.parentNode.classList.add("waits"); if (city) { slot.append(city); refresh?.(); } else { slot.append(city = document.createElement("div")); refresh = CityMap.open(city, { chosen: () => current(), use: s => takeSite(s), ask: q => document.dispatchEvent(new CustomEvent("arye-ask", { detail: q })) }); }
    el.querySelector("[data-sample]").onclick = () => open(SAMPLE);
    el.querySelector("[type=file]").onchange = async e => { e.stopPropagation(); try { open(JSON.parse(await e.target.files[0].text())); } catch { el.querySelector("[data-err]").textContent = "The file could not be read. Use the file written by the NYC lot reader."; } };
  }
});
