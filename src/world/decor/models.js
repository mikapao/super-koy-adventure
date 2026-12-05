// Geometry for the forest decor (T31): giant trees, glowing mushroom clusters, crystal flowers and mossy knolls.
// Same approach as the enemies, animals and Mikoy: original, low-poly, flat-shaded (every triangle has its own 3
// vertices, its face normal and one colour, soft "lit from above" shading baked in). Pure geometry data, no Babylon.
//
//   decorTemplate(kind, variant, fogHex) -> { solid: {p, n, c}, glow: {p, n, c} }   (cached; unit scale, base at 0,0,0)
//     kind "tree" (variants 0 puff, 1 spire, 2 umbrella), "treeGlow" (the glowing tips of a tree variant),
//     "treeDeep" (a trunk running 26 m down into the mist), "mushrooms" (variants 0-2), "flower" (variants 0-2)
//   bakeChunk(items, fogHex, { shade }?) -> { solid, glow, earth }: every item of a chunk transformed (yaw, scale, position) into
//     geometries: `solid` (lit) and `glow` (full-bright) are the two materials; `earth` is the visible mound of the
//     knolls (same lit material as solid, but it gets the painted ground texture, T37; decor/index.js merges it).
// Items come from scatter.js. `solid` is lit, `glow` is drawn full-bright (emissive) by decor/index.js.
// T43: ambient occlusion is baked into the vertex colours (templates: trunk feet, under and inside canopies, plant
// feet; knolls: rim and foot), and the optional canopy shade (decor/shade.js) darkens knoll tops and small plants.

import { WOOD_U, WOOD_V, WOOD_FLAG } from "../textures/wood.js";
import { FOLIAGE_FLAG, FOLIAGE_TILE_CANOPY } from "../textures/foliage.js";
import { NEUTRAL_UV as GROUND_NEUTRAL_UV } from "../textures/ground.js";

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

export const DECOR_COLORS = {
  bark: "#9c6d4e", barkDark: "#6f4a38", barkLight: "#b98a62", // T53: warm browns, the wood texture's tints
  leaf: ["#3fcf8e", "#2fbfa0", "#5ad98a"], leafLight: ["#6fe8a8", "#5fe3c4", "#8cf0a0"], leafDark: ["#25a07c", "#1f9488", "#33a868"],
  tip: ["#ff9ef0", "#fff6a8", "#9ff8ff"],
  moss: "#4cc47e", mossRim: "#3fae78", mossSide: "#4f9f97",
  stem: "#f3eaf7", cap: ["#ff7fe0", "#c48bff", "#6ff3ff"], capDot: "#ffffff",
  petal: ["#e200de", "#dc48da", "#ff8ff0"], petalLight: ["#ff7cf6", "#f0a0ee", "#ffc6f7"], heart: "#fff6a8", leafStem: "#3fbf7a",
};
const C = DECOR_COLORS;

// T53: geo(neutralUV, woodFlag) makes a geometry that also carries uv (2 per vertex, in step with p): every triangle gets
// the given uvs (wood) or neutralUV (not wood). woodFlag is added to the v of wood vertices (decor: the light plugin
// reads it to pick the wood sampler, see pieces.js; edging: 0). Plain geo() has no uv, as before.
const geo = (neutralUV = null, woodFlag = 0) => (neutralUV ? { p: [], n: [], c: [], uv: [], neutral: neutralUV, woodFlag } : { p: [], n: [], c: [] });
// Wood uv at (u metres along the grain, v metres across it) on geometry g.
const wuv = (g, u, v) => [u / WOOD_U, v / WOOD_V + g.woodFlag];

// T54: foliage uvs of triangle a, b, c (shared leaf texture, textures/foliage.js): the triangle is projected along its
// dominant normal axis (so each facet lies flat on the pattern), `tile` metres per texture repeat, v + FOLIAGE_FLAG so the
// light plugin (pieces.js) samples the leaf texture there. Returns [uvA, uvB, uvC]; null when g carries no uv.
export function leafUVs(g, a, b, c, tile) {
  if (!g.uv) return null;
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
  const pr = ny >= nx && ny >= nz ? (q) => [q[0], q[2]] : nx >= nz ? (q) => [q[2], q[1]] : (q) => [q[0], q[1]];
  return [a, b, c].map((q) => { const t = pr(q); return [t[0] / tile, t[1] / tile + FOLIAGE_FLAG]; });
}

