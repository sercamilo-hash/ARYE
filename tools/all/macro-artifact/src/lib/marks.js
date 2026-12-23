// North arrow and scale bar, the same small mark in every drawing of the page. Over the drawing, never part of it.
const Marks = (() => {
  const NICE = [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000];
  // The longest round length that takes about 45 to 110 px. s = pixels for each foot.
  const length = s => NICE.reduce((a, b) => b * s <= 110 && b * s >= 30 && b > a ? b : a, 0) || NICE.reduce((a, b) => Math.abs(b * s - 70) < Math.abs(a * s - 70) ? b : a);
  const html = (n, s, near) => { const L = length(s), w = L * s, l = n ? Math.hypot(n[0], n[1]) : 0, a = l > 1e-6 ? Math.atan2(n[0], -n[1]) * 180 / Math.PI : 0;
    return `${s > 0 ? `<span class="mbar" style="width:${w.toFixed(1)}px"><i></i></span><b>${near ? "≈ " : ""}${L} ft</b>` : ""}${!n ? "" : `<svg width="34" height="34" viewBox="-17 -17 34 34"><path transform="rotate(${a.toFixed(1)})" d="M0 8V-6M-3.4 -1.4L0 -6L3.4 -1.4" fill="none" stroke="currentColor" stroke-width="1.4"/><text x="${(Math.sin(a * Math.PI / 180) * 12).toFixed(1)}" y="${(3.2 - Math.cos(a * Math.PI / 180) * 12).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">N</text></svg>`}`; };
  // box = the element that holds the drawing. n = where north points on the screen, s = pixels for each foot (0: no scale), near = 3D view.
  function put(box, n, s, near) {
    if (!box) return; let m = [...box.children].find(q => q.classList.contains("marks")); if (!n && !s) { m?.remove(); return; } if (!m) { m = document.createElement("div"); m.className = "marks"; m.setAttribute("aria-hidden", "true"); box.append(m); if (getComputedStyle(box).position === "static") box.style.position = "relative"; }
    const key = [...(n || []).map(q => q.toFixed(2)), s.toFixed(3)].join(); if (m.dataset.key !== key) { m.dataset.key = key; m.innerHTML = html(n, s, near); } return m;
  }
  // North in a drawing turned by a frame (lib/site.js): its to() takes a point of the map.
  const north = f => { const a = f.to([0, 0]), b = f.to([0, 1]); return [b[0] - a[0], b[1] - a[1]]; };
  // The same for the drawings of one building, whose lot is turned by v.surroundings.turn degrees. A typed lot has no north.
  const local = v => { const t = v?.surroundings?.turn; if (typeof t !== "number" || !v.surroundings.buildings) return null; const a = t * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; };
  // In a view turned by a and tilted by b, as Viewer and Story draw it.
  const seen = (n, a, b) => n && [n[0] * Math.cos(a) + n[1] * Math.sin(a), -(-n[0] * Math.sin(a) + n[1] * Math.cos(a)) * Math.sin(b)];
  // Every drawing opens with north up. up() turns a point of a frame so north is up, back() turns a move on the screen into the frame.
  const up = n => p => [p[0] * n[1] - p[1] * n[0], p[0] * n[0] + p[1] * n[1]], back = n => p => [p[0] * n[1] + p[1] * n[0], p[1] * n[1] - p[0] * n[0]];
  // The same for a 3D view, as the angle a of seen(). When a wall would face the eye flat, north leans up to 25 degrees so two sides show.
  const view = n => { const a = -Math.atan2(n[0], n[1]), q = Math.PI / 2, d = a - Math.round(a / q) * q; return Math.abs(d) < 0.3 ? a - d + (d < 0 ? -0.44 : 0.44) : a; };
  const flat = n => Math.round(-Math.atan2(n[0], n[1]) / (Math.PI / 2)) * Math.PI / 2; // plans with units stay square to the page: north is within 45 degrees of up
  // Which way a move of the frame goes, in words.
  const word = (n, v) => { const [x, y] = up(n)(v); return Math.abs(x) >= Math.abs(y) ? x < 0 ? "west" : "east" : y < 0 ? "south" : "north"; };
  return { put, north, local, seen, up, back, view, flat, word, length, html };
})();
globalThis.Marks = Marks;
