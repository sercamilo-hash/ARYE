// Handles on the building inside the viewer: pull a wall, a dormer, a wing or a core in 3D or in plan. The change is the
// same one the editor makes (Editor.moved), so every rule and limit is the same. They are real buttons: arrow keys work too.
const Hands = (() => {
  const WHERE = ["concept"], r1 = x => Math.round(x * 10) / 10, half = x => Math.round(x * 2) / 2; let sel = "", drag = null, focus = "", hand = null, now = null, walls = [], frame = 0, wait = null;
  const on = id => WHERE.includes(id) && !!hand && !!now, free = () => !drag;
  // What can be taken now. at = place in feet, dir = the way it moves, n = the wall it belongs to, if any.
  function list(o, M, plan, floor) {
    const f = o.f, B = o.footprint.box, C = o.footprint.corridor, zt = M.floors.at(-1)?.z1 || 0, zb = f.split > 0 ? M.floors[f.split - 1]?.z1 ?? zt : zt, up = f.up && f.floors > f.split && f.split, cx = (B.x0 + B.x1) / 2, [kind, n] = sel.split(":"), L = [], put = (id, x, y, z, dir, name, val, more) => L.push({ id, at: [x, y], z: plan ? 0 : z, dir, name, val, ...more });
    const taken = x => f.wings.some(q => Math.abs(B.x0 + q.x + q.w / 2 - x) < q.w / 2), rear = [cx, B.x0 + (B.x1 - B.x0) / 4, B.x1 - (B.x1 - B.x0) / 4].find(x => !taken(x)), my = (B.y0 + B.y1) / 2, wall = { wall: true };
    if (rear !== undefined) put("wall:n", rear, B.y1, zb / 2, [0, 1], "Building depth", r1(f.depth) + " ft deep", { ...wall, n: [0, 1], top: zt });
    put("wall:s", cx, B.y0, zb / 2, [0, 1], "Street wall", r1(B.y0 - f.Y0) + " ft behind the front line", { ...wall, n: [0, -1], top: zb }); put("wall:e", B.x1, my, zb / 2, [1, 0], "East wall", r1(f.gapE) + " ft open", { ...wall, n: [1, 0], top: zt }); put("wall:w", B.x0, my, zb / 2, [1, 0], "West wall", r1(f.gapW) + " ft open", { ...wall, n: [-1, 0], top: zt });
    if (plan) put("lane", B.x0 + (B.x1 - B.x0) * 0.08, C.y + C.d / 2, 0, [0, 1], "Corridor", `rear units ${r1(B.y1 - C.y - C.d)} ft deep`, wall);
    if (up && (!plan || floor > f.split)) f.dormers.forEach((q, k) => { const y = B.y0 + (up + (q.d || 0)) / 2, id = "dormer:" + k, z = q.n ? M.floors[f.split + q.n - 1]?.z1 ?? zt : zt; put(id, B.x0 + q.x + q.w / 2, y, z, [1, 0], `Dormer ${k + 1}`, r1(q.w) + " ft"); if (sel === id) { put(id + ":l", B.x0 + q.x, y, z, [1, 0], "Left side of the dormer", r1(q.w) + " ft", wall); put(id + ":r", B.x0 + q.x + q.w, y, z, [1, 0], "Right side of the dormer", r1(q.w) + " ft", wall); } });
    f.wings.forEach((q, k) => { const id = "wing:" + k, x = B.x0 + q.x + q.w / 2, y = B.y1 + q.d / 2; put(id, x, y, zt, [1, 0], `Wing ${q.id}`, `${r1(q.w)} x ${r1(q.d)} ft`); put(id + ":e", x, B.y1 + q.d, zt, [0, 1], `End of wing ${q.id}`, r1(q.d) + " ft long", wall); if (sel === id) { put(id + ":l", B.x0 + q.x, y, zt, [1, 0], "Left side of the wing", r1(q.w) + " ft", wall); put(id + ":r", B.x0 + q.x + q.w, y, zt, [1, 0], "Right side of the wing", r1(q.w) + " ft", wall); } });
    for (const c of o.cores) if (!c.wing) put("core:" + c.id.slice(5), c.x + c.w / 2, c.y + c.d / 2, zt, [1, 0], c.lifts ? "Elevators" : "Stair", r1(c.x - f.x0) + " ft from the west", { core: true });
    return L;
  }
  const ready = h => { hand = h; now = null; const v = h?.values; if (!v?.boundary || !v.setbacks || !h.inputs.concept) return; try { now = Editor.run(v, h.inputs.concept); walls = Editor.wallsOf(v.units, now.f); } catch { now = null; } if (now && sel && !exists(sel)) sel = ""; };
  const exists = id => { const [k, n] = id.split(":"); return k === "core" ? now.cores.some(c => c.id === "core-" + n && !c.wing) : !!now.f[k + "s"]?.[n]; };
  // Put the buttons over the picture. P turns feet into screen points.
  function place(el, M, P, W, H, o) {
    const show = on(o.stage) && M.floors.length && (o.plan || !o.open && !o.floor); if (!show) { if (el.firstChild && !drag) el.textContent = ""; return; }
    const seen = new Set(); let L = []; try { L = list(drag?.o || now, M, o.plan, o.floor); } catch { return; }
    for (const q of L) {
      const front = !q.n || o.seen(q.n), z = front || o.plan ? q.z : q.top, p = P(q.at, z), g = P([q.at[0] + q.dir[0], q.at[1] + q.dir[1]], z), way = [g[0] - p[0], g[1] - p[1]], long = Math.hypot(...way); if (long < o.s * 0.16) continue;
      if ((p[0] < 6 || p[0] > W - 6 || p[1] < 6 || p[1] > H - 6) && drag?.id !== q.id) continue; seen.add(q.id);
      let b = el.querySelector(`[data-hand="${q.id}"]`); if (!b) { b = document.createElement("button"); b.type = "button"; b.dataset.hand = q.id; b.innerHTML = `<i><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 6 2.5 10l4 4M13.5 6l4 4-4 4M3 10h14"/></svg></i><span></span>`; el.append(b); }
      b.className = "hand" + (q.wall ? " wall" : "") + (q.core ? " core" : "") + (sel === q.id ? " sel" : "") + (drag?.id === q.id ? " on" : ""); b.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; b.firstChild.style.transform = `rotate(${(Math.atan2(way[1], way[0]) * 180 / Math.PI).toFixed(1)}deg)`; b.lastChild.textContent = q.val && drag?.id === q.id ? q.val : q.name + (q.val ? ", " + q.val : ""); b.lastChild.className = p[0] > W * 0.72 ? "left" : ""; b.setAttribute("aria-label", `${q.name}${q.val ? ", " + q.val : ""}. Drag it or use the arrow keys`); b._way = way; b._dir = q.dir;
    }
    el.querySelectorAll("[data-hand]").forEach(b => { if (!seen.has(b.dataset.hand) && drag?.id !== b.dataset.hand) b.remove(); });
    if (focus) { el.querySelector(`[data-hand="${focus}"]`)?.focus({ preventScroll: true }); focus = ""; }
  }
  const said = (id, c, o) => { const [k, n] = id.split(":"); return k === "wall" ? n === "n" ? `Building depth: ${r1(o.f.depth)} ft` : n === "s" ? `Street wall: ${c.street} ft behind the front line` : `${n === "e" ? "East" : "West"} side: ${r1(n === "e" ? o.f.gapE : o.f.gapW)} ft open` : k === "lane" ? "Corridor moved" : `${{ dormer: "Dormer", wing: "Wing", core: "Core" }[k]} changed`; };
  const clean = () => { clearTimeout(wait); cancelAnimationFrame(frame); frame = 0; };
  function wire(el, again) {
    el.onpointerdown = e => { if (!e.target.closest("[data-hand]") || drag || !now) return; const far = q => { const r = q.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); }, b = [...el.querySelectorAll("[data-hand]")].reduce((m, q) => far(q) < far(m) ? q : m); e.preventDefault(); // touch areas overlap: the nearest one wins
      e.stopPropagation(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId); drag = { id: b.dataset.hand, p: e.pointerId, x: e.clientX, y: e.clientY, way: b._way, dir: b._dir, o: null, c: null, go: false }; };
    el.onpointermove = e => { if (!drag || e.pointerId !== drag.p) return; const d = drag, mx = e.clientX - d.x, my = e.clientY - d.y; if (!d.go && Math.hypot(mx, my) < 4) return; d.go = true; const w = d.way, ft = (mx * w[0] + my * w[1]) / (w[0] ** 2 + w[1] ** 2); d.c = Editor.moved(hand.inputs.concept, now, d.id, d.dir[0] * ft, d.dir[1] * ft, walls);
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (!drag?.c) return; drag.o = Editor.run(hand.values, drag.c); hand.preview(drag.c); }); };
    const end = keep => e => { if (!drag || e.pointerId !== drag.p) return; const d = drag; clean(); drag = null; if (!d.go) { if (d.id.split(":").length === 2 && !d.id.startsWith("wall")) { sel = sel === d.id ? "" : d.id; again(); } return; } if (keep && d.c) { focus = d.id; Editor.keep(hand, d.c, said(d.id, d.c, Editor.run(hand.values, d.c))) || hand.preview(null); } else hand.preview(null); };
    el.onpointerup = end(true); el.onpointercancel = end(false);
    el.onkeydown = e => { const b = e.target.closest("[data-hand]"); if (!b || !now) return; const id = b.dataset.hand, k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (drag) { if (e.key === "Escape") { clean(); drag = null; hand.preview(null); e.stopPropagation(); } return; } if (k) { e.preventDefault(); e.stopPropagation(); const z = (e.shiftKey ? 5 : 1) * (k[0] + k[1]), c = Editor.moved(hand.inputs.concept, now, id, b._dir[0] * z, b._dir[1] * z, walls); focus = id; if (!Editor.keep(hand, c, said(id, c, Editor.run(hand.values, c)))) focus = ""; } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (id.split(":").length === 2 && !id.startsWith("wall")) { sel = sel === id ? "" : id; focus = id; again(); } } else if ((e.key === "Delete" || e.key === "Backspace") && /^(dormer|wing):\d+$/.test(id)) { e.preventDefault(); sel = id; tool("del"); } };
  }
  // The small bar under the picture: the shape, and what the chosen piece can do.
  function bar(id) {
    if (!on(id)) return ""; const f = now.f, v = hand.values, c = hand.inputs.concept, [k, n] = sel.split(":"), b = (d, t, off, more = "") => `<button class="btn" data-ht="${d}"${off ? ` aria-disabled="true" data-why="${off}" title="${off}"` : ""}${more}>${t}</button>`, can = f.up > 0 && f.floors > f.split && f.split > 0;
    if (sel) { const q = k === "core" ? null : f[k + "s"][n], name = k === "core" ? now.cores.find(z => z.id === "core-" + n).lifts ? "Elevators" : "Stair" : k === "wing" ? `Wing ${q.id}, ${r1(q.w)} x ${r1(q.d)} ft` : `Dormer ${+n + 1}, ${r1(q.w)} ft`; return `<b>${name}</b>${k === "dormer" ? b("split", "Split", q.w < 24 && "It needs 24 ft to be split") : ""}${k === "core" ? b("free", "Back to its place") : b("del", "Remove")}${b("done", "Done")}`; }
    const deep = Editor.deepest(v, c.corridor), shapes = Object.entries(Editor.PLANS).map(([k, [name, d]]) => { const w = Editor.plan(k, f, c.corridor, deep), yes = k === "bar" ? !f.wings.length : w && f.wings.length === w.length && f.wings.every((q, j) => Math.abs(q.x - w[j].x) < 1 && Math.abs(q.w - w[j].w) < 1); return b("plan-" + k, `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`, !w && `${name}: no room behind the bar on this lot`, ` aria-label="Shape ${name}" title="${name}" aria-pressed="${!!yes}"`.replace(w ? "" : ` title="${name}"`, "")); }).join("");
    return `<span class="segm" role="group" aria-label="Plan shape">${shapes}</span>${b("dormer", "+ Dormer", !can ? "No floor needs the setback, so a dormer adds nothing" : Shape.spare(f.dormers, f.W) < 8 && "Dormers already take 40% of the street wall, the most allowed")}${b("wing", "+ Wing", f.reach < 24 && "No room behind the bar")}${b("undo", "Undo", !Editor.past.length && "Nothing to undo")}`;
  }
  function tool(d, again, why) {
    if (!now) return; if (why) return hand.say(why); const c = hand.inputs.concept, S = Editor.shapeOf(now), [k, n] = sel.split(":"), put = (msg, more) => { S.dormers.forEach(z => { if (k === "dormer") delete z.auto; }); Editor.keep(hand, { ...c, shape: Shape.write(S), ...more }, msg); };
    if (d === "done") { sel = ""; return again(); } if (d === "undo") { sel = ""; return Editor.undo(hand); }
    if (d.startsWith("plan-")) { const p = d.slice(5); S.wings = Editor.plan(p, now.f, c.corridor, Editor.deepest(hand.values, c.corridor)); sel = ""; return put("Plan shape: " + Editor.PLANS[p][0]); }
    if (d === "dormer" || d === "wing") { const q = Editor.added(d, c, now, walls); if (!q) return hand.say("There is no free wall for it"); sel = q.sel; return Editor.keep(hand, q.c, d === "wing" ? "Wing added" : "Dormer added"); }
    if (d === "free") { delete S.cores[n]; return put("Core back in its place"); }
    if (d === "split") { const q = S.dormers[n], w = half((q.w - 8) / 2); S.dormers.splice(n, 1, { ...q, w }, { ...q, x: q.x + q.w - w, w }); return put("Dormer split in two, 8 ft apart"); }
    if (d === "del") { const L = S[k + "s"]; sel = ""; L.splice(n, 1); return put(k === "wing" ? "Wing removed" : "Dormer removed", k === "dormer" && !L.length ? { dormers: "none" } : {}); }
  }
  return { ready, place, wire, bar, tool, list, dragging: () => !!drag, on, choose: id => { sel = id; }, get sel() { return sel; } };
})();
globalThis.Hands = Hands;