// Triangle; `col` is one rgb or [rgbA, rgbB, rgbC]. Winding flipped so the normal points along `expect`.
// `uvs` (T53, optional [uvA, uvB, uvC]) are the wood uvs when g carries uv; without them the triangle is not wood.
function tri(g, a, b, c, col, expect, uvs = null) {
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return;
  nx /= len; ny /= len; nz /= len;
  let cols = Array.isArray(col[0]) ? col : [col, col, col];
  if (expect && nx * expect[0] + ny * expect[1] + nz * expect[2] < 0) { [b, c] = [c, b]; cols = [cols[0], cols[2], cols[1]]; if (uvs) uvs = [uvs[0], uvs[2], uvs[1]]; nx = -nx; ny = -ny; nz = -nz; }
  const shade = 0.82 + 0.18 * ny;
  [a, b, c].forEach((v, i) => {
    const k = cols[i];
    g.p.push(v[0], v[1], v[2]); g.n.push(nx, ny, nz); g.c.push(k[0] * shade, k[1] * shade, k[2] * shade, 1);
    if (g.uv) { const t = uvs ? uvs[i] : g.neutral; g.uv.push(t[0], t[1]); }
  });
}

function rot(v, { pitch = 0, yaw = 0, roll = 0 }) {
  let [x, y, z] = v;
  const cp = Math.cos(pitch), sp = Math.sin(pitch); [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const cy = Math.cos(yaw), sy = Math.sin(yaw); [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cr = Math.cos(roll), sr = Math.sin(roll); [x, y] = [x * cr - y * sr, x * sr + y * cr];
  return [x, y, z];
}

// Low-poly ellipsoid (flat faces; wood = true: wood texture, leaf = tile metres: foliage texture, T54), radii r at `at`; colours: c (upper half) / cBottom (lower half); jitter(i, j) roughens it.
function blob(g, r, at, c, { sides = 7, stacks = 3, pitch = 0, yaw = 0, roll = 0, cBottom = c, jitter = null, wood = false, leaf = 0 } = {}) {
  const rows = [];
  for (let i = 0; i <= stacks; i++) {
    const ph = (Math.PI * i) / stacks, s = Math.sin(ph), y = Math.cos(ph);
    const row = [];
    for (let j = 0; j < (i === 0 || i === stacks ? 1 : sides); j++) {
      const th = (Math.PI * 2 * j) / sides, k = jitter ? 1 + jitter(i, j) : 1;
      row.push([s * Math.sin(th) * k, y, s * Math.cos(th) * k]);
    }
    rows.push(row);
  }
  const T = (v) => { const q = rot([v[0] * r[0], v[1] * r[1], v[2] * r[2]], { pitch, yaw, roll }); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; };
  const ctr = [at[0], at[1], at[2]];
  const add = (a, b, cc, i) => {
    const A = T(a), B = T(b), D = T(cc);
    const m = [(A[0] + B[0] + D[0]) / 3 - ctr[0], (A[1] + B[1] + D[1]) / 3 - ctr[1], (A[2] + B[2] + D[2]) / 3 - ctr[2]];
    tri(g, A, B, D, rgb(i < stacks / 2 ? c : cBottom), m, wood ? [A, B, D].map((q) => wuv(g, q[1], q[0] + q[2])) : leaf ? leafUVs(g, A, B, D, leaf) : null);
  };
  for (let i = 0; i < stacks; i++) {
    const top = rows[i], bot = rows[i + 1];
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      if (i === 0) add(top[0], bot[j], bot[j2], i);
      else if (i === stacks - 1) add(top[j], bot[0], top[j2], i);
      else { add(top[j], bot[j], bot[j2], i); add(top[j], bot[j2], top[j2], i); }
    }
  }
}

// Truncated cone from (x0, y0, z0) radius r0 to (x1, y1, z1) radius r1; colour c0 at the bottom, c1 at the top (hex or rgb).
// T53: wood = true lays the shared wood texture on the sides (grain along the axis, a whole number of repeats around);
// capRings = [rgbLight, rgbDark] draws the cap as concentric growth rings instead of one flat fan.
function frustum(g, { r0, r1, y0, y1, x0 = 0, z0 = 0, x1 = 0, z1 = 0, sides = 7, c0, c1 = c0, cap = false, turn = 0, wood = false, capRings = null }) {
  const A = typeof c0 === "string" ? rgb(c0) : c0, B = typeof c1 === "string" ? rgb(c1) : c1;
  const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), around = Math.max(1, Math.round((Math.PI * 2 * (r0 + r1) / 2) / WOOD_V));
  for (let j = 0; j < sides; j++) {
    const a0 = turn + (Math.PI * 2 * j) / sides, a1 = turn + (Math.PI * 2 * (j + 1)) / sides;
    const p = (r, a, x, y, z) => [x + r * Math.sin(a), y, z + r * Math.cos(a)];
    const b0 = p(r0, a0, x0, y0, z0), b1 = p(r0, a1, x0, y0, z0), t0 = p(r1, a0, x1, y1, z1), t1 = p(r1, a1, x1, y1, z1);
    const am = (a0 + a1) / 2, out = [Math.sin(am), 0, Math.cos(am)];
    const v0 = (j / sides) * around * WOOD_V, v1 = ((j + 1) / sides) * around * WOOD_V; // metres, whole repeats around
    const W = (u, v) => wuv(g, u, v);
    tri(g, b0, b1, t1, [A, A, B], out, wood ? [W(0, v0), W(0, v1), W(len, v1)] : null);
    tri(g, b0, t1, t0, [A, B, B], out, wood ? [W(0, v0), W(len, v1), W(len, v0)] : null);
    if (cap && capRings) capDisc(g, [x1, y1, z1], t0, t1, capRings);
    else if (cap) tri(g, t0, t1, [x1, y1, z1], B, [0, 1, 0]);
  }
}

