// T145: the polluted chocolate river of the Dessert Town hub (until the boss is beaten; progress.js dessert.riverClean). Pure (no Babylon):
// hubGeo.js buildHubLook makes ONE mesh (dessert-river-mist) with ONE shared material (matDessertMist, alpha blended, unlit, no shadows)
// from this plan and refills its buffers each frame with fillMist. The river look itself (hubLand.js) is unchanged: "clean" = the mesh off.
// The one mesh holds, in this order (blended in index order: tint, then sheet, then wisps):
//   tint:  a flat ribbon 6 cm over the water (93 % of its half width, at the river ribbon's own sections: inside the water's chords) with
//          the swirl band of mistTex.js (purple / green streaks over a faint plum film) scrolling downstream at the flow's 0.5 m/s;
//          it fades in over the plunge pool's first metres (the falls' foam stays white at the impact);
//   sheet: a low tent of mist over the water (edges 12 cm over it at 88 % of the half width with alpha 0, the ridge up to MIST.sheet.h over the
//          middle), its cloud noise drifting downstream; thicker at the falls, thin near the bridge, none over the bridge corridor;
//   wisps: MIST.wisps camera-facing soft puffs (flattened: 0.55 near the hub .. 0.8) that rise slowly from the water, grow, drift with the flow and fade (each
//          on its own 9-14 s loop, the spawn spot jittered per loop); most by the waterfall, kept low near the hub (their top under
//          MIST.capNear, below Tier 1's floor and the bank tops' reach) and faded out round the bridge corridor (never over the deck).
//          Graphics Low: every other wisp is folded to nothing (low = true).
// Calm: slow, soft, no flashing (alpha changes over seconds), no sound.
import { riverOf, riverStations } from "./hubLand.js";
import { MIST_TEX } from "./mistTex.js";

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash1 = (n, seed) => { let h = Math.imul(n | 0, 374761393) + Math.imul(seed, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const MIST = {
  flow: 0.5,                                   // m/s downstream (the glaze's stream flow, hubDecor.js GLAZE: rate / k.stream)
  tint: { lift: 0.06, width: 0.93, tile: 14, fade: [1, 8] }, // m over the water, of the half width, m of river per texture repeat, fade-in (m past the falls' face)
  sheet: { edge: 0.12, width: 0.9, tile: 22, drift: 1.15, h: { falls: 1.8, river: 1.1, bridge: 0.7 }, a: { falls: 0.7, river: 0.5, bridge: 0.38 } },
  // the bridge corridor (hubPlan.js bridge w 4.4 + its guard rails): no mist over it, a soft fade round it
  bridge: { x: 2.45, z0: -54, z1: -28.5, fade: 3.5 },
  capNear: -0.15,                              // the top of any mist within capDist m of the bridge point (Tier 1's floor is y 0)
  capFar: 3.5, capDist: [50, 70],              // further out (nothing walkable there): up to y 3.5
  squash: [0.55, 0.8],                         // the puffs' height / width near the hub (wide low banks under the cap) .. further out
  under: 0.25,                                 // the most of a puff's height that may sit under the water surface
  zones: [                                     // the wisps: count, spawn arc (m; relative to "face" = the falls' face, "bridge" = the bridge point), size, rise, alpha
    { n: 18, from: ["face", 1], to: ["face", 18], r: [2.6, 3.8], rise: [3.0, 4.5], a: [0.7, 0.85] },
    { n: 14, from: ["face", 18], to: ["bridge", -30], r: [2.0, 3.0], rise: [1.5, 2.4], a: [0.66, 0.8] },
    { n: 16, from: ["bridge", -30], to: ["bridge", 28], r: [1.6, 2.4], rise: [0.8, 1.4], a: [0.66, 0.8] },
    { n: 14, from: ["bridge", 28], to: ["bridge", 130], r: [2.0, 3.0], rise: [1.5, 2.4], a: [0.66, 0.8] },
  ],
  life: [9, 14], spread: 0.62, jitter: 5,      // s per loop; |offset| <= spread of the half width; the spawn spot moves up to +-jitter/2 m per loop
  green: [0.74, 0.96, 0.56], lilac: [0.82, 0.68, 0.96], lilacEvery: 5, sheetCol: [0.7, 0.92, 0.58],
};

/** The plan (cached per stream object): stations, the wisp list, the static index list, vertex counts. */
const PLANS = new WeakMap();
export function riverMistPlan(hub) {
  const S = hub.stream;
  if (PLANS.has(S)) return PLANS.get(S);
  const R = riverOf(hub), yW = S.y, M = MIST;
  const sFace = R.falls ? R.sFace : 0;
  const ss = riverStations(hub).filter((s) => s >= sFace);
  if (ss[0] > sFace + 1e-6) ss.unshift(sFace);
  const farAt = (x, z) => smooth((R.distB(x, z) - M.capDist[0]) / (M.capDist[1] - M.capDist[0])); // 0 near the hub .. 1 out there
  const capAt = (x, z) => M.capNear + (M.capFar - M.capNear) * farAt(x, z);
  const stations = ss.map((s) => {
    const p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx], dB = R.distB(p.x, p.z);
    const fall = smooth(1 - (s - sFace - 4) / 26), nearB = 1 - smooth((dB - 12) / 30);
    const h = M.sheet.h.river + (M.sheet.h.falls - M.sheet.h.river) * fall + (M.sheet.h.bridge - M.sheet.h.river) * nearB;
    const a = M.sheet.a.river + (M.sheet.a.falls - M.sheet.a.river) * fall + (M.sheet.a.bridge - M.sheet.a.river) * nearB;
    return { s, x: p.x, z: p.z, hw, lat, h: Math.min(h, capAt(p.x, p.z) - yW), a, tintA: smooth((s - sFace - M.tint.fade[0]) / (M.tint.fade[1] - M.tint.fade[0])) };
  });
  const rnd = rng(14531), wisps = [];
  const at = ([ref, d]) => (ref === "face" ? sFace : R.sB) + d;
  for (const Z of M.zones) for (let k = 0; k < Z.n; k++) {
    const lerp = (r) => r[0] + rnd() * (r[1] - r[0]);
    const s0 = at(Z.from) + ((k + rnd()) / Z.n) * (at(Z.to) - at(Z.from));
    const i = wisps.length;
    wisps.push({ i, s0, off: (rnd() * 2 - 1) * M.spread, r0: lerp(Z.r), rise: lerp(Z.rise), a0: lerp(Z.a), life: lerp(M.life), phase: rnd(), sprite: Math.floor(rnd() * MIST_TEX.sprite.n), spin0: rnd() * 6.283, spinRate: (rnd() - 0.5) * 0.6, sway: rnd() * 6.283, col: i % M.lilacEvery === 2 ? M.lilac : M.green });
  }
  // vertex layout: tint (2 per station), sheet (3 per station), wisps (4 each)
  const nS = stations.length, tint0 = 0, sheet0 = 2 * nS, wisp0 = sheet0 + 3 * nS, nVerts = wisp0 + 4 * wisps.length;
  const indices = [];
  for (let i = 0; i < nS - 1; i++) { const a = tint0 + 2 * i, b = a + 2; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let i = 0; i < nS - 1; i++) for (let j = 0; j < 2; j++) { const a = sheet0 + 3 * i + j, b = a + 3; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let k = 0; k < wisps.length; k++) { const a = wisp0 + 4 * k; indices.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  const plan = { R, yW, sFace, stations, wisps, capAt, farAt, nVerts, tint0, sheet0, wisp0, indices, tris: indices.length / 3 };
  PLANS.set(S, plan);
  return plan;
}

/** The bridge corridor's fade at (x, z) for something of radius r: 0 within r (+ 0.3 m) of the corridor, 1 from MIST.bridge.fade m further. */
export function bridgeFade(x, z, r = 0) {
  const B = MIST.bridge, dx = Math.max(0, Math.abs(x) - B.x), dz = Math.max(0, B.z0 - z, z - B.z1), d = Math.hypot(dx, dz);
  return smooth((d - r - 0.3) / B.fade);
}

/** One wisp at time t (s): { x, y, z, r (half width), sq (height / width), top, a (alpha), spin, s }. y = its centre; top = y + r * sq. */
export function wispAt(plan, w, t) {
  const M = MIST, R = plan.R, tt = t / w.life + w.phase, cyc = Math.floor(tt), age = tt - cyc;
  const s = w.s0 + (hash1(cyc, w.i + 1) - 0.5) * M.jitter + M.flow * age * w.life;
  const p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx];
  const off = Math.max(-M.spread, Math.min(M.spread, w.off + 0.08 * Math.sin(age * 6.283 + w.sway)));
  const x = p.x + lat[0] * off * hw, z = p.z + lat[1] * off * hw;
  const far = plan.farAt(x, z), sq = M.squash[0] + (M.squash[1] - M.squash[0]) * far, cap = plan.capAt(x, z);
  let r = w.r0 * (0.6 + 0.55 * age);
  r = Math.min(r, hw * (1 - Math.abs(off)) + 1.2); // a puff may reach a little over the bank's lip, no further
  r = Math.min(r, (cap - plan.yW) / (2 * sq * (1 - M.under))); // it fits between the water (at most `under` of it below) and the cap
  let y = plan.yW + r * sq * (1 - 2 * M.under) + w.rise * age; // its centre: rising from the water
  y = Math.min(y, cap - r * sq); // (a puff never pokes over the cap)
  const env = smooth(age / 0.25) * smooth((1 - age) / 0.45);
  const a = w.a0 * env * bridgeFade(x, z, r) * smooth((s - plan.sFace) / 2.5);
  return { x, y, z, r, sq, top: y + r * sq, a, spin: 0.18 * Math.sin(w.spin0 + w.spinRate * t), s }; // (a slight sway only: a turned flat puff would read as a slanted streak)
}

/** The static uvs of the wisps (their sprite) and the tint / sheet v (u changes per frame): fills uvs once. */
function spriteUV(w) {
  const T = MIST_TEX.sprite, u0 = w.sprite / T.n + T.pad, u1 = (w.sprite + 1) / T.n - T.pad;
  return [[u0, T.v0], [u1, T.v0], [u1, T.v1], [u0, T.v1]];
}

/**
 * Fills the mesh buffers for time t (s). right / up: the camera's unit right and up vectors ([x, y, z]). low: Graphics Low (every other
 * wisp folded to nothing). out: { positions: Float32Array(nVerts * 3), colors: Float32Array(nVerts * 4), uvs: Float32Array(nVerts * 2) }.
 */
export function fillMist(plan, t, right, up, out, low = false) {
  const M = MIST, P = out.positions, C = out.colors, U = out.uvs, yW = plan.yW, st = plan.stations;
  const uT = (s) => -s / M.tint.tile + (t * M.flow) / M.tint.tile, uS = (s) => -s / M.sheet.tile + (t * M.flow * M.sheet.drift) / M.sheet.tile;
  const TV = MIST_TEX.swirl, SV = MIST_TEX.sheet;
  for (let i = 0; i < st.length; i++) {
    const q = st[i];
    // tint (left bank = +lat)
    for (let j = 0; j < 2; j++) {
      const v = plan.tint0 + 2 * i + j, sd = j ? -1 : 1, o = q.hw * M.tint.width * sd;
      P[v * 3] = q.x + q.lat[0] * o; P[v * 3 + 1] = yW + M.tint.lift; P[v * 3 + 2] = q.z + q.lat[1] * o;
      C[v * 4] = 1; C[v * 4 + 1] = 1; C[v * 4 + 2] = 1; C[v * 4 + 3] = q.tintA;
      U[v * 2] = uT(q.s); U[v * 2 + 1] = j ? TV.v1 : TV.v0;
    }
    // sheet (left edge, ridge, right edge)
    for (let j = 0; j < 3; j++) {
      const v = plan.sheet0 + 3 * i + j, f = j - 1, o = -f * q.hw * M.sheet.width;
      const x = q.x + q.lat[0] * o, z = q.z + q.lat[1] * o;
      P[v * 3] = x; P[v * 3 + 1] = yW + (j === 1 ? Math.max(M.sheet.edge, q.h) : M.sheet.edge); P[v * 3 + 2] = z;
      const c = M.sheetCol;
      C[v * 4] = c[0]; C[v * 4 + 1] = c[1]; C[v * 4 + 2] = c[2]; C[v * 4 + 3] = j === 1 ? q.a * bridgeFade(q.x, q.z, q.hw * M.sheet.width) * smooth((q.s - plan.sFace) / 3) : 0;
      U[v * 2] = uS(q.s); U[v * 2 + 1] = SV.v0 + (j / 2) * (SV.v1 - SV.v0);
    }
  }
  for (let k = 0; k < plan.wisps.length; k++) {
    const w = plan.wisps[k], v0 = plan.wisp0 + 4 * k, W = wispAt(plan, w, t);
    const hide = (low && k % 2 === 1) || W.a <= 0.002;
    const r = hide ? 0 : W.r, cs = Math.cos(W.spin), sn = Math.sin(W.spin), uv = spriteUV(w);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let j = 0; j < 4; j++) {
      const lx = corners[j][0] * cs - corners[j][1] * sn, ly = corners[j][0] * sn + corners[j][1] * cs;
      const ax = lx * r, ay = ly * r * W.sq, v = v0 + j;
      P[v * 3] = W.x + right[0] * ax + up[0] * ay; P[v * 3 + 1] = W.y + right[1] * ax + up[1] * ay; P[v * 3 + 2] = W.z + right[2] * ax + up[2] * ay;
      C[v * 4] = w.col[0]; C[v * 4 + 1] = w.col[1]; C[v * 4 + 2] = w.col[2]; C[v * 4 + 3] = hide ? 0 : W.a;
      U[v * 2] = uv[j][0]; U[v * 2 + 1] = uv[j][1];
    }
  }
  return out;
}

