// The office zoning sheet. Same chapters and columns as the Excel template, filled from the city record and the
// official Zoning Resolution. Every row says how sure it is and where to check it.
const ZOLA = "https://zola.planning.nyc.gov", KEY = ["far", "max_height", "base_height", "upper", "front", "rear", "side"];
const EDIT = { far: ["FAR", 0.5, 18, 0.01], max_height: ["Maximum height, ft", 20, 800, 1], base_height: ["Maximum base height, ft", 15, 400, 1], upper: ["Front setback, ft", 0, 30, 1], front: ["Front yard, ft", 0, 40, 1], rear: ["Rear yard, ft", 0, 60, 1], side: ["Side yard, ft", 0, 30, 1] };
const ft = x => U.n(x, 1) + " ft", sf = x => U.n(x) + " sf", BORO = ["", "Manhattan", "Bronx", "Brooklyn", "Queens", "Staten Island"];
const LOT = { 1: "Block assemblage", 2: "Waterfront lot", 3: "Corner lot", 4: "Through lot", 5: "Interior lot", 6: "Interior lot, no street frontage", 7: "Island lot", 8: "Alley lot", 9: "Submerged lot" };
const spots = {
  zola: r => [r?.bbl ? "ZoLa, this lot" : "ZoLa, city zoning map", r?.bbl ? `${ZOLA}/l/lot/${+r.bbl[0]}/${+r.bbl.slice(1, 6)}/${+r.bbl.slice(6)}` : ZOLA],
  street: () => ["City street map, legal width", "https://streets.planning.nyc.gov"], fema: () => ["FEMA flood maps", "https://msc.fema.gov"], oer: () => ["Office of Environmental Remediation", "https://www.nyc.gov/oer"],
  acris: () => ["ACRIS, zoning lot declarations", "https://a836-acris.nyc.gov"], survey: () => ["Site survey"], team: () => ["The team's reviewed Excel"]
};

