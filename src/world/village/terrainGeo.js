// T86: pure geometry (no Babylon, no DOM) of the snow village's surroundings (V4a): the extended snowfield with the winding river
// carved into it, the water ribbon, the rock bluffs beside the north gate, the mountain ring and the sky dome.
// World frame: x east, z north (+z), the village disc is r = 32 around the origin, the south bridge runs along -z (deck z = -32..-46).
// Every builder returns { opaque, snow, tris } style buffers ({ positions, normals, colors (RGBA), indices }); all faceted parts are
// flat shaded (three own vertices per triangle). Deterministic (seeded), so tests can compare runs.

export const SEED = 8641;
import { glowAt, applyGlow } from "./glow.js"; // T91: warm light pools baked into the ground colours
export const FOG_COLOR = "#56698F"; // T91: dusk
export const COL = {
  snow: "#8EA6CC", snowShade: "#5E7299", rock: "#485673", mountain: "#485673", peak: "#B8CBE6",
  deep: "#24465C", shallow: "#3A6A82", ice: "#7FA6BD", skyLow: "#687CA3", skyMid: "#364970", skyHigh: "#192542",
  slate: "#485673", lilac: "#5B6A8C", boulder: "#56607A",
};
export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

// ---- seeded random and value noise ----
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967296); };
export function noise2(x, y, seed = SEED) { // 0..1, smooth value noise
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

// ---- buffers ----
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
const trisOf = (b) => b.indices.length / 3;
// One flat triangle. `hint` = a vector the face normal must point toward (the winding is flipped to match, as in houseGeo.js).
function tri(g, p0, p1, p2, col, hint) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  let len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return; // degenerate
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  // Babylon is left-handed: a front face has (p1 - p0) x (p2 - p0) pointing inward, so the vertices go out as p0, p2, p1 (the normal stays outward)
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}
const quad = (g, a, b, c, d, col, hint) => { tri(g, a, b, c, col, hint); tri(g, a, c, d, col, hint); };

// ---- the river ----
// T90: z(x) = -40.2 + 4.8 sin(0.085 x) + 2.2 cos(0.19 x) (z(0) = -38), blended to the straight line z = -38 for |x| <= 8 so it crosses square under the bridge.
export const RIVER_X = 135, RIVER_STEP = 4.5; // T107: 4.5 m steps = 60 strips (T101: 3.375 m = 80 strips (was 1.5 m, 180 strips: -1,200 tris, the smooth bends still read) // T92: the water runs across the whole valley, -135 to +135 m
export function riverZ(x) {
  const raw = -40.2 + 4.8 * Math.sin(x * 0.085) + 2.2 * Math.cos(x * 0.19);
  return -38 + (raw + 38) * smooth((Math.abs(x) - 8) / 8);
}
// Half the water width (m): 4 (8 m wide) under the bridge, 3.5..5.5 (7..11 m) beyond, narrowing to nothing past x = +-95..105 (hidden by the mountains).
export function riverHalf(x) {
  const ax = Math.abs(x);
  const wide = 4.5 + 1.0 * Math.sin(x * 0.17 + 1.0) + 0.5 * Math.sin(x * 0.43);
  const h = 4 + (Math.max(3.5, Math.min(5.5, wide)) - 4) * smooth((ax - 8) / 8);
  return h * (1 - smooth((ax - RIVER_X) / 10));
}
const riverStrength = (x) => 1 - smooth((Math.abs(x) - RIVER_X) / 10);
export const WATER_Y = -0.35, BANK_Y = -0.18, BED_Y = -0.75;

