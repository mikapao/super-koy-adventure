// T87: pure geometry (no Babylon, no DOM) of the snow pines and where they stand (V4b). One pine = a short trunk and three stacked
// cone tiers (T92: 6 sides, lean: 72 triangles a tree), dark pine green below, each with a dusk blue-white drooping snow cap (a zigzag skirt), flat shaded.
// T92: about 128 pines in four groups: palisade huggers ("perimeter"), mid-valley and riverbank woods ("mid"), hillside pines ("hill") and the bridge clearing ring.
// treeGeometry() builds one tree at the origin; pinePlacements() lists the tree spots; allPinesGeometry() merges every pine into
// { opaque, snow } buffers (opaque = trunk + needles, snow = the caps) so the whole forest is two draw calls.
import { SEED, rng, hex, terrainHeight, riverZ, riverHalf, BLUFFS } from "./terrainGeo.js";

// T107: the pines either side of the way from the north gate to the cave: [lateral, along] in the gate frame (the way runs level, 3 m wide)
export const CAVE_PINES = [[-7.5, 37.5], [7.8, 41], [-8.2, 46], [8.4, 50], [-12.5, 56], [12.5, 57]];

export const PINE = { dark: "#2E4F4F", snow: "#B8CBE6", trunk: "#5a4030" }; // T92: the caps are dusk blue-white (#B8CBE6), not glowing white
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
export function treeGeometry({ scale = 1, turn = 0, tone = 1, sides = 6 } = {}) {
  const opaque = newBuf(), snow = newBuf();
  const N = sides, dark = hex(PINE.dark), white = hex(PINE.snow), trunk = hex(PINE.trunk);
  const ang = (i) => turn + (i / N) * Math.PI * 2;
  const pt = (r, y, a) => [Math.sin(a) * r * scale, y * scale, Math.cos(a) * r * scale];
  // T96: `sides` 6 (5 for the far pines: 60 triangles a tree instead of 72)
  // trunk: 6 sides, short and thin (mostly hidden by the first tier)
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
      if (t === 0) tri(opaque, pt(r0, y0, a0), pt(r0, y0, a1), under, shade(dark, 0.55), [0, -1, 0]); // underside (only the lowest tier: the upper ones are never seen, the camera looks down)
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
const inBluff = (ang, r) => r > 36 && r < 70 && BLUFFS.some(([a0, a1]) => { const d = ((ang / DEG) % 360 + 360) % 360; return d >= a0 - 4 && d <= a1 + 4; }); // T92: BLUFFS is empty now
// A spot is free when it is in neither the bridge approach (|x| < 10 south), nor the river (plus a 3.5 m bank), nor the north gate approach.
// `hug` (the palisade huggers): the gaps are exactly the bridge 180 +- 12 deg and the north gate 0 +- 10 deg.
function freeSpot(x, z, { gateAngle = 0, bridgeAngle = Math.PI, hug = false } = {}) {
  const r = Math.hypot(x, z), ang = Math.atan2(x, z);
  if (angDist(ang, bridgeAngle) < (hug ? 12 * DEG : 0.12)) return false;           // the bridge mouth and the approach
  if (z < -26 && Math.abs(x) < 10) return false;                                   // the south approach road
  if (angDist(ang, gateAngle) < (hug ? 10 * DEG : 0.28) && r < 60) return false;    // the north gate (arch, path)
  if (Math.abs(z - riverZ(x)) < riverHalf(x) + 3.5) return false;                  // river and banks (T92: the river runs the whole valley)
  if (inBluff(ang, r)) return false;
  return true;
}

// Perimeter pines (r 32.5..34, never inside r 32): 20 spaced round the wall. Outer pines (r 38..85): 50, 5 m apart at least.
// T89: `clearing` = { lat0, lat1, t0, t1 } (the snow clearing before the bridge in the bridge frame, area.js areaBounds "landing" rect):
// a ring of pines stands just outside its edge (ring "clearing": west, south and east sides and the two corners at the river bank, open
// toward the bridge), and no other pine stands in or beside it.
const CLEAR_OFF = 2.1; // trunk this far beyond the clamp edge (the lowest tier, 1.45 m * scale <= 1.2, then stays off the walkable ground)
export function clearingFrame(bridgeAngle) { return { u: [Math.sin(bridgeAngle), Math.cos(bridgeAngle)], v: [Math.cos(bridgeAngle), -Math.sin(bridgeAngle)] }; }
export function clearingPines(clearing, bridgeAngle, rnd) {
  const { u, v } = clearingFrame(bridgeAngle), out = [];
  const spot = (lat, t) => ({ x: u[0] * t + v[0] * lat, z: u[1] * t + v[1] * lat });
  const add = (lat, t) => {
    const o = spot(lat, t);
    out.push({ ...o, y: terrainHeight(o.x, o.z) - 0.1, scale: 0.95 + 0.25 * rnd(), turn: rnd() * Math.PI, ring: "clearing" });
  };
  const { lat0, lat1, t0, t1 } = clearing;
  const sides = Math.max(3, Math.round((t1 - t0) / 3)), across = Math.max(3, Math.round((lat1 - lat0) / 3.2));
  for (const lat of [lat0 - CLEAR_OFF, lat1 + CLEAR_OFF]) for (let i = 0; i < sides; i++) add(lat + (lat < 0 ? -1 : 1) * 0.3 * rnd(), t0 + 1.2 + ((t1 - t0 - 1.2) * i) / (sides - 1));
  const n = across + 1, w = lat1 - lat0 + 2 * CLEAR_OFF;
  for (let i = 1; i <= n; i++) add(lat0 - CLEAR_OFF + (w * i) / (n + 1) + 0.3 * (rnd() - 0.5), t1 + CLEAR_OFF + 0.3 * rnd());
  return out;
}

// Low snowdrifts along the clearing edge (just outside it, between the trees; toward the bridge only on the river bank either side of
// the mouth): { x, z, y, rx, rz, h, yaw } in world space. rx runs along the edge.
export function clearingDrifts(clearing, bridgeAngle) {
  const { u, v } = clearingFrame(bridgeAngle), rnd = rng(SEED + 97), out = [];
  const { lat0, lat1, t0, t1 } = clearing, off = 0.8;
  const add = (lat, t, along) => { // along: 0 = the edge runs along t (west/east sides), 1 = along lat (south and north ends)
    const x = u[0] * t + v[0] * lat, z = u[1] * t + v[1] * lat;
    const d = along ? v : u; // the edge direction in the world; the drift's local x (rx) follows it
    out.push({ x, z, y: terrainHeight(x, z) - 0.05, rx: 1.3 + 0.5 * rnd(), rz: 0.7 + 0.2 * rnd(), h: 0.32 + 0.16 * rnd(), yaw: Math.atan2(-d[1], d[0]) });
  };
  for (const lat of [lat0 - off, lat1 + off]) for (let t = t0 + 3; t < t1; t += 3.1) add(lat, t, 0);
  for (let lat = lat0 + 1.5; lat <= lat1 - 1; lat += 3.2) add(lat, t1 + off, 1);
  for (const lat of [lat0 + 1.4, lat0 + 3.7, lat1 - 3.7, lat1 - 1.4]) add(lat, t0 - 0.35, 1); // the river bank either side of the bridge mouth
  return out;
}
// One drift: a flattened six-sided dome (18 triangles), white, flat shaded. Returns a snow buffer at the origin turned by yaw.
export function driftGeometry({ rx = 1.5, rz = 0.8, h = 0.4, yaw = 0 } = {}) {
  const g = newBuf(), N = 6, c = Math.cos(yaw), s = Math.sin(yaw), white = hex(PINE.snow);
  const P = (r, y, a) => { const lx = Math.sin(a) * rx * r, lz = Math.cos(a) * rz * r; return [lx * c + lz * s, y, -lx * s + lz * c]; };
  const ang = (i) => (i / N) * Math.PI * 2 + 0.3;
  const top = P(0, h, 0);
  for (let i = 0; i < N; i++) {
    const a0 = ang(i), a1 = ang(i + 1), k = 0.94 + 0.06 * (i % 2);
    const a = P(1, 0, a0), b = P(1, 0, a1), m0 = P(0.68, h * 0.72, a0), m1 = P(0.68, h * 0.72, a1);
    const out = [Math.sin((a0 + a1) / 2), 0.5, Math.cos((a0 + a1) / 2)];
    tri(g, a, m0, m1, shade(white, k), out); tri(g, a, m1, b, shade(white, k), out);
    tri(g, m0, top, m1, shade(white, 1.0), [0, 1, 0]);
  }
  return g;
}
export const nearClearing = (x, z, clearing, bridgeAngle, margin) => {
  const { u, v } = clearingFrame(bridgeAngle), t = x * u[0] + z * u[1], lat = x * v[0] + z * v[1];
  return lat > clearing.lat0 - margin && lat < clearing.lat1 + margin && t > clearing.t0 - margin && t < clearing.t1 + margin;
};

// T94: the hillside keeps its 27 nearest pines (was 35): the 8 farthest were dropped (about 800 tris) to pay for the snow mounds
const HILL_PINES = 2; // T107: 2 (T101: 6 (T96: 8; T94: 27; 35 before): the far hillside is thinned again to pay for the quest trees (460 tris)
const MID_PINES = 13; // T107: 13 (T96: 18; was 51): the cave and its path took the triangles
export function pinePlacements({ gateAngle = 0, bridgeAngle = Math.PI, clearing = null } = {}) {
  const rnd = rng(SEED + 41), out = [];
  const opt = { gateAngle, bridgeAngle };
  const ring = clearing ? clearingPines(clearing, bridgeAngle, rng(SEED + 89)) : [];
  const blocked = (x, z) => ring.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5) || (clearing && nearClearing(x, z, clearing, bridgeAngle, 3.5));
  const apart = (x, z, d) => out.some((p) => Math.hypot(p.x - x, p.z - z) < d);
  const put = (x, z, scale, ringName) => out.push({ x, z, y: terrainHeight(x, z) - 0.1, scale, turn: rnd() * Math.PI, ring: ringName });
  // zone 1, palisade huggers: 30 at r 32.6..34.4 (never inside the clamp edge), golden-ratio walk so they spread round the wall whatever the gaps
  let slot = 0;
  while (out.length < 30 && slot < 800) {
    const a = ((slot * 0.618033988 + rnd() * 0.02) % 1) * Math.PI * 2;
    slot++;
    const r = 32.6 + 1.8 * rnd(), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!freeSpot(x, z, { ...opt, hug: true }) || blocked(x, z) || apart(x, z, 4.6)) continue;
    put(x, z, 0.85 + 0.35 * rnd(), "perimeter");
  }
  // zone 2, mid-valley and riverbank woods: 52 at r 36..75 in clusters of 3..5 (scale 0.85..1.35), half of the clusters beside the river
  const centers = [];
  for (let i = 0; i < 16; i++) {
    for (let t = 0; t < 60; t++) {
      let x, z;
      if (i % 2 === 0) { x = (rnd() * 2 - 1) * 74; z = riverZ(x) + (rnd() < 0.5 ? -1 : 1) * (riverHalf(x) + 6 + 9 * rnd()); }
      else { const a = rnd() * Math.PI * 2, r = 38 + 34 * Math.sqrt(rnd()); x = Math.sin(a) * r; z = Math.cos(a) * r; }
      const r = Math.hypot(x, z);
      if (r < 38 || r > 73 || !freeSpot(x, z, opt) || blocked(x, z) || centers.some((c) => Math.hypot(c[0] - x, c[1] - z) < 9)) continue;
      centers.push([x, z]); break;
    }
  }
  let mid = 0;
  for (let pass = 0; pass < 12 && mid < MID_PINES; pass++) {
    for (const [cx, cz] of centers) {
      if (mid >= MID_PINES) break;
      for (let t = 0; t < 14; t++) { // one more tree round this cluster centre
        const a = rnd() * Math.PI * 2, d = 1.5 + 5 * Math.sqrt(rnd()), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d, r = Math.hypot(x, z);
        if (r < 36 || r > 75 || !freeSpot(x, z, opt) || blocked(x, z) || apart(x, z, 3.4)) continue;
        put(x, z, 0.85 + 0.5 * rnd(), "mid"); mid++; break;
      }
    }
  }
  // zone 3, hillside and cliff-base pines: 27 (T94) at r 75..105 in front of the mountain ring
  let hill = 0, tries = 0;
  while (hill < 35 && tries < 4000) {
    tries++;
    const a = rnd() * Math.PI * 2, r = 75 + 30 * rnd(), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!freeSpot(x, z, opt) || apart(x, z, 4.5)) continue;
    put(x, z, 1.1 + 0.6 * rnd(), "hill"); hill++;
  }
  const hills = out.filter((p) => p.ring === "hill").sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z)).slice(0, 35 - HILL_PINES);
  const kept = out.filter((p) => !hills.includes(p));
  kept.push(...ring);
  const gc = Math.cos(gateAngle), gs = Math.sin(gateAngle), cr = rng(SEED + 1071);
  for (const [lat, t] of CAVE_PINES) { // T107
    const x = lat * gc + t * gs, z = -lat * gs + t * gc;
    kept.push({ x, z, y: terrainHeight(x, z) - 0.1, scale: 0.95 + 0.25 * cr(), turn: cr() * Math.PI, ring: "cave" });
  }
  return kept;
}

