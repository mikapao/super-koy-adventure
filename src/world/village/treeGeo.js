// T87: pure geometry (no Babylon, no DOM) of the snow pines and where they stand (V4b). One pine = a short trunk and three stacked
// octagonal cone tiers, dark pine green below, each with a white drooping snow cap (a zigzag skirt). About 110 triangles a tree, flat shaded.
// treeGeometry() builds one tree at the origin; pinePlacements() lists the tree spots; allPinesGeometry() merges every pine into
// { opaque, snow } buffers (opaque = trunk + needles, snow = the caps) so the whole forest is two draw calls.
import { SEED, rng, hex, terrainHeight, riverZ, riverHalf, BLUFFS } from "./terrainGeo.js";

export const PINE = { dark: "#2E4F4F", snow: "#F4F9FF", trunk: "#5a4030" };
const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });

// One flat triangle with its normal pointing toward `hint` (same left-handed winding rule as terrainGeo.js tri()).
function tri(g, p0, p1, p2, col, hint) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return;
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}

// Tiers: [y of the tier foot, radius, height]. Total height about 4.3 m (scaled per tree).
const TIERS = [[0.55, 1.45, 1.55], [1.55, 1.1, 1.45], [2.5, 0.75, 1.5]];
// A tree at (0,0,0), `scale` bigger or smaller, `turn` radians. Returns { opaque, snow, tris, height, radius }.
export function treeGeometry({ scale = 1, turn = 0, tone = 1 } = {}) {
  const opaque = newBuf(), snow = newBuf();
  const N = 8, dark = hex(PINE.dark), white = hex(PINE.snow), trunk = hex(PINE.trunk);
  const ang = (i) => turn + (i / N) * Math.PI * 2;
  const pt = (r, y, a) => [Math.sin(a) * r * scale, y * scale, Math.cos(a) * r * scale];
  // trunk: 8 sides, short and thin (mostly hidden by the first tier)
  for (let i = 0; i < N; i++) {
    const a0 = ang(i), a1 = ang(i + 1), am = (a0 + a1) / 2, o = [Math.sin(am), 0, Math.cos(am)];
    const c = shade(trunk, 0.85 + 0.3 * (i % 2));
    const p = (a, y) => pt(0.2, y, a);
    tri(opaque, p(a0, 0), p(a0, 0.8), p(a1, 0.8), c, o);
    tri(opaque, p(a0, 0), p(a1, 0.8), p(a1, 0), c, o);
  }
  TIERS.forEach(([y0, r0, h], t) => {
    const apex = pt(0, y0 + h, 0), under = pt(0, y0 + 0.05, 0);
    for (let i = 0; i < N; i++) {
      const a0 = ang(i), a1 = ang(i + 1), am = (a0 + a1) / 2;
      const o = [Math.sin(am) * h, r0 * 0.9, Math.cos(am) * h]; // outward and up (cone slope)
      const k = tone * (0.82 + 0.26 * ((i + t) % 3) / 2);
      const c = shade(dark, k);
      tri(opaque, pt(r0, y0, a0), apex, pt(r0, y0, a1), c, o);                  // needle side
      tri(opaque, pt(r0, y0, a0), pt(r0, y0, a1), under, shade(dark, 0.55), [0, -1, 0]); // underside
      // snow cap: the upper 62 % of the cone, with a zigzag hem that droops between the octagon corners
      const fy = 0.38, fr = 1 - fy;
      const ringR = r0 * fr * 1.06, ringY = y0 + h * fy;
      const hemMid = pt(r0 * (0.86 + 0.07 * ((i + t) % 2)), y0 + h * fy - 0.22, am), q0 = pt(ringR, ringY, a0), q1 = pt(ringR, ringY, a1);
      const nc = shade(white, 0.96 + 0.04 * ((i + t) % 2));
      tri(snow, q0, apex, q1, nc, o);
      tri(snow, q0, q1, hemMid, shade(white, 0.93), [Math.sin(am), 0.6, Math.cos(am)]); // drooping skirt
    }
  });
  const tris = (opaque.indices.length + snow.indices.length) / 3;
  return { opaque, snow, tris, height: (TIERS[2][0] + TIERS[2][2]) * scale, radius: TIERS[0][1] * scale };
}

