// The height of each floor. H = { ground, typical } and, when the floors above change height, { upper, from }: from that floor up.
const Heights = {
  one: (H, n) => n === 1 ? H.ground : H.upper && n >= H.from ? H.upper : H.typical,
  top: (H, n) => n <= 0 ? 0 : H.ground + (n - 1) * H.typical + (H.upper ? Math.max(0, n - H.from + 1) * (H.upper - H.typical) : 0),
  // How many floors fit under a height.
  fit(H, most) { if (!H.upper) return Math.max(0, 1 + Math.floor((most - H.ground) / H.typical + 1e-6)); let n = 0; while (n < 300 && Heights.top(H, n + 1) <= most + 1e-6) n++; return n; }
};
Object.assign(globalThis, { Heights });
