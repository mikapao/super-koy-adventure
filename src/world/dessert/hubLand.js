// T134c: the dessert landscape round the hub, out to the horizon (pure geometry, no Babylon; tested in Node). Decor only: no colliders,
// all of it outside the walk clamp (clampR 35), merged into one mesh on matDessertOpaque (fogged: the far layers fade into the haze).
//   hubLandGeometry(hub) -> { geo, props, hills, tris, counts }
//   landHeight(hub, x, z) -> the ground's y there
// Layers:
//   - the ground: a faceted polar terrain from under the hub to r 200. Flat (the old biscuit plain, stream.y - 0.06) round the courtyard,
//     the stream and the portal; outside that, gentle rolling biscuit / sugar dunes that grow with distance and rise toward the edge.
//     Every facet takes a patch colour: biscuit with crumble, golden sugar sand and pink sugar sand patches near the hub; further out each
//     spoke direction (flow map) turns toward its world's ground (caramel west, marshmallow east, cupcake north-west, biscuit north-east,
//     lilac sugar north);
//   - near swells (r 62-90): low cream-topped mounds;
//   - the mid hills (T134b HILLS, r 108-120), now standing on the dunes;
//   - far props scattered from r 42 out, thinning with distance: gumdrops and wafer rocks near the courtyard (low: the camera swings out to
//     about r 46), candy canes, lollipops and cupcake mounds further out; spoke landmarks (caramel drops, marshmallow stacks, cupcakes,
//     biscuit pillars, giant canes) toward their worlds.
// The far range itself is painted in the sky (hubSky.js).
import { PALETTE, newGeo, tri, quad, UP, frustum, ball, stick, caneStick, prism } from "./kit.js";
import { polar } from "./hubPlan.js";

const C = PALETTE;
const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y, seed) { // 0..1 smooth value noise
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

export const LAND = {
  rings: [30, 36, 41, 47, 54, 62, 71, 81, 92, 104, 117, 131, 146, 162, 180, 200], // terrain ring radii (a fan under the hub inside the first)
  seg: 40,
  keep: { hub: 38, stream: 6, portal: 6 },   // flat this far round the courtyard (r), the stream (past its edge), the portal pad
  ramp: 28,                                   // metres over which the dunes rise from the flat
  dune: { a0: 1.6, a1: 5.2, far: 7 },          // dune height near (r 50) / out (r 120); the far rise toward r 200
  props: { n: 95, minR: 42, tallR: 52, lowH: 1.3, corridorX: 13, corridorZ: -27, seed: 5150 },
};
// The ground sets: near the hub, and the spoke worlds (flow map bearings: 0 = east, 90 = north)
const HUB_GROUND = ["biscuit", "biscuit", "graham", "caramelL", "biscuit", "meadow"];
const SPOKE_GROUND = [
  { bearing: 191, cols: ["caramelL", "caramel", "biscuit"], kind: "caramel" },  // S1 Caramel Riverbank (west)
  { bearing: -11, cols: ["meadow", "marsh", "lavB"], kind: "marsh" },           // S2 Marshmallow Meadow (east)
  { bearing: 149, cols: ["waferB", "van", "grahamD"], kind: "cupcake" },        // S3 Cupcake Cliffs (north-west)
  { bearing: 31, cols: ["graham", "aged", "grahamD"], kind: "ruin" },           // S4 Crumbly Biscuit Ruins (north-east)
  { bearing: 90, cols: ["lavB", "meadow", "biscuit"], kind: "cane" },           // S5 Candy Cane Sky-Bridge (north)
];

/** How far (x, z) is outside the hub's flat zone (<= 0 inside: the courtyard, the stream with its banks, the portal pad). */
export function keepOut(hub, x, z) {
  const S = hub.stream, P = hub.portal, K = LAND.keep;
  const hw = S.w / 2, zc = (S.z0 + S.z1) / 2, R = (S.z1 - S.z0) / 2;
  const dStream = Math.hypot(Math.max(Math.abs(x) - hw, 0), z - zc) - R;
  return Math.min(Math.hypot(x, z) - K.hub, dStream - K.stream, Math.hypot(x - P.x, z - P.z) - P.r - K.portal);
}
/** The ground height at (x, z). */
export function landHeight(hub, x, z) {
  const base = hub.stream.y - 0.06, k = keepOut(hub, x, z);
  if (k <= 0) return base;
  const r = Math.hypot(x, z), D = LAND.dune;
  const n = 0.45 * noise2(x / 34, z / 34, 71) + 0.35 * noise2(x / 15 + 3.1, z / 15 - 1.7, 72) + 0.2 * (0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.045));
  const amp = D.a0 + (D.a1 - D.a0) * smooth((r - 50) / 70);
  return base + smooth(k / LAND.ramp) * (amp * n + D.far * smooth((r - 140) / 60));
}

