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
  within({ ring, streets }, feet, test, part = ring) {
    let rest = part; for (const t of streets.filter(test)) { const a = ring[t.edge], b = ring[(t.edge + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), far = p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L - feet, out = [];
      rest.forEach((p, k) => { const q = rest[(k + 1) % rest.length], u = far(p), w = far(q); if (u >= 0) out.push(p); if ((u > 0 && w < 0) || (u < 0 && w > 0)) out.push([p[0] + (q[0] - p[0]) * u / (u - w), p[1] + (q[1] - p[1]) * u / (u - w)]); }); rest = out; if (!rest.length) return 1; }
    return 1 - area(rest) / area(part);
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
// The tax lots of the zoning lot, each with its role, and the new buildings on the ground to develop.
function lotsPanel(box, { i, out, set, all, say }) {
  const lot = chosen(i), P = lot.parts || [], T = ZoningLot.parts(lot, i), Z = ZoningLot.of(i, lot), n = ZoningLot.count(i), e = U.esc, L = out.zoning_lot, deal = all?.zoning?.deal, mine = all?.massing?.sum;
  const others = Object.values(i.masses || {}), drawn = others.reduce((a, m) => a + m.zfa, mine?.zfa || 0), homes = others.reduce((a, m) => a + m.units, all?.blocking?.units?.totals?.all || 0);
  const Q = ZoningLot.size(i, lot), role = (id, o) => ({ ...i.roles, [id]: { ...i.roles?.[id], ...o } }), num = (label, at, x, unit, o = "") => `<label><span>${label}</span><input type="number" inputmode="decimal" ${at} value="${x}" ${o}><em>${unit}</em></label>`;
  const areaOf = id => { const q = Q.lots.find(l => l.id === id); return num(q.survey ? `Lot area, survey. City: ${U.n(q.city)} sf` : "Lot area, type the survey's", `data-tax="${id}" data-k="area" min="100" step="1"`, Math.round(q.survey || q.city), "sf"); };
  // The building already on the development lot: taken down, or kept beside the new one.
  const staysOf = (id, built) => { const has = built === undefined ? lot.buildings?.length : built, k = i.roles?.[id]?.stays, p = k && Z?.tax.find(q => q.stays && (q.id === id || !T)); return has ? `<div class="bar"><span>Existing building</span><span class="sp"></span><span class="vals" role="group" aria-label="Existing building"><button type="button" class="btn" data-stays="" data-id="${id}" aria-pressed="${!k}">Demolish</button><button type="button" class="btn" data-stays="1" data-id="${id}" aria-pressed="${!!k}">Stays</button></span></div>${p ? `<div class="fields">${num("Existing zoning floor area", `data-tax="${id}" data-k="zfa" min="0" step="1"`, p.zfa, "sf") + num("Existing units", `data-tax="${id}" data-k="units" min="0" step="1"`, p.units, "")}</div>` : ""}` : ""; };
  const taxes = T ? `<h2>Tax lots</h2><div class="taxes">${T.map(p => `<div class="tax"><div class="bar"><b>Lot ${e(p.no)}</b><span class="sp"></span><span class="vals" role="group" aria-label="Lot ${e(p.no)}"><button type="button" class="btn" data-role="${p.id}" data-to="new" aria-pressed="${!p.built}"><i class="new"></i>Development</button><button type="button" class="btn" data-role="${p.id}" data-to="built" aria-pressed="${p.built}"><i class="built"></i>Zoning lot</button></span></div>
      <div class="fields">${areaOf(p.id)}${p.built ? num("Existing zoning floor area", `data-tax="${p.id}" data-k="zfa" min="0" step="1"`, p.zfa, "sf") + num("Existing units", `data-tax="${p.id}" data-k="units" min="0" step="1"`, p.units, "") + num("Ground it covers", `data-tax="${p.id}" data-k="foot" min="0" step="1"`, Math.round(p.footprint), "sf") : ""}</div>${p.built && p.source !== "typed" ? `<p class="warnline">${p.source === "record" ? "Gross area of the city record" : "Estimated from the outline and height"}. Type the zoning floor area of the survey.</p>` : ""}${p.built ? "" : staysOf(p.id, p.buildings.length)}</div>`).join("")}</div>` : P.length > 1 ? `<h2>Tax lots</h2><p>This project was saved without the outline of each lot. Join them again on the map to say which one to develop.</p>` : `<div class="taxes"><div class="tax"><div class="fields">${areaOf(Q.lots[0].id)}</div>${staysOf(Q.lots[0].id)}</div></div>`;
  const f = { to: p => p }, draw = Z || { tax: [], plots: [], keep: [] }, solo = !Z;
  box.innerHTML = `${taxes}<h2>New buildings</h2><div class="bar nb">${ZoningLot.steppers(ZoningLot.all(i, lot)) || `<span class="vals" role="group" aria-label="How many new buildings">${[1, 2, 3, 4, 5, 6].map(k => `<button type="button" class="btn" data-n="${k}" aria-pressed="${k === n}">${k}</button>`).join("")}</span>`}${n > 1 ? `<span class="vals" role="group" aria-label="Spacing"><button type="button" class="btn" data-touch="1" aria-pressed="${Z.touch}">Side by side</button><button type="button" class="btn" data-touch="0" aria-pressed="${Z.spaced}">40 ft apart</button></span>` : ""}</div>
    ${ZoningLot.survey(i, lot).map(q => `<div class="fields">${[["wide", "Front on"], ["deep", "Depth from"]].filter(([k]) => q[k]).map(([k, t]) => num(`${t} ${e(q.key)}, ${q[k].typed ? `survey. City: ${U.n(q[k].city, 1)} ft` : "type the survey's"}`, `data-svy="${k}" data-key="${e(q.key)}" data-city="${q[k].city}" min="0" step="0.01"`, U.n(q[k].typed || q[k].used, 2).replace(/,/g, ""), "ft")).join("")}</div>`).join("")}
    <button type="button" class="btn" data-v="site">Edit the buildings</button>
    ${solo ? "" : `${[Z.problem, ...Z.warn].filter(Boolean).map(t => `<p class="bad" role="alert">${e(t)}</p>`).join("")}<div class="siteplan"></div>`}
    ${n > 1 ? `${deal && mine ? `<p class="used"><b>${U.n(drawn)} of ${U.n(deal.left)} sf</b> drawn, ${U.n(homes)} units${deal.left - drawn > 1 ? `. <b>${U.n(deal.left - drawn)} sf not used</b>` : ""}</p>` : ""}<div class="scroll"><table class="num1 blds"><thead><tr><th></th><th>Width, ft</th><th>Share, %</th><th>Allowed ZFA</th><th>Drawn ZFA</th><th>Units</th></tr></thead><tbody>${Z.plots.map(p => { const r = p.ring && ArYe.siteFile.frame(p).ring, w = r ? Math.max(...r.map(q => q[0])) - Math.min(...r.map(q => q[0])) : 0, here = p.k === Z.now.k, m = here ? mine && { zfa: mine.zfa, units: all.blocking?.units?.totals?.all } : i.masses?.[p.id]; return `<tr${here ? ' class="here"' : ""}><td><button type="button" class="btn" data-bld="${p.k}" aria-label="Open ${p.name}"${here ? ' aria-current="true"' : ""}${p.ring ? "" : " disabled"}>${p.name}</button></td>${p.ring ? `<td>${i.plan?.whole ? "From its plans" : `<input type="number" inputmode="decimal" min="12" step="0.5" aria-label="Width of ${p.name}" data-w="${p.k}" value="${U.n(w, 1).replace(/,/g, "")}">`}</td><td><input type="number" inputmode="decimal" min="0" max="100" step="0.1" aria-label="Share of ${p.name}" data-share="${p.k}" value="${Math.round(p.share * 10) / 10}"></td><td>${deal ? U.n(deal.left * p.share / 100) : ""}</td>${p.share < 0.05 ? '<td colspan="2">No floor area</td>' : `<td>${m ? U.n(m.zfa) : ""}</td><td>${m ? U.n(m.units) : ""}</td>`}` : '<td colspan="5">Does not fit</td>'}</tr>`; }).join("")}${`<tr class="sum"><td>All</td><td></td><td>${U.n(Z.plots.reduce((a, p) => a + p.share, 0), 1)}</td><td>${deal ? U.n(deal.left) : ""}</td><td>${U.n(drawn)}</td><td>${U.n(homes)}</td></tr>`}</tbody></table></div>${Object.keys(i.plan.w || {}).length || Object.keys(i.plan.share || {}).length ? '<button type="button" class="btn" data-even>Share evenly again</button>' : ""}` : ""}`;
  const plan = o => set("plan", { ...i.plan, ...o }, o.msg || "Buildings changed");
  box.onclick = ev => { const b = ev.target.closest("button,[data-plot]"); if (!b) return; const D = b.dataset;
    if (D.role) { if ((D.to === "built") === !!i.roles?.[D.role]?.role) return; if (D.to === "built" && T.filter(p => !p.built && p.id !== D.role).length === 0) return say("Keep at least one lot to develop."); set("roles", role(D.role, { role: D.to === "built" ? "built" : undefined }), `Lot ${+D.role.slice(6)}: ${D.to === "built" ? "zoning lot" : "development"}`); }
    else if (D.stays !== undefined) { if (!!D.stays !== !!i.roles?.[D.id]?.stays) set("roles", role(D.id, { stays: D.stays ? true : undefined }), D.stays ? "The existing building stays" : "The existing building is demolished"); }
    else if (D.front) document.dispatchEvent(new CustomEvent("arye-front", { detail: { front: D.front, more: !!D.more } }));
    else if (D.n && +D.n !== n) set({ plan: +D.n === 1 ? {} : { n: +D.n, touch: i.plan?.touch !== false, seismic: i.plan?.n > 1 ? i.plan.seismic : 1 } }, `${D.n} new building${D.n === "1" ? "" : "s"}${+D.n < n ? `. ${n - D.n === 1 ? `Building ${n} is` : `Buildings ${+D.n + 1} to ${n} are`} kept aside` : ""}`);
    else if (D.touch) set("plan", { ...i.plan, touch: D.touch === "1", gaps: {} }, D.touch === "1" ? "Side by side" : "40 ft apart"); else if (D.even !== undefined) { const { w, share, gaps, ...o } = i.plan; set("plan", o, "Shared evenly"); }
    else if (D.bld || D.plot) document.dispatchEvent(new CustomEvent("arye-building", { detail: +(D.bld ?? D.plot) })); };
  box.onchange = ev => { ev.stopPropagation(); const D = ev.target.dataset, x = parseFloat(ev.target.value);
    if (D.svy) { const o = { ...i.plan?.[D.svy] }, name = D.svy === "wide" ? "Front" : "Depth", put = msg => { const p = { ...i.plan, [D.svy]: o }; for (const k of ["wide", "deep"]) if (p[k] && !Object.keys(p[k]).length) delete p[k]; set("plan", p, msg); }; if (!ev.target.value.trim()) { delete o[D.key]; return put(`${name} of the city again`); } if (!(Math.abs(x / +D.city - 1) < 0.1) || x <= (D.svy === "wide" ? 12 : 20)) return set({}, `${name}: it has to be within 10% of the city's ${U.n(+D.city, 1)} ft. Nothing changed`); o[D.key] = x; return put(`${name} of the survey: ${U.n(x, 2)} ft`); } if (D.tax && D.k === "area" && (!ev.target.value.trim() || !(x >= 100))) { const { area: gone, ...o } = i.roles?.[D.tax] || {}; return ev.target.value.trim() ? set({}, "A lot area is 100 sf or more. Nothing changed") : set("roles", { ...i.roles, [D.tax]: o }, "Back to the lot area of the city"); } if (!Number.isFinite(x) || x < 0) return set({}, "That is not a number. Nothing changed"); if (D.tax) set("roles", role(D.tax, { [D.k]: x }), `Lot ${+D.tax.slice(6)}: ${{ area: "lot area of the survey", zfa: "existing floor area", units: "existing units", foot: "ground it covers" }[D.k]} ${U.n(x)}`); else if (D.w) plan({ w: { ...i.plan.w, [D.w]: x }, msg: `Building ${+D.w + 1}: ${U.n(x, 1)} ft wide` }); else if (D.share) plan({ share: { ...i.plan.share, [D.share]: Math.min(100, x) }, msg: `Building ${+D.share + 1}: ${U.n(x, 1)}% of the floor area` }); };
  const map = box.querySelector(".siteplan"); if (!map) return;
  ArYe.site.fit(map, W => { const R = lot.ring.map(f.to), xs = R.map(p => p[0]), ys = R.map(p => p[1]), S = ArYe.site.sheet(W, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, { l: 26, r: 26, t: 26, b: 26 }, 340, "Tax lots, buildings that stay and new buildings"), pg = (r, a) => `<polygon points="${r.map(f.to).map(p => S.X(p[0]) + "," + S.Y(p[1])).join(" ")}" stroke-linejoin="round" ${a}/>`, mid = r => { const q = r.map(f.to), X = q.map(p => p[0]), Y = q.map(p => p[1]); return [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2]; };
    for (const p of [...draw.tax].sort((a, b) => b.built - a.built)) S.raw(pg(p.ring, LotPick.look(p.built) + ' stroke-width="2.5"')); const standing = q => q.forEach(p => p.buildings.forEach((b, k) => { S.raw(pg(b.ring, 'fill="var(--mass2)" stroke="var(--ink)" stroke-width="1"')); if (!k) S.text(...mid(b.ring), p.stays ? "Stays" : `Lot ${p.no}, stays`, { halo: "var(--mass2)" }); })); standing(draw.tax.filter(p => p.built));
    for (const p of draw.plots) if (p.ring) { S.raw(`<g data-plot="${p.k}" style="cursor:pointer">` + pg(p.foot || p.ring, `fill="${p.k === Z.now.k ? "var(--ink)" : "var(--mass1)"}" stroke="var(--ink)" stroke-width="1.2"`) + "</g>"); S.text(...mid(p.foot || p.ring), String(p.k + 1), { fs: 17, b: 1, ink: p.k === Z.now.k ? "var(--bg)" : "var(--ink)" }); }
    standing(draw.tax.filter(p => p.stays)); // over the ground of the new building: it shares that lot
    const seen = new Set(); for (const t of lot.streets) { if (seen.has(t.name)) continue; seen.add(t.name); const a = f.to(lot.ring[t.edge]), b = f.to(lot.ring[(t.edge + 1) % lot.ring.length]); { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = S.X((a[0] + b[0]) / 2) + (b[1] - a[1]) / l * 15, y = S.Y((a[1] + b[1]) / 2) + (b[0] - a[0]) / l * 15, t0 = -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, w = t0 > 90.5 ? t0 - 180 : t0 < -89.5 ? t0 + 180 : t0; S.raw(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" transform="rotate(${w.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" text-anchor="middle" dominant-baseline="middle" font-size="13" style="paint-order:stroke;stroke:var(--bg);stroke-width:4px">${e(t.name.split(" - ")[0])}</text>`); } } const n = Marks.north(f); setTimeout(() => Marks.put(map, [n[0], -n[1]], S.s)); return S.end(); });
}
let look = "3d"; // only how it is seen; not a decision
let city, refresh, current, rolesNow, takeSite; // the city map is drawn once and moved into each new drawing of the page

ArYe.stage("lot", {
  first: true, // the result goes above the decisions
  intro: "Find the lot on the map. Its boundary starts the project, and the buildings around it become the surroundings in Revit.",
  inputs: {
    source: { label: "Where the lot comes from", type: "select", options: [["map", "Choose it on the map"], ["typed", "Type the dimensions"]], value: "map" },
    site: { type: "hidden", value: SAMPLE },
    pick: { type: "hidden", value: SAMPLE.subject },
    // Several tax lots: roles = { bbl: { role, zfa, area, units } }. Several buildings: plan = { n, touch, w, share }. now = the building that is open.
    roles: { type: "hidden", value: {} }, plan: { type: "hidden", value: {} }, now: { type: "hidden", value: 0 }, masses: { type: "hidden", value: {} },
    reach: { label: "Surroundings to model, distance from the lot", unit: "ft", type: "number", min: 0, max: 600, step: 25, value: 300, show: onMap },
    width: { label: "Lot width, along South street", unit: "ft", type: "number", min: 50, max: 400, step: 0.5, value: 200, show: typed },
    depth: { label: "Lot depth", unit: "ft", type: "number", min: 80, max: 200, step: 0.5, value: 100, show: typed },
    kind: { label: "Lot type", type: "select", options: [["interior", "Interior: one street"], ["corner", "Corner: two streets"]], value: "interior", show: typed },
    street: { label: "South street width", unit: "ft", type: "number", min: 30, max: 150, step: 1, value: 60, show: typed },
    street2: { label: "East street width", unit: "ft", type: "number", min: 30, max: 150, step: 1, value: 60, show: i => typed(i) && i.kind === "corner" },
    district: { label: "Zoning district", type: "select", options: ["R6", "R6A", "R6B", "R7-1", "R7-2", "R7A", "R7D", "R7X", "R8", "R8A", "R8X"].map(d => [d, d]), value: "R7A", show: typed }
  },
  compute(v, i) {
    let ring, streets, district, surroundings = { buildings: [], turn: 0 }, checks = [], lotParts = [], zone = null, whole = 0;
    if (typed(i)) {
      const w = r3(i.width), d = r3(i.depth);
      ring = [[0, 0], [w, 0], [w, d], [0, d]]; streets = [{ edge: 0, name: "South street", width: i.street }]; district = i.district;
      if (i.kind === "corner") streets.push({ edge: 1, name: "East street", width: i.street2 });
      checks.push({ rule: "Surroundings", measured: "None: dimensions were typed", limit: "", ok: null, source: "Choose the lot on the map to include them" });
    } else {
      const lot = chosen(i), Z = ZoningLot.of(i, lot), f = ArYe.siteFile.frame(Z ? Z.now : lot); ring = f.ring; streets = f.streets; district = lot.district || "missing"; lotParts = lot.record?.city?.district || [];
      const x0 = Math.min(...ring.map(p => p[0])) - i.reach, x1 = Math.max(...ring.map(p => p[0])) + i.reach, y0 = Math.min(...ring.map(p => p[1])) - i.reach, y1 = Math.max(...ring.map(p => p[1])) + i.reach;
      const near = i.site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ id: `${l.id}.${k + 1}`, lot: l.name, ring: b.ring.map(f.to), height: r3(b.height), height_source: b.height_source || "missing" }))).filter(b => b.ring.some(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1));
      if (Z) { // what stays on the zoning lot, and the other new buildings, are surroundings of this one
        near.push(...Z.tax.filter(p => p.built || p.stays).flatMap(p => p.buildings.map((b, k) => ({ id: `${p.id}.${k + 1}`, lot: `lot ${p.no}, stays`, ring: b.ring.map(f.to), height: r3(b.height), height_source: b.height_source || "missing", stays: true }))),
          ...Object.entries(i.masses || {}).flatMap(([id, m]) => m.parts.map((q, k) => ({ id: `${id}.${k + 1}`, lot: id.replace("B", "Building "), ring: q.ring.map(f.to), z0: r3(q.z0), height: r3(q.z1), height_source: "proposed", proposed: true }))));
        if (!streets.length) streets = [{ edge: 0, name: "No street front", width: 0 }];
        const at = r => r.map(f.to), tax = Z.tax.map(({ buildings, ...p }) => ({ ...p, area: r3(p.area), ring: at(p.ring), footprint: r3(p.footprint), buildings: p.built || p.stays ? buildings.map(b => at(b.ring)) : [] }));
        whole = tax.reduce((t, p) => t + p.area, 0); zone = { ring: at(lot.ring), streets: lot.streets, lots: tax, n: Z.n, touch: Z.touch, ...(i.plan?.seismic > 0 ? { seismic: ZoningLot.seismic(i.plan.seismic) } : {}), now: { k: Z.now.k, id: Z.now.id, name: Z.now.name, share: r3(Z.now.share), area: r3(area(Z.now.ring)) }, plots: Z.plots.map(p => ({ id: p.id, name: p.name, share: r3(p.share), area: r3(p.area) })), offset: f.to([0, 0]) };
        const far2 = Z.plots.filter(p => p.ring).map(p => ({ p, d: ZoningLot.clear(p.ring, Z.keep) })).sort((a, b) => a.d - b.d)[0], near2 = far2 ? far2.d : null;
        checks.push({ rule: "The lots and buildings fit together", measured: Z.problem || `${Z.n} new building${Z.n > 1 ? "s" : ""}, ${tax.filter(p => p.built).length} lot${tax.filter(p => p.built).length === 1 ? "" : "s"} of the zoning lot stay`, limit: "", ok: !Z.problem, source: "Decided in this stage" });
        if (near2 !== null) checks.push({ rule: "Distance to the building that stays", measured: `${U.n(near2, 1)} ft from the ground of ${far2.p.name}`, limit: "40 ft, or 80 ft if their average height is over 125 ft", ok: near2 > 39.9 ? true : Z.against ? null : false, source: Z.against ? "ZR 23-371. The new building stands against it, as row houses do: the distance is for walls that do not touch, to verify" : "ZR 23-371" });
        if (Z.n > 1) checks.push({ rule: "Distance between the new buildings", measured: Z.touch ? "Side by side" : Z.between.length ? `${U.n(Math.min(...Z.between.filter(q => q.ft > 0.6).map(q => q.ft)), 1)} ft at the closest` : "See the zoning sheet, measured on the volumes", limit: Z.touch ? "Buildings that touch can count as one" : "40 ft, or 80 ft if their average height is over 125 ft", ok: Z.between.some(q => q.ft > 1.1 && q.ft < 39.9) ? false : null, source: "ZR 23-371" });
      }
      surroundings = { buildings: near, turn: f.turn, ...(Z ? { others: Object.entries(i.masses || {}).map(([id, m]) => ({ id, zfa: m.zfa, units: m.units, plate: m.plate, height: m.height })) } : {}) };
      const B = ArYe.site.core({ ring }), used = (B.x1 - B.x0) * (B.y1 - B.y0) / area(ring);
      checks.push({ rule: "One straight building can use the lot", measured: used > .995 ? "The whole lot" : `${U.n(used * 100)}% of it: a rectangle of ${U.n(B.x1 - B.x0)} x ${U.n(B.y1 - B.y0)} ft`, limit: "The rest needs a wing or a second building, not drawn here yet", ok: used > .95 ? true : null, source: "Measured on the boundary" });
      const kept = Z ? Z.tax.filter(p => p.built || p.stays).reduce((t, p) => t + p.buildings.length, 0) : 0;
      checks.push({ rule: "Existing building on the lot", measured: kept ? `${kept} stay${kept === 1 ? "s" : ""}, ${lot.buildings.length - kept} to be demolished` : lot.buildings?.length ? `${lot.buildings.length}, to be demolished` : "None in the file", limit: "", ok: null, source: "The team confirms" });
      const guess = near.filter(b => b.height_source === "estimated").length;
      if (near.length) checks.push({ rule: "Heights of surrounding buildings", measured: `${near.length} buildings, ${guess} with estimated height`, limit: "", ok: null, source: i.site.note });
    }
    const Q = typed(i) ? null : ZoningLot.size(i, chosen(i)), a = Q?.said ? r3(Q.area) : whole || area(ring), told = typed(i) ? 0 : chosen(i).recorded_area;
    checks.push(Q?.said ? { rule: "Lot area of the survey", measured: `${U.n(a, 1)} sf${Q.said === "some" ? ", not typed for every lot" : ", typed"}`, limit: `City outline ${U.n(Q.city, 1)} sf, within 10%`, ok: Math.abs(a - Q.city) > Q.city * 0.1 ? false : Q.said === "all" ? true : null, source: "Survey, typed by the team" } : { rule: "Lot area matches the record", measured: U.n(a, 1) + " sf", limit: told ? U.n(told, 1) + " sf, within 1%" : typed(i) ? "No recorded area to compare with" : "No recorded area in the file", ok: told ? Math.abs(a - told) <= told * 0.01 : null, source: typed(i) ? "Width x depth, typed here" : i.site.note },
      { rule: "Boundary matches the survey", measured: "No survey loaded", limit: "", ok: null, source: "The team confirms" },
      { rule: "District, and that the lot is not split between two", measured: lotParts.length > 1 ? lotParts.map(p => `${p.name} ${U.n(p.share * 100)}%`).join(", ") : district, limit: "One district", ok: lotParts.length === 1 ? true : null, source: City.word(chosen(i).record?.city) || "Zoning map, to verify" });
    return { boundary: { ring, streets }, lot_area: a, district, surroundings, record: typed(i) ? null : Q.said ? { ...chosen(i).record, survey: Q.said } : chosen(i).record || null, zoning_lot: zone, checks };
  },
  revit(v, i, out) {
    return [
      { op: "line", id: "lot.boundary", style: "property", ring: out.boundary.ring },
      { op: "param", id: "lot.area", target: "project", name: "Lot area", value: out.lot_area },
      { op: "param", id: "lot.district", target: "project", name: "Zoning district", value: out.district },
      { op: "param", id: "lot.turn", target: "project", name: "Rotation from true orientation (degrees)", value: out.surroundings.turn },
      ...(out.zoning_lot?.n > 1 ? [["building", "Building of this model", out.zoning_lot.now.name], ["offset_x", "Zero of the lot, x (ft)", out.zoning_lot.offset[0]], ["offset_y", "Zero of the lot, y (ft)", out.zoning_lot.offset[1]]].map(([id, name, value]) => ({ op: "param", id: "lot." + id, target: "project", name, value })) : []),
      ...out.surroundings.buildings.map(b => ({ op: "mass", id: `lot.context.${b.id}`, name: `${b.proposed ? "Proposed" : "Existing"} building, ${b.lot}`, ring: b.ring, z0: b.z0 || 0, z1: b.height }))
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
        return S.rect(0, 0, w, d, { fill: "var(--bg)", stroke: "var(--prop)", sw: 2.5 }).text(w / 2, d / 2, U.n(out.lot_area) + " sf", { fs: 17, b: 1 }).dim(0, d, w, d, -8, U.n(w, 1) + " ft").dim(0, 0, 0, d, -8, U.n(d, 1) + " ft").end();
      });
    }
    const site = i.site, lot = chosen(i), n = out.surroundings.buildings.length;
    el.innerHTML = `<div data-city></div><div style="margin-top:26px">${big}</div><div data-lots></div><div class="bar" style="margin-top:26px"><button class="btn" data-look="3d" aria-pressed="${look === "3d"}">3D</button><button class="btn" data-look="plan" aria-pressed="${look === "plan"}">Plan</button><label>Project lot <select data-lot-list class="btn">${site.lots.map(l => `<option value="${U.esc(l.id)}"${l === lot ? " selected" : ""}>${U.esc(l.name)}, ${U.n(area(l.ring))} sf</option>`).join("")}</select></label></div>
      <div data-map style="margin-top:12px;border:1px solid var(--line);overflow:hidden"></div><div class="bar" data-who aria-live="polite" hidden></div>
      <div class="legend"><span><i style="background:var(--devlot);border:2px solid var(--prop)"></i>Development lot</span>${Object.values(i.roles || {}).some(q => q.role === "built") ? '<span><i style="background:var(--mass2);border:2px solid var(--ink)"></i>Zoning lot</span>' : ""}<span><i style="background:var(--mass2)"></i>Goes to Revit: ${n} building${n === 1 ? "" : "s"}</span><span><i style="background:var(--fill);border:1px solid var(--soft)"></i>Too far, left out</span></div>${site.left ? `<p class="note">${site.left} neighboring building${site.left > 1 ? "s have" : " has"} no height or outline in the city data, so ${site.left > 1 ? "they are" : "it is"} not drawn.</p>` : ""}
      <p class="note">Point at a lot to see its number and area. Tap a neighbor to choose it instead. ${U.esc(site.label)}: ${U.esc(site.note)}.</p>
      <details><summary>Load a lot file, or the sample</summary><p>For a file written by the NYC lot reader. The file stays in this page.</p><div class="bar"><input type="file" accept=".json,application/json" aria-label="Lot file"><button class="btn" data-sample>Use the sample block</button></div><p class="bad" role="alert" data-err></p></details>`;
    lotsPanel(el.querySelector("[data-lots]"), ctx);
    const near = new Set(out.surroundings.buildings.map(b => b.id)), map = el.querySelector("[data-map]");
    const tell = l => `data-lot="${U.esc(l.id)}" data-tip="${U.esc(LotPick.who(l, l === lot ? "dev" : "", l === lot ? out.lot_area : 0))}"`;
    const paint = () => {
      // North is up: straight up in plan, and in 3D too unless the block would be seen flat from the front.
      const n0 = Marks.north(ArYe.siteFile.frame(lot)), az = Marks.view(n0) + Math.atan2(n0[0], n0[1]), ca = Math.cos(az), sa = Math.sin(az), flat = look === "plan", P = (x, y, z = 0) => flat ? [x, -y] : [ca * x + sa * y, (sa * x - ca * y) * .52 - z], pg = (pts, fill, o = "") => `<polygon points="${pts.map(p => p.map(n => n.toFixed(1)).join()).join(" ")}" fill="${fill}" stroke-linejoin="round" vector-effect="non-scaling-stroke" ${o}/>`, all = [], put = a => (all.push(...a), a), G = r => put(r.map(p => P(...p)));
      const mid = r => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length], far = r => sa * mid(r)[0] - ca * mid(r)[1];
      const ground = (site.streets || []).map(t => pg(t.ring.map(p => P(...p)), "var(--bg)")).join("") + site.lots.map(l => pg(G(l.ring), l === lot ? "var(--devlot)" : "var(--fill)", `${tell(l)} style="cursor:pointer" stroke="${l === lot ? "var(--prop)" : "var(--line)"}" stroke-width="${l === lot ? 4 : 1}"`)).join("") + (ZoningLot.parts(lot, i) || []).sort((a, b) => b.built - a.built).map(p => pg(G(p.ring), "none", `${LotPick.look(p.built).replace(/^fill="[^"]*"/, `style="fill:var(--${p.built ? "mass2" : "devlot"})"`)} stroke-width="4" data-lot="${U.esc(lot.id)}" data-tip="${U.esc(LotPick.who(p, p.built ? "built" : "dev", i.roles?.[p.id]?.area))}"`)).join("");
      const blocks = site.lots.filter(l => l !== lot).flatMap(l => (l.buildings || []).map((b, k) => ({ l, b, f: near.has(`${l.id}.${k + 1}`) ? "var(--mass2)" : "var(--fill)" }))).sort((a, b) => far(a.b.ring) - far(b.b.ring)).map(({ l, b, f }) => {
        const r = b.ring, st = 'stroke="var(--ink)" stroke-width="1"';
        const walls = flat ? "" : r.map((a, k) => [a, r[(k + 1) % r.length]]).filter(([a, q]) => (q[1] - a[1]) * sa + (q[0] - a[0]) * ca > 0).map(([a, q]) => { const w = put([P(...a), P(...q), P(...q, b.height), P(...a, b.height)]); return pg(w, f, st) + pg(w, "var(--ink)", `opacity="${(q[1] - a[1]) * ca - (q[0] - a[0]) * sa > 0 ? .28 : .12}"`); }).join("");
        const front = !flat && far(r) > far(lot.ring) + 1; return `<g ${tell(l)} style="cursor:pointer"${front ? ' opacity=".45"' : ""}>${walls}${pg(put(r.map(p => P(...p, flat ? 0 : b.height))), f, st)}</g>`;
      }).join("");
      const [cx, cy] = P(...mid(lot.ring)), far1 = Math.max(...lot.ring.map(p => Math.hypot(p[0] - mid(lot.ring)[0], p[1] - mid(lot.ring)[1]))) + Math.max(900, i.reach * 1.5), xs = all.map(p => Math.max(cx - far1, Math.min(cx + far1, p[0]))), ys = all.map(p => Math.max(cy - far1, Math.min(cy + far1, p[1]))), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, px = Math.max(280, map.clientWidth), fs = 13 * w / px;
      const tag = (p, t, b) => `<text x="${p[0].toFixed(1)}" y="${(p[1] + fs / 3).toFixed(1)}" font-size="${(b ? fs * 1.1 : fs).toFixed(1)}" text-anchor="middle" ${b ? 'font-weight="600"' : ""} style="pointer-events:none;paint-order:stroke;stroke:var(--${b ? "bg" : "bg"});stroke-width:${(fs / 3).toFixed(1)}px">${U.esc(t)}</text>`;
      const names = (site.streets || []).filter(t => { const a = t.ring.map(p => p[0]), b = t.ring.map(p => p[1]); return Math.max(...a) - Math.min(...a) > (Math.max(...b) - Math.min(...b)) || flat; }).sort((a, b) => area(b.ring) - area(a.ring)).filter((t, k, all) => all.findIndex(q => q.name === t.name) === k).map(t => [P(...mid(t.ring)), t.name]).filter(([p]) => { const q = P(...mid(lot.ring)); return Math.abs(p[1] - q[1]) > 1.5 * fs || Math.abs(p[0] - q[0]) > 7 * fs; }).map(t => tag(...t)).join("");
      map.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" style="width:100%" role="img" aria-label="Block with ${site.lots.length} lots; ${U.esc(lot.name)} is the project">${ground}${names}${blocks}${tag(P(...mid(lot.ring)), U.n(out.lot_area) + " sf", 1)}</svg>`; Marks.put(map, flat ? [0, -1] : [sa, -ca * .52], px / w, !flat);
    };
    paint();
    const pick = id => id && id !== lot.id && set({ pick: id, roles: {}, plan: {}, now: 0, masses: {} }, "Another lot chosen");
    // A tap on a neighbor says which one it is; the project changes only with the button.
    const whoBar = el.querySelector("[data-who]"); map.onclick = e => { const l = site.lots.find(q => q.id === e.target.closest("[data-lot]")?.dataset.lot); whoBar.hidden = !l || l === lot; if (whoBar.hidden) return; whoBar.innerHTML = `<span>${U.esc(LotPick.who(l, "").split("\n").slice(0, 3).join(", "))}</span><button class="btn" type="button">Make it the project lot</button>`; whoBar.querySelector("button").onclick = () => pick(l.id); };
    el.querySelector("[data-lot-list]").onchange = e => { e.stopPropagation(); pick(e.target.value); };
    el.querySelectorAll("[data-look]").forEach(b => b.onclick = () => { look = b.dataset.look; el.querySelectorAll("[data-look]").forEach(q => q.setAttribute("aria-pressed", q === b)); paint(); });
    const open = q => { const s = ArYe.siteFile.clean(q), bad = ArYe.siteFile.problem(s); if (bad) { el.querySelector("[data-err]").textContent = bad; return bad; } set({ site: s, pick: s.subject, roles: {}, plan: {}, now: 0, masses: {} }, `Project lot: ${s.lots.find(l => l.id === s.subject)?.name || "new block"}`); };
    current = () => i.pick; rolesNow = () => i.roles; takeSite = open;
    const slot = el.querySelector("[data-city]"); slot.parentNode.classList.add("waits"); if (city) { slot.append(city); refresh?.(); } else { slot.append(city = document.createElement("div")); refresh = CityMap.open(city, { chosen: () => current(), built: id => rolesNow()?.[id]?.role === "built", use: s => takeSite(s), ask: q => document.dispatchEvent(new CustomEvent("arye-ask", { detail: q })) }); }
    el.querySelector("[data-sample]").onclick = () => open(SAMPLE);
    el.querySelector("[type=file]").onchange = async e => { e.stopPropagation(); try { open(JSON.parse(await e.target.files[0].text())); } catch { el.querySelector("[data-err]").textContent = "The file could not be read. Use the file written by the NYC lot reader."; } };
  }
});