// T92: the water ribbon: x -135..135 in 3.375 m steps (T101; 1.5 m before), 6 strips across (7 points), +-0.04 m vertex height jitter and flat shaded facets;
// each facet takes a smooth colour from its distance to the centre: deep #24465C -> mid glacial #3A6A82 -> frosted #7FA6BD at the banks.
export const WATER_JIT = 0.04;
export function riverGeometry() {
  const g = newBuf(), up = [0, 1, 0];
  const deep = hex(COL.deep), mid = hex(COL.shallow), ice = hex(COL.ice);
  const NA = 6, rnd = rng(SEED + 7);
  const rows = [];
  for (let x = -RIVER_X; x <= RIVER_X + 1e-6; x += RIVER_STEP) {
    const zc = riverZ(x), h = Math.max(0.2, riverHalf(x));
    const row = [];
    for (let j = 0; j <= NA; j++) { const t = (j / NA) * 2 - 1; row.push([x, WATER_Y + (rnd() * 2 - 1) * WATER_JIT, zc + t * h * 1.04]); }
    rows.push(row);
  }
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < NA; j++) {
      const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1];
      for (const [p, q, r] of (i + j) % 2 === 0 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        const m = Math.abs(((j + 0.5) / NA) * 2 - 1) + 0.12 * (noise2(p[0] * 0.2 + q[2] * 0.3, i + j * 7, SEED + 3) - 0.5); // 0 centre .. 1 bank, a little noise
        const t = clamp01(m);
        const col = t < 0.55 ? mix(deep, mid, smooth(t / 0.55)) : mix(mid, ice, smooth((t - 0.55) / 0.45));
        tri(g, p, q, r, shade(col, 0.95 + 0.1 * rnd()), up);
      }
    }
  }
  return { opaque: g, tris: trisOf(g) };
}

// ---- the corridor south of the landing and the height field ----
// Terrain height at (x, z): flat (0) inside r = 34; outside it rises with seeded noise (0.5 .. 6.5 m, fully by r = 60), except along
// the river (flat bank at -0.18 m, bed below the water) and the valley behind the landing at the south approach.
// T107: the way from the north gate to the cave (world frame, the gate at angle 0 = straight north): z 34..70 and |x| <= 7 is level, blending
// back to the hills by |x| 16 and z 82, so the path, the cave mouth and the walk have no slope (the cave outcrop stands on it).
export const CAVE_T = 58; // the plane of the cave mouth (z); area.js areaBounds.cave.t
export function corridorLevel(x, z) {
  return (1 - smooth((Math.abs(x) - 7) / 9)) * (1 - smooth((z - 70) / 12)) * smooth((z - 30) / 4);
}
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const zr = riverZ(x), half = riverHalf(x), st = riverStrength(x);
  const d = Math.abs(z - zr);
  const ramp = smooth((r - 34) / 26);
  const n = noise2(x * 0.045, z * 0.045) * 0.7 + noise2(x * 0.13 + 40, z * 0.13 + 17) * 0.3;
  const nearRiver = 1 - st * (1 - smooth((d - half - 2) / 8)); // 0 beside the river .. 1 away from it
  const valley = Math.max(smooth((Math.abs(x) - 9) / 14), smooth((-z - 78) / 30), z > -44 ? 1 : 0); // the approach south of the river stays flat
  const base = ramp * (0.5 + 6 * Math.min(1, n * 1.15)) * nearRiver * valley * (1 - corridorLevel(x, z)); // T107: level along the way to the cave
  const carve = smooth((r - 33) / 2.5) * st;
  const bed = BED_Y + (BANK_Y - BED_Y) * smooth((d - (half - 1.2)) / 2.4);
  const w = 1 - smooth((d - half - 1.5) / 2.0); // how much the river shapes the ground here
  let y = base + (bed - base) * w * carve;
  // T89: the snow clearing before the bridge (x +-7, z -46..-58) is flat at y 0 like the village; the invisible collision slab shares its plane
  return y;
}