const NAMES = { far_total: "Maximum total floor area ratio", comm: "Commercial floor area ratio", facil: "Community facility floor area ratio", min_base: "Minimum base height", cover: "Lot coverage", wall: "Street wall location", units: "Density", cars: "Parking", use: "Uses", note: "Also" };
// Everything the sheet states. Pure: the same lot, program and typed values always give the same sheet.
// The program: MIH where the city mapped it, UAP elsewhere, unless a person chooses another.
const programOf = (v, i) => i.program !== "auto" ? i.program : (v.record?.city ? v.record.city.mih.length : v.record?.MIH) ? "MIH" : "UAP";
function sheet(v, i) {
  i = { ...i, program: programOf(v, i) };
  const rec = v.record, xs = v.boundary.ring.map(p => p[0]), ys = v.boundary.ring.map(p => p[1]), W = Math.max(...xs) - Math.min(...xs), D = Math.max(...ys) - Math.min(...ys), S = ArYe.site.fronts(v.boundary), ZL = v.zoning_lot, whole0 = ZL || v.boundary, SA = ZL ? ArYe.site.fronts(ZL) : S, A = v.lot_area, C = rec?.city, K = ArYe.site.core(v.boundary);
  // A street at the back counts only when the main part of the lot reaches it; on an L the arm that does is measured in Concept.
  const arm = S.find(s => s.side === "N" && !ArYe.site.behind(v.boundary, s)), on = x => S.some(s => s.side === x && s !== arm), corner = (on("S") || on("N")) && (on("E") || on("W")), through = !corner && ((on("S") && on("N")) || (on("E") && on("W"))), wide = s => s.width >= 75, widest = S.reduce((a, s) => Math.max(a, s.width), 0);
  // The area within 100 ft may come from a survey or from counsel. Then every part keeps its proportion and the total is that one.
  const raw0 = r => ArYe.site.within(whole0, 100, wide, r), whole1 = ZL ? ZL.lots.reduce((a, p) => a + p.area * raw0(p.ring), 0) / A : raw0(whole0.ring), told = i.near_area > 0 && whole1 > .001 ? Math.min(1, i.near_area / A) / whole1 : 0;
  const closeOf = r => told ? Math.min(1, raw0(r) * told) : Math.round(raw0(r) * 1e4) / 1e4, close = told ? Math.min(1, i.near_area / A) : ZL ? closeOf(ZL.ring) : Math.round(ArYe.site.within(v.boundary, 100, wide) * 100) / 100, here = ZL ? closeOf(v.boundary.ring) : close, near = here > 0, whole = here > .99, lot = `${v.district}, ${Math.round(A)} sf`, sample = rec?.version === "invented";
  const typed = {}, stale = [], T = i.typed || {}; for (const k in T) if (T[k].lot && T[k].lot !== lot) stale.push(k); else typed[k] = T[k].v;
  // The districts of the lot with their share, each with the residence district whose rules it follows.
  const mih = C ? C.mih.map(m => m.options).join("") : rec?.MIH || "", names = i.rezoning ? [{ name: i.rezoning, share: 1 }] : C?.district.length ? C.district : [{ name: v.district.split(" / ")[0], share: 1 }], all1 = names.reduce((a, p) => a + p.share, 0), codes = C ? C.special.map(x => x.code) : [rec?.SPDist1, rec?.SPDist2].filter(Boolean), subs = (C?.sub || []).map(x => x.name);
  const chapters = ZR.rules(codes, subs, names.map(p => p.name), i.program), said = id => chapters.flatMap(c => c.rules.filter(q => q.id === id)), KEYS = { far: "far", max_height: "max_height", base_height: "base_height", upper: "upper", front: "front", rear: "rear", side: "side", min_base: "min_base" }, law = {};
  for (const id in KEYS) { const q = said(id), x = [...new Set(q.filter(y => Number.isFinite(y.value)).map(y => y.value))]; if (x.length === 1 && q.every(y => Number.isFinite(y.value))) law[id] = q[0]; }
  const parts = names.map(p => { const res = ZR.residence(p.name), n = res && ZR.bulk(res, true, i.program, !!mih), f = res && ZR.bulk(res, false, i.program, !!mih), own = law.far && (!law.far.district || [].concat(law.far.district).includes(p.name)) ? law.far.value : null; return { name: p.name, share: p.share / all1, res, n, f, far: own ?? (res ? n.far * close + f.far * (1 - close) : 0), std: res ? n.standard * close + f.standard * (1 - close) : 0 }; });
  const top = parts.filter(p => p.res).sort((a, b) => b.share - a.share)[0], d = top?.res || "", split = parts.length > 1, aff = i.program !== "Market", b = top ? { ...(here >= .5 ? top.n : top.f), far: Math.round(parts.reduce((a, p) => a + p.share * p.far, 0) * 1000) / 1000, standard: parts.reduce((a, p) => a + p.share * p.std, 0) } : null, sp = codes, area5 = x => U.n(x, 0) + " sf";
  // Reasons that make a rule uncertain for this lot, before looking at the rule itself.
  const unread = sp.filter(x => !chapters.some(c => c.code === x));
  const doubt = [split && `The lot is split between districts. Height, yards and parking shown are those of ${top?.name || names[0].name}.`, unread.length && `Special district ${unread.join(", ")} can change this. Its chapter is not read by code.`, i.rezoning && `It uses a proposed rezoning to ${i.rezoning}, not today's district.`, !rec && "The district was typed, not read from the city."].filter(Boolean);
  const rows = [], reviewed = i.reviewed || {}, spec = sp.map(x => [x, ZR.special(x)]), extra = id => said(id).length ? "\nSpecial district: " + said(id).map(q => q.text).join("\nSpecial district: ") : "";
  const head = (zr, title) => rows.push({ head: 1, zr, title });
  // o: ok = true (certain) or a reason to review it; none = missing; where = links; edit = delivers a value
  const add = (id, zr, title, text, o = {}) => {
    const T0 = id in typed && KEY.includes(id); if (law[id] && !T0) { zr = law[id].zr; o = { ...o, ok: true }; } if (said(id).length && !T0) { text += extra(id); if (!law[id] && !o.none) o = { ...o, ok: "The special district sets its own rule here. Read it and type the value." }; }
    const why = o.none ? [o.none] : [T0 && "Typed by hand.", !T0 && o.ok !== true && o.ok, ...(o.law === false ? [] : T0 ? [] : doubt)].filter(Boolean), mark = reviewed[id], r = { id, zr, title, text, edit: o.edit, where: [...(zr ? zr.match(/\d+-\d+/g) || [] : []).map(s => ["ZR " + s, ZR.link(s)]), ...(why.length && o.law !== false && !o.none ? spec.filter(s => s[1]).map(s => [s[1][0], ZR.site + s[1][1]]) : []), ...(o.where || []).map(w => spots[w](rec))] };
    r.status = why.length ? (o.none ? "missing" : "review") : "ok"; r.why = why.join(" ") || o.said || ZR.read; r.stamp = `${text}|${i.program}|${lot}`;
    if (mark && r.status !== "ok") { if (mark.of === r.stamp) { r.status = "ok"; r.by = mark.by; r.why = `Reviewed by ${mark.by}. ${r.why}`; } else r.why = `It changed after ${mark.by} reviewed it. ${r.why}`; }
    rows.push(r); return r;
  };
  const city = sample ? "Invented for the sample project." : `${C ? City.word(C) + " " : ""}Lot record${rec?.version ? " " + rec.version : ""}.`, list = q => q.map(x => x.name + (q.length > 1 || x.share < .99 ? ` on ${U.n(x.share * 100, 1)}% of the lot` : "")).join("\n"), info = (id, title, x, o = {}) => add(id, "", title, x || "Not in the city record", { law: false, said: city, ok: true, where: ["zola"], ...o, ...(x ? {} : rec ? {} : { none: "This lot was typed by hand, so there is no city record." }) });

  // ---- property information ----
  head("", "Property information");
  info("address", "Address", sample ? "Sample lot, not a real one" : rec?.address);
  info("block", "Block", sample ? "None" : rec?.bbl && String(+rec.bbl.slice(1, 6)));
  info("lots", "Tax lots", sample ? "None" : rec?.bbl && (ZL ? ZL.lots.map(p => `${p.no}, ${p.built ? "zoning lot" : "development"}`).join("\n") : (rec.bbls || [rec.bbl]).map(x => +x.slice(6)).join(", ")), sample ? {} : { ok: rec?.bbls?.length > 1 ? "Confirm that these lots form one zoning lot." : "Only one tax lot is loaded. Confirm which lots form the zoning lot.", where: ["acris", "zola"] });
  info("area", "Zoning lot area", `${U.n(A, 2)} sf`, { ok: rec?.survey === "all" ? true : rec?.survey ? "Only some lots have the area of the survey." : sample || "Measured on the city's tax map, not on a survey.", ...(rec?.survey === "all" ? { said: "From the survey, typed by the team." } : {}), where: ["survey", "zola"] });
  info("type", "Lot type", arm ? `${corner ? "Corner" : "Interior"} lot, with a part that reaches ${arm.name}` : corner ? "Corner lot" : through ? "Through lot" : "Interior lot", rec?.LotType && !(rec.bbls?.length > 1) && LOT[rec.LotType] && !(corner ? "3" : through ? "4" : "5678").includes(rec.LotType) ? { ok: `The city record says ${LOT[rec.LotType].toLowerCase()}.` } : {});
  info("streets", "Street widths", SA.map(s => s.width ? `${s.name}: ${ft(s.width)}, ${wide(s) ? "wide" : "narrow"} street` : `${s.name}: width missing`).join("\n"), { ok: sample || "Measured between lots. A street of 75 ft or more is wide; the legal width decides.", where: ["street"] });
  info("district", "Zoning district", i.rezoning ? `${i.rezoning}, proposed\n${v.district}, today` : C ? list(C.district) + (C.overlay.length ? "\nCommercial overlay " + list(C.overlay) : "") : [v.district, rec?.Overlay1 && "commercial overlay " + rec.Overlay1].filter(Boolean).join(", "), i.rezoning ? { ok: "The rezoning is proposed. The city shows today's district until it is approved." } : C && rec.ZoneDist1 && !C.district.some(q => q.name === rec.ZoneDist1) ? { ok: `The city's two databases disagree: the zoning map says ${C.district[0]?.name}, the lot record says ${rec.ZoneDist1}. The zoning map is used.` } : split || (!C && rec?.SplitZone === "Y") ? { ok: "The lot is split between districts." } : {});
  info("special", "Special zoning district", rec && (C ? (C.special.length ? C.special.map(x => `${x.name} (${x.code})${x.share < .99 ? `, ${U.n(x.share * 100, 1)}% of the lot` : ""}`).join("\n") + (C.sub.length ? "\n" + list(C.sub) : "") : "None") : sp.length ? spec.map(([x, c]) => c ? `${c[0]} (${x})` : x).join("\n") : "None"), sp.length ? { ok: unread.length ? "Read its chapter before using any value below." : true, where: ["zola"] } : {});
  if (rec?.LtdHeight) info("limited", "Limited height district", rec.LtdHeight, { ok: "It can set a lower height than the one below." });
  if (rec?.Historic) info("historic", "Historic district or landmark", rec.Historic, { ok: "Landmarks Preservation Commission approval is needed." });
  info("map", "Zoning map", rec?.ZoneMap || (sample ? "None" : ""));
  info("cd", "Community board", rec?.CD ? `${BORO[+String(rec.CD)[0]]} community district ${+String(rec.CD).slice(1)}` : sample ? "None" : "");
  info("mih", "MIH site", rec && (C?.mih.length ? C.mih.map(m => `Yes, ${m.option.toLowerCase()}: ${m.project}, adopted ${m.adopted}${m.share < .99 ? `, ${U.n(m.share * 100, 1)}% of the lot` : ""}`).join("\n") : mih ? `Yes, options ${[...mih].join(", ")}` : "No"), mih && i.program === "Market" ? { ok: "The lot is in an MIH area but the program is Market." } : rec && !mih && i.program === "MIH" ? { ok: "The program is MIH but the city shows no MIH area here. Confirm it in Appendix F." } : {});
  info("edes", "E-designation", rec && ((C?.edes.length && [...new Set(C.edes.map(x => x.number))].join(", ")) || rec.EDesigNum || "None"), C?.edes.length && !rec.EDesigNum ? { ok: "The city's E-designation list has it; the lot record does not. The list is used." } : {});
  info("flood", "Flood zone", rec && (rec.PFIRM15_FLAG === "1" || rec.PFIRM15_FLAG === 1 ? "In the preliminary 2015 flood map" : "Outside the preliminary 2015 flood map"), sample ? {} : { ok: "The zone and the effective map are checked at FEMA.", where: ["fema", "zola"] });
  info("oer", "OER", rec && (C?.edes.length ? [...new Set(C.edes.map(x => `${x.number}: ${x.needs.split(";").map(q => q.replace(/\*/g, "").trim()).filter(Boolean).join("; ")}`))].join("\n") : rec.EDesigNum ? `See ${rec.EDesigNum}: hazardous materials, air or noise` : "Not required by an E-designation"), rec?.EDesigNum && !C?.edes.length ? { ok: "The city record does not say which of the three apply.", where: ["oer", "zola"] } : { where: ["oer"] });
  info("transit", "Transit zone", C?.transit || rec?.TrnstZone);

  // ---- the resolution ----
  const HS = ZR.low(d) ? "23-422" : "23-432", need = d ? {} : { none: `${names[0].name || "This district"} does not allow new residences by itself, or is not in the tables. If a rezoning is proposed, choose its district above.`, where: ["zola", "team"] }, dep = b?.depends ? (near && whole ? true : near ? "Part of the lot is more than 100 ft from the wide street, where other values apply." : "It changes within 100 ft of a wide street. Check that none is that close.") : true;
  const val = (k, auto) => k in typed ? typed[k] : auto, say = (t, none = "Missing") => d ? t() : none;
  // Eligible site: more height, less lot coverage. A special district with its own height comes first.
  const E = d && !said("max_height").length ? ZR.eligible(d, A, here >= .5, i.program) : null, over0 = !!E && typed.max_height > b.height, eligible = !!E && (!("max_height" in typed) || over0) && E.height > b.height && (i.eligible === "yes" || (i.eligible !== "no" && E.qualifies));
  const out = { far: val("far", b?.far ?? 0), max_height: val("max_height", law.max_height?.value ?? (eligible ? E.height : b?.height) ?? 0), base_height: val("base_height", law.base_height?.value ?? b?.base ?? 0) };
  const main = S[0], deep = K.y1 - K.y0, mid = through && deep >= 110 ? Math.max(20, 40 - Math.max(0, 190 - deep)) : 0, shallow = D < 95, rear0 = corner ? 20 : through ? (mid ? deep / 2 + mid / 2 : 0) : 30, rear = shallow && !corner && !through ? Math.max(10, 30 - (95 - D) / 2) : rear0;
  Object.assign(out, { upper: val("upper", law.upper?.value ?? (main && wide(main) ? 10 : 15)), front: val("front", law.front?.value ?? 0), rear: val("rear", law.rear?.value ?? ArYe.site.r3(rear)), side: val("side", law.side?.value ?? 0) });
  // An interior lot: 20 ft behind the floors up to 75 ft high, the full yard above (ZR 23-342). Concept can step the rear wall.
  if (!corner && !through && !shallow && W >= 40 && !("rear" in typed) && !law.rear && out.rear > 20) Object.assign(out, { rear_low: 20, rear_to: 75 });
  const zfa = out.far * A, density = Math.floor(zfa / 680 + 0.25), cover = eligible && E.cover ? E.cover : corner ? 1 : 0.8;

  head("12-10", "Definitions");
  add("ulow", "12-10", "Floor area: ultra low energy building", "5% of the floor area of a fully electrified or ultra low energy building does not count, if the building qualifies.", { ok: "Only if the team certifies the building as ultra low energy.", where: ["team"] });
  for (const [x, c] of spec) {
    const q = chapters.find(y => y.code === x), title = c ? c[0] : "Special district " + x; head("", title);
    if (!q) add("sp-" + x, "", title, "Its own use, floor area, yard, height and parking rules replace or add to the ones below.", { none: "The chapter is not read by code. Type its values in the rows below.", where: ["team"] });
    else { const more = q.rules.filter(y => !["far", "max_height", "base_height", "upper", "front", "rear", "side"].includes(y.id)); more.forEach((y, k) => add(`sp-${x}-${k}`, y.zr, NAMES[y.id] || "Note", y.text, { law: false, ok: true, said: `Read in the official text${q.read ? " on " + q.read : ""}${y.amended ? `, amended ${y.amended}` : ""}.` })); if (q.maybe.length) add("sp-" + x + "-sub", "", "Depends on the subdistrict", [...new Set(q.maybe.map(y => `${[].concat(y.sub).map(z => z.length < 3 ? "Subdistrict " + z : z).join(" or ")}: ${y.text.replace(/^Subdistrict \w+[,:]\s*/, "").replace(/^./, c => c.toUpperCase())} (ZR ${y.zr})`))].slice(0, 12).join("\n"), { ok: "The city's map does not say which subdistrict this lot is in. Find it on the maps of the chapter and type the values.", law: false, where: ["zola"] }); if (!more.length && !q.maybe.length) add("sp-" + x, "", title, "No rule found for this district and part of the special district.", { ok: "Open the chapter and confirm.", law: false }); }
  }
  head("22-10", "Use regulations");
  add("use", "22-10", "Permitted uses", d ? "Use group II, residences, is permitted." + (rec?.Overlay1 || C?.overlay.length || /^C/.test(top.name) ? " Commercial uses are permitted too." : "") : "Missing", { ...need, ...((rec?.Overlay1 || C?.overlay.length || /^[CM]/.test(top?.name || "")) && d ? { ok: "The list of commercial uses is not read by code." } : { ok: true }) });
  head("23-10", "Lot area and lot width");
  add("lotmin", "23-12", "Minimum lot area and width", say(() => `Minimum lot area 1,700 sf. Minimum lot width 18 ft.`), { ok: true, ...need });
  head("23-20", "Floor area regulations");
  const low = parts.some(p => ZR.low(p.res)), high = parts.some(p => p.res && !ZR.low(p.res)), zrFar = [high && "23-22", low && "23-21", parts.some(p => /^C/.test(p.name)) && "34-112", split && "77-22"].filter(Boolean).join(", ");
  const how = p => `${p.name}${p.res && p.res !== p.name ? `, follows ${p.res}` : ""}: ${!p.res ? "no residences" : U.n(p.far, 3) + (law.far && p.far === law.far.value ? " in the special district" : p.n.far !== p.f.far && close > 0 && close < .99 ? ` (${U.n(p.n.far, 2)} on the ${U.n(close * 100)}% within 100 ft of a wide street, ${U.n(p.f.far, 2)} beyond)` : "")}${split ? ` x ${U.n(p.share * 100, 1)}%` : ""}`;
  add("far", zrFar || "23-22", "Maximum residential floor area ratio", d || "far" in typed ? `${"far" in typed ? "" : `${aff ? "Qualifying affordable housing" : "Standard residences"}\n${parts.map(how).join("\n")}\n`}Maximum residential floor area: ${U.n(A)} sf x ${U.n(out.far, 3)} = ${area5(zfa)}` : "Missing", { ok: low && !split ? "A qualifying residential site has a higher value." : split ? `Each district adds its share of the lot. ${parts.some(p => p.share < .1) ? "Small shares need the survey." : ""}` : close > 0 && close < .99 && !law.far && top?.n.far !== top?.f.far ? "The part within 100 ft of the wide street is measured on the tax map." : true, edit: "far", where: ["zola"], ...("far" in typed ? {} : need) });
  // Other uses: from the tables when the district is in them, or from the lot record.
  const over = C?.overlay.length ? C.overlay.reduce((a, x) => a + x.share, 0) : rec?.Overlay1 ? 1 : 0, uses = parts.map(p => ({ p, o: ZR.others(p.name, over) })), blend = k => uses.reduce((a, { p, o }) => a + p.share * (o[k] || 0) * (k === "comm" && o.share ? o.share : 1), 0), known = k => uses.every(({ p, o }) => o[k] !== undefined || (k === "comm" && /^R/.test(p.name)));
  const other = (id, n, zr, title, x) => { const f = known(id === "comm" ? "comm" : "facil") ? blend(id) : null; if (f !== null) { if (f > 0) add(id, [...new Set(uses.map(q => q.o.zr?.[n]).filter(Boolean))].join(", ") || zr, title, `Maximum ${U.n(f, 2)}: ${area5(f * A)}`, { ok: id === "comm" && over && over < .99 ? `The overlay covers ${U.n(over * 100, 1)}% of the lot.` : split ? "Each district adds its share of the lot." : true }); } else if (rec && +x > 0) add(id, zr, title, `Maximum ${U.n(+x, 2)}: ${area5(x * A)}`, { ok: "From the lot record, not read in the resolution.", where: ["zola"] }); return f ?? (+x || 0); };
  const cf = said("comm").length ? 0 : other("comm", 0, "33-121", "Commercial floor area ratio", rec?.CommFAR), ff = said("facil").length ? 0 : other("facil", 1, "24-11", "Community facility floor area ratio", rec?.FacilFAR), most = Math.max(out.far, cf, ff);
  if (d && (cf || ff) && !said("far_total").length) add("total", "35-31", "Maximum total floor area", `The uses share the lot: they do not add up. The highest one is the limit, ${U.n(most, 2)}: ${area5(most * A)}`, { ok: true });
  // Several tax lots or several buildings: what is built, what is left, and what belongs to the building on screen.
  let deal = null; if (ZL) {
    const fixed = "far" in typed || law.far, lotFar = (p, k) => { const c = closeOf(p.ring); return parts.reduce((a, q) => a + q.share * (q.res ? q.n[k] * c + q.f[k] * (1 - c) : 0), 0); }, lots = ZL.lots.map(p => { const max = p.area * (fixed ? out.far : lotFar(p, "far")); return { ...p, max, std: Math.min(max, p.area * lotFar(p, "standard")), most: Math.max(max, p.area * Math.max(cf, ff)) }; }), sum = k => lots.reduce((a, p) => a + p[k], 0);
    deal = { lots, max: zfa, std: sum("std"), most: Math.max(zfa, sum("most")), existing: sum("zfa"), foot: lots.reduce((t, p) => t + (p.built || p.stays ? p.footprint : 0), 0), program: i.program, now: ZL.now, plots: ZL.plots }; deal.left = Math.max(0, zfa - deal.existing); deal.own = deal.left * ZL.now.share / 100; deal.units = lots.reduce((a, p) => a + (p.units || 0), 0);
    const built = lots.filter(p => p.built), kept = lots.filter(p => p.built || p.stays), soft = kept.filter(p => p.source !== "typed"), aff1 = Math.max(0, deal.left - Math.max(0, deal.std - deal.existing));
    if (kept.length) add("built", "12-10", "Existing floor area that stays", kept.map(p => `Lot ${p.no}: ${area5(p.zfa)}`).join("\n"), { law: false, ok: soft.length ? `${soft.map(p => `Lot ${p.no}`).join(", ")}: ${soft.some(p => p.source === "estimate") ? "estimated from the outline and height" : "gross area of the city record, not zoning floor area"}. Type the value of a floor area survey in Project and lot.` : "Typed by the team. Confirm it with the floor area survey.", where: ["survey"] });
    add("left", "12-10", "Floor area left for the development", say(() => `${area5(zfa)} - ${area5(deal.existing)} = ${area5(deal.left)}${built.length ? `\nFrom the rest of the zoning lot: ${area5(built.reduce((a, p) => a + p.max - p.zfa, 0))}` : ""}`), { law: false, ok: built.length ? "The lots must form one zoning lot, with an agreement (ZLDA) that gives the unused floor area to the development." : true, where: ["acris"], ...need });
    if (aff && aff1 > 0 && deal.existing) add("afflot", i.program === "MIH" ? "27-131" : "27-132", "New floor area above the standard FAR", say(() => `Standard: ${area5(deal.std)} - ${area5(deal.existing)} = ${area5(Math.max(0, deal.std - deal.existing))}\nAbove it: ${area5(aff1)}, affordable`), { law: false, ok: "Confirm with HPD how the existing floor area counts.", ...need });
    if (ZL.n > 1) add("deal", "", "Floor area of each building", say(() => ZL.plots.map(p => `${p.name}: ${U.n(p.share, 1)}%, ${area5(deal.left * p.share / 100)}`).join("\n")), { law: false, ok: Math.abs(ZL.plots.reduce((a, p) => a + p.share, 0) - 100) < .1 ? true : "The shares do not add up to 100%.", ...need });
  }
  // An overlay on part of the lot can count as a district boundary: then the floor area outside it has its own limit, 77-22.
  if (d && over > .01 && over < .99 && !split) { const half = (1 - over) * A, capOut = half * Math.max(top.f.far, out.far), near1 = Math.abs(over - close) < .03, stay = near1 && deal?.existing && ZL.lots.filter(p => p.built).reduce((a, p) => { const B = p.buildings || [], T = B.reduce((t, r) => t + ArYe.site.area(r), 0); return a + (T ? p.zfa * B.reduce((t, r) => t + ArYe.site.area(r) * (1 - closeOf(r)), 0) / T : 0); }, 0);
    add("divided", "77-22", "Commercial overlay on part of the lot", say(() => `Outside the overlay: ${area5(half)}, up to ${area5(capOut)} of residential floor area.${stay > 0 ? `\nExisting there, estimated: ${area5(stay)}\nRoom for new floor area there: ${area5(capOut - stay)}` : ""}`), { law: false, ok: "It applies only if the overlay line counts as a district boundary. The zoning attorney decides.", ...need }); }
  add("amen", "23-231", "Amenities that do not count", say(() => `Up to 5% of the residential floor area: ${area5(zfa * 0.05)}`), { ok: true, ...need });
  add("corr", "23-232", "Corridors that do not count", say(() => "50% of a corridor with daylight, and 50% more when it serves few units or short distances."), { ok: "The conditions are checked on the final plans.", ...need });
  add("refuse", "23-233", "Refuse storage that does not count", say(() => `3 sf for each unit: up to ${sf(density * 3)} with ${density} units`), { ok: true, ...need });
  head("23-30", "Yard, court and coverage regulations");
  add("front", "23-322", "Front yard", say(() => out.front ? ft(out.front) : "None required"), { ok: true, edit: "front", ...need });
  add("side", "23-335", "Side yards", say(() => out.side ? ft(out.side) : "None required. An open area along a side lot line must be at least 5 ft wide."), { ok: true, edit: "side", ...need });
  add("rear", corner ? "23-344, 23-372" : through ? "23-343" : "23-342", "Rear yard", say(() => "rear" in typed ? ft(out.rear) : corner ? `None within 100 ft of the corner. ${ft(out.rear)} is kept so windows on that side are legal.` : through ? (mid ? `An open area midway between the streets: ${ft(mid)} deep up to 75 ft high, ${ft(mid + (mid >= 40 ? 20 : 0))} above. A building on ${main.name} stops ${ft(out.rear)} before the other street.` : "None: the lot is less than 110 ft deep.") : W < 40 ? ft(out.rear) : shallow ? `${ft(out.rear)}, reduced for a lot ${ft(D)} deep` : `20 ft up to 75 ft high, 30 ft above. Concept can step the rear wall there.`), { ok: corner ? (W <= 100 ? "Design choice: the resolution allows 0 ft." : "Part of the lot is more than 100 ft from the corner and needs a rear yard.") : through ? "A second building can face the other street; it is not drawn here yet. Whole blocks and large sites need none." : shallow ? "The reduction for shallow lots applies only to lots that were shallow when the rule began." : true, edit: "rear", ...need });
  if (arm && d) add("arm", "23-343", `Open area behind ${arm.name}`, `The part of the lot that reaches ${arm.name} is a through lot: from 110 ft deep it keeps an open area midway between the streets, 40 ft deep up to 75 ft high and 60 ft above. Lots less than 190 ft deep can keep less.`, { ok: "Concept measures each wing against it. A person confirms how the city splits this lot.", where: ["zola"], law: false });
  add("cover", "23-362", "Maximum lot coverage", say(() => `${U.n(cover * 100)}% for ${eligible && E.cover ? E.large ? "large eligible sites, 1.5 acres or more" : "eligible sites of 30,000 sf or more" : corner ? "corner lots" : "interior and through lots"}: ${area5(cover * A)}`), { ok: over0 && !eligible && E.cover ? `The typed height is above ${ft(b.height)}. If it uses the eligible site rule, coverage is ${E.cover * 100}%.` : shallow && !eligible ? "Section 23-363 allows more on shallow lots." : true, ...need });
  if (ZL && (ZL.n > 1 || deal.existing)) add("apart", "23-371", "Distance between buildings on the zoning lot", `40 ft between buildings. 80 ft if the average height of the two is over 125 ft, unless the parts above 125 ft together cover ${ZR.high(A)}% of the lot or less. Buildings that touch can count as one.`, { ok: "The page measures the closest pair with the building on screen. Open each building to see its own.", law: false });
  add("windows", "23-372", "Distance from legal windows to a lot line", say(() => "20 ft from the window to the side or rear lot line"), { ok: true, ...need });
  head("23-40", "Height and setback regulations");
  add("wall", "23-431", "Street wall location", say(() => /B$/.test(d) ? "The street wall lines up with the neighbors." : `At least 70% of the street wall within ${main && wide(main) ? 8 : 10} ft of the street line, up to the minimum base height.`), { ok: /B$/.test(d) ? "The neighbors' street walls must be measured." : "Next to an existing street wall another rule can apply.", ...need });
  add("min_base", ZR.low(d) ? "23-422" : "23-432", "Minimum base height", say(() => law.min_base ? ft(law.min_base.value) : b.min_base ? ft(b.min_base) : "None"), { ok: dep, ...need });
  add("base_height", HS, "Maximum base height", d || "base_height" in typed ? ft(out.base_height) : "Missing", { ok: dep, edit: "base_height", ...("base_height" in typed ? {} : need) });
  if (E) add("eligible", "23-434", "Eligible site", `${E.qualifies ? `Qualifies: ${area5(A)}, over 20,000 sf` : "Under 20,000 sf. A slope, an unusual depth or angle, a whole block, or a railway or highway beside the lot can also qualify it"}.\n${eligible ? `Used: ${ft(out.max_height)} high instead of ${ft(b.height)}` : `Not used. It would allow ${ft(E.height)} instead of ${ft(out.max_height)}`}${E.cover ? `, with ${E.cover * 100}% lot coverage` : ""}.${A >= 40000 ? "\nA taller existing building can raise it by up to 25%." : ""}`, { ok: eligible && !E.qualifies ? "Chosen by the team. Confirm the reason that qualifies the lot." : eligible && A >= 30000 && deal?.existing ? "Recreation space on the lot is kept or replaced, and part of the new building stands within 100 ft of a street." : true, where: ["survey"] });
  add("max_height", eligible ? "23-434" : HS, "Maximum building height", d || "max_height" in typed ? ft(out.max_height) : "Missing", { ok: v.record?.LtdHeight ? "The lot is in a limited height district, which can set a lower height." : eligible && !(d === "R8" && i.program === "UAP") ? true : dep, edit: "max_height", ...("max_height" in typed ? {} : need) });
  add("upper", "23-433", "Setback above the base", say(() => S.map((s, k) => `${k && !("upper" in typed || law.upper) ? (wide(s) ? 10 : 15) : U.n(out.upper, 1)} ft on ${s.name}, ${wide(s) ? "wide" : "narrow"} street`).join("\n") + "\nReducible 1 ft for each foot the wall sits behind the street line, to 7 ft."), { ok: sample || S.every(s => Math.abs(s.width - 75) > 10) ? true : "The street is close to 75 ft. Its legal width decides between 10 and 15 ft.", edit: "upper", where: ["street"], ...need });
  if (rec?.PFIRM15_FLAG === "1" || rec?.PFIRM15_FLAG === 1) { head("64-00", "Special regulations in flood zones"); add("fz", "64-12", "Applicability", "Optional rules can raise the reference plane and exclude flood-proof space.", { ok: "Decided with the flood elevation from FEMA.", where: ["fema"] }); }
  head("23-50", "Density regulations");
  add("units", "23-52", "Maximum number of dwelling units", say(() => `${area5(zfa)} / 680 = ${density} units`), { ok: "far" in typed ? "It uses the FAR typed by hand." : dep, ...need });
  head("23-60", "Additional design elements");
  add("trees", "23-611, 26-41", "Street trees", say(() => SA.map(s => { const L = s.len; return `${s.name}: ${ft(L)} / 25 ft = ${Math.floor(L / 25 + 0.5)} trees`; }).join("\n")), { ok: true, ...need });
  add("recre", "23-63", "Recreation space", say(() => density < 9 ? "Not required below 9 units" : `3% of the residential floor area: ${area5(zfa * 0.03)}, at least 15 ft in each direction`), { ok: true, ...need });
  head("25-00", "Parking regulations");
  const zone = C?.transit || rec?.TrnstZone || "", core1 = /Core/.test(zone) && rec?.bbl?.[0] === "1", P = d && ZR.parking(d), cars = P && Math.ceil(density * P[1] / 100);
  add("cars", core1 ? "13-10" : /Outer/.test(zone) ? "25-222" : /Beyond/.test(zone) ? "25-231" : "25-211", "Car parking for residences", !zone ? "Missing" : core1 ? "None required in the Manhattan Core" : /Inner/.test(zone) ? "None required for new units" : /Outer/.test(zone) && P ? `${P[1]}% of ${density} standard units = ${cars} spaces. ${cars <= P[2] ? `Waived: ${P[2]} or fewer.` : `More than the ${P[2]} that can be waived.`}` : `Follows the rule for: ${zone}`, !zone ? { none: "The transit zone is not in the record.", where: ["zola"] } : { ok: core1 || /Inner/.test(zone) ? true : /Outer/.test(zone) ? "Affordable units need none; the split is not known yet." : "This zone's rule is not read by code.", where: ["zola"] });
  add("bikes", "25-811", "Bicycle parking", say(() => density <= 10 ? "Waived for 10 units or fewer" : `1 for every 2 units: ${Math.floor(density / 2 + 0.5)} spaces with ${density} units`), { ok: true, ...need });
  if (aff) {
    head("27-10", "Administration of affordable housing");
    add("aff", i.program === "MIH" ? "27-131" : "27-132", i.program === "MIH" ? "MIH options" : "UAP floor area", i.program === "MIH" ? ["Option 1: 25% of the residential floor area at 60% of the income index on average", "Option 2: 30% at 80%", "Option 3: 20% at 40%", "Option 4: workforce option, read its terms"].filter((x, k) => mih ? mih.includes(k + 1) : k < 3).join("\n") : say(() => `Floor area above the standard ${U.n(b.standard, 2)} FAR is affordable: ${area5(deal ? Math.max(0, deal.left - Math.max(0, deal.std - deal.existing)) : Math.max(0, out.far - b.standard) * A)}`), i.program === "MIH" ? { ok: "Choose the option with the owner. Only those of the area apply." } : { ok: "Confirm the affordable area and incomes with HPD.", ...need });
    add("dist", "27-16", "Distribution of affordable units (b)", "On at least 65% of the residential stories, and no more than two thirds of the units of a story.", { ok: true });
    add("bmix", "27-16", "Bedroom mix of affordable units (c)", "In proportion to the other units, or at least 50% with 2 or more bedrooms and 75% with 1 or more.", { ok: true });
    add("size", "27-16", "Minimum size of affordable units (d)", "Studio 400 sf, 1BR 575 sf, 2BR 775 sf, 3BR 950 sf, or the average of the market units if that is smaller.", { ok: "If every unit is affordable, HPD guidelines set the sizes instead.", where: ["team"] });
  }
  return { rows, out, zfa, deal, parts, close, city: C, density: d ? density : 0, cover, eligible, qualifies: !!E?.qualifies, stale, district: d, count: s => rows.filter(r => r.status === s).length };
}

