// "How it works": one graphic drawn from the process itself, so it is right when a stage is added or changed.
// Stages from top to bottom; the lines on the right join a stage with what it needs. Picking one lights its lines.
const How = (() => {
  const links = P => { const from = {}; for (const t of P.stages) for (const k of t.delivers) from[k] = t.id; return P.stages.flatMap((t, b) => { const g = {}; for (const k of t.reads) (g[from[k]] ||= []).push(P.values[k]); return Object.entries(g).map(([a, w]) => ({ a: P.stages.findIndex(q => q.id === a), b, what: w })); }); };
  const low = w => w.map(x => /^[A-Z][a-z]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x).join(", ");
  function html(P, pick, o) {
    const e = o.esc, L = links(P), n = P.stages.findIndex(t => t.id === pick), H = 58, row = (t, k) => { const need = L.find(q => q.b === n && q.a === k), feed = L.find(q => q.a === n && q.b === k), role = k === n ? "here" : need ? "need" : feed ? "feed" : "";
      return `<button class="hrow ${role}" data-how="${t.id}" aria-pressed="${k === n}" style="height:${H}px"><span class="thumb">${o.thumb(t.id)}</span><span><b>${k + 1}. ${e(t.name)}</b><small>${k === n ? (L.some(q => q.b === n) ? "Selected" : "Selected. It needs nothing before it") : need ? "Needed first: " + e(low(need.what)) : feed ? "Uses its " + e(low(feed.what)) : ""}</small></span></button>`; };
    const y = k => k * H + H / 2, W = 92, arc = q => { const on = q.b === n ? "need" : q.a === n ? "feed" : "", x = 10 + Math.min(74, (q.b - q.a) * 11); return { on, svg: `<path class="${on}" d="M2 ${y(q.a) + 5}C${x * 1.3} ${y(q.a) + 5} ${x * 1.3} ${y(q.b) - 5} 8 ${y(q.b) - 5}"/><path class="tip ${on}" d="M9 ${y(q.b) - 9}l-8 4 8 4z"/>` }; }, A = L.map(arc).sort((a, b) => !!a.on - !!b.on), pair = [P.stages.findIndex(t => t.id === "blocking"), P.stages.findIndex(t => t.id === "massing")];
    return `<ol class="hsteps"><li><b>Decide</b>Change what you need and look at the result.</li><li><b>Check</b>Red fails, and says where to fix it.</li><li><b>Approve</b>The next stage can count on it.</li><li><b>Send</b>Only the difference goes to Revit.</li></ol>
      <p class="hsay">Pick a stage to see what it needs first.</p><div class="hmap"><div>${P.stages.map(row).join("")}</div><svg width="${W}" height="${P.stages.length * H}" viewBox="0 0 ${W} ${P.stages.length * H}" aria-hidden="true">${A.map(q => q.svg).join("")}</svg></div>
      <div class="legend"><span><i class="k need"></i>Needed first</span><span><i class="k feed"></i>Uses the result</span></div>${pair.every(k => k >= 0) ? `<p>Blocking and Massing are one building seen twice. Move a wall, a dormer or a core in either one and both change.</p>` : ""}<p>Change something in an earlier stage at any time. The stages that used it ask for a new review; the others keep their work.</p>`;
  }
  return { links, html };
})();
globalThis.How = How;
