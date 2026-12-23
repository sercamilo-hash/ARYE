// New York City's own databases, asked at the moment they are needed.
// Three ways, in this order: straight from the page (own web address, or the file opened on a computer),
// through a connector named "NYC City Data" (inside claude.ai, which blocks other sites), or the copy saved with the page.
// Every answer says which way it came and its date. Nothing about the project is sent: only a place, a street or a lot number.
const City = (() => {
  const DCP = "https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/", CONNECTOR = "NYC City Data";
  const LAYERS = { lots: DCP + "MAPPLUTO", streets: DCP + "DCM_Street_Center_Line", boroughs: DCP + "NYC_Borough_Boundary", district: DCP + "nyzd", overlay: DCP + "nyco", special: DCP + "nysp", sub: DCP + "nysp_sd", mih: DCP + "nycmih", edes: DCP + "nyedesignations", transit: DCP + "Transit_Zones", buildings: "https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/BUILDING_view" };
  const LOT = ["BBL", "Address", "LotArea", "BldgArea", "ResArea", "UnitsRes", "NumFloors", "YearBuilt", "LandUse", "ZoneDist1", "ZoneDist2", "Overlay1", "SPDist1", "SPDist2", "SplitZone", "LtdHeight", "LotType", "ZoneMap", "CD", "EDesigNum", "PFIRM15_FLAG", "MIHOption1", "MIHOption2", "MIHOption3", "MIHOption4", "TrnstZone", "ResidFAR", "AffResFAR", "CommFAR", "FacilFAR", "ManuFAR", "HistDist", "Landmark", "Version"];
  let way = null, copy = null, trying = null;
  const straight = async (layer, q) => { const r = await fetch(`${LAYERS[layer]}/FeatureServer/0${q ? "/query?" + new URLSearchParams({ f: "json", ...q }) : "?f=json"}`); const d = await r.json(); if (!r.ok || d.error) throw Error(d.error?.message || "The city service did not answer"); return d; };
  const connector = async (layer, q) => { const mcp = await globalThis.claude.use("mcp"), r = await mcp.callTool(CONNECTOR, "query_nyc", { layer, params: q || {} }), d = r.payload; if (!d || d.error) throw Error("The connector did not answer"); return typeof d === "string" ? JSON.parse(d) : d; };
  const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error("No answer in time")), ms))]);
  // Which way works here. Tried once; again() forgets it.
  const open = () => trying || (trying = (async () => {
    const test = { where: "OBJECTID=1", outFields: "OBJECTID", returnGeometry: "false" };
    try { await limit(straight("district", test), 6000); return way = "live"; } catch {}
    if (globalThis.claude?.use) try { if (await limit(globalThis.claude.use("mcp"), 4000)) { await limit(connector("district", test), 9000); return way = "connector"; } } catch {}
    return way = "saved";
  })());
  async function ask(layer, q) { await open(); if (way === "saved") throw Error("The city cannot be reached from here"); return (way === "live" ? straight : connector)(layer, q); }
  // All pages of an answer, as [attributes, rings or lines].
  async function rows(layer, q) {
    const out = []; for (;;) { const d = await ask(layer, { outSR: 2263, geometryPrecision: 1, resultOffset: out.length, ...q }); for (const f of d.features || []) out.push([f.attributes, f.geometry?.rings || f.geometry?.paths || []]); if (!d.exceededTransferLimit || !d.features?.length) return out; }
  }
  const near = (b, m = 0) => ({ where: "1=1", geometry: [b[0] - m, b[1] - m, b[2] + m, b[3] + m].map(x => Math.round(x)).join(), geometryType: "esriGeometryEnvelope", inSR: 2263, spatialRel: "esriSpatialRelIntersects" });

  // ---- how much of a lot lies in a zone. Exact, for any outline, with holes ----
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const area = r => r.reduce((s, p, k) => { const q = r[(k + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  function clip(poly, tri) { // the part of poly inside a triangle that turns left
    for (let k = 0; k < 3 && poly.length; k++) { const a = tri[k], b = tri[(k + 1) % 3], out = []; for (let j = 0; j < poly.length; j++) { const p = poly[j], q = poly[(j + 1) % poly.length], u = cross(a, b, p), w = cross(a, b, q); if (u >= 0) out.push(p); if ((u > 0 && w < 0) || (u < 0 && w > 0)) out.push([p[0] + (q[0] - p[0]) * u / (u - w), p[1] + (q[1] - p[1]) * u / (u - w)]); } poly = out; }
    return poly;
  }
  function shared(lot, rings) { // sum over signed triangles: works for lots that are not convex
    const o = lot[0]; let s = 0; const local = rings.map(r => r.map(p => [p[0] - o[0], p[1] - o[1]])), L = lot.map(p => [p[0] - o[0], p[1] - o[1]]);
    for (let k = 1; k + 1 < L.length; k++) { let t = [L[0], L[k], L[k + 1]]; const g = Math.sign(area(t)); if (!g) continue; if (g < 0) t = [t[0], t[2], t[1]]; for (const r of local) s += g * area(clip(r, t)); }
    return Math.abs(s);
  }
  const box = r => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))], day = t => new Date(t).toISOString().slice(0, 10);
  const say = x => x && x !== "None" ? String(x).trim() : "";
  // Zoning of one zoning lot. ring in State Plane feet, bbls of its tax lots. Slivers under half a percent are drawing noise.
  async function facts(ring, bbls) {
    await open(); const b = box(ring), A = Math.abs(area(ring)), W = {}, KEYS = ["district", "overlay", "special", "sub", "mih"], c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; let release, edes, transit = "";
    if (way === "saved") {
      if (!copy) { copy = await CityMap.file("zoning.json"); for (const k of KEYS) copy[k] = copy[k].map(([a, bx, ...r]) => ({ a, bx, r })); }
      for (const k of KEYS) W[k] = copy[k].filter(z => z.bx[0] < b[2] && z.bx[2] > b[0] && z.bx[1] < b[3] && z.bx[3] > b[1]).map(z => [z.a, z.r.map(t => CityMap.unpack(t, [0, 0]))]);
      release = copy.release; edes = copy.edes.filter(e => bbls.includes(String(e[1]))).map(([number, bbl, k]) => ({ number, lot: String(bbl), needs: copy.needs[k] }));
    } else {
      const F = { district: "ZONEDIST", overlay: "OVERLAY", special: "SDNAME,SDLBL", sub: "SUBDIST,SUB_AREA_NM,SDLBL", mih: "Status,ProjectNam,DateAdopte,ZR_Map,MIH_Option" };
      const [info, e, t, ...z] = await Promise.all([ask("district"), rows("edes", { where: `BBL IN (${bbls.map(Number).join()})`, outFields: "ENUMBER,BBL,DESCRIPTION", returnGeometry: "false" }), rows("transit", { ...near([...c, ...c], 1), outFields: "TranstZone", returnGeometry: "false" }), ...KEYS.map(k => rows(k, { ...near(b), outFields: F[k] }))]);
      KEYS.forEach((k, n) => W[k] = z[n]); release = day(info.editingInfo?.dataLastEditDate || info.editingInfo?.lastEditDate || Date.now()); edes = e.map(([a]) => ({ number: a.ENUMBER, lot: String(Math.round(a.BBL)), needs: a.DESCRIPTION || "" })); transit = t[0]?.[0].TranstZone || "";
    }
    const part = (k, name) => { const m = {}; for (const [a, r] of W[k]) { const s = shared(ring, r) / A; if (s > .005) { const n = name(a); m[n] = Math.min(1, (m[n] || 0) + s); } } return Object.entries(m).map(([name, s]) => ({ name, share: Math.round(s * 1000) / 1000 })).sort((x, y) => y.share - x.share); };
    const special = part("special", a => a.SDLBL + "|" + a.SDNAME).map(s => ({ code: s.name.split("|")[0].trim(), name: s.name.split("|")[1].trim(), share: s.share })), sub = part("sub", a => [a.SDLBL, say(a.SUBDIST), say(a.SUB_AREA_NM)].join("|")).map(s => { const [code, ...n] = s.name.split("|"); return { code, name: n.filter(Boolean).join(", "), share: s.share }; });
    const mih = part("mih", a => JSON.stringify([say(a.ProjectNam), say(a.MIH_Option), say(a.ZR_Map), a.DateAdopte ? day(a.DateAdopte) : "", say(a.Status)])).map(s => { const [project, option, map, adopted, status] = JSON.parse(s.name); return { project, option, options: (option.match(/\d/g) || []).join(""), map, adopted, status, share: s.share }; });
    return { way, asked: new Date().toISOString(), release, area: Math.round(A), district: part("district", a => a.ZONEDIST), overlay: part("overlay", a => a.OVERLAY), special, sub, mih, edes, transit };
  }
  const word = f => !f ? "" : f.way === "saved" ? `Saved copy of the city's data, ${f.release}. This address cannot ask the city.` : `Asked the city on ${new Date(f.asked).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. City release ${f.release}.`;
  return { open, ask, rows, near, facts, shared, word, LAYERS, LOT, CONNECTOR, get way() { return way; }, again() { way = trying = null; } };
})();
globalThis.City = City;