// The patch colour of a ground facet at (x, z).
function groundColour(x, z) {
  const r = Math.hypot(x, z), b = Math.atan2(z, x) / DEG;
  const sp = SPOKE_GROUND.map((s) => ({ s, d: angDiff(b, s.bearing) })).sort((p, q) => p.d - q.d)[0];
  const patch = noise2(x / 20, z / 20, 91), pick = (cols) => cols[Math.min(cols.length - 1, Math.floor(patch * patch * cols.length * 1.35))];
  const spoke = smooth((r - 62) / 40) * smooth((40 - sp.d) / 22) + 0.35 * (noise2(x / 45, z / 45, 93) - 0.5);
  return C[pick(spoke > 0.45 ? sp.s.cols : HUB_GROUND)];
}

/** May a far prop of radius rr stand at (x, z)? Outside the clamp, off the stream / portal flat edge, out of the camera corridor south. */
export function propClear(hub, x, z, rr, tall) {
  const L = LAND.props, r = Math.hypot(x, z);
  if (r - rr < (tall ? L.tallR : L.minR)) return false;
  if (r - rr <= hub.H.clampR + 3) return false;
  if (keepOut(hub, x, z) < rr + 1.5) return false;
  if (Math.abs(x) < L.corridorX + rr && z < L.corridorZ) return false; // the bridge / portal: the camera stands back there
  return true;
}

// ---- the far props (each writes into g, its foot at y; returns nothing) ----
const PROP = {
  gumdrop(g, x, y, z, s, rnd) {
    const cc = C[["limeB", "magB", "straw", "lemon", "mint", "lavB"][Math.floor(rnd() * 6)]];
    frustum(g, x, z, 0.62 * s, 0.38 * s, y - 0.1, y + 0.7 * s, 6, cc, { top: cc, rot: rnd() * 60 });
  },
  waferRock(g, x, y, z, s, rnd) {
    const a = rnd() * Math.PI, w = s / 2, F = [[-w, -w * 0.8], [w, -w * 0.6], [w * 0.8, w], [-w * 0.9, w * 0.7]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]);
    prism(g, F, y - 0.15, y + 0.45 * s, C.waferL, C.waferTan);
  },
  cane(g, x, y, z, s, rnd) {
    const h = 2.8 * s, t = 0.2 * s, a = rnd() * 2 * Math.PI, ox = Math.cos(a) * 0.55 * s, oz = Math.sin(a) * 0.55 * s, cols = [C.caneR, C.pepW];
    caneStick(g, [x, y - 0.1, z], [x, y + h, z], t, cols, h / 5, 3);
    stick(g, [x, y + h, z], [x + ox * 0.5, y + h + 0.42 * s, z + oz * 0.5], t, C.pepW, 3);
    stick(g, [x + ox * 0.5, y + h + 0.42 * s, z + oz * 0.5], [x + ox, y + h + 0.1 * s, z + oz], t, C.caneR, 3);
    stick(g, [x + ox, y + h + 0.1 * s, z + oz], [x + ox, y + h - 0.35 * s, z + oz], t, C.pepW, 3);
  },
  lollipop(g, x, y, z, s, rnd) {
    const h = 2.4 * s, R = 0.85 * s, cy = y + h + R * 0.8, yaw = rnd() * Math.PI, n = 8, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const colA = C[["straw", "mint", "lemon", "lavB"][Math.floor(rnd() * 4)]], colB = C.pepW;
    stick(g, [x, y - 0.1, z], [x, cy, z], 0.12 * s, C.stick, 3);
    const P = (k, d) => { const a = (k * 2 * Math.PI) / n; return [x + Math.cos(a) * R * cs + d * sn, cy + Math.sin(a) * R, z - Math.cos(a) * R * sn + d * cs]; };
    const hz = 0.1 * s;
    for (const d of [hz, -hz]) for (let k = 0; k < n; k++) tri(g, [x + d * sn, cy, z + d * cs], P(k, d), P(k + 1, d), k % 2 ? colB : colA, [sn * d, 0, cs * d]);
    for (let k = 0; k < n; k++) { const m = P(k + 0.5, 0); quad(g, P(k, -hz), P(k + 1, -hz), P(k + 1, hz), P(k, hz), colA, [m[0] - x, m[1] - cy, m[2] - z]); }
  },
  cupcake(g, x, y, z, s, rnd) {
    const top = C[["straw", "mint", "van", "meadow"][Math.floor(rnd() * 4)]], rot = rnd() * 45;
    frustum(g, x, z, 0.75 * s, 1.0 * s, y - 0.1, y + 0.9 * s, 6, C.waferB, { alt: [C.waferB, C.waferTan], rot });
    ball(g, x, y + 0.9 * s, z, 1.04 * s, 6, top, { sy: 0.75, half: true });
    ball(g, x, y + 1.72 * s, z, 0.22 * s, 4, C.cherry);
  },
  caramelDrop(g, x, y, z, s, rnd) { // a caramel drop (S1): a squat faceted drop with a pale gloss cap
    frustum(g, x, z, 0.9 * s, 0.55 * s, y - 0.1, y + 0.8 * s, 7, C.caramel, { rot: rnd() * 50 });
    frustum(g, x, z, 0.55 * s, 0.05 * s, y + 0.8 * s, y + 1.5 * s, 7, C.caramelL, { rot: rnd() * 50 });
  },
  marshStack(g, x, y, z, s, rnd) { // stacked marshmallows (S2)
    const rot = rnd() * 60;
    frustum(g, x, z, 0.8 * s, 0.8 * s, y - 0.1, y + 1.0 * s, 6, C.marsh, { top: C.marsh, rot });
    frustum(g, x + 0.15 * s, z, 0.65 * s, 0.65 * s, y + 1.0 * s, y + 1.85 * s, 6, C.meadow, { top: C.meadow, rot: rot + 20 });
  },
  pillar(g, x, y, z, s, rnd) { // a broken biscuit pillar (S4) with a peppermint on its foot
    const rot = rnd() * 90, h = (1.8 + rnd() * 1.4) * s;
    frustum(g, x, z, 0.62 * s, 0.5 * s, y - 0.1, y + h, 4, C.graham, { top: C.aged, rot });
    frustum(g, x + 0.9 * s, z + 0.3 * s, 0.32 * s, 0.32 * s, y - 0.05, y + 0.16 * s, 6, C.pepR, { top: C.pepW, rot });
  },
};
const LOW = new Set(["gumdrop", "waferRock"]);
const SPOKE_PROPS = { caramel: "caramelDrop", marsh: "marshStack", cupcake: "cupcake", ruin: "pillar", cane: "cane" };
const RADIUS = { gumdrop: 0.62, waferRock: 0.6, cane: 0.75, lollipop: 0.9, cupcake: 1.0, caramelDrop: 0.9, marshStack: 0.9, pillar: 1.1 };