// One sector (rim points p0 -> p1 around centre c) of a cap drawn as concentric growth rings: three bands alternating
// dark / light, then the heart. Not wood-textured, so the rings stay readable (T53). Normal points along `up`.
export function capDisc(g, c, p0, p1, [light, dark], up = [0, 1, 0]) {
  const at = (p, f) => [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f, c[2] + (p[2] - c[2]) * f];
  const F = [1, 0.74, 0.48, 0.22], cols = [dark, light, dark];
  for (let k = 0; k < 3; k++) {
    const a0 = at(p0, F[k]), a1 = at(p1, F[k]), b0 = at(p0, F[k + 1]), b1 = at(p1, F[k + 1]);
    tri(g, a0, a1, b1, cols[k], up);
    tri(g, a0, b1, b0, cols[k], up);
  }
  tri(g, at(p0, F[3]), at(p1, F[3]), c, light, up);
}

// A cone of `sides` faces, base radius r at height y, apex h above; underside disc in cUnder.
function cone(g, { r, y, h, sides = 7, c, cTip = c, cUnder, turn = 0, droop = 0, leaf = 0 }) {
  const A = rgb(c), T = rgb(cTip), U = rgb(cUnder || c);
  const apex = [0, y + h, 0], mid = [0, y + droop * 0.5, 0];
  for (let j = 0; j < sides; j++) {
    const a0 = turn + (Math.PI * 2 * j) / sides, a1 = turn + (Math.PI * 2 * (j + 1)) / sides;
    const wob = (a) => 1 + 0.12 * Math.sin(a * 3 + turn * 5);
    const b0 = [r * wob(a0) * Math.sin(a0), y - droop, r * wob(a0) * Math.cos(a0)], b1 = [r * wob(a1) * Math.sin(a1), y - droop, r * wob(a1) * Math.cos(a1)];
    const am = (a0 + a1) / 2;
    tri(g, b0, b1, apex, [A, A, T], [Math.sin(am), r / h, Math.cos(am)], leaf ? leafUVs(g, b0, b1, apex, leaf) : null);
    tri(g, b0, b1, mid, U, [0, -1, 0], leaf ? leafUVs(g, b0, b1, mid, leaf) : null);
  }
}