/** New buffers for a plan. */
export function mistBuffers(plan) {
  return { positions: new Float32Array(plan.nVerts * 3), colors: new Float32Array(plan.nVerts * 4), uvs: new Float32Array(plan.nVerts * 2), normals: new Float32Array(plan.nVerts * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)) };
}

/** The extents of everything the mesh can draw (for its bounding box): { min: [x, y, z], max }. */
export function mistExtents(plan) {
  const min = [Infinity, plan.yW - 0.2, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const q of plan.stations) for (const sd of [1, -1]) {
    const x = q.x + q.lat[0] * sd * (q.hw + 3.5), z = q.z + q.lat[1] * sd * (q.hw + 3.5);
    min[0] = Math.min(min[0], x); max[0] = Math.max(max[0], x); min[2] = Math.min(min[2], z); max[2] = Math.max(max[2], z);
    max[1] = Math.max(max[1], plan.capAt(q.x, q.z));
  }
  return { min, max };
}

/** The mist at rest (t, a camera looking north) as a kit-style geo for the structure audit and the tests (part "riverMist": hover). */
export function riverMistGeometry(hub, t = 0, right = [1, 0, 0], up = [0, 1, 0]) {
  const plan = riverMistPlan(hub), b = fillMist(plan, t, right, up, mistBuffers(plan)), P = b.positions, indices = [];
  for (let k = 0; k < plan.indices.length; k += 3) { // (the folded wisps' triangles left out: no area)
    const [i, j, l] = [plan.indices[k], plan.indices[k + 1], plan.indices[k + 2]];
    const u = [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]], w = [P[l * 3] - P[i * 3], P[l * 3 + 1] - P[i * 3 + 1], P[l * 3 + 2] - P[i * 3 + 2]];
    if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-8) indices.push(i, j, l);
  }
  return { positions: Array.from(P), normals: Array.from(b.normals), colors: Array.from(b.colors), uvs: Array.from(b.uvs), indices, part: "riverMist", tris: plan.tris };
}