// ---- terrain ----
// A grid with 4 m cells near the village (2 m around the river), 18 m outward to r = 135; vertices are jittered outside r = 33 so the
// banks and the outer slopes are irregular; faces are flat shaded; snow white with a very soft variation.
export const TERRAIN_R = 135;
const FAR_STEP = 24; // T96: the far ground (outside |x| 84 / z 52) has 24 m cells (T94: 18, before 12); T96: and 8 m cells in x from |x| 40 to 84 (was 4 m)
export function terrainGeometry({ pools = [] } = {}) {
  const R = TERRAIN_R + 3;
  // grid lines: 4 m up to |x| = 84, then 18 m; z: 2 m across the river band (-52..-26), 4 m round the village, 18 m outside
  const X = []; for (let v = -36; v <= 36; v += 4) X.push(v);
  for (let v = 44; v <= 84; v += 8) { X.push(v); X.unshift(-v); } // T96: 8 m cells from |x| 36 to 84
  for (let v = 96; v < R + FAR_STEP; v += FAR_STEP) { const w = Math.min(v, R); X.push(w); X.unshift(-w); if (w === R) break; }
  const Z = [];
  for (let v = -R + 4; v < -52; v += FAR_STEP) Z.push(v);
  for (let v = -52; v < -26; v += 2) Z.push(v);
  for (let v = -26; v <= 36; v += 4) Z.push(v);
  for (let v = 44; v <= 52; v += 8) Z.push(v); // T96: 8 m rows beyond z 36
  for (let v = 64; v < R + FAR_STEP; v += FAR_STEP) { Z.push(Math.min(v, R)); if (v >= R) break; }
  const rnd = rng(SEED + 11);
  const nx = X.length, nz = Z.length;
  const P = new Array(nx * nz);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      let x = X[i], z = Z[j];
      const sx = Math.min(i > 0 ? X[i] - X[i - 1] : 99, i < nx - 1 ? X[i + 1] - X[i] : 99);
      const sz = Math.min(j > 0 ? Z[j] - Z[j - 1] : 99, j < nz - 1 ? Z[j + 1] - Z[j] : 99);
      const rr = Math.hypot(x, z), amp = smooth((rr - 33) / 3);
      x += (rnd() - 0.5) * 0.5 * sx * amp;
      z += (rnd() - 0.5) * 0.5 * sz * amp;
      P[i * nz + j] = [x, terrainHeight(x, z), z];
    }
  }
  const g = newBuf(), up = [0, 1, 0];
  const snow = hex(COL.snow), snowShade = hex(COL.snowShade), deep = hex(COL.deep), shallow = hex(COL.shallow);
  const colorOf = (a, b, c) => {
    const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
    if (y < WATER_Y - 0.12) return mix(deep, shallow, smooth((y - BED_Y) / 0.4));
    const t = noise2(x * 0.03 + 9, z * 0.03 + 4, SEED + 5);
    const col = mix(snow, snowShade, 0.12 + 0.35 * t * t);
    return pools.length ? applyGlow(col, glowAt(pools, x, z)) : col;
  };
  // T91: a flat cell near a light pool (inside r = 33, where the ground is level) is cut into ~1.4 m sub-cells, so the pool is a smooth disc, not a 4 m square
  const near = (a, c) => pools.some((p) => a[0] - 1 < p.x + p.r && c[0] + 1 > p.x - p.r && Math.min(a[2], c[2]) - 1 < p.z + p.r && Math.max(a[2], c[2]) + 1 > p.z - p.r);
  const emit = (a, b, c, d, flip) => { if (flip) { tri(g, a, d, c, colorOf(a, d, c), up); tri(g, a, c, b, colorOf(a, c, b), up); } else { tri(g, a, d, b, colorOf(a, d, b), up); tri(g, b, d, c, colorOf(b, d, c), up); } };
  for (let i = 0; i < nx - 1; i++) {
    for (let j = 0; j < nz - 1; j++) {
      const a = P[i * nz + j], b = P[(i + 1) * nz + j], c = P[(i + 1) * nz + j + 1], d = P[i * nz + j + 1];
      if (Math.min(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]), Math.hypot(c[0], c[2]), Math.hypot(d[0], d[2])) > TERRAIN_R + 2) continue; // outside the round field
      const flat = Math.max(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]), Math.hypot(c[0], c[2]), Math.hypot(d[0], d[2])) <= 33;
      if (pools.length && flat && near(a, c)) {
        const sx = Math.max(1, Math.ceil((b[0] - a[0]) / 1.4)), sz = Math.max(1, Math.ceil((d[2] - a[2]) / 1.4));
        const V = (u, v) => { const x = a[0] + (b[0] - a[0]) * u / sx, z = a[2] + (d[2] - a[2]) * v / sz; return [x, terrainHeight(x, z), z]; };
        for (let u = 0; u < sx; u++) for (let v = 0; v < sz; v++) emit(V(u, v), V(u + 1, v), V(u + 1, v + 1), V(u, v + 1), (u + v + i + j) % 2 === 0);
      } else emit(a, b, c, d, (i + j) % 2 === 0);
    }
  }
  return { snow: g, tris: trisOf(g) };
}

