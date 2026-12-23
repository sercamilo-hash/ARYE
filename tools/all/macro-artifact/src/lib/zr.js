// Zoning Resolution values for residences in R6 to R12, read in the official text (zr.planning.nyc.gov).
// Every section here was last amended 12/5/2024, except 26-41 (12/6/2023). Recheck when a section shows a later date.
// R3-2 to R5 come from 23-21 and 23-422. A commercial district uses the residence district of 34-112.
// Manufacturing districts without a paired residence district do not allow residences. Special districts: see zr_special.js.
const read = "Read in the official text, amended 12/5/2024.";
// floor area ratio 23-22: [standard, qualifying affordable]. near = within 100 ft of a wide street.
const FAR = {
  R6: { near: [3, 3.9], far: [2.2, 3.9] }, "R6-1": [3, 3.9], R6A: [3, 3.9], R6B: [2, 2.4], R6D: [2.5, 3], "R6-2": [2.5, 3],
  "R7-1": { near: [4, 5.01], far: [3.44, 5.01] }, "R7-2": { near: [4, 5.01], far: [3.44, 5.01] }, R7A: [4, 5.01], R7B: [3, 3.9], R7D: [4.66, 5.6], R7X: [5, 6], "R7-3": [5, 6],
  R8: { near: [7.2, 7.2], far: [6.02, 7.2], uap: [7.2, 8.64] }, R8A: [6.02, 7.2], R8B: [4, 4.8], R8X: [6.02, 7.2],
  R9: [7.52, 9.02], R9A: [7.52, 9.02], R9D: [9, 10.8], R9X: [9, 10.8], "R9-1": [9, 10.8],
  R10: [10, 12], R10A: [10, 12], R10X: [10, 12], R11: [12, 15], R11A: [12, 15], R12: [15, 18]
};
// height and setback 23-432: [minimum base, standard base, standard height, affordable base, affordable height]
const HEIGHT = {
  R6: { near: [40, 65, 75, 65, 95], far: [30, 45, 55, 65, 85] }, "R6-1": [40, 65, 75, 65, 95], R6A: [40, 65, 75, 65, 95], R6B: [30, 45, 55, 45, 65], R6D: [30, 45, 65, 55, 75], "R6-2": [30, 45, 65, 55, 75],
  "R7-1": { near: [40, 75, 85, 85, 115], far: [40, 65, 75, 85, 105] }, "R7-2": { near: [40, 75, 85, 85, 115], far: [40, 65, 75, 85, 105] }, R7A: [40, 75, 85, 85, 115], R7B: [40, 65, 75, 65, 95], R7D: [60, 85, 105, 95, 125], R7X: [60, 95, 125, 105, 145], "R7-3": [60, 95, 125, 105, 145],
  R8: { near: [60, 95, 135, 105, 145], far: [60, 85, 115, 105, 145], uap: [60, 95, 135, 125, 175] }, R8A: [60, 95, 125, 105, 145], R8B: [55, 65, 75, 85, 95], R8X: [60, 95, 155, 105, 175],
  R9: { near: [60, 105, 145, 135, 185], far: [60, 95, 135, 135, 185] }, R9A: { near: [60, 105, 145, 135, 185], far: [60, 95, 135, 135, 185] }, R9D: [60, 125, 175, 155, 215], "R9-1": [60, 125, 175, 155, 215], R9X: { near: [105, 125, 175, 155, 215], far: [60, 125, 165, 155, 215] },
  R10: { near: [60, 155, 215, 155, 235], far: [60, 125, 185, 155, 235] }, R10X: { near: [60, 155, 215, 155, 235], far: [60, 125, 185, 155, 235] }, R10A: { near: [125, 155, 215, 155, 235], far: [60, 125, 185, 155, 235] },
  R11: [60, 155, 255, 155, 325], R11A: { near: [125, 155, 255, 155, 325], far: [60, 155, 255, 155, 325] }, R12: [60, 155, 325, 155, 395]
};
// Eligible sites, 23-434 (35-632 in commercial districts): maximum height, only in districts without a letter suffix.
const ELIGIBLE = { "R6-2": 95, R6: 125, "R6-1": 125, "R7-1": 155, "R7-2": 155, "R7-3": 185, R8: 215, R9: 285, "R9-1": 315, R10: 355, R11: 405, R12: 495 };
const LOW = ["R3-2", "R4", "R4B", "R5", "R5B", "R5D"];
Object.assign(FAR, { "R3-2": [.75, .75], R4: [1, 1], R4B: [1, 1], R5: [1.5, 1.5], R5B: [1.5, 1.5], R5D: [2, 2] }); // standard zoning lots; qualifying residential sites get more
Object.assign(HEIGHT, { "R3-2": [0, 35, 35, 35, 35], R4: [0, 35, 35, 35, 35], R4B: [0, 25, 25, 25, 25], R5: [0, 35, 45, 35, 45], R5B: [0, 35, 35, 35, 35], R5D: [0, 45, 45, 45, 45] });
const table = text => Object.fromEntries(text.split("; ").flatMap(p => { const [names, x] = p.split(": "); return names.split(" ").map(n => [n, isNaN(x) ? x : +x]); }));
// 34-112: the residence district each commercial district follows
const EQUAL = table("C3: R3-2; C4-1: R5; C4-2 C4-3 C6-1A: R6; C4-2A C4-3A: R6A; C1-6 C2-6 C4-4 C4-5 C6-1: R7-2; C1-6A C2-6A C4-4A C4-4L C4-5A: R7A; C4-5D: R7D; C4-5X: R7X; C1-7 C4-2F C4-8 C6-2: R8; C1-7A C4-4D C6-2A: R8A; C1-8 C2-7 C4-9 C6-3: R9; C1-8A C2-7A C6-3A: R9A; C6-3D: R9D; C1-8X C2-7X C6-3X: R9X; C1-9 C2-8 C4-6 C4-7 C5 C6-4 C6-5 C6-6 C6-7 C6-8 C6-9: R10; C1-9A C2-8A C4-6A C4-7A C5-1A C5-2A C6-4A: R10A; C6-4X: R10X; C4-11 C6-11: R11; C4-11A: R11A; C4-12 C6-12: R12");
// commercial floor area ratio, 33-122 in C districts and 33-121 for overlays on residence districts
const COMM = table("C3: .5; C4-1 C8-1: 1; C1-6 C1-7 C1-8 C1-9 C2-6 C2-7 C2-8 C7-1 C8-2 C8-3: 2; C4-2A C4-3A C7-2: 3; C4-2 C4-2F C4-3 C4-4 C4-4D C4-5 C4-6 C4-8 C4-9 C4-11 C4-12: 3.4; C4-4A C4-4L C4-5A C4-5X C5-1 C7-3: 4; C4-5D: 4.2; C7-4 C8-4: 5; C6-1 C6-2 C6-3: 6; C7-5: 6.5; C7-6: 8; C6-3D: 9; C4-7 C5-2 C5-4 C6-4 C6-5 C6-8 C7-7: 10; C6-11 C7-8: 12; C5-3 C5-5 C6-6 C6-7 C6-9 C6-12 C7-9: 15");
const FACIL = table("C3: 1; C4-1 C7-1: 2; C8-1: 2.4; C4-2A C4-3A C7-2: 3; C1-6A C2-6A C4-4A C4-4L C4-5A C7-3: 4; C4-5D: 4.2; C4-2 C4-3 C8-2: 4.8; C4-5X C7-4: 5; C6-1A: 6; C1-6 C1-7 C2-6 C4-2F C4-4 C4-4D C4-5 C4-8 C6-1 C6-2 C7-5 C8-3 C8-4: 6.5; C1-8A C2-7A C6-3A: 7.5; C7-6: 8; C1-8X C2-7X C6-3D C6-3X: 9; C1-8 C1-9 C2-7 C2-8 C4-6 C4-7 C4-9 C5-1 C5-2 C5-4 C6-3 C6-4 C6-5 C6-8 C7-7: 10; C4-11 C6-11 C7-8: 12; C4-12 C5-3 C5-5 C6-6 C6-7 C6-9 C6-12 C7-9: 15");
const MIXED = table("R4 R5 R5D R6B: 2; R6D R6-2: 2.5; R6A R7B: 3; R7A R8B: 4; R7D: 4.66; R6 R6-1 R7-1: 4.8; R7X: 5; R7-2 R7-3 R8 R8A: 6.5; R8X: 6; R9 R9-1: 10; R9A: 7.5; R9D R9X: 9; R10: 10; R11: 12; R12: 15"); // community facility in a residence district with an overlay, 33-121
const plain = d => d.replace(/^(C\d-\d+)(\.\d+)?[A-Z]*$/, "$1"), look = (T, d) => T[d] ?? T[plain(d)] ?? T[d.split("-")[0]];
// parking 25-222, Outer Transit Zone: [% of standard units, waived up to this many spaces]
const PARKING = [[/^R6|^R7-[12]$/, 25, 15], [/^R7[AB]$/, 15, 15], [/^R7/, 15, 25], [/^R8/, 12, 30], [/^R9/, 12, 40], [/^R10/, 12, 50], [/^R11/, 12, 60], [/^R12/, 12, 75]];
const SPECIAL = {"LM":["Special Lower Manhattan District","/article-ix/chapter-1"],"PI":["Special Park Improvement District","/article-ix/chapter-2"],"HY":["Special Hudson Yards District","/article-ix/chapter-3"],"SB":["Special Sheepshead Bay District","/article-ix/chapter-4"],"TA":["Special Transit Land Use District","/article-ix/chapter-5"],"CL":["Special Clinton District","/article-ix/chapter-6"],"WCh":["Special West Chelsea District","/article-ix/chapter-8"],"MP":["Special Madison Avenue Preservation District","/article-ix/chapter-9"],"DB":["Special Downtown Brooklyn District","/article-x/chapter-1"],"PC":["Special Planned Community Preservation District","/article-x/chapter-3"],"MMU":["Special Manhattanville Mixed Use District","/article-x/chapter-4"],"NA":["Special Natural Area District","/article-x/chapter-5"],"CO":["Special Coney Island Mixed Use District","/article-x/chapter-6"],"SRD":["Special South Richmond Development District","/article-x/chapter-7"],"HP":["Special Hunts Point District","/article-x/chapter-8"],"LI":["Special Little Italy District","/article-x/chapter-9"],"TMU":["Special Tribeca Mixed Use District","/article-xi/chapter-1"],"CD":["Special City Island District","/article-xi/chapter-2"],"OP":["Special Ocean Parkway District","/article-xi/chapter-3"],"BR":["Special Bay Ridge District","/article-xi/chapter-4"],"DJ":["Special Downtown Jamaica District","/article-xi/chapter-5"],"SW":["Special Stapleton Waterfront District","/article-xi/chapter-6"],"LIC":["Special Long Island City Mixed Use District","/article-xi/chapter-7"],"US":["Special Union Square District","/article-xi/chapter-8"],"HS":["Special Hillsides Preservation District","/article-xi/chapter-9"],"MSX":["Special Midtown South Mixed Use District","/article-xii/chapter-1"],"C":["Special Grand Concourse Preservation District","/article-xii/chapter-2"],"MX":["Special Mixed Use District","/article-xii/chapter-3"],"WP":["Special Willets Point District","/article-xii/chapter-4"],"SHP":["Special Southern Hunters Point District","/article-xii/chapter-5"],"CP":["Special College Point District","/article-xii/chapter-6"],"FW":["Special Flushing Waterfront District","/article-xii/chapter-7"],"SG":["Special St. George District","/article-xii/chapter-8"],"CI":["Special Coney Island District","/article-xiii/chapter-1"],"EC":["Special Enhanced Commercial District","/article-xiii/chapter-2"],"SRI":["Special Southern Roosevelt Island District","/article-xiii/chapter-3"],"GI":["Special Governors Island District","/article-xiii/chapter-4"],"BSC":["Special Bay Street Corridor District","/article-xiii/chapter-5"],"DFR":["Special Downtown Far Rockaway District","/article-xiii/chapter-6"],"CR":["Special Coastal Risk District","/article-xiii/chapter-7"],"EHC":["Special East Harlem Corridors District","/article-xiii/chapter-8"],"G":["Special Gowanus Mixed Use District","/article-xiii/chapter-9"],"J":["Special Jerome Corridor District","/article-xiv/chapter-1"],"IN":["Special Inwood District","/article-xiv/chapter-2"],"SNX":["Special SoHo-NoHo Mixed Use District","/article-xiv/chapter-3"],"BNY":["Special Brooklyn Navy Yard District","/article-xiv/chapter-4"],"ETC":["Special Eastchester - East Tremont Corridor District","/article-xiv/chapter-5"],"AAM":["Special Atlantic Avenue Mixed Use District","/article-xiv/chapter-6"],"125th":["Special 125th Street District","/article-ix/chapter-7"],"SV":["Special Scenic View District","/article-x/chapter-2"]};
const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv"], SITE = "https://zr.planning.nyc.gov";
globalThis.ZR = {
  read, districts: [...Object.keys(FAR), ...Object.keys(EQUAL)],
  // The residence district whose rules apply: R7A, or the R7X of M1-4/R7X. "" when the table does not hold it.
  residence: d => { const q = String(d || "").split(/[\/ ]+/); return q.find(x => FAR[x]) || (/^C/.test(q[0]) && look(EQUAL, q[0])) || ""; },
  low: d => LOW.includes(d),
  // Towers, ZR 23-435: R9 to R12 districts, except R9A, R9X, R10A and R11A. min = smallest tower floor in % of the lot, and
  // base = 55% of the floor area below 150 ft (tower on a base, near a wide street), both ZR 23-441.
  tower(d, near) {
    const can = /^(R9|R9-1|R9D|R10|R10X|R11|R12)$/.test(d), onBase = /^(R9|R9-1|R10)$/.test(d) && near;
    return { can, min: d === "R9D" || d === "R10X" ? 33 : onBase ? 30 : 0, low: onBase, why: !d ? "This lot has no residence district, so there is no tower rule to apply." : can ? `${d} allows towers (ZR 23-435). Above the base, a tower has no height limit in feet. Instead each floor covers up to 65% of the lot, and up to 50% above 300 ft. With a tower, dormers stop at 75% of the height of the tower portion (ZR 23-413).${onBase ? " Close to a wide street it is a tower on a base: at least 30% of the lot on each floor and 55% of the floor area below 150 ft (ZR 23-441)." : ""} Towers are not allowed within 100 ft of a park of one acre or more. Special districts can change this. To verify.` : `${d} does not allow towers. The rule (ZR 23-435) is only for R9 to R12 districts, except R9A, R9X, R10A and R11A. Here the building stops at its maximum height, so the network has no tower step and the 75% limit for dormers does not apply.` };
  },
  // { commercial, facility, section } of one mapped district; undefined where the tables do not hold it.
  others: (name, overlay) => { const q = name.split("/")[0], res = name.split("/").find(x => FAR[x]); return /^C/.test(q) ? { comm: look(COMM, q), facil: look(FACIL, q), zr: ["33-122", "33-123"] } : /^R/.test(q) && overlay ? { comm: q === "R3-2" ? 1.6 : /^R[123]/.test(q) ? 1 : 2, facil: MIXED[q], zr: ["33-121", "33-121"], share: overlay } : /^R/.test(q) ? { facil: undefined, res } : {}; },
  // What a special district's own chapter says for this lot. Read by a person or an agent in the official text, never guessed.
  rules(codes, subs, names, program) { const S = globalThis.ZR_SPECIAL || {}, any = x => x === undefined ? [] : [].concat(x); return codes.filter(c => S[c]).map(c => ({ code: c, ...S[c], maybe: subs.length ? [] : S[c].rules.filter(q => q.sub && (!q.district || any(q.district).some(d => names.includes(d))) && (!q.program || any(q.program).includes(program))), rules: S[c].rules.filter(q => (!q.district || any(q.district).some(d => names.includes(d))) && (!q.sub || any(q.sub).some(s => subs.some(x => new RegExp(`\\b${String(s).replace(/ Subdistrict$/i, "")}\\b`, String(s).length < 3 ? "" : "i").test(x)))) && (!q.program || any(q.program).includes(program))) })); },
  bulk(d, near, program, mih) {
    const a = program !== "Market", pick = t => Array.isArray(t) ? t : near ? (t.uap && program === "UAP" && !mih && t.uap) || t.near : t.far, f = pick(FAR[d]), h = pick(HEIGHT[d]);
    return { far: f[+a], min_base: h[0], base: h[a ? 3 : 1], height: h[a ? 4 : 2], standard: f[0], depends: !Array.isArray(FAR[d]) || !Array.isArray(HEIGHT[d]) };
  },
  // The height of an eligible site and the lot coverage that comes with it (23-362). area = the whole zoning lot. null: the district has none.
  eligible(d, area, near, program) {
    if (!ELIGIBLE[d]) return null; const large = area >= 65340;
    return { height: d === "R8" && near && program === "UAP" ? 255 : ELIGIBLE[d], qualifies: area >= 20000, large, cover: large ? 0.5 : area >= 30000 ? 0.65 : 0 };
  },
  // Coverage of the parts above 125 ft up to which 40 ft between buildings is enough, in %, 23-371.
  high: area => area >= 20000 ? 40 : Math.max(41, Math.min(50, 50 - Math.ceil((area - 10500) / 1000))),
  parking: d => PARKING.find(p => p[0].test(d)),
  special: d => SPECIAL[d] || SPECIAL[String(d).split("-")[0]] || null,
  link: s => { const m = /^(\d+)(\d)-\d+/.exec(s); return m ? `${SITE}/article-${ROMAN[+m[1]]}/chapter-${m[2]}/${/^\d+-\d+/.exec(s)[0]}` : SITE; }, site: SITE
};