// A crystal (bipyramid with `sides` facets) at `at`: up length h, down length h * 0.35, radius r; turned by pitch/yaw/roll.
function crystal(g, at, { r, h, c, sides = 4, pitch = 0, yaw = 0, roll = 0, cTip = c }) {
  const o = { pitch, yaw, roll }, col = rgb(c), tip = rgb(cTip);
  const P = (v) => { const q = rot(v, o); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; };
  const top = P([0, h, 0]), bot = P([0, -h * 0.35, 0]);
  const ring = [];
  for (let j = 0; j < sides; j++) { const a = (Math.PI * 2 * j) / sides; ring.push(P([r * Math.sin(a), 0, r * Math.cos(a)])); }
  for (let j = 0; j < sides; j++) {
    const a = ring[j], b = ring[(j + 1) % sides];
    const m = [(a[0] + b[0]) / 2 - at[0], (a[1] + b[1]) / 2 - at[1], (a[2] + b[2]) / 2 - at[2]];
    tri(g, a, b, top, [col, col, tip], m);
    tri(g, a, b, bot, col, m);
  }
}

// Small deterministic hash -> 0..1 (template details only; placement randomness lives in scatter.js).
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Baked ambient occlusion (T43): multiplies the colour of every vertex of g from vertex `from` on by f(x, y, z).
function occlude(g, from, f) {
  for (let v = from; v < g.p.length / 3; v++) {
    const k = f(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]);
    g.c[v * 4] *= k; g.c[v * 4 + 1] *= k; g.c[v * 4 + 2] *= k;
  }
}
// Contact darkening near y = 0 (where a model meets the ground): `low` at y0, none from y1 up.
const contact = (low, y0, y1) => (x, y) => low + (1 - low) * smooth(y0, y1, y);

