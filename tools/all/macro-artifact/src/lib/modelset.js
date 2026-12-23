// What a person wants in the Revit model: only volumes, the whole building, or a list of their own, with the sets of sheets.
// It filters the operations of every stage. What Revit already has and is no longer wanted goes out as a removal.
const ModelSet = (() => {
  const wall = k => o => o.op === "wall" && [].concat(k).includes(o.kind);
  const PARTS = [
    ["site", "Site", "Property line and setback lines", o => o.op === "line" && /^(lot|zoning)\./.test(o.id)],
    ["around", "Site", "Buildings around, as masses", o => o.id.startsWith("lot.context.")],
    ["masses", "Study", "Building volumes and cores, as masses", o => /^(concept|massing)\./.test(o.id) && ["mass", "line", "hide"].includes(o.op)],
    ["areas", "Study", "Areas of units and shared rooms", o => o.op === "area"],
    ["slabs", "Building", "Floor slabs and roof", o => o.op === "slab"],
    ["exterior", "Building", "Outside walls", wall("exterior")],
    ["core", "Building", "Stair and elevator walls", wall("core")],
    ["inner", "Building", "Walls of corridors and between units", wall(["corridor", "unit"])],
    ["partition", "Building", "Interior walls of the units", wall("partition")],
    ["rooms", "Building", "Rooms, with names and numbers", o => o.op === "room"]
  ].map(([id, group, name, is]) => ({ id, group, name, is })), BUILT = PARTS.filter(p => p.group === "Building").map(p => p.id), CLOSED = ["exterior", "core", "inner"];
  // Rooms need closed walls around them.
  const off = i => { const L = i?.build === "masses" ? Object.fromEntries(["areas", ...BUILT].map(k => [k, 1])) : i?.build === "study" ? Object.fromEntries(BUILT.map(k => [k, 1])) : i?.build === "custom" ? { ...i.off } : {}; for (const k in i?.off || {}) if (k.startsWith("set.")) L[k] = 1; if (CLOSED.some(k => L[k])) L.rooms = 1; return L; };
  const keep = (ops, i) => { const L = off(i); return Object.keys(L).length ? ops.filter(o => o.op === "sheet" ? !L["set." + o.id.split(".")[0]] : !PARTS.some(p => L[p.id] && p.is(o))).map(o => L.areas && o.needs?.includes("blocking") ? { ...o, needs: o.needs.filter(n => n !== "blocking") } : o) : ops; }; // without areas Blocking sends nothing, so nobody can wait for it
  return { PARTS, off, keep, CLOSED };
})();
globalThis.ModelSet = ModelSet;
