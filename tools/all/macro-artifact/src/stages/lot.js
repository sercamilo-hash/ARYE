// Shared by lot, zoning, rules and feasibility. This file loads first. Drawing helpers run only in render().
const r3 = x => Math.round(x * 1000) / 1000;
const area = r => r3(Math.abs(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2));

ArYe.site = {
  r3, area,
  // What the yards leave of a rectangular lot (edges: 0 south, 1 east, 2 north, 3 west). null when nothing is left.
  buildable(boundary, s, above) {
    const xs = boundary.ring.map(p => p[0]), ys = boundary.ring.map(p => p[1]), street = n => boundary.streets.some(t => t.edge === n);
    const front = s.front + (above ? s.upper : 0), inset = [0, 1, 2, 3].map(n => street(n) ? front : n === 2 ? s.rear : s.side);
    const x0 = r3(Math.min(...xs) + inset[3]), x1 = r3(Math.max(...xs) - inset[1]), y0 = r3(Math.min(...ys) + inset[0]), y1 = r3(Math.max(...ys) - inset[2]);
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
  clean(s) {
    const tidy = r => { let q = r.filter((p, k) => { const n = r[(k + 1) % r.length]; return Math.hypot(p[0] - n[0], p[1] - n[1]) >= 0.01; }); return turn(q) < 0 ? q.reverse() : q; };
    return Array.isArray(s?.lots) ? { ...s, lots: s.lots.map(l => ({ ...l, buildings: (l.buildings || []).map(b => Array.isArray(b?.ring) && b.ring.every(Array.isArray) ? { ...b, ring: tidy(b.ring) } : b) })) } : s;
  },
  // Turns the site so the project's main street edge runs along x, with its first corner at 0,0.
  frame(lot) {
    const e = lot.streets[0]?.edge ?? 0, n = lot.ring.length, a = lot.ring[e], b = lot.ring[(e + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L;
    const to = p => [r3((p[0] - a[0]) * c + (p[1] - a[1]) * s) + 0, r3(-(p[0] - a[0]) * s + (p[1] - a[1]) * c) + 0];
    return { to, turn: r3(Math.atan2(s, c) * 180 / Math.PI), ring: [...lot.ring.slice(e), ...lot.ring.slice(0, e)].map(to), streets: lot.streets.map(t => ({ ...t, edge: (t.edge - e + n) % n })) };
  }
};
const turn = r => r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const onMap = i => i.source === "map", typed = i => i.source === "typed", chosen = i => i.site.lots.find(l => l.id === i.pick) || i.site.lots.find(l => l.id === i.site.subject);
let look = "3d"; // only how it is seen; not a decision

ArYe.stage("lot", {
  intro: "Choose the lot on the block. Its boundary starts the project, and the buildings around it become the surroundings in Revit.",
  inputs: {
    source: { label: "Where the lot comes from", type: "select", options: [["map", "Choose it on the block"], ["typed", "Type the dimensions"]], value: "map" },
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
    let ring, streets, district, surroundings = { buildings: [], turn: 0 }, checks = [];
    if (typed(i)) {
      const w = r3(i.width), d = r3(i.depth);
      ring = [[0, 0], [w, 0], [w, d], [0, d]]; streets = [{ edge: 0, name: "South street", width: i.street }]; district = i.district;
      if (i.kind === "corner") streets.push({ edge: 1, name: "East street", width: i.street2 });
      checks.push({ rule: "Surroundings", measured: "None: dimensions were typed", limit: "", ok: null, source: "Choose the lot on the block to include them" });
    } else {
      const lot = chosen(i), f = ArYe.siteFile.frame(lot); ring = f.ring; streets = f.streets; district = lot.district || "missing";
      const x0 = Math.min(...ring.map(p => p[0])) - i.reach, x1 = Math.max(...ring.map(p => p[0])) + i.reach, y0 = Math.min(...ring.map(p => p[1])) - i.reach, y1 = Math.max(...ring.map(p => p[1])) + i.reach;
      const near = i.site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ id: `${l.id}.${k + 1}`, lot: l.name, ring: b.ring.map(f.to), height: r3(b.height), height_source: b.height_source || "missing" }))).filter(b => b.ring.some(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1));
      surroundings = { buildings: near, turn: f.turn };
      const sq = ring.length === 4 && ring.every((p, k) => { const a = ring[(k + 3) % 4], b = ring[(k + 1) % 4], u = [a[0] - p[0], a[1] - p[1]], w = [b[0] - p[0], b[1] - p[1]]; return Math.abs((u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w))) < 0.02; });
      checks.push({ rule: "Lot is a rectangle", measured: sq ? "4 square corners" : `${ring.length} corners, or not square`, limit: "Later stages only work with rectangles today", ok: sq, source: "Measured on the boundary" });
      checks.push({ rule: "Existing building on the lot", measured: lot.buildings?.length ? `${lot.buildings.length}, to be demolished` : "None in the file", limit: "", ok: null, source: "The team confirms" });
      const guess = near.filter(b => b.height_source === "estimated").length;
      if (near.length) checks.push({ rule: "Heights of surrounding buildings", measured: `${near.length} buildings, ${guess} with estimated height`, limit: "", ok: null, source: i.site.note });
    }
    const a = area(ring), told = typed(i) ? 0 : chosen(i).recorded_area;
    checks.push({ rule: "Lot area matches the record", measured: U.n(a, 1) + " sf", limit: told ? U.n(told, 1) + " sf, within 1%" : typed(i) ? "No recorded area to compare with" : "No recorded area in the file", ok: told ? Math.abs(a - told) <= told * 0.01 : null, source: typed(i) ? "Width x depth, typed here" : i.site.note },
      { rule: "Boundary matches the survey", measured: "No survey loaded", limit: "", ok: null, source: "The team confirms" },
      { rule: "District, and that the lot is not split between two", measured: district, limit: "", ok: null, source: "Zoning map, to verify" });
    return { boundary: { ring, streets }, lot_area: a, district, surroundings, checks };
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
    const { i, out, set } = ctx, big = `<p><b style="font-size:22px">${U.n(out.lot_area, 0)} sf</b> in ${U.esc(out.district)}, ${out.boundary.streets.length > 1 ? "corner lot on " : "interior lot on "}${out.boundary.streets.map(t => U.esc(t.name)).join(" and ")}.</p>`;
    if (typed(i)) {
      el.innerHTML = big + `<div style="margin-top:14px"></div>`;
      return ArYe.site.fit(el.children[1], W => {
        const w = i.width, d = i.depth, S = ArYe.site.sheet(W, { x0: 0, x1: w + (i.kind === "corner" ? i.street2 : 0), y0: -i.street, y1: d }, { l: 70, r: 6, t: 32, b: 4 }, 460, `Lot plan, ${w} by ${d} feet`);
        S.rect(0, -i.street, w, 0, { fill: "var(--fill)" }).text(w / 2, -i.street / 2, `South street, ${i.street} ft`);
        if (i.kind === "corner") S.rect(w, -i.street, w + i.street2, d, { fill: "var(--fill)" }).text(w + i.street2 / 2, d / 2, `East street, ${i.street2} ft`, { turn: 1 });
        return S.rect(0, 0, w, d, { fill: "var(--studio)", stroke: "var(--blue)", sw: 3 }).text(w / 2, d / 2, U.n(out.lot_area) + " sf", { fs: 17, b: 1 }).dim(0, d, w, d, -8, U.n(w, 1) + " ft").dim(0, 0, 0, d, -8, U.n(d, 1) + " ft").end();
      });
    }
    const site = i.site, lot = chosen(i), n = out.surroundings.buildings.length;
    el.innerHTML = big + `<div class="bar"><button class="btn" data-look="3d" aria-pressed="${look === "3d"}">3D</button><button class="btn" data-look="plan" aria-pressed="${look === "plan"}">Plan</button><label>Project lot <select data-lot-list class="btn">${site.lots.map(l => `<option value="${U.esc(l.id)}"${l === lot ? " selected" : ""}>${U.esc(l.name)}, ${U.n(area(l.ring))} sf</option>`).join("")}</select></label></div>
      <div data-map style="margin-top:12px;border:1.5px solid var(--line);border-radius:12px;overflow:hidden;background:var(--fill)"></div>
      <div class="legend"><span><i style="background:var(--studio);border:2px solid var(--blue)"></i>Project lot</span><span><i style="background:var(--mass2)"></i>Goes to Revit: ${n} building${n === 1 ? "" : "s"}</span><span><i style="background:var(--fill);border:1px solid var(--soft)"></i>Too far, left out</span></div>
      <p class="note">Tap any lot to choose it. ${U.esc(site.label)}: ${U.esc(site.note)}.</p>
      <details><summary>Load a real lot</summary><p>Run the NYC lot reader with an address or BBL, then open the file it writes. It brings the boundary, the neighbours and the building heights. The file stays in this page.</p><div class="bar"><input type="file" accept=".json,application/json" aria-label="Lot file"><button class="btn" data-sample>Use the sample block</button></div><p class="bad" role="alert" data-err></p></details>`;
    const near = new Set(out.surroundings.buildings.map(b => b.id)), map = el.querySelector("[data-map]");
    const paint = () => {
      const flat = look === "plan", P = (x, y, z = 0) => flat ? [x, -y] : [.87 * x + .5 * y, .3 * x - .45 * y - z], pg = (pts, fill, o = "") => `<polygon points="${pts.map(p => p.map(n => n.toFixed(1)).join()).join(" ")}" fill="${fill}" stroke-linejoin="round" vector-effect="non-scaling-stroke" ${o}/>`, all = [], put = a => (all.push(...a), a), G = r => put(r.map(p => P(...p)));
      const mid = r => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length], far = r => .5 * mid(r)[0] - .87 * mid(r)[1];
      const ground = (site.streets || []).map(t => pg(G(t.ring), "var(--bg)")).join("") + site.lots.map(l => pg(G(l.ring), l === lot ? "var(--studio)" : "var(--fill)", `data-lot="${U.esc(l.id)}" style="cursor:pointer" stroke="${l === lot ? "var(--blue)" : "var(--soft)"}" stroke-width="${l === lot ? 4 : 1}"`)).join("");
      const blocks = site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ l, b, f: near.has(`${l.id}.${k + 1}`) ? "var(--mass2)" : "var(--fill)" }))).sort((a, b) => far(a.b.ring) - far(b.b.ring)).map(({ l, b, f }) => {
        const r = b.ring, st = 'stroke="var(--ink)" stroke-width="1"';
        const walls = flat ? "" : r.map((a, k) => [a, r[(k + 1) % r.length]]).filter(([a, q]) => (q[1] - a[1]) * .5 + (q[0] - a[0]) * .87 > 0).map(([a, q]) => { const w = put([P(...a), P(...q), P(...q, b.height), P(...a, b.height)]); return pg(w, f, st) + pg(w, "var(--ink)", `opacity="${q[1] - a[1] > Math.abs(q[0] - a[0]) ? .28 : .12}"`); }).join("");
        const front = !flat && far(r) > far(lot.ring) + 1; return `<g data-lot="${U.esc(l.id)}" style="cursor:pointer"${front ? ' opacity=".45"' : ""}><title>${U.esc(l.name)}, building ${U.n(b.height)} ft high (${U.esc(b.height_source || "missing")})</title>${walls}${pg(put(r.map(p => P(...p, flat ? 0 : b.height))), f, st)}</g>`;
      }).join("");
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, px = Math.max(280, map.clientWidth), fs = 13 * w / px;
      const tag = (p, t, b) => `<text x="${p[0].toFixed(1)}" y="${(p[1] + fs / 3).toFixed(1)}" font-size="${(b ? fs * 1.1 : fs).toFixed(1)}" text-anchor="middle" ${b ? 'font-weight="600"' : ""} style="pointer-events:none;paint-order:stroke;stroke:var(--${b ? "studio" : "bg"});stroke-width:${(fs / 3).toFixed(1)}px">${U.esc(t)}</text>`;
      const names = (site.streets || []).filter(t => { const a = t.ring.map(p => p[0]), b = t.ring.map(p => p[1]); return Math.max(...a) - Math.min(...a) > (Math.max(...b) - Math.min(...b)) || flat; }).sort((a, b) => area(b.ring) - area(a.ring)).filter((t, k, all) => all.findIndex(q => q.name === t.name) === k).map(t => [P(...mid(t.ring)), t.name]).filter(([p]) => { const q = P(...mid(lot.ring)); return Math.abs(p[1] - q[1]) > 1.5 * fs || Math.abs(p[0] - q[0]) > 7 * fs; }).map(t => tag(...t)).join("");
      map.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" style="width:100%" role="img" aria-label="Block with ${site.lots.length} lots; ${U.esc(lot.name)} is the project">${ground}${names}${blocks}${tag(P(...mid(lot.ring)), U.n(out.lot_area) + " sf", 1)}</svg>`;
    };
    paint();
    const pick = id => id && id !== lot.id && set("pick", id, "Another lot chosen");
    map.onclick = e => pick(e.target.closest("[data-lot]")?.dataset.lot);
    el.querySelector("[data-lot-list]").onchange = e => { e.stopPropagation(); pick(e.target.value); };
    el.querySelectorAll("[data-look]").forEach(b => b.onclick = () => { look = b.dataset.look; el.querySelectorAll("[data-look]").forEach(q => q.setAttribute("aria-pressed", q === b)); paint(); });
    const open = q => { const s = ArYe.siteFile.clean(q), bad = ArYe.siteFile.problem(s); if (bad) return el.querySelector("[data-err]").textContent = bad; set({ site: s, pick: s.subject }, "New block loaded"); };
    el.querySelector("[data-sample]").onclick = () => open(SAMPLE);
    el.querySelector("[type=file]").onchange = async e => { e.stopPropagation(); try { open(JSON.parse(await e.target.files[0].text())); } catch { el.querySelector("[data-err]").textContent = "The file could not be read. Use the file written by the NYC lot reader."; } };
  }
});