// ---- Trees (unit scale: ~7-8 m tall, canopy radius ~2.8 m). Base at y 0 (the knoll top); trunk sinks 0.4 m. ----
function tree(v) {
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG), glow = geo(); // T53: the trunk is wood (uv.v + WOOD_FLAG), the rest neutral
  const leaf = C.leaf[v], light = C.leafLight[v], dark = C.leafDark[v];
  // root flare: a few low wedges around the trunk foot
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + v;
    blob(g, [0.22, 0.32, 0.6], [Math.sin(a) * 0.45, 0.05, Math.cos(a) * 0.45], C.barkDark, { sides: 5, stacks: 2, yaw: a, pitch: -0.5, wood: true });
  }
  if (v === 0) { // puff tree: straight trunk, three stacked faceted puffs, glowing crystal tips at the rims
    frustum(g, { r0: 0.55, r1: 0.32, y0: -0.4, y1: 4.6, c0: C.barkDark, c1: C.bark, sides: 7, wood: true });
    const layers = [[2.7, 1.15, 4.6], [2.15, 1.0, 5.75], [1.4, 0.9, 6.75]];
    layers.forEach(([r, h, y], i) => {
      blob(g, [r, h, r], [0, y, 0], i === 2 ? light : leaf, { sides: 8, stacks: 3, yaw: i * 0.7, cBottom: dark, leaf: FOLIAGE_TILE_CANOPY, jitter: (a, b) => 0.12 * (hash(i * 31 + a * 7 + b) - 0.5) });
      const n = 6 - i * 2;
      for (let k = 0; k < n; k++) {
        const a = (Math.PI * 2 * k) / n + i * 0.5;
        crystal(glow, [Math.sin(a) * r * 0.88, y + 0.25, Math.cos(a) * r * 0.88], { r: 0.12, h: 0.42, c: C.tip[(k + i) % 3], cTip: "#ffffff", pitch: 0.5, yaw: a });
      }
    });
  } else if (v === 1) { // spire tree: tall trunk, four stacked faceted cones, little hanging crystals under the rims
    frustum(g, { r0: 0.5, r1: 0.22, y0: -0.4, y1: 7.6, c0: C.barkDark, c1: C.bark, sides: 6, wood: true });
    const layers = [[2.5, 2.4, 2.9], [2.05, 2.1, 4.3], [1.55, 1.9, 5.6], [0.95, 1.7, 6.8]];
    layers.forEach(([r, h, y], i) => {
      cone(g, { r, y, h, c: leaf, cTip: light, cUnder: dark, sides: 7, turn: i * 0.45, droop: 0.25, leaf: FOLIAGE_TILE_CANOPY });
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI * 2 * k) / 4 + i * 0.8;
        crystal(glow, [Math.sin(a) * r * 0.8, y - 0.35, Math.cos(a) * r * 0.8], { r: 0.09, h: 0.32, c: C.tip[(k + i + 2) % 3], cTip: "#ffffff", pitch: Math.PI });
      }
    });
  } else { // umbrella tree: leaning two-part trunk, wide flat canopy, glowing droplets hanging from the rim
    frustum(g, { r0: 0.6, r1: 0.4, y0: -0.4, y1: 3.0, x1: 0.45, c0: C.barkDark, c1: C.bark, sides: 7, wood: true });
    frustum(g, { r0: 0.4, r1: 0.28, y0: 3.0, y1: 5.4, x0: 0.45, x1: 0.1, c0: C.bark, c1: C.barkLight, sides: 7, wood: true });
    blob(g, [3.3, 0.75, 3.3], [0.1, 5.6, 0], leaf, { sides: 9, stacks: 3, cBottom: dark, leaf: FOLIAGE_TILE_CANOPY, jitter: (a, b) => 0.14 * (hash(a * 5 + b * 3) - 0.5) });
    blob(g, [2.3, 0.75, 2.3], [0.2, 6.3, 0.1], light, { sides: 8, stacks: 3, yaw: 0.4, cBottom: leaf, leaf: FOLIAGE_TILE_CANOPY });
    blob(g, [1.1, 0.5, 1.1], [0.1, 6.9, -0.1], light, { sides: 6, stacks: 2, yaw: 0.9, leaf: FOLIAGE_TILE_CANOPY });
    for (let k = 0; k < 9; k++) {
      const a = (Math.PI * 2 * k) / 9, rr = 2.7 + 0.4 * hash(k);
      blob(glow, [0.13, 0.2, 0.13], [0.1 + Math.sin(a) * rr, 5.0 - 0.3 * hash(k + 9), Math.cos(a) * rr], C.tip[k % 3], { sides: 5, stacks: 2 });
    }
  }
  // T43 baked AO (solid only, the glowing tips stay full bright): the trunk foot and root flare darken into the
  // ground; the trunk darkens again just under the canopy; the lower canopy and its inner, trunk-side faces sit in
  // their own shade.
  const bottom = CANOPY_BOTTOM[v], top = CANOPY_TOP[v];
  occlude(g, 0, (x, y, z) => {
    if (y < bottom - 0.05) return (0.66 + 0.34 * smooth(-0.3, 1.5, y)) * (1 - 0.2 * smooth(bottom - 1.6, bottom, y));
    const inner = 1 - smooth(0.4, 1.8, Math.hypot(x, z)); // close to the trunk axis
    return 1 - (0.22 * (1 - smooth(bottom, bottom + 1.4, y)) + 0.12 * inner) * (1 - smooth(top - 1.2, top, y));
  });
  return { solid: g, glow };
}
const CANOPY_BOTTOM = [3.45, 2.65, 4.85], CANOPY_TOP = [7.65, 8.5, 7.4]; // tree variants 0-2, unit scale (m)

// A trunk that runs 26 m down into the mist (bottom coloured as the fog, so it fades away): for trees not on a knoll.
function treeDeep(fogHex) {
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG);
  frustum(g, { r0: 0.95, r1: 0.6, y0: -26, y1: 0.1, c0: rgb(fogHex), c1: mix(rgb(C.barkDark), rgb(fogHex), 0.15), sides: 7, wood: true });
  return { solid: g, glow: geo() };
}

