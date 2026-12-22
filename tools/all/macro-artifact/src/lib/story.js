// The project as one drawing that builds itself while the overview scrolls: lot, envelope, plan, floors, volume.
// Every picture is a pure function of the scroll position, so going up takes the building apart again. Same data as the stages.
const Story = (() => {
  const PI = Math.PI, STEPS = ["lot", "zoning", "concept", "blocking", "massing"], HELD = 0.8; // each step moves for 80% of its scroll, then rests
  const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t)), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, land = t => 1 - (1 - clamp(t)) ** 3, part = (p, a, b) => clamp((p - a) / (b - a)), mix = (a, b, t) => a + (b - a) * t;
  const KEYS = [[0, 0, PI / 2], [0.12, 0, PI / 2], [0.75, 0.62, 0.52], [1.75, 0.36, 0.44], [2.7, -0.38, 0.8], [3.85, 0.62, 0.5], [5, 0.78, 0.44]]; // scroll, turn, tilt
  function camera(p) { let k = 0; while (k < KEYS.length - 2 && p > KEYS[k + 1][0]) k++; const A = KEYS[k], B = KEYS[k + 1], t = ease(part(p, A[0], B[0])); return { a: mix(A[1], B[1], t), b: mix(A[2], B[2], t) }; }
  const mid = r => { const x = r.map(q => q[0]), y = r.map(q => q[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; };
  // The lot cut by straight lines, so the envelope of an irregular lot follows the lot and not its box.
  function clip(ring, x0, y0, x1, y1) { let R = ring; for (const [k, at, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) { const out = []; R.forEach((a, n) => { const b = R[(n + 1) % R.length], da = (a[k] - at) * s, db = (b[k] - at) * s; if (da >= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); R = out; if (R.length < 3) return []; } return R; }
  function build(R) {
    const M = Viewer.model(R); if (!M) return null; const e = M.env, S = M.v.setbacks || {}, L = M.all, far = 1e5;
    if (e) { const cut = up => { const q = { S: -far, W: -far, E: far, N: far }; for (const s of S.sides || []) { const d = (s.need || 0) + (up ? s.upper || 0 : 0); q[s.side] = s.side === "S" || s.side === "W" ? s.at + d : s.at - d; } return clip(M.lot, q.W, q.S, q.E, q.N); }; M.low = cut(false); M.high = cut(true); if (!M.low.length) M.low = [[e.x0, e.y0], [e.x1, e.y0], [e.x1, e.y1], [e.x0, e.y1]]; if (!M.high.length) M.high = M.low; }
    M.c = mid(M.lot); M.span = Math.max(L.x1 - L.x0, L.y1 - L.y0); M.top = Math.max(e?.top || 0, M.floors.at(-1)?.z1 || 0); M.roof = M.floors.at(-1)?.z1 || 0;
    const wall = (r, n) => r.map((a, k) => { const b = r[(k + 1) % r.length]; return [a, b, [b[1] - a[1], a[0] - b[0]]]; }); M.wall = wall;
    M.near = M.around.map(n => ({ ...n, m: mid(n.ring), ring: n.ring.reduce((t, p, k) => { const q = n.ring[(k + 1) % n.ring.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...n.ring].reverse() : n.ring })).sort((p, q) => Math.hypot(p.m[0] - M.c[0], p.m[1] - M.c[1]) - Math.hypot(q.m[0] - M.c[0], q.m[1] - M.c[1])).slice(0, 60);
    const big = r => Math.abs(r.reduce((t, a, k) => { const b = r[(k + 1) % r.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)); M.step = M.floors.findLast(f => big(f.ring) > big(M.floors.at(-1).ring) * 1.03);
    M.cores = M.floors[0]?.cells.filter(q => q.kind === "core") || []; let n = 0; M.floors.forEach(f => { n += f.units.length; f.sum = n; }); return M;
  }
  // What each part is doing at this point of the scroll.
  function scene(M, p) {
    const n = M.floors.length || 1, span = 0.72, one = span / (n * 0.55 + 1) * 1.6, gap = n > 1 ? (span - one) / (n - 1) : 0;
    return { ...camera(p), grow: ease(part(p, 0.2, 0.75)), full: ease(part(p, 0.75, 1.5)), low: ease(part(p, 1, 1.45)), high: ease(part(p, 1.35, 1.8)), body: 1 - ease(part(p, 2, 2.35)), plan: ease(part(p, 2.05, 2.4)), core: ease(part(p, 2.35, 2.8)), env: 1 - 0.65 * ease(part(p, 2.9, 3.6)), grey: ease(part(p, 4.05, 4.5)), dorm: ease(part(p, 4.35, 4.75)), words: 1 - ease(part(p, 0.7, 1.05)), at: k => part(p, 3.04 + k * gap, 3.04 + k * gap + one) };
  }
  function paint(x, M, p, W, H, css, room) {
    const s0 = scene(M, p), { a, b } = s0, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), c = M.c, raw = (q, z) => { const dx = q[0] - c[0], dy = q[1] - c[1]; return [dx * ca + dy * sa, -((-dx * sa + dy * ca) * sb + z * cb)]; };
    const fit = pts => { const X = pts.map(q => q[0]), Y = pts.map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), s = Math.min((W - room.l - room.r) / (x1 - x0 || 1), (H - room.t - room.b) / (y1 - y0 || 1)); return { s, ox: (W + room.l - room.r) / 2 - (x0 + x1) / 2 * s, oy: (H + room.t - room.b) / 2 - (y0 + y1) / 2 * s }; };
    const flat = M.lot.map(q => raw(q, 0)), A = fit(flat), B = fit([...flat, ...(M.high || M.lot).map(q => raw(q, M.top)), ...(M.floors.at(-1)?.ring || []).map(q => raw(q, M.roof))]), first = 0.72, s = Math.exp(mix(Math.log(A.s * first), Math.log(B.s), s0.full)), ax = (W + room.l - room.r) / 2, A2 = { ox: ax + (A.ox - ax) * first, oy: (H + room.t - room.b) / 2 + (A.oy - (H + room.t - room.b) / 2) * first }, ox = mix(A2.ox, B.ox, s0.full), oy = mix(A2.oy, B.oy, s0.full);
    const P = (q, z) => { const t = raw(q, z); return [ox + t[0] * s, oy + t[1] * s]; }, away = q => -(q[0] - c[0]) * sa + (q[1] - c[1]) * ca, seen = n => -n[0] * sa + n[1] * ca < -1e-3;
    const line = (Q, close) => { x.beginPath(); Q.forEach((q, k) => k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); if (close) x.closePath(); }, shape = (Q, fill, ink, w = 1) => { line(Q, true); if (fill) { x.fillStyle = fill; x.fill(); } if (ink) { x.strokeStyle = ink; x.lineWidth = w; x.stroke(); } }, dash = (Q, w = 1.2) => { line(Q); x.strokeStyle = css.ink; x.lineWidth = w; x.setLineDash([6, 5]); x.stroke(); x.setLineDash([]); };
    const tone = n => Math.abs(n[1]) > Math.abs(n[0]) ? css.mass1 : css.mass2, order = L => L.filter(w => seen(w[2])).sort((q, r) => away(r[0]) + away(r[1]) - away(q[0]) - away(q[1])), solid = (r, z0, z1, fill, ink, w) => { for (const e of order(M.wall(r))) shape([P(e[0], z0), P(e[1], z0), P(e[1], z1), P(e[0], z1)], typeof fill === "function" ? fill(e[2]) : fill || tone(e[2]), ink, w); };
    const air = n => Math.abs(n[1]) > Math.abs(n[0]) ? css.fill : css.line; // the envelope is not the building: it takes the greys of the page
    const say = (t, q, al = 1, side = "center") => { if (al <= 0.02) return; x.globalAlpha = al; x.font = `600 13px ${css.font}`; x.textAlign = side; x.textBaseline = "middle"; x.strokeStyle = css.bg; x.lineWidth = 4; x.strokeText(t, q[0], q[1]); x.fillStyle = css.ink; x.fillText(t, q[0], q[1]); x.globalAlpha = 1; };
    // Neighbours grow with the tilt. The ones in front stay low, little by little, so they never hide the project.
    const edge = Math.min(...M.lot.map(away)); for (const n of [...M.near].sort((q, r) => away(r.m) - away(q.m))) { const h = n.height * s0.grow * ease(part(away(n.m), edge, edge + 45)); if (h > 0.5) solid(n.ring, 0, h, css.fill, css.line); shape(n.ring.map(q => P(q, h)), h > 0.5 ? css.bg : null, css.line); }
    shape(M.lot.map(q => P(q, 0)), css.fill, null); x.setLineDash([10, 3, 2, 3]); shape(M.lot.map(q => P(q, 0)), null, css.red, 1.8); x.setLineDash([]);
    if (M.low && s0.low > 0) { // Permitted envelope: rises as a volume, stays as dashed lines.
      const z = M.env.base * s0.low, z2 = M.env.base + (M.env.top - M.env.base) * s0.high; if (s0.body > 0.01) { x.globalAlpha = 0.85 * s0.body; solid(M.low, 0, z, air); shape(M.low.map(q => P(q, z)), css.bg); if (s0.high > 0) { solid(M.high, z, z2, air); shape(M.high.map(q => P(q, z2)), css.bg); } x.globalAlpha = 1; } }
    if (M.floors.length && s0.plan > 0) { // First floor plan on the ground, then stairs and elevators going up through the envelope.
      const f = M.floors.find(q => q.n === M.typ) || M.floors[0]; x.globalAlpha = s0.plan; shape(f.ring.map(q => P(q, 0)), css.roof, css.pen, 1.4); for (const q of f.cells) if (q.kind === "hall") shape(q.ring.map(r => P(r, 0)), css.mass1, css.pen, 0.7); for (const q of M.cores) shape(q.ring.map(r => P(r, 0)), css.core); x.globalAlpha = 1; }
    const shaft = (z0, z1) => { if (z1 - z0 < 0.2) return; for (const q of [...M.cores].sort((g, h) => away(mid(h.ring)) - away(mid(g.ring)))) { solid(q.ring, z0, z1, css.core, css.roof, 0.5); shape(q.ring.map(r => P(r, z1)), css.dorm, css.roof, 0.5); } };
    const tall = M.roof * s0.core; let done = 0, up = 0; const drop = Math.max(50, M.roof * 0.55);
    M.floors.forEach((f, k) => {
      const t = s0.at(k); if (t <= 0) return; const off = drop * (1 - land(t)), z0 = f.z0 + off, z1 = f.z1 + off, al = clamp(t * 4), nxt = M.floors[k + 1], u = nxt ? s0.at(k + 1) : 0, open = !nxt || u <= 0 || drop * (1 - land(u)) - off > 0.3; if (t > 0.9) done = k + 1; shaft(up, Math.min(tall, z0)); up = z1; x.globalAlpha = al;
      for (const w of order(f.walls.map(w => [w.a, w.b, w.n, w]))) { const q = [P(w[0], z0), P(w[1], z0), P(w[1], z1), P(w[0], z1)], W3 = w[3]; shape(q, tone(w[2])); if (s0.grey < 1) { x.globalAlpha = al * (1 - s0.grey); for (const g of W3.parts) shape([P(g.a, z0), P(g.b, z0), P(g.b, z1), P(g.a, z1)], css[g.c.name], css.unit, 0.7); x.globalAlpha = al; } if (W3.dorm && s0.dorm > 0) { x.globalAlpha = al * s0.dorm; shape(q, css.dorm); x.globalAlpha = al; } shape(q, null, css.pen, 0.6); }
      if (open || nxt.key !== f.key) { const top = f.ring.map(q => P(q, z1)), last = !nxt; shape(top, css.roof, css.pen, 1.1); if (s0.grey < 1) { x.globalAlpha = al * (1 - s0.grey); for (const q of f.cells) shape(q.ring.map(r => P(r, z1)), { hall: css.roof, room: css.fill, spare: css.spare, core: css.core, unit: css[q.name] }[q.kind], q.kind === "unit" ? css.unit : css.pen, 0.7); x.globalAlpha = al; } if (s0.dorm > 0 && last) { x.globalAlpha = s0.dorm; for (const q of f.bumps) shape([[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.d], [q.x, q.y + q.d]].map(r => P(r, z1)), css.dorm); x.globalAlpha = al; } if (last) for (const q of f.cells) if (q.kind === "core") shape(q.ring.map(r => P(r, z1)), css.core); shape(top, null, css.pen, 1.1); }
      x.globalAlpha = 1; });
    shaft(up, tall);
    if (M.low && s0.low > 0) { x.globalAlpha = s0.env; const z = M.env.base * s0.low, z2 = M.env.base + (M.env.top - M.env.base) * s0.high, loop = (r, h) => dash([...r, r[0]].map(q => P(q, h))); loop(M.low, z); M.low.forEach(q => dash([P(q, 0), P(q, z)])); if (s0.high > 0) { loop(M.high, z2); M.high.forEach(q => dash([P(q, z), P(q, z2)])); } x.globalAlpha = 1;
      const right = r => r.reduce((m, q) => raw(q, 0)[0] > raw(m, 0)[0] ? q : m), tag = (r, h, t, al) => { const q = P(right(r), h); x.font = `600 13px ${css.font}`; say(t, [Math.min(W - x.measureText(t).width - 6, q[0] + 8), q[1]], al, "left"); }; const al = s0.low * (1 - ease(part(p, 2, 2.3))); if (M.env.base < M.env.top - 1) tag(M.low, z, U.n(z) + " ft", al); tag(M.high, z2, U.n(z2) + " ft", al * s0.high); }
    if (s0.dorm > 0) { // Names and heights of the finished volume.
      const right = r => r.reduce((m, q) => raw(q, 0)[0] > raw(m, 0)[0] ? q : m), tag = (r, h) => { const q = P(right(r), h), t = U.n(h) + " ft"; x.font = `600 13px ${css.font}`; say(t, [Math.min(W - x.measureText(t).width - 6, q[0] + 8), q[1]], s0.dorm, "left"); return q[1]; }, last = M.floors.at(-1), y = tag(last.ring, M.roof);
      if (M.step && Math.abs(P(right(M.step.ring), M.step.z1)[1] - y) > 18) tag(M.step.ring, M.step.z1);
      const d = [...last.bumps].sort((q, r) => r.w - q.w)[0]; if (d) say("Dormer", P([d.x + d.w / 2, d.y], (M.roof + (M.step?.z1 ?? M.roof - 10)) / 2), s0.dorm); }
    for (const e of M.streets) { const r = M.v.boundary.ring, u = r[e.edge], w = r[(e.edge + 1) % r.length]; if (!u || !w || !e.name) continue; const m = mid([u, w]), l = Math.hypot(m[0] - c[0], m[1] - c[1]) || 1, q = P(m, 0), g = P(c, 0), d = Math.hypot(q[0] - g[0], q[1] - g[1]) || 1; x.font = `600 13px ${css.font}`; const half = x.measureText(e.name).width / 2 + 6; say(e.name, [clamp(q[0] + (q[0] - g[0]) / d * (half * Math.abs(q[0] - g[0]) / d + 14), half, W - half), clamp(q[1] + (q[1] - g[1]) / d * 20, 12, H - 12)], l && s0.words); }
    return { floors: done, units: done ? M.floors[done - 1].sum : 0 };
  }
  // ---- on the page: a tall section with one picture that stays while the page moves under it ----
  const css = {}; let live = null;
  function colours(el) { const q = document.createElement("i"); q.hidden = true; el.append(q); for (const k of ["bg", "ink", "line", "fill", "studio", "br1", "br2", "br3", "unit", "core", "spare", "mass1", "mass2", "dorm", "red"]) { q.style.color = `var(--${k})`; css[k] = getComputedStyle(q).color; } q.remove(); css.roof = "#fff"; css.pen = "#161616"; css.font = getComputedStyle(el).fontFamily; }
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // o.steps: [{id, name, fact}] in the order of STEPS. o.count(got): the figure of Blocking while its floors arrive.
  function mount(el, R, o) {
    live?.stop(); live = null; let M = null; try { M = build(R); } catch (e) { M = null; } if (!M || !M.floors.length) { el.hidden = true; return; } el.hidden = false;
    el.innerHTML = `<div class="stay"><canvas role="img" aria-label="${o.esc(`The project from the lot to the volume: ${o.steps.map(q => `${q.name}, ${q.fact}`).join(". ")}`)}"></canvas><div class="says">${o.steps.map((q, k) => `<div data-say="${k}"><h2>${o.esc(q.name)}</h2><p>${o.esc(q.fact)}</p>${q.more || ""}<button class="btn" data-v="${q.id}">Open ${o.esc(q.name)}</button></div>`).join("")}</div><ol class="rail" aria-label="Steps of the drawing">${o.steps.map((q, k) => `<li><button data-step="${k}"><i><b></b></i><span>${o.esc(q.name)}</span></button></li>`).join("")}</ol><button class="btn skip" data-skip>Skip drawing</button></div>`;
    const stay = el.querySelector(".stay"), cv = el.querySelector("canvas"), x = cv.getContext("2d"), says = [...el.querySelectorAll("[data-say]")], rail = [...el.querySelectorAll("[data-step]")], bars = rail.map(b => b.querySelector("b")), figure = says[STEPS.indexOf("blocking")].querySelector("p"), full = figure.textContent, off = new AbortController(), on = { signal: off.signal, passive: true };
    let p = -1, at = 0, frame = 0, last = 0, slow = 0, sharp = 2.5, room = { l: 0, r: 0, t: 0, b: 0 }, W = 0, H = 0, said = -1;
    const top = () => parseFloat(getComputedStyle(stay).top) || 0, run = () => el.offsetHeight - stay.offsetHeight, goal = () => { const g = clamp((top() - el.getBoundingClientRect().top) / (run() || 1)) * STEPS.length; return calm() ? Math.min(STEPS.length - 1, Math.floor(g)) + 0.97 : g; };
    const size = () => { W = cv.clientWidth; H = cv.clientHeight; const D = Math.min(sharp, devicePixelRatio || 1), w = Math.round(W * D), h = Math.round(H * D); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const wide = W > 700; room = H < 330 && W > 480 ? { l: 230, r: 60, t: 14, b: 12 } : wide ? { l: 270, r: 90, t: 36, b: 36 } : { l: 18, r: 46, t: 16, b: 14 }; colours(el); };
    function draw(now) {
      frame = 0; if (!cv.isConnected) return off.abort(); at = goal(); const dt = Math.min(60, now - last || 16); if (last && now - last < 200 && now - last > 30) slow++; else slow = Math.max(0, slow - 0.25); last = now; if (slow > 12 && sharp > 1.2) { sharp = Math.max(1.2, sharp * 0.75); slow = 0; size(); } // a slow phone gets a lighter picture, not a jumpy one
      p = p < 0 || calm() ? at : p + (at - p) * (1 - Math.exp(-dt / 110)); if (Math.abs(at - p) < 0.0008) p = at;
      const D = cv.width / (W || 1); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = "round"; const got = paint(x, M, Math.min(p, 4.999), W, H, css, room), k = Math.min(STEPS.length - 1, Math.floor(p));
      bars.forEach((b, n) => { b.style.transform = `scaleX(${clamp((p - n) / HELD).toFixed(3)})`; }); if (k !== said) { said = k; says.forEach((q, n) => q.classList.toggle("on", n === k)); rail.forEach((b, n) => n === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")); }
      if (STEPS[k] === "blocking") { const t = got.floors < M.floors.length ? o.count(got) : full; if (figure.textContent !== t) figure.textContent = t; }
      if (p !== at) ask(); else last = 0;
    }
    const near = () => { const r = el.getBoundingClientRect(); return r.bottom > -50 && r.top < innerHeight + 50; }, ask = () => { if (!frame && near()) frame = requestAnimationFrame(draw); };
    addEventListener("scroll", ask, on); const ro = new ResizeObserver(() => { size(); ask(); }); ro.observe(cv);
    const dark = matchMedia("(prefers-color-scheme: dark)"); dark.addEventListener("change", () => { colours(el); ask(); }, on);
    el.querySelector(".rail").addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (!b) return; const y = scrollY + el.getBoundingClientRect().top - top() + (+b.dataset.step + 0.9) / STEPS.length * run(); scrollTo({ top: y, behavior: calm() ? "auto" : "smooth" }); }, on);
    el.querySelector("[data-skip]").addEventListener("click", () => { scrollTo({ top: scrollY + el.getBoundingClientRect().bottom - (innerWidth > 820 ? 20 : top() + 14) }); }, on);
    live = { stop() { off.abort(); ro.disconnect(); cancelAnimationFrame(frame); } }; size(); draw(performance.now());
  }
  // One line of real figures for the steps where the tile of the stage says too little.
  function fact(id, R) { const v = R.values, F = v.footprint?.box, z = R.outs.massing?.sum?.zfa, n = q => U.n(Math.round(q)); return id === "concept" && F ? `${n(F.x1 - F.x0)} x ${n(F.y1 - F.y0)} ft, ${v.cores.length} cores` : id === "massing" && z ? `${n(z)} of ${n(v.setbacks.zfa)} sf ZFA` : ""; }
  return { STEPS, HELD, fact, build, scene, paint, camera, clip, ease, mount };
})();
globalThis.Story = Story;