// T134b: the mid hills round the horizon (were in hubGeo.js; T134c: standing on the dunes): bearing, r, base radius, height, x stretch
export const HILLS = [
  { b: 8, r: 112, R: 22, H: 15, sx: 1.3 }, { b: 40, r: 120, R: 16, H: 10, sx: 1.0 }, { b: 70, r: 108, R: 24, H: 19, sx: 1.2 }, { b: 104, r: 118, R: 18, H: 12, sx: 1.4 },
  { b: 140, r: 110, R: 22, H: 16, sx: 1.1 }, { b: 172, r: 117, R: 15, H: 9, sx: 1.3 }, { b: 205, r: 112, R: 20, H: 14, sx: 1.0 }, { b: 236, r: 118, R: 17, H: 11, sx: 1.2 },
  { b: 300, r: 115, R: 19, H: 13, sx: 1.3 }, { b: 330, r: 108, R: 23, H: 17, sx: 1.0 },
];
// The near swells (cream-topped mounds, r 62-90): [bearing, r, R (base radius), H, colour]
export const SWELLS = [
  [8, 66, 9, 3.6, "pista"], [52, 78, 11, 4.4, "meadow"], [118, 70, 8, 3.2, "caramelL"], [165, 84, 12, 5.0, "lavB"],
  [208, 72, 10, 3.8, "meadow"], [238, 86, 11, 4.6, "biscuit"], [318, 74, 10, 4.0, "mint"], [342, 88, 12, 5.2, "caramelL"],
];