const sidesOf = (boundary, s) => { // the rectangle a straight building can use, side by side
  const K = ArYe.site.core(boundary), at = [K.y0, K.x1, K.y1, K.x0], F = ArYe.site.fronts(boundary);
  return ["S", "E", "N", "W"].map((side, n) => { const t = F.find(q => q.side === side && (side !== "N" || ArYe.site.behind(boundary, q))); return { side, at: at[n], street: t ? t.name : "", need: t && n !== 2 ? s.front : n === 2 ? s.rear : s.side, upper: t && n !== 2 ? s.upper : 0 }; });
};

const r3b = x => Math.round(x * 1000) / 1000;
let only = null, openRow = "", show = "sheet"; // how the page is seen; not decisions
// Proposed column: measured on the later stages as they are now.
function proposed(v, out, all = {}) {
  const m = all.massing, vol = !m?.error && m?.volume, bl = !all.blocking?.error && all.blocking?.units?.totals?.all, y = r => r.map(p => p[1]), depth = out.core.y1, low = vol?.[0] && vol, P = {};
  if (low) {
    const f0 = Math.min(...vol.map(q => Math.min(...y(q.ring)))), wall = r => r.reduce((t, p, k) => { const q = r[(k + 1) % r.length]; return p[1] < f0 + 0.1 && q[1] < f0 + 0.1 ? t + Math.abs(q[0] - p[0]) : t; }, 0), full = Math.max(...vol.map(q => wall(q.ring))), dorm = q => wall(q.ring) > 0 && wall(q.ring) <= full * 0.4 + 0.01, /* a dormer, ZR 23-413: up to 40% of the street wall above the base */ base = Math.max(...vol.filter(q => wall(q.ring) > 0 && !dorm(q)).map(q => q.z1)), up = vol.filter(q => q.z0 >= base - 0.1), plate = Math.max(...vol.map(q => ArYe.site.area(q.ring))), back = depth - Math.max(...vol.map(q => Math.max(...y(q.ring))));
    const cmp = (x, lim, t, least) => `${t}\n${(least ? x >= lim - 0.01 : x <= lim + 0.01) ? "Complies" : "Does not comply"}`, s = out.setbacks, un = bl ? bl + (out.deal ? (v.surroundings?.others || []).reduce((a, q) => a + q.units, 0) : 0) : 0;
    const D = out.deal, more = D ? v.surroundings?.others || [] : [], extra = k => more.reduce((a, q) => a + (q[k] || 0), 0); // with what stays and the other new buildings
    if (D) { const all1 = D.existing + m.sum.zfa + extra("zfa"); P.far = cmp(all1, out.total, `Existing ${sf(D.existing)}\nNew ${sf(m.sum.zfa + extra("zfa"))}\nTotal ${sf(all1)}, FAR ${U.n(all1 / v.lot_area, 2)}`); P.left = cmp(m.sum.zfa + extra("zfa"), D.left, sf(m.sum.zfa + extra("zfa"))); P.deal = cmp(m.sum.zfa, out.zfa, `${D.now.name}: ${sf(m.sum.zfa)}`); }
    else P.far = cmp(m.sum.zfa, out.zfa, `${sf(m.sum.zfa)}, FAR ${U.n(m.sum.zfa / v.lot_area, 2)}`); P.max_height = cmp(m.sum.height, out.max_height, ft(m.sum.height)); P.base_height = cmp(base, s.base_height, ft(base)); P.rear = cmp(back, s.rear, ft(back), 1); P.front = ft(f0);
    { const on = plate + (D ? D.foot + extra("plate") : 0); P.cover = cmp(on, out.cover * v.lot_area, `${U.n(on / v.lot_area * 100)}%, ${sf(on)}`); } if (up.length) { const u = Math.min(...up.flatMap(q => y(q.ring).filter(t => !dorm(q) || t > f0 + 0.1))) - f0, d = up.find(dorm); P.upper = cmp(u, s.upper, ft(u) + (d ? `, dormer on ${U.n(wall(d.ring) / full * 100)}% of the wall` : ""), 1); }
    if (un) { P.units = cmp(un + (D?.units || 0), out.density, `${un} units${D ? ", new" : ""}${D?.units ? `, ${D.units} existing` : ""}`); P.bikes = `${Math.floor(un / 2 + 0.5)} spaces needed with ${un} units`; P.refuse = `${sf(un * 3)} with ${un} units`; }
    { const near = {}; for (const b of (v.surroundings?.buildings || []).filter(b => b.stays || b.proposed)) for (const q of vol) if (q.z0 < b.height && (b.z0 || 0) < q.z1) { const d = ZoningLot.apart(q.ring, b.ring), g = near[b.lot] ||= { d: 1 / 0, h: 0 }; g.d = Math.min(g.d, d); g.h = Math.max(g.h, b.height); }
      // The average height of the two decides, and 80 ft is needed only when the parts above 125 ft cover too much of the lot.
      const above = {}; for (const b of (v.surroundings?.buildings || []).filter(b => b.stays || b.proposed)) if (b.height > 125) { const k = b.stays ? b.id : b.lot; above[k] = Math.max(above[k] || 0, ArYe.site.area(b.ring)); } const tallPart = (Math.max(0, ...vol.filter(q => q.z1 > 125).map(q => ArYe.site.area(q.ring))) + Object.values(above).reduce((a, x) => a + x, 0)) / v.lot_area * 100;
      const L = Object.entries(near).map(([name, g]) => ({ name, ...g, need: (g.h + m.sum.height) / 2 > 125 && tallPart > ZR.high(v.lot_area) ? 80 : 40 })), free = L.filter(g => g.d > 0.1).sort((a, b) => a.d - a.need - b.d + b.need)[0], on = L.filter(g => g.d <= 0.1).map(g => g.name);
      if (L.length) P.apart = [on.length ? `Touches ${on.join(", ")}` : "", free ? cmp(free.d, free.need, `${ft(free.d)} to ${free.name}`, 1) : ""].filter(Boolean).join("\n"); }
    P.amen = "Not drawn yet"; P.recre = "Not drawn yet";
    const xs = v.boundary.ring.map(p => p[0]); P.lotmin = cmp(1, 1, `${sf(v.lot_area)}, ${ft(Math.max(...xs) - Math.min(...xs))} wide`);
  }
  return P;
}
// The whole sheet as rows, for the PDF.
// One column for each tax lot: what is already built beside what is developed.
const lotsTable = out => { const e = U.esc, L = out.deal.lots; return `<h3 class="sub">Floor area by tax lot</h3><div class="scroll"><table class="num1 lots"><thead><tr><th>Square feet</th>${L.map(p => `<th${p.built ? ' class="built"' : ""}>Lot ${e(p.no)}<br><span>${p.built ? "Zoning lot" : "Development"}</span></th>`).join("")}<th>Total</th></tr></thead><tbody>${out.table.map(r => `<tr${r.sum ? ' class="sum"' : ""}><td>${e(r.name)}${r.zr ? ` <a href="${e(ZR.link(r.zr))}" target="_blank" rel="noopener">ZR ${e(r.zr)}</a>` : ""}</td>${r.cells.map((x, k) => `<td${L[k].built ? ' class="built"' : ""}>${x === null ? "" : U.n(x)}</td>`).join("")}<td>${U.n(r.total)}</td></tr>`).join("")}</tbody></table></div>`; };
ArYe.zoningTable = R => R.outs.zoning.table ? { lots: R.outs.zoning.deal.lots, rows: R.outs.zoning.table } : null;
ArYe.zoningRows = R => { const v = { boundary: R.values.boundary, zoning_lot: R.values.zoning_lot, surroundings: R.values.surroundings, lot_area: R.values.lot_area, district: R.values.district, record: R.values.record }, P = proposed(v, R.outs.zoning, R.outs); return R.outs.zoning.rows.map(r => ({ ...r, proposed: P[r.id] || "" })); };
ArYe.stage("zoning", {
  intro: "The office zoning sheet, filled from the city record and the Zoning Resolution. Each value says if it is confirmed, needs review or is missing, and where to check it. A person reviews it before the project uses it.",
  inputs: {
    rezoning: { label: "District, if a rezoning is proposed", type: "select", options: [["", "As mapped today"], ...ZR.districts.map(d => [d, d])], value: "" },
    program: { label: "Program", type: "select", options: [["auto", "As the city maps it"], ["UAP", "UAP"], ["MIH", "MIH"], ["Market", "Market"]], value: "auto" },
    eligible: { label: "Eligible site, ZR 23-434", type: "select", options: [["auto", "Use it when the lot qualifies"], ["yes", "Use it, the lot qualifies"], ["no", "Do not use it"]], value: "auto", show: (i, v) => !!v && !!ZR.eligible(ZR.residence(i.rezoning || v.district), v.lot_area || 0) },
    reviewer: { label: "Your initials, to mark values as reviewed", type: "text", value: "" },
    tower: { label: "Tower, ZR 23-435", type: "select", options: [["no", "No tower"], ["yes", "Study a tower"]], value: "no", show: (i, v) => !!v && ZR.tower(ZR.residence(i.rezoning || v.district)).can },
    tower_height: { label: "Tower height to study", unit: "ft", type: "number", min: 200, max: 1000, step: 5, value: 400, show: (i, v) => i.tower === "yes" && !!v && ZR.tower(ZR.residence(i.rezoning || v.district)).can },
    near_area: { label: "Zoning lot area within 100 ft of a wide street, if the survey or counsel gives it. 0: measured on the map", unit: "sf", type: "number", min: 0, max: 1000000, step: 1, value: 0, show: (i, v) => !!v && (v.zoning_lot || v.boundary).streets.some(s => s.width >= 75) },
    source: { label: "Source of the typed areas, for the PDF", type: "text", value: "" },
    notes: { label: "Still to check, for the PDF. Use ; between notes", type: "text", value: "" },
    typed: { type: "hidden", value: {} }, reviewed: { type: "hidden", value: {} }
  },
  compute(v, i) {
    i = { ...i, program: programOf(v, i) };
    const { r3, area, buildable } = ArYe.site, Z = sheet(v, i), o = Z.out, s = { front: o.front, rear: o.rear, side: o.side, base_height: Math.min(o.base_height, o.max_height), upper: o.upper, ...(o.rear_low ? { rear_low: o.rear_low, rear_to: o.rear_to } : {}) };
    const deep = o.rear_low ? buildable(v.boundary, { ...s, rear: o.rear_low }, false) : null, low = buildable(v.boundary, s, false), high = buildable(v.boundary, s, true), D = Z.deal, zfa = r3(D ? D.own : Z.zfa), tall = o.max_height > o.base_height, cap = D ? Math.max(0, Z.cover * v.lot_area - D.foot) * D.now.share / 100 : Z.cover * v.lot_area;
    // Largest floor the yards and the lot coverage allow, in sf. Feasibility does not read the boundary, so it gets this from here.
    s.floor_plate = { base: low ? r3(Math.min(area(low), cap)) : 0, upper: high ? r3(Math.min(area(high), cap)) : 0, ...(high && tall && o.upper > 0 ? { dormer: r3(Math.max(0, Math.min((high[1][0] - high[0][0]) * 0.4 * o.upper, cap - area(high)))) } : {}), ...(deep ? { low: r3(Math.min(area(deep), cap)) } : {}) };
    // On a narrow lot at an angle to its street no straight building fits: the rectangle for it is under 20 ft wide
    // or deep. The floor is then measured on the lot itself, less its yards.
    const real = above => { const at = new Set(v.boundary.streets.map(t => t.edge)), Y = v.boundary.ring.map(p => p[1]), P = Outline.lot(v.boundary, (Math.min(...Y) + Math.max(...Y)) / 2, k => at.has(k) ? s.front + (above ? s.upper : 0) : ArYe.site.side(v.boundary.ring, k) === "N" ? s.rear : s.side, []); return P.length ? r3(Math.min(Outline.area(P), cap)) : 0; };
    const slim = r => !r || r[1][0] - r[0][0] < 20 || r[2][1] - r[1][1] < 20;
    if (slim(low)) for (const [k, above] of [["base", false], ["upper", true]]) { const q = real(above); if (q > 2 * s.floor_plate[k]) { s.floor_plate[k] = q; s.floor_plate.angled = true; } }
    const need = Z.rows.filter(r => r.status === "review"), miss = Z.rows.filter(r => r.status === "missing"), names = q => q.slice(0, 3).map(r => r.title.toLowerCase()).join(", ") + (q.length > 3 ? ` and ${q.length - 3} more` : "");
    // Permitted ZFA and every lot side, so Concept and Massing measure each street, not only the first one. need = yard on that side.
    s.zfa = zfa; s.far = o.far; if (Z.eligible) s.cover = { share: Z.cover, area: r3(cap), alone: !D || D.plots.length < 2 }; if (D) s.own = { zfa, area: D.now.area, name: D.now.name, share: D.now.share };
    // The whole zoning lot, when a building stays on part of it: upper floors may go over that lot, and it gives light behind.
    if (D && v.zoning_lot?.lots?.some(p => p.built)) s.whole = { ring: v.zoning_lot.ring, area: v.lot_area, stays: v.zoning_lot.lots.filter(p => p.built).map(p => ({ no: p.no, ring: p.ring })) };
    // Tower: the rule and whether this project uses it. was = the ordinary height limit.
    const T = ZR.tower(Z.district, Z.close > 0), tower = T.can && i.tower === "yes", max = tower ? Math.max(o.max_height, i.tower_height) : o.max_height;
    s.tower = { ...T, on: tower, was: o.max_height, most: i.tower_height }; if (tower) s.floor_plate.upper = Math.min(s.floor_plate.upper, r3(v.lot_area * 0.65));
    s.sides = sidesOf(v.boundary, s);
    { const R = v.boundary.ring, X = R.map(p => p[0]), Y = R.map(p => p[1]), full = (Math.max(...X) - Math.min(...X)) * (Math.max(...Y) - Math.min(...Y)), own = Math.abs(R.reduce((t, p, k) => { const q = R[(k + 1) % R.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); if (own < full * 0.9995) s.ring = R; } // any lot that is not a rectangle: Massing checks every floor against the real outline
    return {
      far: o.far, max_height: max, setbacks: s, program: i.program, max_units: D && Z.density ? Math.floor(zfa / 680 + 0.25) : Z.density, low, high, zfa, deal: D, density: Z.density, total: r3(Z.zfa), table: D ? ZoningLot.table(D) : null, rows: Z.rows, district: Z.district, cover: Z.cover, eligible: Z.eligible, qualifies: Z.qualifies, parts: Z.parts, core: ArYe.site.core(v.boundary), fronts: ArYe.site.fronts(v.boundary),
      checks: [
        { rule: "Every value the design needs has a source", measured: miss.length ? `${miss.length} missing: ${names(miss)}` : "None missing", limit: "None missing", ok: !miss.length, source: "Office zoning sheet" },
        { rule: "Values that need review", measured: need.length ? `${need.length}: ${names(need)}` : "All reviewed", limit: "0", ok: need.length ? null : true, source: "Office zoning sheet" },
        ...(Z.stale.length ? [{ rule: "Values typed by hand belong to this lot", measured: `Not used: ${Z.stale.join(", ")}`, limit: "Same lot and district", ok: false, source: "Typed for another lot" }] : []),
        { rule: "FAR agrees with the city record", measured: String(o.far), limit: String((i.program === "Market" ? v.record?.ResidFAR : v.record?.AffResFAR) || "not in the record"), ok: v.record?.AffResFAR && !i.rezoning && Z.parts.length === 1 && Z.parts[0].name === v.record.ZoneDist1 ? Math.abs(o.far - (i.program === "Market" ? v.record.ResidFAR : v.record.AffResFAR)) < 0.006 || (i.typed?.far && o.far < (i.program === "Market" ? v.record.ResidFAR : v.record.AffResFAR) ? null : false) : null, source: "ZR 23-22 and the city record" },
        { rule: "Base is not higher than the maximum height", measured: ft(o.base_height), limit: ft(o.max_height), ok: o.base_height <= o.max_height, source: "ZR 23-432" },
        { rule: "Yards leave room to build", measured: `${U.n(s.floor_plate.base)} sf per floor in the base, ${tall ? U.n(s.floor_plate.upper) + " sf above" : "no floors above"}`, limit: "More than 0 sf", ok: s.floor_plate.angled ? null : !!low && (!!high || !tall), source: s.floor_plate.angled ? "Measured on the lot less its yards. A straight building does not fit: the plan has to follow the lot" : "Measured on the boundary, ZR 23-342 and 23-362" }
      ]
    };
  },
  revit(v, i, out) {
    i = { ...i, program: out.program };
    const p = (id, name, value) => ({ op: "param", id: "zoning." + id, target: "project", name, value }), s = out.setbacks;
    return [
      ...(out.low ? [{ op: "line", id: "zoning.yards", style: "setback", ring: out.low }] : []),
      ...(out.high && out.max_height > s.base_height && s.upper > 0 ? [{ op: "line", id: "zoning.upper_setback", style: "setback", ring: out.high }] : []),
      p("far", "FAR", out.far), p("zfa", out.deal ? "Permitted ZFA of this building" : "Permitted ZFA", out.zfa), ...(out.deal ? [p("zfa_lot", "Permitted ZFA, zoning lot", out.total), p("zfa_existing", "Existing ZFA that stays", r3b(out.deal.existing))] : []), p("max_height", "Maximum height", out.max_height), p("base_height", "Maximum base height", s.base_height), p("program", "Program", i.program), p("units", "Maximum dwelling units", out.max_units),
      p("review", "Zoning values to review", out.rows.filter(r => r.status !== undefined && r.status !== "ok").length)
    ];
  },
  render(el, ctx) {
    const { v, i, out, set, all = {}, values } = ctx;
    const ctxAll = values?.surroundings;
    const e = U.esc, R = out.rows, n = s => R.filter(r => r.status === s).length, lot = `${v.district}, ${Math.round(v.lot_area)} sf`, WORD = { ok: "Confirmed", review: "Needs review", missing: "Missing" };
    const P = proposed({ ...v, surroundings: ctxAll }, out, all);
    // On a phone the sheet opens on what a person still has to decide.
    if (only === null) only = el.clientWidth < 700 && n("review") + n("missing") ? "todo" : "";
    const hit = r => !only || r.status === only || (only === "todo" && r.status !== "ok"), bad = t => /Does not comply/.test(t || ""), nl = t => e(t).replace(/\n/g, "<br>").replace("Does not comply", '<b class="bad">Does not comply</b>');
    const detail = r => { const q = r.edit && EDIT[r.edit]; return `<div class="zmore"><p>${e(r.why)}</p>${r.where.length ? `<p><b>Where to check</b><br>${r.where.map(w => w[1] ? `<a href="${e(w[1])}" target="_blank" rel="noopener">${e(w[0])}</a>` : e(w[0])).join("<br>")}</p>` : ""}${q ? `<label>${q[0]}<span class="bar"><input type="number" inputmode="decimal" min="${q[1]}" max="${q[2]}" step="${q[3]}" value="${{ far: out.far, max_height: out.max_height, ...out.setbacks }[r.edit]}" data-zv="${r.id}"><button class="btn" data-zuse="${r.id}">Use this value</button>${r.id in (i.typed || {}) ? `<button class="btn" data-zauto="${r.id}">Go back to the resolution</button>` : ""}</span></label>` : ""}${r.status === "review" ? `<div class="bar"><button class="btn main" data-zok="${r.id}">Mark as reviewed</button></div>` : r.by ? `<div class="bar"><button class="btn" data-zno="${r.id}">Remove the review</button></div>` : ""}</div>`; };
    const row = r => `<tr class="zr ${r.status}" data-zid="${r.id}"><td class="zs">${r.zr ? r.zr.split(", ").map(s => `<a href="${e(ZR.link(s))}" target="_blank" rel="noopener">ZR ${e(s)}</a>`).join("<br>") : ""}</td><th scope="row">${e(r.title)}</th><td class="zt" data-k="Permitted or required">${nl(r.text)}</td>${r.zr || P[r.id] ? `<td class="zp" data-k="Proposed">${P[r.id] ? nl(P[r.id]) : ""}</td>` : "<td class=\"zp\"></td>"}<td class="zst"><button type="button" class="zb" aria-expanded="${openRow === r.id}" data-zopen="${r.id}"><i></i><span class="zw">${WORD[r.status]}</span>${r.by ? `, ${e(r.by)}` : ""}</button></td></tr><tr class="zd"${openRow === r.id ? "" : " hidden"}><td></td><td colspan="4">${openRow === r.id ? detail(r) : ""}</td></tr>`;
    const body = []; let h = null; for (const r of R) { if (r.head) h = r; else if (hit(r)) { if (h) { body.push(`<tr class="zh"><td class="zs">${h.zr ? "ZR " + h.zr : ""}</td><th colspan="4" scope="colgroup">${e(h.title)}</th></tr>`); h = null; } body.push(row(r)); } }
    el.innerHTML = `<div class="bar zbar"><button class="btn" data-zshow="sheet" aria-pressed="${show === "sheet"}">Sheet</button><button class="btn" data-zshow="envelope" aria-pressed="${show === "envelope"}">Envelope</button><span class="sp"></span>${show === "sheet" ? '<button class="btn" data-zcopy>Copy rows</button><button class="btn" data-zxls>Save as Excel</button><button class="btn" data-zpdf>Sheet as PDF</button><button class="btn main" data-zset>Save as PDF</button>' : ""}</div>` + (show === "sheet" ? `
      <div data-lpick></div><div class="zfilter" role="group" aria-label="Show">${[["", "All", n("ok") + n("review") + n("missing")], ...(el.clientWidth < 700 ? [["todo", "To decide", n("review") + n("missing")]] : []), ["ok", "Confirmed", n("ok")], ["review", "Needs review", n("review")], ["missing", "Missing", n("missing")]].map(([k, t, c]) => `<button type="button" class="zb ${k}" aria-pressed="${only === k}" data-zonly="${k}">${k ? "<i></i>" : ""}${t} <b>${c}</b></button>`).join("")}</div>
      ${out.table ? lotsTable(out) : ""}<table class="zsheet"><caption>Zoning analysis</caption><thead><tr><th>ZR section</th><th>Title</th><th>Permitted / required / allowed</th><th>Proposed</th><th>Status</th></tr></thead><tbody>${body.join("") || `<tr><td colspan="5">Nothing here.</td></tr>`}</tbody></table>` : `
      <div style="${ArYe.site.grid};margin-top:18px"><div><h3>Permitted envelope, plan</h3><div data-plan style="margin-top:10px"></div></div><div><h3>Permitted envelope, section</h3><div data-cut style="margin-top:10px"></div></div></div>
      <p class="note">This is the most the values allow, not a building. Lighter: base. Darker: above the base.</p>`);
    if (show === "sheet" && ctx.inputs?.lot) LotPick.render(el.querySelector("[data-lpick]"), { i: ctx.inputs.lot, say: ctx.say, set: (o, msg) => ctx.setIn({ lot: o }, msg) });
    const again = () => this.render(el, ctx), who = () => i.reviewer.trim();
    el.onclick = ev => {
      const b = ev.target.closest("button"); if (!b) return; const D = b.dataset;
      if (D.zshow) { show = D.zshow; again(); } else if (D.zonly !== undefined) { only = D.zonly; again(); }
      else if (D.zopen) { openRow = openRow === D.zopen ? "" : D.zopen; again(); el.querySelector(`[data-zopen="${D.zopen}"]`)?.focus({ preventScroll: true }); }
      else if (D.zuse) { const x = el.querySelector("[data-zv]"); if (x.value === "" || !x.checkValidity()) return x.reportValidity(); set("typed", { ...i.typed, [D.zuse]: { v: +x.value, lot } }, `Typed ${EDIT[D.zuse][0].toLowerCase()}`); }
      else if (D.zauto) { const t = { ...i.typed }; delete t[D.zauto]; set("typed", t, "Back to the resolution"); }
      else if (D.zok) { if (!who()) { const f = document.querySelector("[data-key=reviewer],#f-reviewer,[name=reviewer]"); b.textContent = "Write your initials above first"; f?.focus(); return; } const r = R.find(q => q.id === D.zok); set("reviewed", { ...i.reviewed, [r.id]: { by: who(), of: r.stamp } }, `Reviewed: ${r.title.toLowerCase()}`); }
      else if (D.zno) { const t = { ...i.reviewed }; delete t[D.zno]; set("reviewed", t, "Review removed"); }
      else if (D.zcopy !== undefined) { const q = t => `"${String(t).replace(/"/g, '""').toUpperCase()}"`; (navigator.clipboard?.writeText(R.map(r => r.head ? [r.zr ? "ZR " + r.zr : "", r.title, "", "", ""].map(q).join("\t") : [r.zr ? "ZR " + r.zr : "", r.title, r.text, P[r.id] || "", WORD[r.status] + (r.by ? ", " + r.by : "")].map(q).join("\t")).join("\n")) || Promise.reject()).then(() => b.textContent = "Copied", () => b.textContent = "Copy is blocked here"); }
    };
    if (show === "envelope") envelope(el.querySelector("[data-plan]"), el.querySelector("[data-cut]"), v, { ...out.setbacks, max_height: out.max_height }, out);
  }
});

function envelope(plan, cut, v, i, out) {
  const ring = v.boundary.ring, K = out.core, xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), X0 = Math.min(...xs), w = Math.max(...xs), d = Math.max(...ys), Y0 = Math.min(...ys), F = out.fronts, east = F.find(s => s.side === "E"), corner = !!east, main = F[0]?.name || "Street", L = out.low, H = i.max_height > i.base_height ? out.high : null, none = "Nothing left to build";
  ArYe.site.fit(plan, W => {
    const S = ArYe.site.sheet(W, { x0: X0, x1: w, y0: Y0, y1: d }, { l: 6, r: corner ? 30 : 6, t: 34, b: 34 }, 340, "Plan of the permitted envelope");
    S.raw(`<polygon points="${ring.map(p => S.X(p[0]) + "," + S.Y(p[1])).join(" ")}" fill="none" stroke="var(--prop)" stroke-width="2.5"/>`);
    if (L) {
      S.rect(L[0][0], L[0][1], L[2][0], L[2][1], { fill: "var(--mass1)", stroke: "var(--ink)" });
      if (H) S.rect(H[0][0], H[0][1], H[2][0], H[2][1], { fill: "var(--mass2)", stroke: "var(--ink)", dash: 1 });
      const m = H || L, wide = w * S.s > 130, big = (m[2][1] - m[0][1]) * S.s > 44, x = (m[0][0] + m[2][0]) / 2, y = (m[0][1] + m[2][1]) / 2;
      S.text(x, y, H ? `Above ${ft(i.base_height)}` : "Base", { b: 1, dy: big ? -9 : 0 });
      if (big) S.text(x, y, `${U.n(m[1][0] - m[0][0], 1)} x ${ft(m[2][1] - m[1][1])}`, { dy: 9 });
      if (H && i.upper * S.s > 15) S.text(x, (L[0][1] + H[0][1]) / 2, (wide ? "Setback " : "") + ft(i.upper));
      if (i.front * S.s > 15) S.text(x, i.front / 2, (wide ? "Front yard " : "") + ft(i.front));
    } else S.text(w / 2, d / 2, none, { b: 1, ink: "var(--red)" });
    if (L && i.rear * S.s > 15) S.text((X0 + w) / 2, K.y1 - i.rear / 2, (w * S.s > 130 ? "Rear yard " : "") + ft(i.rear));
    S.dim(X0, d, w, d, -12, ft(w - X0)).text((X0 + w) / 2, Y0, main, { dy: 20 });
    if (corner) S.text(w, d / 2, east.name, { dx: 18, turn: 1 });
    { const n = Marks.local(v); setTimeout(() => Marks.put(plan, n && [n[0], -n[1]], S.s)); }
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
    } else S.text(d / 2, top / 2, none, { b: 1, ink: "var(--red)" });
    return S.text(-20, 0, main, { a: "start", dx: -40, dy: 42 }).text(d, 0, "Rear lot line", { a: "end", dx: 40, dy: 42 }).end();
  });
}
