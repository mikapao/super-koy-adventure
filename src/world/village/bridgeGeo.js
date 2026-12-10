// T89: pure geometry (no Babylon, no DOM) of the arched plank bridge over the river (south of the village), plus the shape of the arch the
// collision (area.js) shares: deckY(t) is the height of the walk surface t metres from the village end. The deck rises in a gentle parabola:
// ground level (y 0) on both banks, `crest` m high in the middle. Everything is flat-shaded vertex colours for the shared opaque / snow
// village materials (no texture, no new material): individual planks (each its own wood tone, dark gaps), two curved stringers under the
// deck, posts with a top handrail and a mid rail, a little snow on the handrails and post tops.
// Frame: `lat` across the bridge (the same side as area.js `v`), `t` along it from the village end (t = 0 at tNear), `y` up. The world position
// of (lat, t) is u * (tNear + t) + v * lat with u = (sin angle, cos angle), v = (cos angle, -sin angle) (area.js atT).

import { glowAt, WARM } from "./glow.js"; // T91

export const BRIDGE = { crest: 1.0, length: 14, width: 4, railHeight: 1.0 };
export const deckY = (t, length = BRIDGE.length, crest = BRIDGE.crest) => {
  const s = Math.max(0, Math.min(1, t / length));
  return crest * 4 * s * (1 - s);
};

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const COL = { plank: "#b98a5e", gap: "#3b281c", stringer: "#7a5236", post: "#8a603f", rail: "#a87a50", snow: "#B8CBE6" };
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });

function tri(g, p0, p1, p2, col, hint) { // same winding rule as terrainGeo.js tri(): the normal points toward `hint`
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return;
  if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}
const FACES = [ // corner index = side * 4 + end * 2 + low (side: lat -/+, end: t0/t1, low: top/bottom surface), each cyclic
  { c: [0, 2, 6, 4], k: 1.0 },  // top
  { c: [1, 3, 7, 5], k: 0.55 }, // bottom
  { c: [0, 1, 3, 2], k: 0.8 },  // lat -
  { c: [4, 5, 7, 6], k: 0.8 },  // lat +
  { c: [0, 1, 5, 4], k: 0.9 },  // t0 end
  { c: [2, 3, 7, 6], k: 0.9 },  // t1 end
];
function solid(g, c8, col, skip = []) {
  const mid = [0, 1, 2].map((i) => c8.reduce((s, p) => s + p[i], 0) / 8);
  FACES.forEach((f, i) => {
    if (skip.includes(i)) return;
    const q = f.c.map((j) => c8[j]);
    const fm = [0, 1, 2].map((a) => (q[0][a] + q[1][a] + q[2][a] + q[3][a]) / 4);
    const hint = [fm[0] - mid[0], fm[1] - mid[1], fm[2] - mid[2]], c = shade(col, f.k);
    tri(g, q[0], q[1], q[2], c, hint); tri(g, q[0], q[2], q[3], c, hint);
  });
}
const TOP = 0, BOTTOM = 1, T0 = 4, T1 = 5;

