// Real core pieces, with their walls. Measured on plans drawn by the office: a two-run stair and a pair of elevators in a
// 13-story set, a protected scissor stair and an elevator bank in a core study. Feet, x along the corridor, d away from it.
const Cores = (() => {
  const WALL = 10 / 12, SHAFT = [9, 8, 8, 8], r = x => Math.round(x * 100) / 100;
  const SIZE = { stair: { w: 9.5, d: 15.1 }, scissor: { w: 23.55, d: 10.17 }, bank: n => ({ w: r(SHAFT.slice(0, n).reduce((a, b) => a + b, 0) + (n + 1) * WALL), d: r(7 + 2 * WALL) }), room: 8 };
  const SOURCE = "Measured on office plans: stair 8 ft 1 1/2 in clear, shafts 9 x 7 and 8 x 7 ft, 10 in walls. Check with code and the elevator supplier";
  // Limits of the office core study. The Building Code sections are still to be confirmed.
  const DEAD = 50, WALK = 180;
  // Pieces of each arrangement: [id, kind, service room on the left, on the right].
  const SCHEMES = {
    central: ["Elevators in the middle", "Elevators in the middle, a stair near each end. Short walks, and every corner stays free for units."],
    ends: ["Two end cores", "One elevator and one stair at each end. No dead ends and one long run of units."],
    offset: ["Offset core", "Elevators and a stair together on one side, second stair on the other. Compact, but the walk to the elevator is long."],
    scissor: ["Scissor stair", "Two exits in one enclosure, beside the elevators. Smallest core. The two doors are close, so it only suits a small floor."],
    split: ["Split core", "Elevators on one side of the corridor and a scissor stair on the other, both in the middle. The units beside them wrap around, so more units fit on each floor."],
    corner: ["Corner core", "For L and U plans. Elevators, stair and rooms fill the inside corner, where no unit gets light. What is left goes to the unit beside it."]
  };
  // What a typical floor of this size gives to core, corridor, walls and units, before any plan exists.
  function floor(gross, depth = 58, o = {}) {
    const W = Math.max(20, gross / depth), st = SIZE.stair.w * SIZE.stair.d, b = SIZE.bank(o.lifts || 2), corridor = W * (o.corridor || 5.5), stairs = 2 * st, lifts = b.w * b.d, rooms = 2 * SIZE.room * b.d, walls = 2 * (W + depth) + W / 24 * (depth - 6) * 2 / 3, units = Math.max(0, gross - corridor - stairs - lifts - rooms - walls), n = units / (o.average || 650);
    // Not floor area: half the corridor (23-232), 3 sf of trash room a unit (23-233), pipe chases and mechanical closets as in the office sets.
    const out = [["Half of the corridor", corridor / 2, "ZR 23-232"], ["Trash room, 3 sf a unit", Math.min(3 * n, SIZE.room * b.d), "ZR 23-233"], ["Pipe chases and mechanical closets", gross * 0.052, "ZR 12-10, 5.2% in office sets"], ...(o.low ? [["Ultra low energy building, 5%", gross * 0.05, "ZR 12-10"]] : [])], less = out.reduce((a, q) => a + q[1], 0);
    return { gross, parts: [["Units, inside walls", units], ["Corridor", corridor], ["Two stairs", stairs], [`${o.lifts || 2} elevator${(o.lifts || 2) > 1 ? "s" : ""}`, lifts], ["Trash and electrical", rooms], ["Walls", walls]], out, zfa: gross - less, counted: Math.max(50, (gross - less) / gross * 100), net: units / gross * 100 };
  }
  return { SIZE, SOURCE, SCHEMES, DEAD, WALK, floor };
})();
globalThis.Cores = Cores;