// ---- T146: the Grand Sundae Fountain's polluted pool: the river's swirl tint shared with it ----
// The same swirl band of mistTex.js on the same material (matDessertMist: no new shader), as its own small mesh round the fountain's axis
// (hubGeo.js: dessert-fountain-tint at the pool, turning slowly like a lazy whirl; off together with the river's mist when the river is clean).
// A flat ring `y` m over the courtyard floor (just over the pool's chocolate, under the 0.031 m standing rule), from r[0] (under the cup) out to
// r[2] (under the biscuit ring); the band's middle (its strongest swirl) at r[1], over the open pool; `repeats` swirl tiles round it (radii
// for basinR 3.0, x the fountain's scale).
export const POOL_TINT = { y: 0.028, r: [0.3, 1.75, 2.45], n: 36, repeats: 3, turn: 0.06 }; // turn: radians per second
/** The tint ring in its own frame (centre at the origin, y 0), its radii x k (the fountain's scale, hubPlan.js fountainScale): { positions,
 *  normals, colors, uvs, indices, tris, y }. */
export function fountainTintGeometry(scale = 1) {
  const T = POOL_TINT, TV = MIST_TEX.swirl, positions = [], normals = [], colors = [], uvs = [], indices = [];
  const vAt = [TV.v0, (TV.v0 + TV.v1) / 2, TV.v1];
  for (let k = 0; k <= T.n; k++) { // a column per angle (the last repeats the first in place, u = repeats: the band wraps without a seam)
    const a = (k / T.n) * 2 * Math.PI;
    for (let j = 0; j < 3; j++) {
      positions.push(T.r[j] * scale * Math.cos(a), 0, T.r[j] * scale * Math.sin(a)); normals.push(0, 1, 0); colors.push(1, 1, 1, 1);
      uvs.push((k / T.n) * T.repeats, vAt[j]);
    }
  }
  for (let k = 0; k < T.n; k++) for (let j = 0; j < 2; j++) { const a = k * 3 + j, b = a + 3; indices.push(a, b, a + 1, a + 1, b, b + 1); }
  return { positions, normals, colors, uvs, indices, tris: indices.length / 3, y: T.y };
}