// geo: { angle, tNear, length, width, crest, railHeight }. Returns { opaque, snow, tris, planks, posts }.
export function bridgeGeometry({ angle = Math.PI, tNear = 32, length = BRIDGE.length, width = BRIDGE.width, crest = BRIDGE.crest, railHeight = BRIDGE.railHeight, pools = [], splitWood = false } = {}) {
  // T93: with splitWood the planks, stringers, posts and rails go to their own `wood` buffer (painted wood texture); the dark floor stays in `opaque`
  const opaque = newBuf(), snow = newBuf(), wood = newBuf(), timber = splitWood ? wood : opaque;
  const u = [Math.sin(angle), Math.cos(angle)], v = [Math.cos(angle), -Math.sin(angle)];
  const W = (lat, t, y) => [u[0] * (tNear + t) + v[0] * lat, y, u[1] * (tNear + t) + v[1] * lat];
  const Y = (t) => deckY(t, length, crest);
  // A beam whose upper surface runs from (t0, top0) to (t1, top1), `h` thick (straight down), lat centre `lat`, half width `hw`.
  const beam = (g, lat, hw, t0, top0, t1, top1, h, col, skip = []) => {
    const c8 = [];
    for (const side of [-1, 1]) for (const [t, top] of [[t0, top0], [t1, top1]]) for (const low of [0, 1]) c8.push(W(lat + side * hw, t, top - low * h));
    solid(g, c8, col, skip);
  };
  const plank = hex(COL.plank), gap = hex(COL.gap), stringer = hex(COL.stringer), post = hex(COL.post), rail = hex(COL.rail), white = hex(COL.snow);
  const hw = width / 2;
  const warm = hex(WARM), mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];

  // planks: ~0.3 m wide with a 5 cm dark gap, every one its own tone and a hair of height difference
  const N = Math.round(length / 0.3), pitch = length / N, tops = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < N; i++) {
    const t0 = i * pitch + 0.025, t1 = (i + 1) * pitch - 0.025, lift = 0.012 * (rnd() - 0.5), k = 0.82 + 0.3 * rnd();
    const stag = 0.04 * (rnd() - 0.5); // planks end a little unevenly at the rails
    // T91: planks inside a lamp pool turn a little amber and brighter (vertex colours; the pool centre is off the deck, so it fades along t)
    const tm = (t0 + t1) / 2, wp = W(0, tm, 0), g = pools.length ? glowAt(pools, wp[0], wp[2]) : 0;
    const pc = g > 0 ? shade(mix3(plank, warm, 0.45 * g), 1 + 0.3 * g) : plank;
    beam(timber, stag * 0.5, hw + 0.04 + stag * 0.5, t0, Y(t0) + lift, t1, Y(t1) + lift, 0.1, shade(pc, k), [BOTTOM]);
    tops.push(i);
  }
  // the dark floor the gaps show (one strip in 14 pieces under the planks)
  for (let i = 0; i < 14; i++) { const t0 = (i * length) / 14, t1 = ((i + 1) * length) / 14; beam(opaque, 0, hw, t0, Y(t0) - 0.09, t1, Y(t1) - 0.09, 0.02, gap, [BOTTOM, 2, 3, T0, T1]); }
  // curved side beams (stringers) under the deck, 14 pieces a side; they sit a touch below the planks and reach below the bank at both ends
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) {
    const t0 = (i * length) / 14, t1 = ((i + 1) * length) / 14;
    beam(timber, side * (hw + 0.1), 0.15, t0, Y(t0) - 0.1, t1, Y(t1) - 0.1, 0.5, stringer, [TOP, T0, T1]);
  }
  // posts every 2 m along both rails, handrail and mid rail between them (7 pieces a side; the parabola sags only 2 cm over 2 m)
  const nSeg = Math.round(length / 2), posts = [];
  for (const side of [-1, 1]) {
    const lat = side * (hw + 0.15);
    for (let i = 0; i <= nSeg; i++) {
      const t = (i * length) / nSeg, y = Y(t);
      beam(timber, lat, 0.11, t - 0.11, y + railHeight + 0.08, t + 0.11, y + railHeight + 0.08, railHeight + 0.55, post, [BOTTOM]);
      posts.push({ lat, t });
      // snow on the post top: a small flat pyramid
      const base = 0.15, top = [W(lat, t, y + railHeight + 0.2)];
      const c = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => W(lat + a * base, t + b * base, y + railHeight + 0.08));
      for (let k = 0; k < 4; k++) tri(snow, c[k], c[(k + 1) % 4], top[0], shade(white, 0.97), [0, 1, 0]);
    }
    for (let i = 0; i < nSeg; i++) {
      const t0 = (i * length) / nSeg, t1 = ((i + 1) * length) / nSeg;
      beam(timber, lat, 0.07, t0, Y(t0) + railHeight, t1, Y(t1) + railHeight, 0.1, rail, [T0, T1]);
      beam(timber, lat, 0.05, t0, Y(t0) + railHeight * 0.55, t1, Y(t1) + railHeight * 0.55, 0.08, rail, [T0, T1]);
      beam(snow, lat, 0.075, t0, Y(t0) + railHeight + 0.045, t1, Y(t1) + railHeight + 0.045, 0.05, white, [BOTTOM, T0, T1]);
    }
  }
  const tris = (opaque.indices.length + snow.indices.length + wood.indices.length) / 3;
  return { opaque, snow, wood, tris, planks: N, posts };
}