// ---- rock bluffs (T92: removed) ----
// T92: the stepped bluffs beside the north gate (flat snow terraces, and the grey wall in the south-east view) are gone: the mountain ring
// below does the job. BLUFFS stays as an empty list and cliffGeometry() as an empty pair of buffers so the callers keep working.
export const BLUFFS = [];
export function cliffGeometry() {
  return { opaque: newBuf(), snow: newBuf(), tris: 0 };
}

// ---- the mountain ring ----
// T92: 30 irregular triangular ridge peaks at r 100..135, 20..42 m high (the tall hero straight north, 54 m, stays, plus a shoulder). Each
// peak is 8-sided with five rings (jittered in height and radius, rings half a facet apart so every ridge is a hard edge). One buffer:
// every facet takes #485673 twilight rock (lilac on the sun side) or #B8CBE6 dusk snow from its height AND its slope: the snow line is a
// jagged diagonal (noise by position, lower on gentle facets, higher on steep ones), so it is never a flat ring.
export const PEAKS = 22; // T96: 22 (was 29)
export function mountainPeaks() {
  const rnd = rng(SEED + 31), out = [];
  const N = PEAKS;
  for (let i = 0; i < N; i++) {
    const tall = i === 0;
    const ang = tall ? 0 : ((i + (rnd() - 0.5) * 0.5) / N) * Math.PI * 2;
    const deg = ((ang * 180) / Math.PI + 360) % 360, south = deg > 95 && deg < 265; // the south side (the camera's foreground) keeps its peaks far and small: nothing blocks the corners of the view
    const dist = tall ? 118 : south ? 126 + 9 * rnd() : 100 + 35 * rnd(), height = tall ? 54 : 20 + 22 * rnd(), base = tall ? 44 : south ? 14 + 6 * rnd() : 17 + 7 * rnd();
    out.push({
      tall, angle: ang, dist, height, base,
      twist: rnd() * Math.PI,
      jit: Array.from({ length: 12 }, () => 0.8 + 0.4 * rnd()),
    });
  }
  // the hero's shoulder: a lower second summit to the east of it, so the silhouette is lopsided
  out.push({ tall: false, shoulder: true, angle: 0.11, dist: 112, height: 33, base: 26, twist: 0.4, jit: Array.from({ length: 12 }, () => 0.8 + 0.4 * rnd()) });
  return out;
}
export function mountainGeometry() {
  const rock = newBuf(), snow = newBuf();
  const slate = hex(COL.slate), lilac = hex(COL.lilac), snowC = hex(COL.peak);
  const rnd = rng(SEED + 32);
  const sun = [0.45, 0.6, 0.66]; // facets facing the sun are lilac-lit, the shadow side slate
  const sunLen = Math.hypot(...sun);
  for (const pk of mountainPeaks()) {
    const cx = Math.sin(pk.angle) * pk.dist, cz = Math.cos(pk.angle) * pk.dist;
    const N = 6, H = pk.height; // T96: 6 sided (was 8): about 25 % fewer triangles in the mountain ring
    const lean = pk.tall ? 0.22 * pk.base : 0.1 * pk.base; // the apex sits off-centre (the hero leans east)
    const apex = [cx + lean + (rnd() - 0.5) * pk.base * 0.2, H, cz + (rnd() - 0.5) * pk.base * 0.2];
    const half = Math.PI / N;
    const ring = (rf, yf, off, wob) => Array.from({ length: N }, (_, i) => {
      const a = pk.twist + (i / N) * Math.PI * 2 + off;
      const j = pk.jit[(i + (off ? 4 : 0)) % 12] * (1 + wob * (rnd() - 0.5));
      const west = pk.tall ? 1 + 0.5 * Math.max(0, -Math.sin(a)) - 0.25 * Math.max(0, Math.sin(a)) : 1; // the hero: long west shoulder, steep east face
      const r0 = pk.base * rf * j * west, yy = yf < 0 ? -2 : H * yf * (1 + 0.14 * (rnd() - 0.5));
      return [cx + Math.sin(a) * r0 + (apex[0] - cx) * Math.max(0, yf) * 0.6, yy, cz + Math.cos(a) * r0 + (apex[2] - cz) * Math.max(0, yf) * 0.6];
    });
    const rings = [ring(1, -1, 0, 0.12), ring(0.78, 0.22, half, 0.3), ring(0.55, 0.46, 0, 0.32), ring(0.34, 0.68, half, 0.34), ring(0.15, 0.86, 0, 0.3)];
    const facet = (a, b, c) => {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const m = [(a[0] + b[0] + c[0]) / 3 - cx, 0.1, (a[2] + b[2] + c[2]) / 3 - cz];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) n = n.map((v) => -v);
      const l = Math.hypot(...n) || 1, ny = n[1] / l;
      const lit = Math.max(0, Math.min(1, (n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]) / (l * sunLen) * 1.3 + 0.15));
      const cy = (a[1] + b[1] + c[1]) / 3, fx = (a[0] + b[0] + c[0]) / 3, fz = (a[2] + b[2] + c[2]) / 3;
      // jagged snow line: ~0.4 H, moved by noise (+-0.18 H), up on steep facets (a steep face sheds its snow), down on gentle ones
      const line = H * (0.4 + 0.36 * (noise2(fx * 0.11, fz * 0.11, SEED + 8) - 0.5) + 0.34 * (0.5 - ny)) ;
      const s = smooth((cy - line) / (0.07 * H) + 0.5);
      const rockC = mix(slate, lilac, lit), snowCol = mix(shade(snowC, 0.86), snowC, lit);
      tri(rock, a, b, c, shade(mix(rockC, snowCol, s), 0.93 + 0.14 * rnd()), m);
    };
    for (let r = 0; r < rings.length - 1; r++) {
      const A = rings[r], B = rings[r + 1];
      if (r % 2 === 0) for (let i = 0; i < N; i++) { const k = (i + 1) % N; facet(A[i], B[i], A[k]); facet(B[i], B[k], A[k]); } // B[i] sits between A[i] and A[i+1]
      else for (let i = 0; i < N; i++) { const k = (i + 1) % N, k2 = (i + 2) % N; facet(A[i], B[k], A[k]); facet(B[k], B[k2], A[k]); }
    }
    const top = rings[rings.length - 1];
    for (let i = 0; i < N; i++) facet(top[i], apex, top[(i + 1) % N]);
  }
  return { opaque: rock, snow, tris: trisOf(rock) + trisOf(snow) };
}