// ---- Glowing mushroom cluster: 3-5 mushrooms of different heights on a moss tuft, caps glow. ----
function mushrooms(v) {
  const g = geo(), glow = geo();
  blob(g, [0.45, 0.1, 0.4], [0, 0, 0], C.moss, { sides: 7, stacks: 2, cBottom: C.mossRim });
  const n = 3 + (v % 3);
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + v, d = k === 0 ? 0 : 0.17 + 0.12 * hash(k + v * 7);
    const x = Math.sin(a) * d, z = Math.cos(a) * d, h = (k === 0 ? 0.55 : 0.22 + 0.25 * hash(k * 3 + v)), r = 0.09 + h * 0.32;
    const lean = (k === 0 ? 0 : 0.25);
    const cx = x + Math.sin(a) * lean * h, cz = z + Math.cos(a) * lean * h;
    frustum(g, { r0: r * 0.42, r1: r * 0.32, y0: -0.05, y1: h, x0: x, z0: z, x1: cx, z1: cz, c0: C.stem, sides: 5 });
    blob(glow, [r * 1.25, r * 0.75, r * 1.25], [cx, h + r * 0.1, cz], C.cap[v], { sides: 7, stacks: 2, cBottom: C.cap[(v + 1) % 3] });
    for (let s = 0; s < 3; s++) {
      const b = a + s * 2.1;
      blob(glow, [r * 0.2, r * 0.12, r * 0.2], [cx + Math.sin(b) * r * 0.7, h + r * 0.55, cz + Math.cos(b) * r * 0.7], C.capDot, { sides: 4, stacks: 2 });
    }
  }
  occlude(g, 0, contact(0.7, -0.08, 0.22)); // T43: moss tuft rim and stem feet darken into the ground
  return { solid: g, glow };
}

// ---- Crystal flower: thin stem, two leaves, 5 faceted crystal petals around a softly glowing heart. ----
function flower(v) {
  const g = geo(), glow = geo();
  const h = 0.42 + 0.08 * v;
  frustum(g, { r0: 0.025, r1: 0.018, y0: -0.05, y1: h, c0: C.leafStem, sides: 4 });
  for (const s of [-1, 1]) blob(g, [0.05, 0.015, 0.13], [s * 0.07, 0.12 + v * 0.03, 0], C.leafStem, { sides: 5, stacks: 2, yaw: s * 1.3, roll: s * 0.35 });
  for (let k = 0; k < 5; k++) {
    const a = (Math.PI * 2 * k) / 5 + v;
    crystal(g, [Math.sin(a) * 0.05, h, Math.cos(a) * 0.05], { r: 0.045, h: 0.16, c: C.petal[v], cTip: C.petalLight[v], pitch: 1.0, yaw: a });
  }
  blob(glow, [0.045, 0.04, 0.045], [0, h + 0.02, 0], C.heart, { sides: 5, stacks: 2 });
  occlude(g, 0, contact(0.72, -0.05, 0.2)); // T43: stem foot darkens into the ground
  return { solid: g, glow };
}

const cache = new Map();
export function decorTemplate(kind, variant = 0, fogHex = "#c9ffdc") {
  const key = `${kind}:${variant}:${kind === "treeDeep" ? fogHex : ""}`;
  if (cache.has(key)) return cache.get(key);
  let t;
  if (kind === "tree") t = tree(variant % 3);
  else if (kind === "treeDeep") t = treeDeep(fogHex);
  else if (kind === "mushrooms") t = mushrooms(variant % 3);
  else if (kind === "flower") t = flower(variant % 3);
  else throw new Error(`Unknown decor "${kind}"`);
  cache.set(key, t);
  return t;
}

