// The map of New York City: every tax lot, building and street. Asked to the city while you move (see city.js),
// or read from files made by tools/lot/city-map where the page cannot reach the city.
// The pure part (reading, search, building a site) also runs in node. Only open() touches the page.
const CityMap = (() => {
  const CODE = Object.fromEntries([..."0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"].map((c, k) => [c, k]));
  const BORO = ["", "Manhattan", "Bronx", "Brooklyn", "Queens", "Staten Island"], r3 = x => Math.round(x * 1000) / 1000;
  const unpack = (text, [ox, oy]) => { const out = []; let k = 0, x = ox * 10, y = oy * 10; const next = () => { let v = 0, s = 0, c; do { c = CODE[text[k++]]; v += (c & 31) * 2 ** s; s += 5; } while (c & 32); return v % 2 ? -(v + 1) / 2 : v / 2; }; while (k < text.length) { x += next(); y += next(); out.push([x / 10, y / 10]); } return out; };
  const inside = ([x, y], r) => { let hit = false; for (let k = 0, j = r.length - 1; k < r.length; j = k++) if ((r[k][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[k][0]) * (y - r[k][1]) / (r[j][1] - r[k][1]) + r[k][0]) hit = !hit; return hit; };
  const box = r => { let a = 1 / 0, b = 1 / 0, c = -1 / 0, d = -1 / 0; for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
  const meets = (a, b, m = 0) => a[0] <= b[2] + m && a[2] >= b[0] - m && a[1] <= b[3] + m && a[3] >= b[1] - m;
  const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const pairs = r => r.map((a, k) => [a, r[(k + 1) % r.length]]);

  // ---- files ----
  let index, base = "city/"; const tiles = {};
  const get = async f => { const r = await fetch(base + f); if (!r.ok) throw Error(f + " " + r.status); return r.json(); };
  // One square, alone or inside a file that joins several (tools/lot/city-map/join.py).
  const packs = {}, square1 = (kind, key) => { if (!index.joined) return get(`${kind}-${key}.json`); const f = `${kind}-${key.split("-").map(n => Math.floor(n / index.joined)).join("-")}.json`; return (packs[f] ||= get(f).catch(e => { delete packs[f]; throw e; })).then(d => d[key]); };
  let live = false, folder = false; const known = new Map(), LIVE = 2000;
  const start = async () => { if (index) return index; live = !folder && await City.open() !== "saved"; if (!live) return index = await get("index.json");
    const shore = (await City.rows("boroughs", { where: "1=1", outFields: "OBJECTID", maxAllowableOffset: 120, geometryPrecision: 0 })).flatMap(([, r]) => r).filter(r => r.length > 8);
    return index = { live: true, tiles: [], shore, main: [], names: [], blocks: {}, x0: 904000, y0: 112000, side: LIVE, version: "" }; };
  const keyOf = n => typeof n === "string" ? n : index.tiles[n][0], tile = n => tiles[keyOf(n)];

  // ---- answers from the city, in the same shape as the files ----
  const signed = r => r.reduce((s, p, k) => { const q = r[(k + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  function clean(r, tol = .25) { // open, counter-clockwise, without points on a straight side
    r = r.map(p => [p[0], p[1]]); if (r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1]) r.pop(); if (signed(r) < 0) r.reverse();
    for (let k = 0; k < r.length && r.length > 3;) { const a = r[(k || r.length) - 1], p = r[k], b = r[(k + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), off = L ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L : 0; if (off < tol) { r.splice(k, 1); k = Math.max(0, k - 1); } else k++; }
    return r;
  }
  const outline = (rings, tol) => { const o = rings.filter(r => r.length > 3 && signed(r) < 0).sort((a, b) => signed(a) - signed(b))[0]; return o && clean(o, tol); };
  const spell = s => { const w = s.replace(/[.']/g, "").replace("SAINT ", "ST ").replace(/\b(\d+)(ST|ND|RD|TH)\b/, "$1").split(" "); if (w.length > 1) w[w.length - 1] = LONG[w.at(-1)] && w.at(-1).length > 1 ? LONG[w.at(-1)] : w.at(-1); return w.join(" "); };
  const number = s => { s = (s || "").toUpperCase().replace(/\s+/g, " ").trim(); const m = s.match(/^(\d+(?:-\d+)?[A-Z]?(?: 1\/2)?) (.+)$/); return m && !/^(STREET|AVENUE|ROAD|DRIVE|PLACE|COURT|LANE|TERRACE)( NORTH| SOUTH| EAST| WEST)?$/.test(m[2]) ? [m[1], spell(m[2])] : ["", spell(s)]; };
  function lotOf([a, rings]) {
    const id = String(Math.round(a.BBL)); if (known.has(id)) return known.get(id); const ring = outline(rings, .25); if (!ring) return null;
    const [house, street] = number(a.Address), rec = { ...a, MIH: [1, 2, 3, 4].filter(k => String(a["MIHOption" + k]) === "1").join(""), Historic: a.HistDist || a.Landmark }; index.version = a.Version || index.version;
    const l = { id, house, street, name: (house + " " + street).trim() || `Block ${Math.floor(a.BBL / 1e4) % 1e5}, lot ${a.BBL % 1e4}`, record: rec, area: Math.round(a.LotArea || 0), floors: a.NumFloors || 0, year: a.YearBuilt || 0, use: a.LandUse || "", ring, box: box(ring) };
    known.set(id, l); return l;
  }
  const askLots = async q => (await City.rows("lots", { outFields: City.LOT.join(), ...q })).map(lotOf).filter(Boolean);
  const askStreets = async b => (await City.rows("streets", { ...City.near(b), outFields: "Street_NM,Streetwidth" })).flatMap(([a, lines]) => { const w = String(a.Streetwidth || "").match(/\d+(\.\d+)?/g) || []; return lines.filter(l => l.length > 1).map(l => ({ name: (a.Street_NM || "").replace(/\s+/g, " ").trim(), width: w.length === 1 ? +w[0] : 0, pts: l, box: box(l) })); });
  const askSolid = async b => (await City.rows("buildings", { ...City.near(b), outFields: "MAPPLUTO_BBL,HEIGHT_ROOF" })).flatMap(([a, rings]) => { const ring = outline(rings, 1); return ring && a.MAPPLUTO_BBL ? [{ lot: String(Math.round(a.MAPPLUTO_BBL)), height: Math.round((a.HEIGHT_ROOF || 0) * 10) / 10, ring, box: box(ring) }] : []; });
  const square = key => { const [x, y] = corner(key); return [x, y, x + LIVE, y + LIVE]; };
  const corner = key => key.split("-").map((n, k) => (k ? index.y0 : index.x0) + n * index.side);
  function lots(n) {
    const key = keyOf(n), t = tiles[key] || (tiles[key] = {});
    if (live) return t.lots || (t.lots = Promise.all([askLots(City.near(square(key))), askStreets(square(key))]).then(([l, s]) => { t.streets = s; return t.list = l; }).catch(e => { delete t.lots; throw e; }));
    return t.lots || (t.lots = square1("lots", key).then(d => {
      const o = corner(key);
      t.streets = d.streets.map(([name, width, line]) => { const pts = unpack(line, o); return { name, width, pts, box: box(pts) }; });
      t.list = d.lots.map(([bbl, house, name, rec, area, floors, year, use, ring, built = 0, homes = 0], k) => { const r = unpack(ring, o); return { id: String(bbl), house, street: d.names[name], name: (house + " " + d.names[name]).trim() || `Block ${Math.floor(bbl / 1e4) % 1e5}, lot ${bbl % 1e4}`, record: { ...Object.fromEntries(index.record.map((f, q) => [f, d.records[rec][q]])), BldgArea: built, UnitsRes: homes }, area, floors, year, use, ring: r, box: box(r), key, k }; });
      return t.list;
    }).catch(e => { delete t.lots; throw e; }));
  }
  function buildings(n) {
    const key = keyOf(n), t = tiles[key];
    if (live) return t.buildings || (t.buildings = askSolid(square(key)).then(s => t.solid = s).catch(e => { delete t.buildings; throw e; }));
    return t.buildings || (t.buildings = square1("buildings", key).then(d => { const o = corner(key); t.solid = d.map(([k, height, ring]) => { const r = unpack(ring, o); return { lot: t.list[k].id, height, ring: r, box: box(r) }; }); return t.solid; }).catch(e => { delete t.buildings; throw e; }));
  }
  const near = b => live ? Array.from({ length: Math.floor((b[2] - index.x0) / LIVE) - Math.floor((b[0] - index.x0) / LIVE) + 1 }, (_, i) => Math.floor((b[0] - index.x0) / LIVE) + i).flatMap(i => Array.from({ length: Math.floor((b[3] - index.y0) / LIVE) - Math.floor((b[1] - index.y0) / LIVE) + 1 }, (_, j) => `${i}-${Math.floor((b[1] - index.y0) / LIVE) + j}`)).filter(k => !k.startsWith("-") && !k.includes("--")) : index.tiles.map((t, n) => n).filter(n => meets(index.tiles[n].slice(1), b));

  // ---- search ----
  const LONG = { BWAY: "BROADWAY", BDWY: "BROADWAY", ST: "STREET", STR: "STREET", AVE: "AVENUE", AV: "AVENUE", RD: "ROAD", BLVD: "BOULEVARD", BL: "BOULEVARD", PL: "PLACE", DR: "DRIVE", CT: "COURT", LN: "LANE", PKWY: "PARKWAY", PKY: "PARKWAY", TER: "TERRACE", SQ: "SQUARE", HWY: "HIGHWAY", EXPY: "EXPRESSWAY", TPKE: "TURNPIKE", E: "EAST", W: "WEST", N: "NORTH", S: "SOUTH" };
  const NTH = { FIRST: 1, SECOND: 2, THIRD: 3, FOURTH: 4, FIFTH: 5, SIXTH: 6, SEVENTH: 7, EIGHTH: 8, NINTH: 9, TENTH: 10, ELEVENTH: 11, TWELFTH: 12 };
  // A typed address -> { house, street, boro }. A letter alone after AVENUE is a name, not a direction.
  function read(text) {
    let t = " " + text.toUpperCase().replace(/[.'’]/g, "").replace(/[,#]/g, " , ").replace(/\s+/g, " ").trim() + " ", boro = 0;
    const digits = text.replace(/\D/g, "");
    if (/^[\d\s,.-]+$/.test(text) && digits.length === 10) return { bbl: digits }; const three = text.trim().match(/^([1-5])[-\s,/]+(\d{1,5})[-\s,/]+(\d{1,4})$/); if (three) return { bbl: three[1] + three[2].padStart(5, "0") + three[3].padStart(4, "0") };
    const lot = t.match(/(?:^|BLOCK) (\d{1,5}) ?,? LOTS? (\d{1,4}) /);
    BORO.forEach((b, k) => { if (k && new RegExp(`(?:${lot ? "" : "\\S"}) ${b.toUpperCase()} (?!PARK|RIVER)`).test(t)) boro = k; }); if (/ (NEW YORK|NEW YORK CITY|MANHATTAN) (, )?NY /.test(t) && !boro) boro = 1;
    if (lot) return { block: +lot[1], lot: +lot[2], boro };
    t = t.split(",")[0].replace(/ (MANHATTAN|BROOKLYN|QUEENS|STATEN ISLAND|(?!^)BRONX) (NY )?(\d{5} )?$/, " ").replace(/ NY (\d{5} )?$/, " ").trim();
    const m = t.match(/^(\d+(?:-\d+)?[A-Z]?)\s+(.+)$/), whole = m && !/^(STREET|ST|AVENUE|AVE|AV|ROAD|RD|DRIVE|PLACE|PL|COURT|LANE|TERRACE)( NORTH| SOUTH| EAST| WEST)?$/.test(m[2]);
    const words = (whole ? m[2] : t).split(" ").map((w, k, all) => (w = w.replace(/^(\d+)(ST|ND|RD|TH)$/, "$1"), NTH[w] || (/^[ENWS]$/.test(w) && k && /^AV/.test(all[k - 1]) ? w : w === "SAINT" || (w === "ST" && k < all.length - 1) ? "ST" : LONG[w] || w)));
    return { house: whole ? m[1] : "", street: words.join(" "), boro };
  }
  const streets = (q, max = 8) => !q.street ? [] : index.names.filter(([b, n]) => (!q.boro || b === q.boro) && n.startsWith(q.street)).sort((a, b) => (b[1] === q.street) - (a[1] === q.street) || a[1].length - b[1].length).slice(0, max);
  // Lots for a query. exact: the city record has that address. Otherwise the numbers before and after it on the same side
  // of the street; the one before goes first, because the record keeps the lowest number of a lot.
  async function find(text) {
    await start(); const q = read(text);
    const at = async ns => (await Promise.all(ns.map(lots))).flat();
    if (q.bbl || q.block) {
      const boros = q.bbl ? [+q.bbl[0]] : q.boro ? [q.boro] : [1, 2, 3, 4, 5], block = q.bbl ? +q.bbl.slice(1, 6) : q.block, lot = q.bbl ? +q.bbl.slice(6) : q.lot, out = [];
      if (live) return { exact: true, lots: await askLots({ where: `BBL IN (${boros.map(b => b * 1e9 + block * 1e4 + lot).join()})` }) };
      for (const b of boros) out.push(...(await at(index.blocks[b * 1e5 + block] || [])).filter(l => l.id === String(b * 1e9 + block * 1e4 + lot)));
      return { exact: true, lots: out };
    }
    if (live) {
      const safe = q.street.replace(/[^A-Z0-9 -]/g, ""), at = q.boro ? ` AND BoroCode=${q.boro}` : "", look = async like => (await City.rows("lots", { where: `Address LIKE '%${like}'${at}`, outFields: "BBL,Address", returnGeometry: "false" })).map(([a]) => { const [house, street] = number(a.Address); return { id: String(Math.round(a.BBL)), house, street }; });
      if (safe.length < 2) return { exact: true, lots: [] };
      const near1 = safe.replace(/\b(\d+)\b/, "$1%"), nth = safe.replace(/\b(\d+)\b/, (x, n) => n + (n % 100 > 10 && n % 100 < 14 ? "TH" : ["TH", "ST", "ND", "RD"][n % 10] || "TH"));
      if (q.house) { const got = (await City.rows("lots", { where: `Address IN ('${q.house} ${safe}','${q.house} ${nth}')${at}`, outFields: City.LOT.join() })).map(lotOf).filter(Boolean); if (got.length) return { exact: true, lots: got }; }
      let list = (await look(near1)).filter(l => l.street === q.street); if (!list.length) list = (await look(safe + "%")).filter(l => l.street.startsWith(q.street));
      const full = async ls => { const got = ls.length ? await askLots({ where: `BBL IN (${ls.slice(0, 400).map(l => l.id).join()})` }) : []; return ls.map(l => got.find(g => g.id === l.id)).filter(Boolean); };
      if (!q.house) return { exact: true, lots: [], street: await full(list) };
      const r = pickHouse(q, list); return { exact: r.exact, lots: await full(r.lots) };
    }
    const names = streets(q, 200).filter(n => n[1] === q.street), hit = names.length ? names : streets(q, 3), found = [];
    for (const [b, name, ns] of hit) found.push(...(await at(ns)).filter(l => +l.id[0] === b && l.street === name));
    if (!q.house) return { exact: true, lots: [], street: found };
    return pickHouse(q, found);
  }
  // Addresses that fit what is typed so far, real ones, each with its lot. each(list) is called again as more squares load.
  async function suggest(text, each = () => {}) {
    await start(); const q = read(text), out = [], seen = new Set(), nice = (house, street, b) => `${house} ${street}, ${BORO[b]}`.trim();
    const put = (l, close) => { if (out.length < 7 && !seen.has(l.id)) { seen.add(l.id); out.push({ text: nice(l.house, l.street, l.id[0]), note: close ? "Closest number" : "", id: l.id, lot: l }); } };
    if (q.bbl || q.block) { (await find(text)).lots.slice(0, 5).forEach(l => out.push({ text: `${l.name}, ${BORO[l.id[0]]}`, note: `Block ${+l.id.slice(1, 6)}, lot ${+l.id.slice(6)}`, id: l.id, lot: l })); each(out); return out; }
    if (!q.street || (q.street.length < 2 && !q.house)) return out;
    if (live) {
      if (City.way === "live") try { const r = await fetch("https://geosearch.planninglabs.nyc/v2/autocomplete?" + new URLSearchParams({ text })), d = await r.json(); for (const f of d.features || []) { const p = f.properties, id = p.addendum?.pad?.bbl; if (id && !seen.has(id) && out.length < 7) { seen.add(id); out.push({ text: p.label.replace(/, NY, USA$/, ""), note: `Block ${+id.slice(1, 6)}, lot ${+id.slice(6)}`, id }); } } } catch {}
      if (!out.length) { const safe = q.street.replace(/[^A-Z0-9 -]/g, "").replace(/\b(\d+)\b/, "$1%"); for (const [a] of await City.rows("lots", { where: `Address LIKE '${q.house}% ${safe}%'${q.boro ? ` AND BoroCode=${q.boro}` : ""}`, outFields: "BBL,Address", returnGeometry: "false" })) { const id = String(Math.round(a.BBL)), [h, s] = number(a.Address); if (out.length < 7 && !seen.has(id)) { seen.add(id); out.push({ text: nice(h, s, id[0]), note: `Block ${+id.slice(1, 6)}, lot ${+id.slice(6)}`, id }); } } }
      each(out); return out;
    }
    // The last word may be half typed: "gold s" is GOLD STREET before it is GOLD SOUTH.
    const typed = text.toUpperCase().split(",")[0].trim().split(/\s+/).at(-1), half = q.street.replace(/\S+$/, typed), hits = [];
    for (const n of [...streets(q, 40), ...(half !== q.street ? streets({ ...q, street: half }, 40) : [])]) if (!hits.includes(n)) hits.push(n);
    if (!hits.length) hits.push(...index.names.filter(([b, n]) => (!q.boro || b === q.boro) && n.includes(" " + q.street)).sort((a, b) => a[1].length - b[1].length).slice(0, 6));
    if (!q.house) { out.push(...hits.slice(0, 7).map(([b, n]) => ({ text: `${n}, ${BORO[b]}`, note: "Street", street: true }))); each(out); return out; }
    const near1 = [];
    for (const [b, name, ns] of hits.slice(0, 6)) {
      const on = (await Promise.all(ns.map(lots))).flat().filter(l => +l.id[0] === b && l.street === name && l.house), fit = on.filter(l => l.house.startsWith(q.house)).sort((a, c) => a.house.length - c.house.length || a.house.localeCompare(c.house, "en", { numeric: true }));
      fit.slice(0, 4).forEach(l => put(l)); if (!fit.length) near1.push(...pickHouse(q, on).lots.slice(0, 2)); each(out); if (out.length >= 7) break;
    }
    if (out.length < 3) near1.forEach(l => put(l, true)); each(out); return out;
  }
  function pickHouse(q, found) {
    const same = found.filter(l => l.house === q.house); if (same.length) return { exact: true, lots: same };
    const val = h => { const p = h.match(/\d+/g).map(Number); return p.length > 1 ? p[0] * 1000 + p[1] : p[0]; }, want = val(q.house), by = {};
    for (const l of found) if (l.house && val(l.house) % 2 === want % 2) { const d = val(l.house) - want, b = l.id[0] + (d < 0 ? "a" : "b"), far = Math.abs(d) + (d > 0 ? .5 : 0); if (far <= 60 && (!by[b] || far < by[b].far)) by[b] = { far, after: d > 0, l }; }
    return { exact: false, lots: Object.values(by).sort((a, b) => a.after - b.after || a.far - b.far).map(x => x.l) };
  }

  // The sides of a lot as the tax map gives them: a curve, or points almost on a line, count as one side. a and b are its ends.
  function sides(ring) {
    const E = pairs(ring).map(([a, b]) => ({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]), t: Math.atan2(b[1] - a[1], b[0] - a[0]) })).filter(e => e.len > 0), turn = (p, q) => Math.abs(((q.t - p.t) * 180 / Math.PI + 540) % 360 - 180), soft = (p, q) => turn(p, q) < (Math.min(p.len, q.len) < 15 ? 12 : 3);
    let s = E.findIndex((e, k) => !soft(E.at(k - 1), e)); if (s < 0) s = 0; const out = [];
    for (let k = 0; k < E.length; k++) { const e = E[(s + k) % E.length], last = E[(s + k - 1 + E.length) % E.length]; if (k && soft(last, e)) { const o = out.at(-1); o.b = e.b; o.len += e.len; } else out.push({ a: e.a, b: e.b, len: e.len }); }
    return out.map(q => ({ ...q, len: Math.round(q.len * 10) / 10 }));
  }
  // ---- a site for the project: same rules as tools/lot/nyc-lot/fetch_lot.py ----
  function site(subject, all, solid, lines, version) {
    const [ox, oy] = subject.ring[0], move = r => r.map(([x, y]) => [r3(x - ox), r3(y - oy)]);
    const edges = l => {
      const others = all.filter(o => o !== l && meets(o.box, l.box, 6)), out = [];
      pairs(l.ring).forEach(([a, b], k) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 5) return;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], probe = [mid[0] + (b[1] - a[1]) / len * 4, mid[1] - (b[0] - a[0]) / len * 4];
        if (others.some(o => inside(probe, o.ring))) return;
        let best, d = 1 / 0; for (const s of lines) if (meets(s.box, l.box, 400)) for (let q = 1; q < s.pts.length; q++) { const e = seg(mid, s.pts[q - 1], s.pts[q]); if (e < d) { d = e; best = s; } }
        out.push([len, { edge: k, name: best?.name || "Street, name missing", width: best?.width || 0 }]);
      });
      return out.sort((a, b) => b[0] - a[0]).map(e => e[1]);
    };
    const bands = lines.flatMap(s => s.pts.slice(1).flatMap((b, k) => { const a = s.pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), h = (s.width || 50) / 2; if (!L) return []; const nx = -(b[1] - a[1]) / L * h, ny = (b[0] - a[0]) / L * h; return [{ name: s.name, ring: move([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]]) }]; }));
    return { schema: "arye-site/1", label: subject.name, note: `City records${version ? " " + version : ""}, not a survey`, subject: subject.id, streets: bands, lots: all.map(l => ({
      id: l.id, name: l.name, ring: move(l.ring), recorded_area: l.area, district: (l.record.city?.district.length ? l.record.city.district.map(d => d.name) : [l.record.ZoneDist1, l.record.ZoneDist2].filter(Boolean)).join(" / ") || "missing", streets: edges(l), ...(l === subject ? { parts: l.parts.map(p => ({ ...p, ...(p.ring ? { ring: move(p.ring) } : {}) })), record: { ...l.record, year: l.year, version, address: l.name + ", " + BORO[l.id[0]], bbl: l.parts[0].id, bbls: l.parts.map(p => p.id) } } : {}),
      buildings: solid.filter(b => b.lot === l.id || (l === subject && l.parts.some(p => p.id === b.lot))).map(b => ({ ring: move(b.ring), height: b.height > 0 ? b.height : r3(l.floors * 10), height_source: b.height > 0 ? "measured" : "estimated" })).filter(b => b.height > 0)
    })) };
  }
  // Joins lots that touch into one zoning lot. Shared sides cancel, even when one is longer than the other. null when they do not touch.
  function union(rings, tol = .7) {
    const pts = [], at = p => { let k = pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < tol); if (k < 0) k = pts.push(p) - 1; return k; }, rs = rings.map(r => r.map(at)), E = new Set();
    for (const r of rs) for (let k = 0; k < r.length; k++) {
      const a = r[k], b = r[(k + 1) % r.length]; if (a === b) continue; const A = pts[a], B = pts[b], L = (B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2;
      const on = pts.map((p, n) => [n, ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / L]).filter(([n, u]) => n !== a && n !== b && u > 0 && u < 1 && seg(pts[n], A, B) < tol).sort((x, y) => x[1] - y[1]).map(q => q[0]), way = [a, ...on, b];
      for (let q = 1; q < way.length; q++) { const back = way[q] + "," + way[q - 1]; if (E.has(back)) E.delete(back); else E.add(way[q - 1] + "," + way[q]); }
    }
    const next = {}; for (const e of E) { const [a, b] = e.split(",").map(Number); if (a in next) return null; next[a] = b; } const s = Object.keys(next)[0]; if (s === undefined) return null;
    const out = []; let k = +s; do { out.push(pts[k]); const n = next[k]; delete next[k]; k = n; } while (k !== undefined && k !== +s); return k === undefined || Object.keys(next).length ? null : clean(out);
  }
  // One lot, or several that form one zoning lot. The zoning of its whole outline is asked to the city's own zoning map.
  async function build(subject, reach = 350) {
    await start(); const parts = Array.isArray(subject) ? subject : [subject];
    if (parts.length > 1) {
      const ring = union(parts.map(l => l.ring)); if (!ring) throw Error("These lots do not touch along a side, or they leave a hole."); const big = [...parts].sort((a, b) => b.area - a.area)[0];
      subject = { ...big, id: parts.map(l => l.id).join("+"), name: parts.map(l => l.name).filter((n, k, all) => all.indexOf(n) === k).join(", "), area: parts.reduce((s, l) => s + l.area, 0), ring, box: box(ring) };
    } else subject = { ...parts[0] };
    subject.parts = parts.map(l => ({ id: l.id, area: l.area, name: l.name, ring: l.ring, floor_area: +l.record.BldgArea || 0, units: +l.record.UnitsRes || 0 })); const city = await City.facts(subject.ring, parts.map(l => l.id)).catch(() => null);
    subject.record = { ...subject.record, ...(city ? { city } : {}) };
    const b = [subject.box[0] - reach, subject.box[1] - reach, subject.box[2] + reach, subject.box[3] + reach], ours = new Set(parts.map(l => l.id)), put = ls => [subject, ...new Set(ls.filter(l => meets(l.box, b) && !ours.has(l.id)))];
    if (live) { const [ls, solid, lines] = await Promise.all([askLots(City.near(b)), askSolid(b), askStreets(b)]); return site(subject, put(ls), solid, lines, index.version); }
    const ns = near(b), all = put((await Promise.all(ns.map(lots))).flat());
    const ids = new Set([...all.map(l => l.id), ...ours]), solid = (await Promise.all(ns.map(buildings))).flat().filter(x => ids.has(x.lot));
    return site(subject, all, solid, ns.flatMap(n => tile(n).streets).filter(s => meets(s.box, b)), index.version);
  }

  // ---- the map on the page ----
  const kind = d => !d ? "" : /^R/.test(d) ? "r" : /^C/.test(d) ? "c" : /^M/.test(d) ? "m" : "p";
  let see = null, zones = false, asked = "", lastPick = null, group = null; // how it is seen; not a decision
  function open(el, { chosen, use, built = () => false, ask = () => {} }) {
    el.innerHTML = `<form class="mapfind" role="search"><span class="mapask"><input type="search" name="q" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="lotlist" aria-autocomplete="list" placeholder="Address, or block and lot" aria-label="Find a lot by address, BBL, or block and lot" value="${U.esc(asked)}"><ul id="lotlist" class="mapopts" role="listbox" aria-label="Suggested addresses" hidden></ul></span><button class="btn main">Find</button></form><div class="mapsay" role="status"></div>
      <div class="citymap"><canvas tabindex="0" role="application" aria-label="Map of New York City lots. Drag to move, plus and minus to zoom, Enter chooses the lot in the middle."></canvas><div class="mapkeys"><button type="button" class="btn" data-z="1.7" aria-label="Zoom in">+</button><button type="button" class="btn" data-z=".59" aria-label="Zoom out">−</button></div><div class="maptools"><button type="button" class="btn mapzone" aria-pressed="${zones}">Zoning colors</button><button type="button" class="btn mapmany" aria-pressed="${!!group}">Select several lots</button></div><p class="mapkey"${zones ? "" : " hidden"}>${[["studio", "Residence"], ["br2", "Commercial"], ["br1", "Manufacturing"]].map(([c, n]) => `<span><span class="sw" style="background:var(--${c})"></span>${n}</span>`).join("")}</p><div class="mapcard" hidden></div><div class="mapflag" hidden></div></div>`;
    const cv = el.querySelector("canvas"), g = cv.getContext("2d"), say = el.querySelector(".mapsay"), card = el.querySelector(".mapcard"), form = el.querySelector("form"), flag = el.querySelector(".mapflag"); let hot = null, W, H, ratio, due = 0, alive = true, picked = lastPick, own = [], wait = new Set();
    const css = n => { const d = document.createElement("i"); d.style.color = `var(--${n})`; cv.parentNode.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
    let C; const colors = () => { C = Object.fromEntries(["bg", "ink", "soft", "line", "fill", "unit", "prop", "studio", "br2", "br1", "mass1", "mass2"].map(n => [n, css(n)])); };
    const X = x => (x - see.x) * see.s + W / 2, Y = y => H / 2 - (y - see.y) * see.s, back = (px, py) => [see.x + (px - W / 2) / see.s, see.y - (py - H / 2) / see.s];
    const trace = (r, close = true) => { r.forEach((p, k) => g[k ? "lineTo" : "moveTo"](X(p[0]), Y(p[1]))); if (close) g.closePath(); };
    const redraw = () => { if (!due) due = requestAnimationFrame(() => { due = 0; if (alive && el.isConnected) paint(); }); };
    const fetchTile = (n, f) => { const id = f.name + n; if (wait.has(id)) return; wait.add(id); f(n).then(redraw, () => { say.textContent = "Part of the map did not load. Check the connection and move the map to try again."; setTimeout(() => wait.delete(id), 4000); }); };
    function paint() {
      if (!C) colors(); const a = back(0, H), b = back(W, 0), v = [a[0], a[1], b[0], b[1]], detail = see.s > (live ? .11 : .045), solid = see.s > .22;
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = C.mass1; g.fillRect(0, 0, W, H); g.lineJoin = "round";
      g.beginPath(); index.shore.forEach(r => trace(r)); g.fillStyle = C.bg; g.fill("evenodd");
      const seen = near(v), list = [];
      if (detail) {
        for (const n of seen) { fetchTile(n, lots); const t = tile(n); if (t?.list) list.push(t); if (solid && t?.list) fetchTile(n, buildings); }
        const groups = { "": [], r: [], c: [], m: [], p: [] };
        for (const t of list) for (const l of t.list) if (meets(l.box, v)) groups[l.use === "09" ? "p" : zones ? kind(l.record.ZoneDist1) : ""].push(l);
        const tint = { "": C.bg, r: C.studio, c: C.br2, m: C.br1, p: C.mass1 };
        for (const k in groups) { g.beginPath(); groups[k].forEach(l => trace(l.ring)); g.fillStyle = tint[k]; g.fill(); if (see.s > .09) { g.lineWidth = Math.min(1, see.s * 3); g.strokeStyle = C.mass2; g.stroke(); } }
        if (solid) { g.beginPath(); for (const t of list) for (const b of t.solid || []) if (meets(b.box, v)) trace(b.ring); g.fillStyle = C.mass2; g.fill(); g.lineWidth = .6; g.strokeStyle = C.soft; g.stroke(); }
      } else { g.beginPath(); index.main.forEach(m => trace(m.pts, false)); g.strokeStyle = C.mass2; g.lineWidth = 1.2; g.stroke(); }
      const mark = (l, color) => { g.beginPath(); trace(l.ring); g.lineWidth = 3; g.strokeStyle = color; g.stroke(); if ((l.box[2] - l.box[0]) * see.s < 14) { g.beginPath(); g.arc(X((l.box[0] + l.box[2]) / 2), Y((l.box[1] + l.box[3]) / 2), 9, 0, 7); g.stroke(); } };
      if (hot) { g.beginPath(); trace(hot.ring); g.globalAlpha = .1; g.fillStyle = C.ink; g.fill(); g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke(); }
      if (!group) [...own].sort((a, b) => built(b.id) - built(a.id)).forEach(l => { const c = built(l.id) ? C.ink : C.prop; g.beginPath(); trace(l.ring); g.globalAlpha = .16; g.fillStyle = c; g.fill(); g.globalAlpha = 1; mark(l, c); }); // the development lot in red, the rest of the zoning lot in black
      if (group) for (const l of [...group.values()].sort((a, b) => built(b.id) - built(a.id))) { const c = built(l.id) ? C.ink : C.prop; g.beginPath(); trace(l.ring); g.globalAlpha = .12; g.fillStyle = c; g.fill(); g.globalAlpha = 1; mark(l, c); }
      else if (picked && !own.some(l => l.id === picked.id)) mark(picked, C.unit);
      // Sides in feet, inside each lot, and the lot number in the middle, as on the tax map.
      if (see.s > .55) {
        const set = group ? [...group.values()] : picked ? (own.length > 1 && own.some(l => l.id === picked.id) ? own : [picked]) : [], chosenIds = new Set(set.map(l => l.id)), joined = set.length > 1 && union(set.map(l => l.ring));
        const side = (S, strong) => { g.font = `${strong ? "600 13" : "400 11"}px 'Instrument Sans',system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; for (const q of S) { const ax = X(q.a[0]), ay = Y(q.a[1]), bx = X(q.b[0]), by = Y(q.b[1]), L = Math.hypot(bx - ax, by - ay), text = String(q.len), w = g.measureText(text).width; if (q.len < 1 || L < w + 8) continue; const off = strong ? 11 : 8, x = (ax + bx) / 2 + (by - ay) / L * off, y = (ay + by) / 2 - (bx - ax) / L * off; if (x < 0 || y < 0 || x > W || y > H) continue; let r = Math.atan2(by - ay, bx - ax); if (Math.abs(r) > Math.PI / 2 + .01) r += Math.PI; g.save(); g.translate(x, y); g.rotate(r); g.lineWidth = 3; g.strokeStyle = C.bg; g.strokeText(text, 0, 0); g.fillStyle = strong ? C.ink : C.soft; g.fillText(text, 0, 0); g.restore(); } };
        for (const t of list) for (const l of t.list) { if (!meets(l.box, v)) continue; const strong = chosenIds.has(l.id); if (!(strong && joined)) side(l.sides ||= sides(l.ring), strong); const no = String(+l.id.slice(6)), x = X((l.box[0] + l.box[2]) / 2), y = Y((l.box[1] + l.box[3]) / 2); if ((l.box[2] - l.box[0]) * see.s > 60 && (l.box[3] - l.box[1]) * see.s > 60) { g.font = "600 13px 'Instrument Sans',system-ui,sans-serif"; g.lineWidth = 3; g.strokeStyle = C.bg; g.strokeText(no, x, y); g.fillStyle = strong ? C.ink : C.soft; g.fillText(no, x, y); } }
        if (joined) side(sides(joined), true);
      }
      // Names: straight pieces long enough for the text, each name once per part of the screen.
      g.font = "600 13px 'Instrument Sans',system-ui,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const taken = [];
      const write = (text, a, b) => { const x = (X(a[0]) + X(b[0])) / 2, y = (Y(a[1]) + Y(b[1])) / 2, L = Math.hypot(X(b[0]) - X(a[0]), Y(b[1]) - Y(a[1])), w = g.measureText(text).width; if (L < w + 10 || x < 10 || y < 10 || x > W - 10 || y > H - 10 || taken.some(t => Math.hypot(t[0] - x, t[1] - y) < (t[2] === text ? 260 : 46))) return; taken.push([x, y, text]); let r = Math.atan2(Y(b[1]) - Y(a[1]), X(b[0]) - X(a[0])); if (Math.abs(r) > Math.PI / 2) r += Math.PI; g.save(); g.translate(x, y); g.rotate(r); g.lineWidth = 4; g.strokeStyle = C.bg; g.strokeText(text, 0, 0); g.fillStyle = C.ink; g.fillText(text, 0, 0); g.restore(); };
      if (see.s > .12) for (const t of list) for (const s of t.streets) if (meets(s.box, v)) write(s.name, s.pts[0], s.pts.at(-1));
      if (!detail) for (const [name, x, y] of [["Manhattan", 991500, 222000], ["Bronx", 1020000, 251000], ["Brooklyn", 1000000, 176000], ["Queens", 1038000, 203000], ["Staten Island", 943000, 148000]]) { g.font = "600 15px 'Instrument Sans',system-ui,sans-serif"; g.lineWidth = 5; g.strokeStyle = C.bg; g.strokeText(name, X(x), Y(y)); g.fillStyle = C.ink; g.fillText(name, X(x), Y(y)); }
      const ft = [20, 50, 100, 200, 500, 1000, 2000, 5280, 10560, 26400].findLast(f => f * see.s < 130) || 20, w = ft * see.s; g.font = "600 13px 'Instrument Sans',system-ui,sans-serif"; g.textAlign = "left"; g.lineWidth = 4; g.strokeStyle = C.bg; const label = ft < 5280 ? ft + " ft" : ft / 5280 + (ft > 5280 ? " miles" : " mile"); g.strokeText(label, 12, H - 24); g.fillStyle = C.ink; g.fillText(label, 12, H - 24); g.fillRect(12, H - 13, w, 3); g.fillStyle = C.bg; g.fillRect(W - 34, H - 42, 26, 36); g.fillStyle = C.ink; g.textAlign = "center"; g.fillText("N", W - 21, H - 29); g.strokeStyle = C.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(W - 21, H - 10); g.lineTo(W - 21, H - 24); g.moveTo(W - 25, H - 19); g.lineTo(W - 21, H - 24); g.lineTo(W - 17, H - 19); g.stroke(); // the city map always has north up
      const busy = detail && seen.some(n => !tile(n)?.list); cv.dataset.ready = busy ? "" : "1"; if (busy) { g.strokeText("Loading lots", W / 2 - 40, 20); g.fillText("Loading lots", W / 2 - 40, 20); }
    }
    const fit = () => { W = cv.clientWidth; H = cv.clientHeight; ratio = Math.min(2, devicePixelRatio || 1); cv.width = W * ratio; cv.height = H * ratio; redraw(); };
    const zoom = (k, px = W / 2, py = H / 2) => { const p = back(px, py), s = Math.max(.0017, Math.min(4, see.s * k)); see = { s, x: p[0] - (px - W / 2) / s, y: p[1] + (py - H / 2) / s }; redraw(); };
    const load = async (b, ids) => { const t = b.textContent; b.disabled = true; b.textContent = "Loading"; try { const ls = (await Promise.all(ids.map(async id => group?.get(id) || (picked?.id === id ? picked : (await find(id)).lots[0])))).filter(Boolean), s = await build(ls); say.textContent = ""; const keep = group; group = null; const bad = use(s); if (bad) { group = keep; throw Error("Kept: " + bad); } } catch (e) { b.disabled = false; b.textContent = t; say.textContent = /touch/.test(e.message) ? e.message : /^Kept/.test(e.message) ? `This lot could not be used, so the project keeps its old one. ${e.message.slice(6)}` : "The lot did not load. Check the connection and try again."; } };
    // Several lots as one zoning lot: every tap adds a lot or takes it out.
    function many() {
      const L = [...group.values()], ring = L.length && union(L.map(l => l.ring)), by = L.reduce((o, l) => { const d = [l.record.ZoneDist1, l.record.ZoneDist2].filter(Boolean).join(" / ") || "no district"; o[d] = (o[d] || 0) + l.area; return o; }, {}), ds = Object.entries(by); el.querySelector(".mapmany").setAttribute("aria-pressed", "true"); card.hidden = false;
      card.innerHTML = `<div aria-live="polite"><b>${L.length ? `${L.length} lot${L.length > 1 ? "s" : ""}, ${U.n(L.reduce((s, l) => s + l.area, 0))} sf` : "Tap the lots to join"}</b>${L.length ? `<span>${U.esc(ds.map(([d, a]) => ds.length > 1 ? `${d}: ${U.n(a)} sf` : d).join(", "))}</span>${ring ? `<span>${dims(ring)}</span>` : ""}<span class="maplots">${L.map(l => `<button type="button" class="btn" data-out="${l.id}" aria-label="Take out ${U.esc(l.name)}">${U.esc(l.name)} ✕</button>`).join("")}</span>` : ""}${L.length > 1 && !ring ? `<span class="bad">These lots do not touch along a side, or they leave a hole. Add the lot between them.</span>` : ""}</div><p class="bar"><button type="button" class="btn main" data-join ${ring ? "" : "disabled"}>${L.length > 1 ? "Use as one zoning lot" : "Use this lot"}</button><button type="button" class="btn" data-stop>Cancel</button></p>`;
      ask({ label: L.length > 1 ? `Use ${L.length} lots as one zoning lot` : L.length ? "Use this lot" : "Tap the lots to join", go: ring ? b => load(b, L.map(l => l.id)) : null });
      card.querySelector("[data-join]").onclick = e => load(e.target, L.map(l => l.id)); card.querySelector("[data-stop]").onclick = () => several(false);
      card.querySelectorAll("[data-out]").forEach(b => b.onclick = () => { group.delete(b.dataset.out); many(); }); redraw();
    }
    const several = (on, first = []) => { say.textContent = ""; if (on) { group = new Map(first.map(l => [l.id, l])); many(); } else { group = null; el.querySelector(".mapmany").setAttribute("aria-pressed", "false"); card.hidden = true; ask(null); if (picked) show(picked); redraw(); } };
    const dims = ring => { const S = sides(ring).filter(q => q.len >= 1); return `Sides: ${S.slice(0, 8).map(q => q.len).join(", ")}${S.length > 8 ? ` and ${S.length - 8} more` : ""} ft <span class="soft">from city lot data, not a survey</span>`; };
    const center = l => { see = { x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2, s: Math.max(.6, Math.min(2.2, .38 * Math.min(W, H) / Math.max(l.box[2] - l.box[0], l.box[3] - l.box[1]))) }; };
    function show(l, move) {
      if (group) { if (move) { center(l); group.set(l.id, l); } else if (!group.delete(l.id)) group.set(l.id, l); return many(); }
      picked = lastPick = l; if (move) center(l);
      const r = l.record, mine = String(chosen()).split("+"), now = mine.includes(l.id); card.hidden = false; if (move && asked) requestAnimationFrame(() => card.scrollIntoView({ block: "nearest" }));
      const head = `<b>${U.esc(l.name)}</b><span>${BORO[l.id[0]]}, block ${+l.id.slice(1, 6)}, lot ${+l.id.slice(6)}</span>`, tell = x => card.querySelector("div").innerHTML = head + `<span class="dims">${dims(l.ring)}</span>${now && own.length > 1 ? `<span><strong>Zoning lot of ${own.length} lots, ${U.n(own.reduce((s, q) => s + q.area, 0))} sf</strong></span>` : ""}` + x, first = `<span>${U.n(l.area)} sf, ${U.esc([r.ZoneDist1, r.ZoneDist2, r.Overlay1].filter(Boolean).join(" / ") || "no district")}</span>`;
      card.innerHTML = `<div></div><p class="bar"><button type="button" class="btn main" data-one${now ? " disabled" : ""}>${now ? (mine.length > 1 ? `One of ${mine.length} project lots` : "Project lot") : "Use this lot"}</button><button type="button" class="btn" data-more-lot>${now && mine.length > 1 ? "Change the lots" : "Add more lots"}</button>${now ? "" : '<button type="button" class="btn" data-no>Cancel</button>'}</p>`; tell(first + "<span>Asking the city about zoning</span>");
      City.facts(l.ring, [l.id]).then(c => { if (picked !== l) return; const pc = q => q.map(d => `${d.name}${q.length > 1 || d.share < .99 ? ` ${U.n(d.share * 100)}%` : ""}`).join(", "); tell(`<span>${U.n(l.area)} sf, ${U.esc(pc(c.district) || "no district")}${c.overlay.length ? ", overlay " + U.esc(pc(c.overlay)) : ""}</span><span>${c.special.length ? U.esc(c.special.map(s => s.name).join(", ") + (c.sub.length ? ": " + c.sub.map(s => s.name).join("; ") : "")) : "Not in a special district"}</span><span>${c.mih.length ? "MIH area, options " + U.esc([...c.mih[0].options].join(", ")) : "Not in an MIH area"}</span><span class="soft">${U.esc(City.word(c))}</span>`); }, () => { if (picked === l) tell(first + "<span>The city's zoning map did not answer. Tap the lot again to retry.</span>"); });
      card.querySelector("[data-one]").onclick = e => load(e.target, [l.id]); const no = card.querySelector("[data-no]"); if (no) no.onclick = () => { asked = form.q.value = ""; picked = lastPick = null; ask(null); if (own[0]) show(own[0], true); else { card.hidden = true; redraw(); } }; ask(now ? null : { label: "Use this lot", go: b => load(b, [l.id]) }); card.querySelector("[data-more-lot]").onclick = () => several(true, now && own.length > 1 ? own : [l]);
      redraw();
    }
    const at = (px, py) => { const p = back(px, py); for (const t of Object.values(tiles)) for (const l of t.list || []) if (meets(l.box, [...p, ...p]) && inside(p, l.ring)) return l; };
    const tap = (px, py) => { if (see.s < (live ? .11 : .09)) return zoom(Math.max(4, .13 / see.s), px, py); const l = at(px, py); if (l) show(l); };
    // One finger or the mouse moves the map, two fingers zoom it.
    const down = new Map(); let moved = 0;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.offsetX, e.offsetY]); if (down.size === 1) moved = 0; };
    // The mouse over a lot names it. On a phone a tap opens its card.
    const over = (e, l) => { if (l !== hot) { hot = l; redraw(); } if (!l) { flag.hidden = true; return; } const mine = own.some(q => q.id === l.id) || group?.has(l.id); flag.textContent = LotPick.who(l, mine ? built(l.id) ? "built" : "dev" : ""); flag.hidden = false; flag.style.left = Math.max(6, Math.min(W - flag.offsetWidth - 6, e.offsetX + 16)) + "px"; flag.style.top = (e.offsetY + 20 + flag.offsetHeight > H ? e.offsetY - flag.offsetHeight - 12 : e.offsetY + 20) + "px"; };
    cv.onpointerleave = e => over(e, null);
    cv.onpointermove = e => { const was = down.get(e.pointerId); if (e.pointerType === "mouse") over(e, was || see.s < (live ? .11 : .09) ? null : at(e.offsetX, e.offsetY)); if (!was) return; const now = [e.offsetX, e.offsetY], other = [...down].find(([k]) => k !== e.pointerId)?.[1]; moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
      if (other) { const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(now[0] - other[0], now[1] - other[1]); moved = 99; if (d0 > 8) zoom(d1 / d0, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2); }
      else { see = { ...see, x: see.x - (now[0] - was[0]) / see.s, y: see.y + (now[1] - was[1]) / see.s }; redraw(); } down.set(e.pointerId, now); };
    cv.onpointerup = cv.onpointercancel = e => { if (down.delete(e.pointerId) && e.type === "pointerup" && !down.size && moved < 8) tap(e.offsetX, e.offsetY); };
    cv.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey && document.activeElement !== cv) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.offsetX, e.offsetY); }, { passive: false });
    cv.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) see = { ...see, x: see.x + d[0] * 60 / see.s, y: see.y + d[1] * 60 / see.s }; else if (e.key === "+" || e.key === "=") zoom(1.5); else if (e.key === "-") zoom(.67); else if (e.key === "Enter") tap(W / 2, H / 2); else return; e.preventDefault(); redraw(); };
    el.querySelectorAll("[data-z]").forEach(b => b.onclick = () => zoom(+b.dataset.z));
    el.querySelector(".mapzone").onclick = e => { zones = !zones; e.target.setAttribute("aria-pressed", zones); el.querySelector(".mapkey").hidden = !zones; redraw(); };
    const offer = (title, items) => { say.innerHTML = `<p>${title}</p><div class="bar"></div>`; items.forEach(([t, go]) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = t; b.onclick = go; say.lastElementChild.append(b); }); };
    const place = l => `${l.name}, ${BORO[l.id[0]]}`;
    // Suggestions while typing. Arrows and Enter, or a tap.
    const list = el.querySelector(".mapopts"); let opts = [], on = -1, turn = 0, wait1 = 0;
    const close = () => { list.hidden = true; on = -1; form.q.setAttribute("aria-expanded", "false"); form.q.removeAttribute("aria-activedescendant"); };
    const light = k => { on = k; [...list.children].forEach((q, n) => { q.setAttribute("aria-selected", n === k); if (n === k) q.scrollIntoView({ block: "nearest" }); }); k < 0 ? form.q.removeAttribute("aria-activedescendant") : form.q.setAttribute("aria-activedescendant", "lotopt" + k); };
    const fill = L => { opts = L; if (!L.length) return close(); list.innerHTML = L.map((q, n) => `<li id="lotopt${n}" role="option" data-n="${n}" aria-selected="false"><b>${U.esc(q.text)}</b>${q.note ? `<span>${U.esc(q.note)}</span>` : ""}</li>`).join(""); list.hidden = false; form.q.setAttribute("aria-expanded", "true"); on = -1; };
    const take = async q => { turn++; close(); if (q.street) { const [name, b] = q.text.split(", "); form.q.value = asked = `${name}, ${b}`; return form.requestSubmit(); } form.q.value = asked = q.text; say.textContent = q.lot ? "" : "Looking"; try { const l = q.lot || (await find(q.id)).lots[0]; if (!l) return form.requestSubmit(); say.textContent = ""; settle(l); } catch { say.textContent = "The lot did not load. Check the connection and try again."; } };
    // A searched address becomes the lot of the project at once; Undo brings the old one back. A tap on the map only shows the lot.
    const settle = l => { show(l, true); const b = card.querySelector("[data-one]"); if (!group && b && !b.disabled) { say.textContent = `Changing the project to ${l.name}`; load(b, [l.id]); } };
    form.q.oninput = e => { e.stopPropagation(); asked = form.q.value; say.textContent = ""; clearTimeout(wait1); const my = ++turn, text = asked.trim(); if (text.length < 2) return close(); wait1 = setTimeout(() => suggest(text, L => { if (my === turn && el.isConnected && document.activeElement === form.q) fill([...L]); }).then(L => { if (my === turn && !L.length) { close(); if (/\d/.test(text) && text.length > 5) say.textContent = "No address starts like that. Check the street, or tap the lot on the map."; } }, () => { if (my === turn) { close(); say.textContent = "Suggestions did not load. Check the connection."; } }), live ? 180 : 60); };
    form.q.onkeydown = e => { if (list.hidden) return; if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); light((on + (e.key === "ArrowDown" ? 1 : on < 0 ? 0 : -1) + opts.length) % opts.length); } else if (e.key === "Enter" && on >= 0) { e.preventDefault(); take(opts[on]); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    form.q.onblur = () => setTimeout(close, 150); list.onpointerdown = e => e.preventDefault(); list.onclick = e => { const q = e.target.closest("[data-n]"); if (q) take(opts[q.dataset.n]); };
    el.querySelector(".mapmany").onclick = () => several(!group, own.length > 1 ? own : picked ? [picked] : []);
    form.q.onchange = e => e.stopPropagation();
    form.onsubmit = async e => {
      e.preventDefault(); e.stopPropagation(); turn++; close(); asked = form.q.value.trim(); if (!asked) return; say.textContent = "Looking";
      try {
        const r = await find(asked), one = r.lots[0];
        if (r.street?.length) { say.textContent = "Add the house number, or tap the lot."; const b = box(r.street.flatMap(l => l.ring)); see = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) * .9 }; return redraw(); }
        if (!one) return say.textContent = "No lot has that address. Try the block and lot, such as Brooklyn block 412 lot 45, or tap the lot on the map.";
        if (r.lots.length > 1) { if (!r.exact) show(one, true); return offer(r.exact ? "More than one lot has it" : `The city lists no lot under that number. It is probably part of ${U.esc(place(one))}. Check it on the map, or see another`, r.lots.slice(r.exact ? 0 : 1, 6).map(l => [place(l), () => { say.textContent = ""; settle(l); }])); }
        say.textContent = r.exact ? "" : `The city lists no lot under that number. This is the closest one on the same side: ${place(one)}.`; r.exact ? settle(one) : show(one, true);
      } catch { say.textContent = "The map did not load. Check the connection and try again."; }
    };
    say.textContent = "Loading the city map";
    start().then(async () => {
      if (!el.isConnected) return; say.textContent = "";
      if (!live && !index.main[0]?.pts) index.main = index.main.map(([name, line]) => ({ name, pts: unpack(line, [index.x0, index.y0]) })), index.shore = index.shore.map(r => unpack(r, [index.x0, index.y0]));
      if (!see) { const b = box(index.shore.flat()); see = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min(cv.clientWidth / (b[2] - b[0]), cv.clientHeight / (b[3] - b[1])) }; }
      fit(); new ResizeObserver(() => { if (el.isConnected && cv.clientWidth !== W) fit(); }).observe(cv); new MutationObserver(() => { colors(); redraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const id = chosen(); if (/^\d{10}/.test(id)) own = (await Promise.all(id.split("+").map(async n => (await find(n)).lots[0]))).filter(Boolean); if (!el.isConnected) return; if (group) many(); else if (picked) show(picked); else if (own[0]) show(own[0], true);
    }).catch(() => { el.querySelector(".citymap").hidden = form.hidden = true; say.textContent = "The city map is not available in this copy of the page. Choose a lot on the block below, or load a lot file."; });
    let last = String(chosen()); return async () => { await 0; const id = String(chosen()), other = id !== last; last = id; own = /^\d{10}/.test(id) ? (await Promise.all(id.split("+").map(async n => (await find(n)).lots[0]).map(p => p.catch(() => null)))).filter(Boolean) : []; if (id !== String(chosen())) return;
      if (other) { picked = lastPick = group = null; asked = form.q.value = ""; say.textContent = ""; ask(null); el.querySelector(".mapmany").setAttribute("aria-pressed", "false"); if (own[0] && index) return show(own[0], true); card.hidden = true; if (index) { const b = box(index.shore.flat()); see = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) }; } return redraw(); }
      if (group) many(); else if (picked) show(picked); };
  }
  // What the city record says of some tax lots, by BBL. null when the record cannot be read now.
  async function records(ids) {
    try { await start(); const where = `BBL IN (${ids.map(Number).join()})`, want = new Set(ids), [got, more] = await Promise.all([live ? askLots({ where }) : Promise.all([...new Set(ids.flatMap(id => index.blocks[+id.slice(0, 6)] || []))].map(lots)).then(L => L.flat().filter(l => want.has(l.id))),
      // Owner and recorded sides, only for the PDF of this block. The downloaded map never has them.
      live ? City.rows("lots", { where, outFields: "BBL,OwnerName,LotFront,LotDepth", returnGeometry: "false" }).then(L => Object.fromEntries(L.map(([a]) => [Math.round(a.BBL), a]))).catch(() => ({})) : get("blocks.json").catch(() => ({}))]);
      return got.length ? Object.fromEntries(got.map(l => [l.id, { built: +l.record.BldgArea || 0, units: +l.record.UnitsRes || 0, floors: +l.floors || 0, use: l.use, special: l.record.SPDist1 || "", owner: more[l.id]?.OwnerName || "", front: +more[l.id]?.LotFront || 0, depth: +more[l.id]?.LotDepth || 0 }])) : null; } catch { return null; }
  }
  return { unpack, inside, records, read, find, suggest, sides, build, site, union, open, boro: BORO, file: get, get live() { return live; }, from(where, how) { base = where; index = null; folder = true; if (how) return (globalThis.fetch = how); } };
})();
globalThis.CityMap = CityMap;