/** The landscape. */
export function hubLandGeometry(hub) {
  const counts = {}, g = newGeo(counts);
  // ---- the ground ----
  g.part = "terrain";
  const R = LAND.rings, n = LAND.seg;
  const vert = (ri, k) => { // ring ri (staggered half a segment every other ring), corner k
    const a = ((k + (ri % 2) * 0.5) * 360) / n, p = polar(R[ri], a);
    return [p.x, landHeight(hub, p.x, p.z), p.z];
  };
  const base = hub.stream.y - 0.06;
  for (let k = 0; k < n; k++) { const a = vert(0, k), b = vert(0, k + 1); tri(g, [0, base, 0], a, b, C.biscuit, UP); }
  for (let ri = 0; ri < R.length - 1; ri++) for (let k = 0; k < n; k++) {
    const odd = ri % 2, a0 = vert(ri, k), a1 = vert(ri, k + 1), b0 = vert(ri + 1, k), b1 = vert(ri + 1, k + 1);
    // the outer ring is turned half a segment: its corner k sits between the inner corners k and k + 1 (odd) or k - 1 and k (even)
    const T = odd ? [[a0, a1, b1], [a0, b1, b0]] : [[a0, a1, b0], [a1, b1, b0]];
    for (const [p, q, s] of T) tri(g, p, q, s, groundColour((p[0] + q[0] + s[0]) / 3, (p[2] + q[2] + s[2]) / 3), UP);
  }

  // ---- the near swells and the mid hills (on the dunes) ----
  g.part = "hills";
  const mound = (c, Rb, Hh, cc, i, sx = 1, nn = 7) => {
    const y0 = landHeight(hub, c.x, c.z) - 1.2;
    const ringAt = (rr, y, turn) => Array.from({ length: nn }, (_, k) => { const q = polar(rr * (0.9 + 0.2 * (((k + i) * 5) % 7) / 6), turn + (k * 360) / nn + i * 13); return [c.x + q.x * sx, y, c.z + q.z]; });
    const b0 = ringAt(Rb, y0, 0), mid = ringAt(Rb * 0.62, y0 + Hh * 0.55, 180 / nn), top = ringAt(Rb * 0.24, y0 + Hh, 0);
    const ctr = [c.x, y0 + Hh * 0.4, c.z], o = (p, q) => [(p[0] + q[0]) / 2 - ctr[0], (p[1] + q[1]) / 2 - ctr[1], (p[2] + q[2]) / 2 - ctr[2]];
    for (let k = 0; k < nn; k++) {
      const k1 = (k + 1) % nn;
      tri(g, b0[k], b0[k1], mid[k], cc, o(b0[k], mid[k]));
      tri(g, mid[k], b0[k1], mid[k1], cc, o(b0[k1], mid[k]));
      tri(g, mid[k], mid[k1], top[k1], cc, o(mid[k], top[k1]));
      tri(g, mid[k], top[k1], top[k], cc, o(mid[k], top[k]));
      tri(g, [c.x, y0 + Hh + 0.3, c.z], top[k], top[k1], C.frost, UP);
    }
    return { x: c.x, z: c.z, r: Rb * 1.1 * sx, y0, h: Hh };
  };
  const hills = [];
  SWELLS.forEach(([b, r, Rb, Hh, cc], i) => hills.push(mound(polar(r, b), Rb, Hh, C[cc], i + 3)));
  HILLS.forEach((h, i) => { const cols = [C.meadow, C.lavB, C.pista, C.caramelL, C.mint]; hills.push(mound(polar(h.r, h.b), h.R, h.H, cols[i % cols.length], i, h.sx)); });

  // ---- the far props ----
  g.part = "props";
  const L = LAND.props, rnd = rng(L.seed), props = [];
  for (let i = 0; i < L.n * 6 && props.length < L.n; i++) {
    const r = L.minR + Math.min(125, -Math.log(1 - rnd() * 0.999) * 34), b = rnd() * 360, p = polar(r, b);
    const sp = SPOKE_GROUND.map((s) => ({ s, d: angDiff(b, s.bearing) })).sort((q, w) => q.d - w.d)[0];
    let kind;
    if (r < L.tallR + 2) kind = rnd() < 0.6 ? "gumdrop" : "waferRock";
    else if (r > 66 && sp.d < 26 && rnd() < 0.7) kind = SPOKE_PROPS[sp.s.kind];
    else { const u = rnd(); kind = u < 0.2 ? "gumdrop" : u < 0.32 ? "waferRock" : u < 0.55 ? "cane" : u < 0.8 ? "lollipop" : "cupcake"; }
    const s = (LOW.has(kind) ? 0.9 + rnd() * 0.7 : 0.9 + rnd() * 0.5) * (1 + Math.max(0, r - 60) / 45); // far props are bigger (they read)
    const rr = RADIUS[kind] * s, tall = !LOW.has(kind);
    if (LOW.has(kind) && r < L.tallR && 0.7 * s > L.lowH) continue;
    if (!propClear(hub, p.x, p.z, rr, tall)) continue;
    if (props.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + rr + 1.2)) continue;
    if (hills.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < h.r + rr)) continue;
    const y = landHeight(hub, p.x, p.z);
    PROP[kind](g, p.x, y, p.z, s, rnd);
    props.push({ kind, x: p.x, z: p.z, y, r: rr, s, tall });
  }
  return { geo: g, props, hills, tris: g.indices.length / 3, counts };
}
