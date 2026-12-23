// Which core suits this plan: every type is laid out on the real building with its real units, and the floor area that
// nobody uses is measured. Same building, same answer. The person chooses; the page only recommends.
const CorePick = (() => {
  const N = x => Math.round(x).toLocaleString("en-US"), r1 = x => Math.round(x * 10) / 10, MECH = 0.052, LOST = /^(Storage|Inside corner)$/;
  // Floor area of a typical floor that is neither unit, corridor, core nor a room the building needs.
  function unused(o, b) {
    const L = b.units.floors, f = L.find(q => q.type_id === "T2") || L[0], p = o.footprint.plates.find(q => q.id === f.type_id), sum = Q => Q.reduce((t, q) => t + q.w * q.d, 0);
    const rooms = o.footprint.rooms.filter(q => q.from <= f.from && q.to >= f.to), S = b.stores.filter(q => q.plates.includes(f.type_id));
    // What is left in a corner core is its mechanical room, up to what the office sets give to pipe chases and mechanical closets.
    const all = sum(S.filter(q => q.dark)), mech = Math.min(all, p.gross * MECH), lost = sum(f.spare) + sum(rooms.filter(q => LOST.test(q.name))) + sum(S) - mech;
    const at = q => ({ ...q, from: f.from, to: f.to }), marks = [...rooms.filter(q => LOST.test(q.name)).map(q => ({ ...q, lost: true })), ...S.map(q => ({ ...at(q), name: "", lost: !q.dark }))];
    return { f, marks, lost, mech, gross: p.gross, used: 100 - lost / p.gross * 100, core: sum(o.cores) + sum(rooms.filter(q => !LOST.test(q.name))) };
  }
  const types = o => Object.keys(Cores.SCHEMES).filter(k => k !== "corner" || o.f.packed);
  // A core moved by hand belongs to its type: another type starts in its own place.
  const choose = (c, k) => { if (k === c.scheme) return c; const S = Shape.read(c.shape); S.cores = {}; return { ...c, scheme: k, shape: Shape.write(S) }; };
  function one(v, inputs, k) {
    const c = choose(inputs.concept, k), o = Editor.run(v, c), b = Flow.units(v, o, inputs.blocking), u = unused(o, b), all = b.units.totals.all, tight = Fit.tight(b), bad = Flow.bad(o);
    return { k, c, o, ...u, units: all, eff: b.facts.eff, tight, bad: bad.map(q => q.rule), cost: Flow.cost(o, b) + (100 - u.used) * 6 + (all ? tight / all * 80 : 0), v: { ...v, footprint: o.footprint, cores: o.cores, units: b.units } };
  }
  function* search(v, inputs) { const L = []; for (const k of types(Editor.run(v, { ...inputs.concept, scheme: "corner" }))) { L.push(one(v, inputs, k)); yield L; } return L.sort((a, b) => a.cost - b.cost || (a.k < b.k ? -1 : 1)); }
  const all = (v, i) => { const g = search(v, i); for (;;) { const q = g.next(); if (q.done) return q.value; } };
  let kept = {};
  const keyOf = (v, inputs) => JSON.stringify([v.boundary, v.setbacks, v.max_height, v.target_area, v.floor_heights, v.unit_mix, v.unit_sizes, v.min_frontage, { ...inputs.concept, scheme: "" }, inputs.blocking]);
  // Works in short pieces between frames, so the page never freezes. The answer is kept until the building changes.
  function measure(ctx, el, done, fail) {
    const key = keyOf(ctx.values, ctx.inputs); if (kept.key === key) return done(kept.L);
    const it = search(ctx.values, ctx.inputs), go = () => { if (!el.isConnected) return; let q; try { q = it.next(); } catch (x) { return fail(x); } if (!q.done) return requestAnimationFrame(go); kept = { key, L: q.value }; done(q.value); }; requestAnimationFrame(go);
  }
  const say = q => `${Cores.SCHEMES[q.k][0]}: ${q.units} units, ${q.lost > 1 ? N(q.lost) + " sf lost a floor" : "nothing lost"}`, use = (ctx, q) => q.k !== ctx.inputs.concept.scheme && Editor.keep(ctx, q.c, say(q));
  // Beside the model: the type in use, what it loses and the one that does better.
  function side(el, ctx) {
    const { inputs, U } = ctx; el.innerHTML = '<p class="edread" role="status">Measuring the cores</p>';
    measure(ctx, el, L => { const now = L.find(q => q.k === inputs.concept.scheme) || L[0], best = L[0], more = best.units - now.units; el.innerHTML = `<label><span>Type of core</span><select data-corek>${L.map(q => `<option value="${q.k}"${q === now ? " selected" : ""}>${Cores.SCHEMES[q.k][0]}${q === best ? ", recommended" : ""}</option>`).join("")}</select></label><p>${now.lost > 1 ? `<b>${N(now.lost)} sf lost</b> on each floor` : "<b>100% of the floor is used</b>"}</p>${best === now ? "" : `<button class="btn main" data-coreb>Use ${Cores.SCHEMES[best.k][0].toLowerCase()}${more > 0 ? `, +${more} units` : best.lost < now.lost - 1 ? best.lost > 1 ? `, ${N(best.lost)} sf lost` : ", nothing lost" : ""}</button> `}<button class="btn" data-corev>Compare the cores</button>`;
      el.querySelector("[data-corek]").onchange = e => { e.stopPropagation(); use(ctx, L.find(q => q.k === e.target.value)); }; const b = el.querySelector("[data-coreb]"); if (b) b.onclick = () => use(ctx, best); el.querySelector("[data-corev]").onclick = ctx.open; }, () => { el.remove(); });
  }
  function mount(el, ctx) {
    const { values: v, inputs, setIn, U } = ctx, box = document.createElement("section"); box.className = "both cpick2";
    box.innerHTML = `<div class="row"><h2>Type of core</h2><button class="tip" data-tip="Each core is drawn on your building with its units. Used is the part of a typical floor that is unit, corridor, core or a room the building needs. The first one is the recommendation; tap the one you want. The marked areas are lost: no unit, no room and no window." aria-label="Explain the cores" aria-expanded="false">i</button></div><div class="cards" role="group" aria-label="Types of core"></div>`; el.prepend(box); const out = box.querySelector(".cards");
    const card = (q, n, L) => { const on = q.k === inputs.concept.scheme, f = q.o.f, best = L[0]; return `<div class="card${on ? " on" : ""}"><h3>${Cores.SCHEMES[q.k][0]}<button class="tip" data-tip="${U.esc(`${Cores.SCHEMES[q.k][1]}\nLongest walk to an elevator: ${r1(f.lift)} ft\nLongest dead end: ${r1(f.dead)} ft\nCores and service rooms: ${N(q.core)} sf a floor${q.mech > 1 ? `\nMechanical room: ${N(q.mech)} sf a floor. It counts as used: office sets give 5.2% of the floor to it` : ""}${q.bad.length ? `\nBreaks: ${q.bad.slice(0, 3).join(", ")}` : ""}`)}" aria-label="About ${Cores.SCHEMES[q.k][0]}" aria-expanded="false">i</button></h3>
      ${ArYe.planSheet(q.f, q.v, q.marks)}<p class="used${q.lost > 1 ? " no" : ""}"><b>${q.lost > 1 ? r1(Math.min(99.9, q.used)) : 100}% used</b><span>${q.lost > 1 ? `${N(q.lost)} sf lost a floor` : q.mech > 1 ? `Nothing lost. ${N(q.mech)} sf mechanical` : "Nothing lost"}</span></p><p class="cnum"><b>${q.units} units</b><span>${U.n(q.eff)}% of gross is units</span></p>${q.bad.length ? `<p class="bad">${q.bad.length} rule${q.bad.length > 1 ? "s" : ""} fail${q.bad.length > 1 ? "" : "s"}</p>` : ""}${q.tight ? `<p class="soft">Rooms to adjust in ${q.tight} unit${q.tight > 1 ? "s" : ""}</p>` : ""}<button class="btn${on ? "" : q === best ? " main" : ""}" data-scheme="${q.k}" aria-pressed="${on}">${on ? "In use" : q === best ? "Use the recommended" : "Use this"}</button></div>`; };
    const show = L => { out.innerHTML = L.map(card).join(""); out.querySelectorAll("[data-scheme]").forEach(b => b.onclick = () => use({ inputs, setIn }, L.find(z => z.k === b.dataset.scheme))); };
    out.innerHTML = '<p class="edread" role="status">Measuring the cores</p>'; measure(ctx, box, show, x => { out.textContent = "The cores could not be measured: " + x.message; });
  }
  return { unused, types, choose, search, all, mount, side };
})();
globalThis.CorePick = CorePick;