// A mossy knoll (one per grove): irregular faceted top at item.y, a slightly lower rim, and a skirt tapering 18 m
// down into the mist. Built straight into world space (each knoll has its own shape from item.seed).
// The top, rim and first slope (the visible mound) go to `g` (painted ground, T37); the skirt into the mist to `skirt`.
// T43: the rim and the foot of the mound (where it meets the forest floor) are darkened (baked AO), and the top gets
// the canopy shade of the trees around (shade.at, decor/shade.js); the skirt's misty end keeps the fog colour.
const KNOLL_AO = [1, 0.94, 0.8, 1];
function knoll(g, it, fog, skirt, shade = null) {
  const sides = 9 + (it.seed % 4), R = it.r;
  const rnd = (k) => hash(it.seed * 0.37 + k * 1.7);
  const radius = Array.from({ length: sides }, (_, j) => R * (0.86 + 0.2 * rnd(j)));
  const rings = [[0.6, 0.02], [1, -0.22], [0.86, -1.3], [0.4, -18]]; // [radius factor, height]
  const cols = [rgb(C.moss), rgb(C.mossRim), rgb(C.mossSide), rgb(fog)];
  const P = (ri, j) => {
    const a = (Math.PI * 2 * j) / sides + it.yaw, f = rings[ri][0] * radius[j % sides];
    return [it.x + f * Math.sin(a), it.y + rings[ri][1], it.z + f * Math.cos(a)];
  };
  const centre = [it.x, it.y + 0.06, it.z];
  // light factor per ring vertex (and the centre), computed once
  const lit = (ri, p) => KNOLL_AO[ri] * (shade && ri < 3 ? shade.at(p[0], p[2]) : 1);
  const L = rings.map((_, ri) => Array.from({ length: sides }, (_, j) => lit(ri, P(ri, j))));
  const Lc = lit(0, centre);
  const k = (col, f) => [col[0] * f, col[1] * f, col[2] * f];
  for (let j = 0; j < sides; j++) {
    const j2 = (j + 1) % sides;
    const moss = rgb(C.moss);
    tri(g, centre, P(0, j), P(0, j2), [k(moss, Lc), k(moss, L[0][j]), k(moss, L[0][j2])], [0, 1, 0]);
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const a = P(ri, j), b = P(ri, j2), c = P(ri + 1, j2), d = P(ri + 1, j);
      const am = (Math.PI * 2 * (j + 0.5)) / sides + it.yaw, out = [Math.sin(am), ri === 0 ? 2 : ri === 1 ? 0.3 : 0, Math.cos(am)];
      const top = cols[ri], bot = ri === 0 ? cols[1] : cols[ri + 1];
      const up = ri === 0 ? cols[0] : top;
      const dst = ri < 2 ? g : skirt;
      const A = k(up, L[ri][j]), B = k(up, L[ri][j2]), Cc = k(bot, L[ri + 1][j2]), D = k(bot, L[ri + 1][j]);
      tri(dst, a, b, c, [A, B, Cc], out);
      tri(dst, a, c, d, [A, Cc, D], out);
    }
  }
}

// Appends template geometry turned by yaw, scaled by s and moved to (x, y, z); colours times `light` (T43 shade).
function place(dst, src, it, light = 1) {
  const cy = Math.cos(it.yaw), sy = Math.sin(it.yaw), s = it.scale;
  const { p, n, c } = src;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    dst.p.push(it.x + (x * cy + z * sy) * s, it.y + y * s, it.z + (-x * sy + z * cy) * s);
    dst.n.push(n[i] * cy + n[i + 2] * sy, n[i + 1], -n[i] * sy + n[i + 2] * cy);
  }
  if (light === 1) for (let i = 0; i < c.length; i++) dst.c.push(c[i]);
  else for (let i = 0; i < c.length; i++) dst.c.push((i & 3) === 3 ? c[i] : c[i] * light);
  if (dst.uv) { // T53: wood uvs of the template (turned/scaled geometry keeps its grain), neutral for other templates
    if (src.uv) for (let i = 0; i < src.uv.length; i++) dst.uv.push(src.uv[i]);
    else for (let i = 0; i < p.length / 3; i++) dst.uv.push(dst.neutral[0], dst.neutral[1]);
  }
}

// Pure. items = scatter.js items of one chunk -> { solid, glow } geometries ({ p, n, c } arrays, world space).
// opts.shade = decor/shade.js createCanopyShade (T43): knoll tops, mushrooms and flowers sit in the trees' shade.
export function bakeChunk(items, fogHex = "#c9ffdc", { shade = null } = {}) {
  const solid = geo(GROUND_NEUTRAL_UV), glow = geo(), earth = geo(); // solid also carries uv (T53: wood trunks)
  for (const it of items) {
    if (it.kind === "knoll") { knoll(earth, it, fogHex, solid, shade); continue; }
    const t = decorTemplate(it.kind, it.variant, fogHex);
    // small plants take the shade where they stand (glowing caps / hearts stay full bright)
    place(solid, t.solid, it, shade && it.kind !== "tree" ? shade.at(it.x, it.z) : 1);
    if (it.kind !== "tree" || it.glow) place(glow, t.glow, it);
    if (it.kind === "tree" && it.deep) place(solid, decorTemplate("treeDeep", 0, fogHex).solid, it);
  }
  return { solid, glow, earth };
}

export const triangleCount = (g) => g.p.length / 9;

// Shared with the forest ground (ground.js) and the sprite atlas (sprites/atlas.js), T31b, and the path edging (edging.js), T35.
export { tri, rgb, mix, frustum, geo, blob, wuv };