// ---- the sky dome ----
// An inverted hemisphere (r = 140, from 12 degrees below the horizon to the zenith); smooth vertex colours from pale ice blue at the
// horizon (the fog colour) to winter blue overhead. Indexed and smooth: it is drawn unlit.
export const SKY_R = 140;
export function skyGeometry(slices = 20) {
  const g = newBuf();
  const low = hex(COL.skyLow), mid = hex(COL.skyMid), high = hex(COL.skyHigh); // T91: dusk: horizon #687CA3, slate-violet #364970, zenith #192542
  const elev = [-12, 0, 10, 24, 42, 64, 90].map((d) => (d * Math.PI) / 180);
  for (let r = 0; r < elev.length; r++) {
    const e = elev[r], t = clamp01(e / (Math.PI / 2));
    const col = t < 0.5 ? mix(low, mid, Math.pow(t / 0.5, 0.8)) : mix(mid, high, (t - 0.5) / 0.5);
    const ring = r === elev.length - 1 ? 1 : slices;
    for (let i = 0; i < ring; i++) {
      const a = (i / slices) * Math.PI * 2;
      const x = Math.sin(a) * Math.cos(e) * SKY_R, y = Math.sin(e) * SKY_R, z = Math.cos(a) * Math.cos(e) * SKY_R;
      g.positions.push(x, y, z); g.normals.push(-x / SKY_R, -y / SKY_R, -z / SKY_R); g.colors.push(col[0], col[1], col[2], 1);
    }
  }
  const start = (r) => (r === elev.length - 1 ? 0 : 0) + Array.from({ length: r }, () => slices).reduce((a, b) => a + b, 0);
  const top = elev.length - 1;
  for (let r = 0; r < top; r++) {
    for (let i = 0; i < slices; i++) {
      const k = (i + 1) % slices;
      const a = start(r) + i, b = start(r) + k;
      if (r + 1 === top) { const t = start(top); g.indices.push(a, t, b); } // inside view: clockwise seen from the centre
      else { const c = start(r + 1) + i, d = start(r + 1) + k; g.indices.push(a, c, b, b, c, d); }
    }
  }
  return { sky: g, tris: trisOf(g) };
}