// ---- where the pines stand ----
const DEG = Math.PI / 180;
const angDist = (a, b) => Math.abs((((a - b) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
const inBluff = (ang, r) => r > 36 && r < 70 && BLUFFS.some(([a0, a1]) => { const d = ((ang / DEG) % 360 + 360) % 360; return d >= a0 - 4 && d <= a1 + 4; });
// A spot is free when it is in neither the bridge approach (|x| < 9 south), nor the river (plus a 2.5 m bank), nor the north gate approach.
function freeSpot(x, z, { gateAngle = 0, bridgeAngle = Math.PI, near = false } = {}) {
  const r = Math.hypot(x, z), ang = Math.atan2(x, z);
  if (angDist(ang, bridgeAngle) < (near ? 0.3 : 0.12) && true) return false;       // the bridge mouth and the approach
  if (z < -26 && Math.abs(x) < 10) return false;                                   // the south approach road
  if (angDist(ang, gateAngle) < (near ? 0.4 : 0.28) && r < 60) return false;        // the north gate (arch, path)
  if (Math.abs(x) < 100 && Math.abs(z - riverZ(x)) < riverHalf(x) + 3.5) return false; // river and banks
  if (inBluff(ang, r)) return false;
  return true;
}

// Perimeter pines (r 32.5..34, never inside r 32): 20 spaced round the wall. Outer pines (r 38..85): 50, 5 m apart at least.
export function pinePlacements({ gateAngle = 0, bridgeAngle = Math.PI } = {}) {
  const rnd = rng(SEED + 41), out = [];
  const opt = { gateAngle, bridgeAngle };
  // perimeter: start from 24 even slots and keep the free ones (jittered), so the ring is broken up but never a fence of trees
  let slot = 0;
  while (out.length < 20 && slot < 400) {
    const a = ((slot * 0.618033988 + rnd() * 0.02) % 1) * Math.PI * 2; // golden-ratio walk: well spread whatever the gaps
    slot++;
    const r = 32.6 + 1.2 * rnd(), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!freeSpot(x, z, { ...opt, near: true })) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) continue;
    out.push({ x, z, y: terrainHeight(x, z) - 0.1, scale: 1.0 + 0.45 * rnd(), turn: rnd() * Math.PI, ring: "perimeter" });
  }
  let tries = 0, outer = 0;
  while (outer < 50 && tries < 4000) {
    tries++;
    const a = rnd() * Math.PI * 2, r = 38 + 47 * Math.sqrt(rnd()), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!freeSpot(x, z, opt)) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
    out.push({ x, z, y: terrainHeight(x, z) - 0.1, scale: 1.1 + 0.7 * rnd(), turn: rnd() * Math.PI, ring: "outer" });
    outer++;
  }
  return out;
}

// Every pine merged (world positions baked in). Returns { opaque, snow, tris, count, placements }.
export function allPinesGeometry(opts) {
  const spots = pinePlacements(opts);
  const opaque = newBuf(), snow = newBuf();
  let tris = 0;
  for (const s of spots) {
    const g = treeGeometry({ scale: s.scale, turn: s.turn, tone: 0.92 + 0.16 * ((Math.abs(s.x * 7 + s.z * 13) % 10) / 10) });
    for (const [src, dst] of [[g.opaque, opaque], [g.snow, snow]]) {
      const k0 = dst.positions.length / 3;
      for (let i = 0; i < src.positions.length; i += 3) dst.positions.push(src.positions[i] + s.x, src.positions[i + 1] + s.y, src.positions[i + 2] + s.z);
      for (let i = 0; i < src.normals.length; i++) dst.normals.push(src.normals[i]);
      for (let i = 0; i < src.colors.length; i++) dst.colors.push(src.colors[i]);
      for (let i = 0; i < src.indices.length; i++) dst.indices.push(src.indices[i] + k0);
    }
    tris += g.tris;
  }
  return { opaque, snow, tris, count: spots.length, placements: spots };
}
