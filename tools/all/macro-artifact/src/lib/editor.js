// The building as something to push and pull: drag the walls, dormers, wings and cores on the plan and see the volume,
// the floor area and the floors change while the pointer moves. Letting go writes the change in Concept.
const Editor = (() => {
  const past = []; let sel = ""; const N = x => Math.round(x).toLocaleString("en-US"), r1 = x => Math.round(x * 10) / 10, half = x => Math.round(x * 2) / 2, lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const KEYS = ["shape", "depth", "side", "street", "side_at"], snap = c => Object.fromEntries(KEYS.map(k => [k, c[k]]));
  const run = (v, c) => { const out = ArYe.mods.concept.compute(v, c), o = out.options.find(q => q.key === c.scheme); return { ...o, f: o.facts, checks: out.checks }; };
  // What is on the plan now, as an editable shape.
  const shapeOf = o => ({ dormers: (o.f.up ? o.f.dormers : o.f.asked.dormers).map(q => ({ x: q.x, w: q.w, n: q.n || 0, d: q.d || 0 })), wings: o.f.wings.map(q => ({ x: q.x, w: q.w, d: q.d })), cores: { ...o.f.asked.cores } });
  // Ready-made plans. A wing with light on both sides is 60 ft wide; on a lot line it only has units towards the court.
  const PLANS = { bar: ["Bar", "M3 16h26v10H3z"], L: ["L", "M3 16h26v10H3zM20 5h9v11h-9z"], U: ["U", "M3 16h26v10H3zM20 5h9v11h-9zM3 5h9v11H3z"], T: ["T", "M3 16h26v10H3zM11 5h10v11H11z"], E: ["E", "M3 16h26v10H3zM23 5h6v11h-6zM3 5h6v11H3zM13 5h6v11h-6z"] };
  // Deepest bar where every unit type of the mix fits: largest area over narrowest front, plus walls and corridor.
  const deepest = (v, corridor) => { const T = Object.keys(v.unit_sizes || {}).filter(k => (v.unit_mix?.[k] || 0) > 0 && v.min_frontage?.[k]); return T.length ? Math.floor((2 * (Math.min(...T.map(k => v.unit_sizes[k].max / v.min_frontage[k])) + 1.25) + corridor) * 2) / 2 : 62; };
  function plan(k, f, corridor, deep = 60) {
    const W = f.W, d = Math.floor(f.reach), dbl = Math.max(Shape.BOTH + 1, Math.min(60, deep)), one = half((dbl - corridor) / 2) + corridor, wide = gap => gap >= Shape.SEE - 0.01 ? dbl : one, l = { x: 0, w: wide(f.gapW), d }, r = { w: wide(f.gapE), d }; r.x = W - r.w;
    const w = { bar: [], L: [r], U: [l, r], T: [{ x: (W - dbl) / 2, w: dbl, d }], E: [l, { x: (W - dbl) / 2, w: dbl, d }, r] }[k], need = { bar: 0, L: r.w + 20, U: l.w + r.w + 30, T: 100, E: l.w + r.w + 120 }[k];
    return k === "bar" ? [] : d >= 24 && W >= need ? w : null;
  }
  const solid = (o, v) => o.first_volume.map((q, n) => ({ id: "v" + n, from: q.from, to: q.to, ring: q.ring, z0: q.from === 1 ? 0 : v.floor_heights.ground + (q.from - 2) * v.floor_heights.typical, z1: v.floor_heights.ground + (q.to - 1) * v.floor_heights.typical }));

  function draw(o, v, wd) {
    const f = o.f, A = v.boundary.ring, xs = A.map(p => p[0]), ys = A.map(p => p[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), b0 = Math.min(...ys), b1 = Math.max(...ys), m = 26, s = Math.min((wd - 2 * m) / (a1 - a0), 460 / (b1 - b0)), H = (b1 - b0) * s + 2 * m, ox = (wd - (a1 - a0) * s) / 2, X = x => +(ox + (x - a0) * s).toFixed(1), Y = y => +(m + (b1 - y) * s).toFixed(1), F = o.footprint, B = F.box, up = f.up && f.floors > f.split && f.split ? f.up : 0;
    const rect = (x, y, w, d, more) => `<rect x="${X(x)}" y="${Y(y + d)}" width="${Math.max(0, w * s).toFixed(1)}" height="${Math.max(0, d * s).toFixed(1)}" ${more}/>`, tx = (x, y, t, more = "") => `<text x="${X(x)}" y="${Y(y) + 4.5}" font-size="13" text-anchor="middle" pointer-events="none" ${more}>${t}</text>`, ink = "var(--ink)", poly = (p, more) => `<polygon points="${p.map(q => X(q[0]) + "," + Y(q[1])).join(" ")}" ${more}/>`;
    // A handle is a small mark with a finger-sized area around it.
    const grip = (id, x, y, dir, name) => `<g data-drag="${id}" class="grip ${dir}" tabindex="0" role="slider" aria-label="${name}" aria-valuenow="0" aria-valuetext="${name}. Use the arrow keys"><rect x="${X(x) - 20}" y="${Y(y) - 20}" width="40" height="40" fill="transparent"/><rect x="${X(x) - (dir === "ns" ? 13 : 4)}" y="${Y(y) - (dir === "ns" ? 4 : 13)}" width="${dir === "ns" ? 26 : 8}" height="${dir === "ns" ? 8 : 26}" rx="4" fill="var(--bg)" stroke="${ink}" stroke-width="2"/></g>`;
    let g = poly(A, `fill="var(--fill)" stroke="var(--soft)" stroke-dasharray="10 4 2 4"`), h = ""; const rear = f.Y1 - (v.setbacks.rear || 0);
    if (v.setbacks.rear) g += `<path d="M${X(f.X0)} ${Y(rear)}H${X(f.X1)}" stroke="var(--soft)" stroke-dasharray="3 4"/>` + (v.setbacks.rear * s > 18 ? tx((f.X0 + f.X1) / 2, rear + v.setbacks.rear / 2, `Rear yard ${r1(v.setbacks.rear)} ft`) : "");
    g += poly(F.ring, `fill="var(--mass1)" stroke="${ink}" stroke-width="2"`);
    for (const c of [F.corridor, ...F.wings.map(q => q.corridor)]) g += rect(c.x, c.y, c.w, c.d, `fill="var(--bg)"`);
    if (up) g += rect(B.x0, B.y0, B.x1 - B.x0, up, `fill="var(--bg)" stroke="${ink}" stroke-width="1" stroke-dasharray="5 4"`);
    const piece = (id, x, y, w, d, label, name) => { const on = sel === id; h += `<g data-drag="${id}" class="piece" tabindex="0" role="button" aria-pressed="${on}" aria-label="${name}">${rect(x, y, w, d, `fill="${on ? "var(--mass2)" : "var(--mass1)"}" stroke="${ink}" stroke-width="${on ? 2.5 : 1.5}"`)}${w * s > 34 ? tx(x + w / 2, y + d / 2, label) : ""}</g>`; };
    f.wings.forEach((q, n) => { const id = "wing:" + n; h += `<g data-drag="${id}" class="piece" tabindex="0" role="button" aria-pressed="${sel === id}" aria-label="Wing ${q.id}">${rect(B.x0 + q.x, B.y1, q.w, q.d, `fill="${sel === id ? "var(--mass2)" : "transparent"}" fill-opacity=".5" stroke="${ink}" stroke-width="${sel === id ? 2.5 : 1}"`)}${tx(B.x0 + q.x + q.w / 2, B.y1 + q.d / 2, `Wing ${q.id}`, 'style="paint-order:stroke;stroke:var(--bg);stroke-width:5px"')}</g>`; });
    if (up) f.dormers.forEach((q, n) => piece("dormer:" + n, B.x0 + q.x, B.y0 + q.d, q.w, up - q.d, q.w * s > 90 ? `Dormer ${r1(q.w)} ft` : `${r1(q.w)}`, "Dormer " + (n + 1)));
    o.cores.forEach(c => { const k = c.id.slice(5), move = !c.wing, on = sel === "core:" + k; h += `<g ${move ? `data-drag="core:${k}" class="piece" tabindex="0" role="button" aria-pressed="${on}"` : ""} aria-label="${c.lifts ? "Elevators" : "Stair"} ${k}">${rect(c.x, c.y, c.w, c.d, `fill="var(--core)" stroke="${on ? ink : "none"}" stroke-width="4"`)}${c.w * s > 30 ? `<text x="${X(c.x + c.w / 2)}" y="${Y(c.y + c.d / 2) + 4}" font-size="12" text-anchor="middle" pointer-events="none" style="fill:var(--bg)">${c.lifts ? "Elev." : "Stair"}</text>` : ""}</g>`; });
    const [kind, n] = sel.split(":"), cx = (B.x0 + B.x1) / 2, dw = f.dormers[n], ww = f.wings[n];
    if (kind === "dormer" && dw && up) h += grip(sel + ":l", B.x0 + dw.x, B.y0 + up / 2, "ew", "Left side of the dormer") + grip(sel + ":r", B.x0 + dw.x + dw.w, B.y0 + up / 2, "ew", "Right side of the dormer") + grip(sel + ":f", B.x0 + dw.x + dw.w / 2, B.y0 + dw.d, "ns", "Front of the dormer");
    else if (kind === "wing" && ww) h += grip(sel + ":l", B.x0 + ww.x, B.y1 + ww.d / 2, "ew", "Left side of the wing") + grip(sel + ":r", B.x0 + ww.x + ww.w, B.y1 + ww.d / 2, "ew", "Right side of the wing") + grip(sel + ":e", B.x0 + ww.x + ww.w / 2, B.y1 + ww.d, "ns", "End of the wing");
    else { let at = cx; const taken = x => f.wings.some(q => Math.abs(B.x0 + q.x + q.w / 2 - x) < q.w / 2); for (const x of [cx, B.x0 + (B.x1 - B.x0) / 4, B.x1 - (B.x1 - B.x0) / 4]) if (!taken(x)) { at = x; break; } h += grip("wall:n", at, B.y1, "ns", "Rear wall: building depth") + grip("wall:s", cx, B.y0, "ns", "Street wall") + grip("wall:e", B.x1, F.corridor.y + 2, "ew", "East wall") + grip("wall:w", B.x0, F.corridor.y + 2, "ew", "West wall"); }
    g += tx((f.X0 + f.X1) / 2, b0 - 14 / s, U.esc((v.boundary.streets[0] || {}).name || "Street"));
    return { svg: `<svg viewBox="0 0 ${wd} ${H.toFixed(0)}" width="${wd}" height="${H.toFixed(0)}" role="group" aria-label="Plan to edit. Drag walls, dormers, wings and cores">${g}${h}</svg>`, s };
  }

  // One movement, in feet, applied to the inputs as they were when it started.
  // walls: x of the unit walls below, from the west wall. A dormer side within 3 ft of one goes to it, so walls and pipes continue.
  function moved(c0, o0, id, dx, dy, walls = []) {
    const c = { ...c0 }, f = o0.f, S = shapeOf(o0), [kind, n, part] = id.split(":"), W = f.W;
    if (kind === "wall") { if (n === "n") c.depth = lim(half(Math.min(c0.depth, f.room) + dy), 40, Math.min(75, f.room)); if (n === "s") c.street = lim(half(c0.street + dy), 0, 20);
      if (n === "e" || n === "w") { const L = { w: f.gapW, e: f.gapE }; L[n] = Math.max(0, half(L[n] + (n === "e" ? -dx : dx))); const other = n === "e" ? "w" : "e"; if (L[other] < 0.6) { c.side = L[n]; c.side_at = n === "e" ? "east" : "west"; } else if (L[n] < 0.6) { c.side = L[other]; c.side_at = other === "e" ? "east" : "west"; } else { c.side = L[n]; c.side_at = "both"; } c.side = lim(c.side, 0, 40); } return c; }
    if (kind === "core") { const q = o0.cores.find(z => z.id === "core-" + n); S.cores[n] = lim(q.x - f.x0 + dx, 0, W - q.w); }
    const L = kind === "dormer" ? S.dormers : S.wings, q = L[n], min = kind === "dormer" ? 8 : 24;
    if (q && kind !== "core") { const lo = n > 0 ? L[n - 1].x + L[n - 1].w + (kind === "wing" ? 12 : 0) : 0, hi = +n < L.length - 1 ? L[+n + 1].x - (kind === "wing" ? 12 : 0) : W, right = q.x + q.w;
      if (!part) q.x = lim(half(q.x + dx), lo, hi - q.w); if (part === "l") { q.x = lim(half(q.x + dx), lo, right - min); q.w = right - q.x; } if (part === "r") q.w = lim(half(q.w + dx), min, hi - q.x); if (part === "f") q.d = lim(q.d + dy, 0, f.up - 3); if (part === "e") q.d = lim(q.d + dy, 12, f.reach); }
    if (kind === "dormer" && q && Math.abs(dx) > 0.01) { const lo = n > 0 ? L[n - 1].x + L[n - 1].w : 0, hi = +n < L.length - 1 ? L[+n + 1].x : W, near = x => walls.reduce((b, w) => Math.abs(w - x) < Math.abs(b - x) ? w : b, 1e9), a = near(q.x), b = near(q.x + q.w), end = q.x + q.w;
      if (part === "l") { if (Math.abs(a - q.x) <= 3 && a >= lo && end - a >= 8) { q.w = end - a; q.x = a; } } else if (part === "r") { if (Math.abs(b - end) <= 3 && b <= hi && b - q.x >= 8) q.w = b - q.x; }
      else if (!part) { const da = a - q.x, db = b - end, d = Math.abs(da) <= Math.abs(db) ? da : db; if (Math.abs(d) <= 3 && q.x + d >= lo && end + d <= hi) q.x += d; } }
    c.shape = Shape.write(S); return c;
  }
  const wallsOf = (units, f) => { const p = units?.floors?.find(q => q.type_id === "T2"); return p ? [...new Set(p.units.filter(u => u.facade === "S").flatMap(u => [u.x, u.x + u.w]).map(x => Math.round((x - f.x0) * 1000) / 1000))].sort((a, b) => a - b) : []; };
  const NAMES = { wall: { n: "Building depth", s: "Street wall", e: "East side", w: "West side" }, dormer: "Dormer", wing: "Wing", core: "Core" };

  function mount(el, ctx) {
    const { values: v, inputs, setIn } = ctx, c0 = inputs.concept, box = document.createElement("section"); let now = run(v, c0), walls = wallsOf(v.units, now.f), scale = 1, drag = null, raf = 0, trial = c0;
    if (sel && !(/^core/.test(sel) ? now.cores.some(q => "core:" + q.id.slice(5) === sel) : now.f[sel.split(":")[0] + "s"]?.[sel.split(":")[1]])) sel = "";
    box.className = "editor"; box.innerHTML = `<div class="edgrid"><div class="edbar" role="toolbar" aria-label="Shape of the building"></div><div class="edplan"></div><div class="edview"><div class="edax"></div></div></div><div class="edsel"></div>`;
    el.prepend(box); const $ = q => box.querySelector(q);
    const paint = (o, c) => { const wd = $(".edplan").clientWidth; if (!wd) return; const p = draw(o, v, wd), keep = document.activeElement?.closest?.("[data-drag]")?.dataset.drag; scale = p.s; $(".edplan").innerHTML = p.svg; if (keep && box.contains($(`[data-drag="${keep}"]`))) $(`[data-drag="${keep}"]`).focus({ preventScroll: true });
      const V = solid(o, v); $(".edax").innerHTML = ArYe.axon(V, { width: $(".edax").clientWidth, label: "The volume while you edit", lot: v.boundary.ring, units: c === c0 ? v.units : undefined, cores: o.cores, envelope: ArYe.envelopeOf(v, V) });
      ctx.live?.(o, c !== c0); };
    const save = (c, msg) => { const a = snap(c0), b = snap(c), d = Object.fromEntries(KEYS.filter(k => a[k] !== b[k]).map(k => [k, b[k]])); if (!Object.keys(d).length) return paint(now, c0); past.push(a); if (past.length > 60) past.shift(); setIn({ concept: d }, msg); };
    const edit = (f, msg) => { const S = shapeOf(now); f(S); save({ ...c0, shape: Shape.write(S) }, msg); };
    const tools = () => {
      const f = now.f, can = f.up > 0 && f.floors > f.split && f.split > 0, bar = Object.entries(PLANS).map(([k, [name, d]]) => { const w = plan(k, f, c0.corridor, deepest(v, c0.corridor)), on = k === "bar" ? !f.wings.length : w && f.wings.length === w.length && f.wings.every((q, n) => Math.abs(q.x - w[n].x) < 1 && Math.abs(q.w - w[n].w) < 1); return `<button class="btn plan" data-plan="${k}" aria-pressed="${!!on}" ${w ? "" : `disabled title="This lot has no room behind the bar for it"`}><svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg><span>${name}</span></button>`; }).join("");
      $(".edbar").innerHTML = `<div class="plans" role="group" aria-label="Plan shape">${bar}</div><button class="btn" data-add="dormer" ${can ? "" : `disabled title="No floor needs the setback, so a dormer adds nothing"`}>Add dormer</button><button class="btn" data-add="wing" ${f.reach >= 24 ? "" : `disabled title="No room behind the bar"`}>Add wing</button><button class="btn" data-undo ${past.length ? "" : "disabled"}>Undo</button>`;
      const [kind, n] = sel.split(":"), q = kind === "dormer" ? f.dormers[n] : kind === "wing" ? f.wings[n] : null, num = (k, name, val, min, max, step = "any") => `<label>${name}<input type="number" data-num="${k}" min="${min}" max="${Math.floor(max * 2) / 2}" step="${step}" value="${Math.round(val * 100) / 100}"></label>`;
      $(".edsel").innerHTML = q ? `<b>${NAMES[kind]} ${kind === "wing" ? q.id : +n + 1}</b><div class="fields">${num("x", "From the west wall (ft)", q.x, 0, f.W - q.w)}${num("w", "Width (ft)", q.w, kind === "wing" ? 24 : 8, f.W)}${kind === "wing" ? num("d", "Length (ft)", q.d, 12, f.reach) : num("d", "Behind the street wall (ft)", q.d, 0, f.up - 3) + num("n", "Floors, 0 is up to the roof", q.n || 0, 0, f.floors - f.split, 1)}</div><div class="edbtn">${kind === "dormer" ? `<button class="btn" data-split ${q.w >= 24 ? "" : "disabled"}>Split in two</button>` : ""}<button class="btn" data-copy>Copy</button><button class="btn" data-del>Remove</button></div>`
        : kind === "core" ? `<b>${now.cores.find(z => z.id === "core-" + n).lifts ? "Elevators" : "Stair"}</b><div class="edbtn"><button class="btn" data-free>Back to its place</button></div>` : `<p class="edhint">Drag a wall, a dormer, a wing or a core. Tap a piece to see its measures.</p>`;
    };
    const refresh = () => { tools(); paint(now, c0); }, start = () => { refresh(); };
    const P = $(".edplan");
    P.addEventListener("pointerdown", e => { const t = e.target.closest("[data-drag]"); if (!t) { if (sel) { sel = ""; refresh(); } return; } e.preventDefault(); const id = t.dataset.drag; P.setPointerCapture(e.pointerId); drag = { id, x: e.clientX, y: e.clientY, k: P.firstElementChild.getBoundingClientRect().width / P.clientWidth, on: false }; if (id.split(":").length === 2 && !id.startsWith("wall") && sel !== id) { sel = id; refresh(); } });
    P.addEventListener("pointermove", e => { if (!drag) return; const dx = (e.clientX - drag.x) / scale / drag.k, dy = (drag.y - e.clientY) / scale / drag.k; if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.on = true; trial = moved(c0, now, drag.id, dx, dy, walls); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (drag) paint(run(v, trial), trial); }); });
    const done = keep => { if (!drag) return; const d = drag; drag = null; if (d.on && keep) save(trial, say(d.id, trial)); else if (d.on) paint(now, c0); };
    const say = (id, c) => { const [k, n] = id.split(":"); return k === "wall" ? `${NAMES.wall[n]}: ${n === "n" ? c.depth : n === "s" ? c.street : c.side} ft` : `${NAMES[k]} moved, in Blocking and Massing too`; };
    P.addEventListener("pointerup", () => done(true)); P.addEventListener("pointercancel", () => done(false));
    P.addEventListener("keydown", e => { const t = e.target.closest("[data-drag]"), k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!t) return; const id = t.dataset.drag; if (k) { e.preventDefault(); const z = e.shiftKey ? 5 : 1; Editor.focus = id; save(moved(c0, now, id, k[0] * z, k[1] * z), say(id, moved(c0, now, id, k[0] * z, k[1] * z))); } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!id.startsWith("wall") && id.split(":").length === 2) { sel = sel === id ? "" : id; refresh(); } } else if ((e.key === "Delete" || e.key === "Backspace") && /^(dormer|wing):\d+$/.test(id)) { e.preventDefault(); remove(); } });
    const list = S => S[sel.split(":")[0] + "s"], at = () => +sel.split(":")[1], remove = () => { const n = at(), k = sel.split(":")[0]; edit(S => S[k + "s"].splice(n, 1), NAMES[k] + " removed"); };
    box.addEventListener("input", e => e.stopPropagation());
    box.addEventListener("change", e => { const k = e.target.dataset.num; if (!k) return; e.stopPropagation(); if (!e.target.checkValidity()) return e.target.reportValidity(); const x = +e.target.value; edit(S => { list(S)[at()][k] = x; }, "Measure changed"); });
    box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const D = b.dataset, f = now.f;
      if (D.plan) { sel = ""; edit(S => { S.wings = plan(D.plan, f, c0.corridor, deepest(v, c0.corridor)); }, "Plan shape: " + PLANS[D.plan][0]); }
      else if (D.add) { const S = shapeOf(now), L = S[D.add + "s"], gap = D.add === "wing" ? 12 : 0, want = D.add === "wing" ? 60 : Math.max(16, Math.min(30, f.W * 0.4)), min = D.add === "wing" ? 24 : 8; let best = null, x = 0; for (const q of [...[...L].sort((a, c) => a.x - c.x), { x: f.W + gap, w: 0 }]) { const room = q.x - gap - x; if (!best || room > best.w) best = { x, w: room }; x = q.x + q.w + gap; }
        if (best.w < min) return ctx.say?.("There is no free wall for it"); let w = Math.min(want, best.w), x0 = best.x + (best.w - w) / 2; if (D.add === "dormer") { // between two unit walls of the floor below, when there are any
          let top = null; for (const a of walls) for (const b of walls) if (b - a >= 12 && b - a <= 46 && a >= best.x - .01 && b <= best.x + best.w + .01) { const far = Math.abs(b - a - want) + Math.abs((a + b) / 2 - best.x - best.w / 2) / 4; if (!top || far < top.far) top = { far, a, b }; } if (top) { x0 = top.a; w = top.b - top.a; } }
        const q = { x: x0, w, n: 0, d: D.add === "wing" ? f.reach : 0 }; L.push(q); L.sort((a, c) => a.x - c.x); sel = D.add + ":" + L.indexOf(q); save({ ...c0, shape: Shape.write(S) }, NAMES[D.add] + " added"); }
      else if ("undo" in D) { const { plate, ...p } = past.pop(); sel = ""; setIn({ concept: p, ...(plate === undefined ? {} : { feasibility: { plate } }) }, "Last change undone"); }
      else if ("split" in D) edit(S => { const n = at(), q = S.dormers[n], w = half((q.w - 8) / 2); S.dormers.splice(n, 1, { ...q, w }, { ...q, x: q.x + q.w - w, w }); }, "Dormer split in two, 8 ft apart");
      else if ("copy" in D) { const S = shapeOf(now), L = list(S), q = L[at()], gap = sel.startsWith("wing") ? 30 : 8, x = [q.x + q.w + gap, q.x - q.w - gap].find(x => x >= 0 && x + q.w <= f.W && !L.some(z => z.x < x + q.w && z.x + z.w > x)); if (x === undefined) return ctx.say?.("There is no free wall for a copy"); const z = { ...q, x }; L.push(z); L.sort((a, c) => a.x - c.x); sel = sel.split(":")[0] + ":" + L.indexOf(z); save({ ...c0, shape: Shape.write(S) }, "Copy added"); }
      else if ("del" in D) remove(); else if ("free" in D) edit(S => { delete S.cores[sel.split(":")[1]]; }, "Core back in its place"); });
    start(); if (Editor.focus) { $(`[data-drag="${Editor.focus}"]`)?.focus({ preventScroll: true }); Editor.focus = ""; }
    let w = box.clientWidth; new ResizeObserver(() => { if (box.isConnected && !drag && Math.abs(w - box.clientWidth) > 1) { w = box.clientWidth; paint(now, c0); } }).observe(box);
    return { show: paint, reset: () => paint(now, c0) };
  }
  return { mount, plan, deepest, run, shapeOf, moved, PLANS, past };
})();
globalThis.Editor = Editor;
