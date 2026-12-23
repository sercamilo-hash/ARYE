// A small PDF writer: text, lines and filled boxes in Helvetica. It makes the same file for the same content,
// needs no library and no print window, so it works inside claude.ai, on the web and from a saved file.
const Pdf = (() => {
  const W = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
  const B = "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584".split(" ").map(Number); // bold
  const plain = t => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u00d7/g, "x").replace(/\u2026/g, "...").replace(/\u2264/g, "<=").replace(/\u2265/g, ">=").normalize("NFKD").replace(/[^\x20-\x7e\n]/g, "");
  const width = (t, s, b) => [...t].reduce((a, c) => a + ((b ? B : W)[c.charCodeAt(0) - 32] || 556), 0) / 1000 * s;
  const wrap = (t, s, max, b) => plain(t).split("\n").flatMap(p => { const out = []; let l = ""; for (let w of p.split(" ")) { while (width(w, s, b) > max) { let n = w.length - 1; while (n > 1 && width(w.slice(0, n), s, b) > max) n--; if (l) { out.push(l); l = ""; } out.push(w.slice(0, n)); w = w.slice(n); } const x = l ? l + " " + w : w; if (width(x, s, b) > max) { out.push(l); l = w; } else l = x; } out.push(l); return out; });
  const n = x => (Math.round(x * 100) / 100).toString(), safe = t => plain(t).replace(/([\\()])/g, "\\$1");
  function make(w, h, title) {
    const pages = []; let c = null;
    return { w, h, raw(s) { c.push(s); return this; }, page() { c = []; pages.push(c); return this; }, get count() { return pages.length; }, on(k, f) { const keep = c; c = pages[k]; f(); c = keep; },
      text(x, y, t, s = 7, o = {}) { const a = plain(t), k = width(a, s, o.b), X = o.a === "end" ? x - k : o.a === "middle" ? x - k / 2 : x; c.push(`BT ${n(o.g || 0)} g /F${o.b ? 2 : 1} ${n(s)} Tf ${n(X)} ${n(h - y)} Td (${safe(a)}) Tj ET`); return this; },
      box(x, y, bw, bh, g) { c.push(`${n(g)} g ${n(x)} ${n(h - y - bh)} ${n(bw)} ${n(bh)} re f`); return this; }, tint(x, y, bw, bh, rgb) { c.push(`${rgb.map(n).join(" ")} rg ${n(x)} ${n(h - y - bh)} ${n(bw)} ${n(bh)} re f`); return this; },
      line(x1, y1, x2, y2, lw = 0.5) { c.push(`0 G ${n(lw)} w ${n(x1)} ${n(h - y1)} m ${n(x2)} ${n(h - y2)} l S`); return this; },
      poly(p, o = {}) { c.push(`${o.fill !== undefined ? n(o.fill) + " g " : ""}0 G ${n(o.lw || 0.7)} w ${o.dash ? "[" + o.dash + "] 0 d " : ""}${p.map((q, k) => `${n(q[0])} ${n(h - q[1])} ${k ? "l" : "m"}`).join(" ")} h ${o.fill !== undefined ? "B" : "S"}${o.dash ? " [] 0 d" : ""}`); return this; },
      end() { const obj = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, k) => `${6 + k * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>", `<< /Title (${safe(title)}) /Producer (AR|YE Lot to Revit) >>`];
        pages.forEach((p, k) => { const t = p.join("\n"); obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /ExtGState << /Half << /ca .5 >> >> >> /Contents ${7 + k * 2} 0 R >>`, `<< /Length ${t.length} >>\nstream\n${t}\nendstream`); });
        let s = "%PDF-1.4\n"; const at = obj.map((o, k) => { const p = s.length; s += `${k + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = s.length; return s + `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF`; } };
  }
  // The office zoning analysis: 11 x 17 upright, ZR column outside the grid, grey chapter bars, all capitals.
  function zoning(rows, o) {
    const d = make(792, 1224, o.name + " - Zoning Analysis"), S = 7, LH = 8.6, L = 104, X = [L, 236, 566, 756], pad = 4, bottom = 1172; let y = 0, top = 0; const up = t => String(t || "").toUpperCase();
    const start = () => { d.page(); y = 36; if (d.count === 1) { d.line(L, y, 756, y, 1); d.text((L + 756) / 2, y + 17, "ZONING ANALYSIS", 14, { b: 1, a: "middle" }); y += 24; } top = y; d.line(L, y, 756, y, 1); }, sides = (a, b) => { for (const x of [L, 756]) d.line(x, a, x, b, 1); };
    const head = r => { if (y + 40 > bottom) start(); d.box(L, y, 756 - L, 14, 0.75); d.line(L, y, 756, y); d.line(L, y + 14, 756, y + 14); sides(y, y + 14); if (r.zr) { d.tint(28, y, L - 34, 14, [0.89, 0.94, 0.85]); d.text(32, y + 9.6, "ZR " + r.zr, S); } d.text((L + 756) / 2, y + 9.8, up(r.title), 8, { b: 1, a: "middle" }); y += 14; };
    start(); let last = null;
    const labels = () => { d.text(X[1] + pad, y + 9, "PERMITTED / REQUIRED / ALLOWED", 6, { b: 1 }); d.text(X[2] + pad, y + 9, "PROPOSED", 6, { b: 1 }); sides(y, y + 12); d.line(L, y + 12, 756, y + 12, 0.3); y += 12; };
    for (const r of rows) {
      if (r.head) { last = r; head(r); if (!r.plain) labels(); continue; }
      const mark = r.status === "review" ? "TO VERIFY" : r.status === "missing" ? "MISSING" : "", cols = [wrap(up(r.title), S, X[1] - X[0] - 2 * pad), [...wrap(up(r.text), S, X[2] - X[1] - 2 * pad), ...(mark ? ["\u0001" + mark] : [])], wrap(up(r.proposed), S, X[3] - X[2] - 2 * pad)], zr = r.zr ? wrap("ZR " + r.zr.split(", ").join("\nZR "), S, L - 38) : []; let from = 0, lines = Math.max(...cols.map(c => c.length), zr.length, 1);
      // A long text goes on in the next page, under the same chapter.
      while (from < lines) { let fit = Math.floor((bottom - y - 6) / LH); if (fit < Math.min(3, lines - from)) { d.line(L, y, 756, y, 1); start(); if (last) head({ ...last, title: last.title + " (continued)" }); fit = Math.floor((bottom - y - 6) / LH); } let k = Math.min(fit, lines - from); if (lines - from - k === 1 && k > 3) k--; const hh = k * LH + 6;
        if (zr.length && !from) { d.tint(28, y, L - 34, hh, [0.89, 0.94, 0.85]); zr.slice(0, k).forEach((t, q) => d.text(32, y + 9 + q * LH, t, S)); }
        cols.forEach((c, m) => c.slice(from, from + k).forEach((t, q) => t[0] === "\u0001" ? d.text(X[m] + pad, y + 9 + q * LH, t.slice(1), S, { b: 1 }) : d.text(X[m] + pad, y + 9 + q * LH, t, S)));
        sides(y, y + hh); for (const x of X.slice(1, 3)) d.line(x, y, x, y + hh, 0.3); y += hh; d.line(L, y, 756, y, from + k < lines ? 0.2 : 0.5); from += k; }
    }
    if (o.lots) { // floor area by tax lot: existing beside development
      const T = o.lots, n = T.lots.length + 1, W = 756 - L, first = 210, w = (W - first) / n, H = 15, need = 30 + (T.rows.length + 1) * H + 30; if (y + need > bottom) start(); else y += 14; const t0 = y; d.line(L, y, 756, y, 1); d.box(L, y, W, 14, 0.75); d.text((L + 756) / 2, y + 9.8, "FLOOR AREA BY TAX LOT, SF", 8, { b: 1, a: "middle" }); y += 14; d.line(L, y, 756, y);
      const col = k => L + first + w * k, put = (cells, o2) => cells.forEach((c, k) => c === "" || d.text(col(k + 1) - pad, y + 10, c, S, { a: "end", ...o2 })); T.lots.forEach((p, k) => p.built && d.box(col(k), y, w, 24 + T.rows.length * H, 0.93)); put([...T.lots.map(p => "LOT " + p.no), "ZONING LOT"], { b: 1 }); y += 9; put([...T.lots.map(p => p.built ? "EXISTING" : "DEVELOPMENT"), ""], {}); y += H; d.line(L, y, 756, y, 0.5);
      for (const r of T.rows) { d.text(L + pad, y + 10, up(r.name) + (r.zr ? `  (ZR ${r.zr})` : ""), r.name.length > 36 ? 6 : S, { b: r.sum }); put([...r.cells.map(c => c === null ? "" : c.toLocaleString("en-US")), r.total.toLocaleString("en-US")], { b: r.sum }); y += H; d.line(L, y, 756, y, r.sum ? 0.8 : 0.3); }
      for (let k = 0; k < n; k++) d.line(col(k), t0 + 14, col(k), y, 0.3); sides(t0, y); d.line(L, y, 756, y, 1); if (T.lots.some(p => p.built && p.source !== "typed")) { d.text(L + pad, y + 11, "TO VERIFY: THE EXISTING FLOOR AREA COMES FROM THE CITY RECORD OR AN ESTIMATE, NOT FROM A SURVEY.", 6, { b: 1 }); y += 14; }
    }
    if (o.draw) { start(); o.draw(d, { L, R: 756, y: y + 20, bottom }); }
    for (let k = 0; k < d.count; k++) d.on(k, () => { d.text(756, 1200, `${up(o.name)} - ZONING ANALYSIS - PAGE ${k + 1} OF ${d.count}`, 6.5, { a: "end" }); d.text(28, 1200, `AR|YE   ${o.date}   VALUES MARKED TO VERIFY ARE NOT CONFIRMED BY THE OFFICE`, 6.5); });
    return d.end();
  }
  return { make, zoning, wrap, width, plain, safe };
})();
globalThis.Pdf = Pdf;