// Every pine merged (world positions baked in). Returns { opaque, snow, tris, count, placements }.
export function allPinesGeometry(opts) {
  const spots = pinePlacements(opts);
  const opaque = newBuf(), snow = newBuf();
  let tris = 0;
  const addTo = (src, dst, x, y, z) => {
    const k0 = dst.positions.length / 3;
    for (let i = 0; i < src.positions.length; i += 3) dst.positions.push(src.positions[i] + x, src.positions[i + 1] + y, src.positions[i + 2] + z);
    for (let i = 0; i < src.normals.length; i++) dst.normals.push(src.normals[i]);
    for (let i = 0; i < src.colors.length; i++) dst.colors.push(src.colors[i]);
    for (let i = 0; i < src.indices.length; i++) dst.indices.push(src.indices[i] + k0);
  };
  const drifts = opts && opts.clearing ? clearingDrifts(opts.clearing, opts.bridgeAngle) : [];
  for (const d of drifts) { const g = driftGeometry(d); addTo(g, snow, d.x, d.y, d.z); tris += g.indices.length / 3; }
  for (const s of spots) {
    const g = treeGeometry({ sides: s.ring === "mid" || s.ring === "hill" ? 5 : 6, scale: s.scale, turn: s.turn, tone: 0.92 + 0.16 * ((Math.abs(s.x * 7 + s.z * 13) % 10) / 10) });
    for (const [src, dst] of [[g.opaque, opaque], [g.snow, snow]]) {
      const k0 = dst.positions.length / 3;
      for (let i = 0; i < src.positions.length; i += 3) dst.positions.push(src.positions[i] + s.x, src.positions[i + 1] + s.y, src.positions[i + 2] + s.z);
      for (let i = 0; i < src.normals.length; i++) dst.normals.push(src.normals[i]);
      for (let i = 0; i < src.colors.length; i++) dst.colors.push(src.colors[i]);
      for (let i = 0; i < src.indices.length; i++) dst.indices.push(src.indices[i] + k0);
    }
    tris += g.tris;
  }
  return { opaque, snow, tris, count: spots.length, placements: spots, drifts };
}
