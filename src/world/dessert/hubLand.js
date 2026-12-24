// T134c: the dessert landscape round the hub, out to the horizon (pure geometry, no Babylon; tested in Node). Decor only: no colliders,
// all of it outside the walk clamp (clampR 35), merged into one mesh on matDessertOpaque (fogged: the far layers fade into the haze).
//   hubLandGeometry(hub) -> { geo, props, hills, dropped (T134e: the facets left out over the water), tris, counts }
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
// T134e: the chocolate river (riverOf, hubRiverGeometry, at the end of this file) winds from a waterfall in the west under the bridge and
// out east past the land's edge; landHeight / keepOut follow its whole line (flat banks, a bed under the water), the polar facets over
// the water away from the bridge are left out (facetOverWater: the river's valley ribbon lies there), hills and far props keep clear.
import { PALETTE, newGeo, tri, quad, UP, frustum, ball, stick, caneStick, prism, slab, drips, FLAT_UV } from "./kit.js";
import { polar } from "./hubPlan.js";
import { GLAZE } from "./hubDecor.js"; // T134e: the river's flow uvs
import { ROCK } from "./rockTex.js"; // T134g: the rocky banks (world-scale uvs, one repeat per ROCK.m metres)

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

/** How far (x, z) is outside the hub's flat zone (<= 0 inside: the courtyard, the river with its banks, the portal pad). */
export function keepOut(hub, x, z) { return landAt(hub, x, z).k; }
// T134e: the flat-zone distance k, the river's nearest centreline point nr and u (metres past the water edge; < 0 in the water)
function landAt(hub, x, z) {
  const P = hub.portal, K = LAND.keep, R = riverOf(hub), nr = R.nearest(x, z), u = nr.d - R.hwAt(nr.s);
  return { k: Math.min(Math.hypot(x, z) - K.hub, u - K.stream, Math.hypot(x - P.x, z - P.z) - P.r - K.portal), u, nr, R };
}
/** The ground height at (x, z). T134e: under the river (away from the bridge's flat plain) the bed dips well under the water. */
export function landHeight(hub, x, z) {
  const base = hub.stream.y - 0.06, { k, u, nr, R } = landAt(hub, x, z);
  let y = base;
  if (k > 0) {
    const r = Math.hypot(x, z), D = LAND.dune;
    const n = 0.45 * noise2(x / 34, z / 34, 71) + 0.35 * noise2(x / 15 + 3.1, z / 15 - 1.7, 72) + 0.2 * (0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.045));
    const amp = D.a0 + (D.a1 - D.a0) * smooth((r - 50) / 70);
    y = base + smooth(k / LAND.ramp) * (amp * n + D.far * smooth((r - 140) / 60));
  }
  if (u < 2) { const f = R.wetAt(nr); if (f > 0) y -= f * RIVER.bed * smooth((2 - u) / 4); }
  return y;
}

/** T142: the drawn terrain's height at (x, z): the polar facet under it (the rings staggered as hubLandGeometry draws them; between the ring
 *  points the drawn facets and landHeight differ by up to a metre on the dunes, so props stand on this one). */
export function landDrawnAt(hub, x, z) {
  const R = LAND.rings, n = LAND.seg, r = Math.hypot(x, z), deg = ((Math.atan2(z, x) * 180) / Math.PI + 360) % 360;
  const vert = (ri, k) => { const p = polar(R[ri], ((k + (ri % 2) * 0.5) * 360) / n); return [p.x, landHeight(hub, p.x, p.z), p.z]; };
  const inTri = (A, B, C) => { const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (Math.abs(d) < 1e-12) return null; const u = ((x - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (z - A[2])) / d, v = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d; return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v : null; };
  if (r < R[0]) { const k0 = Math.floor((deg * n) / 360); for (let k = k0 - 1; k <= k0 + 1; k++) { const y = inTri([0, hub.stream.y - 0.06, 0], vert(0, k), vert(0, k + 1)); if (y !== null) return y; } return landHeight(hub, x, z); }
  let ri = 0; while (ri < R.length - 2 && R[ri + 1] <= r) ri++;
  const k0 = Math.floor((deg * n) / 360);
  for (let k = k0 - 2; k <= k0 + 1; k++) {
    const a0 = vert(ri, k), a1 = vert(ri, k + 1), b0 = vert(ri + 1, k), b1 = vert(ri + 1, k + 1);
    for (const [P, Q, S] of ri % 2 ? [[a0, a1, b1], [a0, b1, b0]] : [[a0, a1, b0], [a1, b1, b0]]) { const y = inTri(P, Q, S); if (y !== null) return y; }
  }
  return landHeight(hub, x, z);
}
const landLow = (hub, x, z, rr) => { let y = landDrawnAt(hub, x, z); for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI; y = Math.min(y, landDrawnAt(hub, x + Math.cos(a) * rr, z + Math.sin(a) * rr)); } return y; };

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
  if (inCliff(hub, x, z, rr + 2)) return false; // T134e: the waterfall's cake cliff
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
  const base = hub.stream.y - 0.06, dropped = [];
  for (let k = 0; k < n; k++) { const a = vert(0, k), b = vert(0, k + 1); tri(g, [0, base, 0], a, b, C.biscuit, UP); }
  for (let ri = 0; ri < R.length - 1; ri++) for (let k = 0; k < n; k++) {
    const odd = ri % 2, a0 = vert(ri, k), a1 = vert(ri, k + 1), b0 = vert(ri + 1, k), b1 = vert(ri + 1, k + 1);
    // the outer ring is turned half a segment: its corner k sits between the inner corners k and k + 1 (odd) or k - 1 and k (even)
    const T = odd ? [[a0, a1, b1], [a0, b1, b0]] : [[a0, a1, b0], [a1, b1, b0]];
    for (const [p, q, s] of T) {
      if (facetOverWater(hub, p, q, s)) { dropped.push([p, q, s]); continue; } // T134e: the river's valley ribbon lies here
      tri(g, p, q, s, groundColour((p[0] + q[0] + s[0]) / 3, (p[2] + q[2] + s[2]) / 3), UP);
    }
  }

  // ---- the near swells and the mid hills (on the dunes) ----
  g.part = "hills";
  const mound = (c, Rb, Hh, cc, i, sx = 1, nn = 7) => {
    const y0 = Math.min(landHeight(hub, c.x, c.z) - 1.2, landLow(hub, c.x, c.z, Rb * 1.1 * sx) - 0.3); // (T142: its base ring under the drawn ground all round)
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
  SWELLS.forEach(([b, r, Rb, Hh, cc], i) => hills.push(mound(clearOfRiver(hub, polar(r, b), Rb * 1.1), Rb, Hh, C[cc], i + 3)));
  HILLS.forEach((h, i) => { const cols = [C.meadow, C.lavB, C.pista, C.caramelL, C.mint]; hills.push(mound(clearOfRiver(hub, polar(h.r, h.b), h.R * 1.1 * h.sx), h.R, h.H, cols[i % cols.length], i, h.sx)); });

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
    const y = landLow(hub, p.x, p.z, rr * 0.85); // (T142: on the drawn facets' lowest point under its foot: on a slope its low side hung in the air)
    PROP[kind](g, p.x, y, p.z, s, rnd);
    props.push({ kind, x: p.x, z: p.z, y, r: rr, s, tall });
  }
  return { geo: g, props, hills, dropped, tris: g.indices.length / 3, counts };
}
// T134e: a swell or hill (centre c, footprint radius rr) moved straight away from the river (and the waterfall's cliff) until it clears them
function clearOfRiver(hub, c, rr) {
  const R = riverOf(hub), p = { x: c.x, z: c.z };
  for (let it = 0; it < 12; it++) {
    const nr = R.nearest(p.x, p.z), need = rr + R.hwAt(nr.s) + LAND.keep.stream + 2 - nr.d;
    const cf = cliffFrame(hub), needC = cf ? rr + cf.r + 3 - Math.hypot(p.x - cf.centre.x, p.z - cf.centre.z) : 0;
    if (need <= 0 && needC <= 0) break;
    const [fx, fz, m] = need > 0 ? [p.x - nr.x, p.z - nr.z, need] : [p.x - cf.centre.x, p.z - cf.centre.z, needC];
    const l = Math.hypot(fx, fz) || 1;
    p.x += (fx / l) * (m + 0.5); p.z += (fz / l) * (m + 0.5);
  }
  return p;
}

// ======================================================================================================================================
// T134e: the chocolate river. A long winding river (hub.stream.path: control points from the waterfall in the west to past the land's
// edge in the east, a centripetal Catmull-Rom curve through them) that passes under the waffle bridge and runs out to the horizon.
//   riverOf(hub)            -> the river's centreline and its queries (cached per stream object):
//                              { pts: [{ x, z, s }], len, sB, zB (where it crosses x = 0, under the bridge), sFace (the waterfall's cliff
//                              face), hwAt(s) (half width of the water), at(s) -> { x, z, tx, tz }, nearest(x, z) -> { d, s, side, x, z },
//                              distB(x, z) (straight from the bridge point), wetAt(nr) (0..1: the bed dips and the land facets over the
//                              water drop out away from the bridge) }
//   hubRiverGeometry(hub)   -> { geo (opaque: banks, the valley ribbon, the cliff, rocks, bank props), glaze (the water, swirl streaks,
//                              rapids, the waterfall, the foam ring; flow uvs), rock (T134g: the rocky banks near the bridge, painted
//                              rock uvs), tris, counts, sections, falls, props, boulders }
// The water is one flat glaze ribbon at stream.y (u = -(arc length) * k: the glaze scroll runs downstream round the bends; the outside of
// a bend is stretched, so it flows a little faster there). Near the bridge the banks are rock cliffs (T134g, the owner's key art: the
// painted bulging-rock texture on the cliff, the top and the slope down to the plain, a darker wet foot, and a row of chunky rounded
// boulders along the waterline); further out they turn into low sugar-sand / crumble banks and a wide valley
// ribbon (out to RIVER.out past the water edge) that follows landHeight a little low: the coarse polar terrain facets near the water are
// dropped there (hubLandGeometry), the ribbon covers their place and tucks under the facets that stay.
export const BANK = { top: -1.45, jag: 0.36, layer: 0.42, cream: 0.14, lip: 0.18, shelf: 1.0, toe: 2.5 }; // T134b (was in hubGeo.js)
// T134g: the boulders along the waterline near the bridge (both banks, up and down stream): from `from` to `to` metres (arc) from the
// bridge, radius r, height above the water h, centre `inset` (of r) out over the water (they sit against the cliff foot), every one a
// 6-sided faceted pebble (30 tris); `skip` = the chance of a gap; clear of the bridge deck (|x| >= bridgeX + r), the jetty and the
// stepping-stone gumdrops
export const BOULDERS = { from: 3.2, to: 27, r: [0.42, 0.78], h: [0.42, 0.85], inset: 0.3, skip: 0.16, bridgeX: 2.9, seed: 7310, sides: 6 };
export const RIVER = {
  sample: 1,                   // centreline query samples (m)
  step: { near: 4, falls: 6, far: 12 }, // ribbon sections: every 4 m within 60 m of the bridge, 6 m round the falls, 12 m further out
  lock: [14, 22],              // the width is stream.w within 14 m (arc) of the bridge, free again 22 m further
  outs: [24, 10],              // the valley columns grow out from 24 m (straight from the bridge point) over 10 m
  wet: [42, 54],               // the bed dips / the polar facets over the water drop from 42 to 54 m
  style: [38, 58],             // rock cliff banks (near; T134b-e: wafer-cake cliffs) -> sugar-sand banks (far)
  rockEdge: 0.8,               // T134g: the banks are rock while the style blend t < 0.5; the edge at the water (cliff) stays rock to t 0.8
  out: [11, 21, 36],           // the valley columns past the water edge (m)
  drop: 0.15,                  // the valley ribbon lies this much under landHeight (the kept polar facets cover it)
  bed: 1.8,                    // the bed's dip under the water (away from the bridge)
  cover: 2.5,                  // a polar facet within the water's half width + this of the centreline drops out
  edge: 0.3,                   // the water runs this far under the banks
  streaks: 12, wMin: 3.6,
};
const RIVERS = new WeakMap();
const bell = (x) => { const t = 1 - x * x; return t > 0 ? t * t : 0; };
function crPoint(p0, p1, p2, p3, t) { // centripetal Catmull-Rom (no loops or overshoot at uneven spacing)
  const d = (p, q) => Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
  const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), tt = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => [((tb - tt) * a[0] + (tt - ta) * b[0]) / (tb - ta), ((tb - tt) * a[1] + (tt - ta) * b[1]) / (tb - ta)];
  const A1 = L(p0, p1, 0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
/** The river's centreline and its queries (see above). */
export function riverOf(hub) {
  const S = hub.stream;
  let R = RIVERS.get(S);
  if (R) return R;
  const C = S.path, n = C.length, mir = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const P = [mir(C[0], C[1]), ...C, mir(C[n - 1], C[n - 2])], fine = [];
  for (let i = 1; i < P.length - 2; i++) {
    const k = Math.max(4, Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / 0.25));
    for (let j = 0; j < k; j++) fine.push(crPoint(P[i - 1], P[i], P[i + 1], P[i + 2], j / k));
  }
  fine.push(C[n - 1]);
  // even samples every RIVER.sample metres of arc
  const cum = [0]; for (let i = 1; i < fine.length; i++) cum.push(cum[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const len = cum[cum.length - 1], pts = [];
  for (let s = 0, j = 0; ; s = Math.min(len, s + RIVER.sample)) {
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    pts.push({ x: fine[j][0] + (fine[j + 1][0] - fine[j][0]) * f, z: fine[j][1] + (fine[j + 1][1] - fine[j][1]) * f, s });
    if (s >= len) break;
  }
  const at = (s) => {
    s = Math.max(0, Math.min(len, s));
    const i = Math.min(pts.length - 2, Math.floor(s / RIVER.sample)), a = pts[i], b = pts[i + 1], f = (s - a.s) / Math.max(1e-9, b.s - a.s);
    const i0 = Math.max(0, i - 2), i1 = Math.min(pts.length - 1, i + 3), tx = pts[i1].x - pts[i0].x, tz = pts[i1].z - pts[i0].z, tl = Math.hypot(tx, tz);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: tx / tl, tz: tz / tl };
  };
  const nearest = (x, z) => {
    let best = Infinity, bi = 0, bt = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const ex = x - a.x, ez = z - a.z;
      if (ex * ex + ez * ez > best + 4 * l2 + 4) continue; // far from this sample (cheap reject)
      const t = l2 > 0 ? Math.max(0, Math.min(1, (ex * dx + ez * dz) / l2)) : 0, qx = ex - dx * t, qz = ez - dz * t, d2 = qx * qx + qz * qz;
      if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    const a = pts[bi], b = pts[bi + 1], px = a.x + (b.x - a.x) * bt, pz = a.z + (b.z - a.z) * bt;
    const side = Math.sign((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) || 1; // +1 = left of the flow
    return { d: Math.sqrt(best), s: a.s + (b.s - a.s) * bt, side, x: px, z: pz };
  };
  // the bridge crossing (x = 0)
  let sB = 0, zB = 0;
  for (let i = 0; i < pts.length - 1; i++) if (pts[i].x <= 0 && pts[i + 1].x > 0) { const f = -pts[i].x / (pts[i + 1].x - pts[i].x); sB = pts[i].s + f * (pts[i + 1].s - pts[i].s); zB = pts[i].z + f * (pts[i + 1].z - pts[i].z); break; }
  const F = S.falls || null, sFace = F ? F.s : -1e9;
  const hwAt = (s) => {
    const base = S.w / 2, v = S.wVar ?? 1;
    let h = base + v * (0.6 * Math.sin((2 * Math.PI * s) / 83 + 0.7) + 0.4 * Math.sin((2 * Math.PI * s) / 31 + 2.1));
    for (const r of S.rapids || []) h -= 1.4 * bell((s - (sB + r)) / 12); // the narrows (rapids)
    h = base + (h - base) * smooth((Math.abs(s - sB) - RIVER.lock[0]) / RIVER.lock[1]); // the old stream's width under the bridge
    if (F) h = F.pool + (h - F.pool) * smooth((s - sFace - 2) / 34); // the plunge pool at the waterfall
    return Math.max(RIVER.wMin, h);
  };
  const distB = (x, z) => Math.hypot(x, z - zB);
  const wetAt = (nr) => smooth((distB(nr.x, nr.z) - RIVER.wet[0]) / (RIVER.wet[1] - RIVER.wet[0])) * smooth((nr.s - (sFace - 6)) / 4);
  R = { pts, len, sB, zB, sFace, falls: F, hwAt, at, nearest, distB, wetAt };
  RIVERS.set(S, R);
  return R;
}

/** The waterfall's cliff frame: local (a across, b into the cliff, upstream) -> world [x, z]; null without falls. */
export function cliffFrame(hub) {
  const R = riverOf(hub), F = R.falls;
  if (!F) return null;
  const o = R.at(R.sFace), lat = [-o.tz, o.tx]; // left of the flow
  const W = (a, b) => [o.x + lat[0] * a - o.tx * b, o.z + lat[1] * a - o.tz * b];
  const c = W(0, F.cliff.d / 2);
  return { o, lat, fwd: [o.tx, o.tz], W, centre: { x: c[0], z: c[1] }, r: Math.hypot(F.cliff.w / 2, F.cliff.d / 2) };
}
function inCliff(hub, x, z, pad) {
  const cf = cliffFrame(hub);
  return !!cf && Math.hypot(x - cf.centre.x, z - cf.centre.z) < cf.r + pad;
}

// 2D distance from point p to triangle (a, b, c) ([x, z]); 0 inside
function pointTriDist(p, a, b, c) {
  const cr = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  const d1 = cr(a, b, p), d2 = cr(b, c, p), d3 = cr(c, a, p);
  if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return 0;
  const seg = (u, v) => { const dx = v[0] - u[0], dz = v[1] - u[1], l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dz) / l2)); return Math.hypot(p[0] - u[0] - dx * t, p[1] - u[1] - dz * t); };
  return Math.min(seg(a, b), seg(b, c), seg(c, a));
}
/** True when a polar terrain facet ([x, y, z] corners) lies over the water away from the bridge: hubLandGeometry leaves it out. */
export function facetOverWater(hub, A, B, Cc) {
  const R = riverOf(hub), cx = (A[0] + B[0] + Cc[0]) / 3, cz = (A[2] + B[2] + Cc[2]) / 3;
  if (R.wetAt(R.nearest(cx, cz)) <= 0) return false;
  const rad = Math.max(...[A, B, Cc].map((p) => Math.hypot(p[0] - cx, p[2] - cz)));
  const a = [A[0], A[2]], b = [B[0], B[2]], c = [Cc[0], Cc[2]];
  for (const q of R.pts) {
    if (q.s < R.sFace - 4) continue;
    const reach = R.hwAt(q.s) + RIVER.cover;
    if (Math.hypot(q.x - cx, q.z - cz) > rad + reach) continue;
    if (pointTriDist([q.x, q.z], a, b, c) < reach) return true;
  }
  return false;
}

/** The arc positions (m) of the river ribbon's sections (T145: shared with riverMist.js, whose overlay follows the same chords). */
export function riverStations(hub) {
  const R = riverOf(hub), F = R.falls, s0 = F ? Math.max(0, R.sFace - 32) : 0, ss = [];
  for (let s = s0; s < R.len - 0.5;) {
    ss.push(s);
    const p = R.at(s), dB = R.distB(p.x, p.z);
    s += dB < 60 ? RIVER.step.near : F && Math.abs(s - R.sFace) < 24 ? RIVER.step.falls : RIVER.step.far;
  }
  ss.push(R.len);
  return ss;
}

/** The river's geometry (see above). */
export function hubRiverGeometry(hub) {
  const R = riverOf(hub), S = hub.stream, yW = S.y, base = S.y - 0.06, counts = {};
  const g = newGeo(counts), glaze = newGeo(counts, { uv: true }), rock = newGeo(counts, { uv: true });
  const kS = GLAZE.k.stream, V = GLAZE.v;
  // a glaze quad with its own uvs (each corner array -> its uv)
  const uvQuad = (a, b, c, d, uv, colour, want = UP) => { const m = new Map([[a, uv[0]], [b, uv[1]], [c, uv[2]], [d, uv[3]]]); glaze.uvAt = (q) => m.get(q) || FLAT_UV; quad(glaze, a, b, c, d, colour, want); glaze.uvAt = null; };
  const uvTri = (a, b, c, uv, colour, want = UP) => { const m = new Map([[a, uv[0]], [b, uv[1]], [c, uv[2]]]); glaze.uvAt = (q) => m.get(q) || FLAT_UV; tri(glaze, a, b, c, colour, want); glaze.uvAt = null; };
  // T134g: a rock quad with its own uvs (u = metres along the bank at its lip / ROCK.m, v = metres along the bank profile / ROCK.m)
  const rockQuad = (a, b, c, d, uv, colour, want) => { const m = new Map([[a, uv[0]], [b, uv[1]], [c, uv[2]], [d, uv[3]]]); rock.uvAt = (q) => m.get(q); quad(rock, a, b, c, d, colour, want); rock.uvAt = null; };
  const LH = (x, z) => landHeight(hub, x, z);
  const vAcross = (f) => V.streamA + f * (V.streamB - V.streamA); // f 0 (left bank) .. 1 (right bank)

  // ---- the sections ----
  const F = R.falls, ss = riverStations(hub);
  const BK = BANK, topRel = BK.top - (-2.5);
  const sections = ss.map((s, i) => {
    const p = R.at(s), hw = R.hwAt(s), dB = R.distB(p.x, p.z), lat = [-p.tz, p.tx];
    const t = smooth((dB - RIVER.style[0]) / (RIVER.style[1] - RIVER.style[0])), oF = smooth((dB - RIVER.outs[0]) / RIVER.outs[1]);
    const wet = s >= R.sFace - 4;
    // on the inside of a bend the valley columns stop short of the bend's centre (no fold-over)
    const t1 = R.at(s - 4), t2 = R.at(s + 4), kap = (t1.tx * t2.tz - t1.tz * t2.tx) / 8, inside = kap > 0 ? 1 : -1, cap = Math.abs(kap) > 1e-6 ? 0.7 / Math.abs(kap) : Infinity;
    const sides = [1, -1].map((sd) => {
      const P = (u) => [p.x + lat[0] * sd * (hw + u), p.z + lat[1] * sd * (hw + u)];
      const jag = BK.jag * ((((i * 37 + (sd > 0 ? 5 : 0)) % 11) / 10) - 0.5), top = yW + topRel + jag;
      const near = [[0, yW - 0.1], [0.04, yW + BK.layer], [0.07, yW + BK.layer + BK.cream], [BK.lip, top], [BK.shelf, top - 0.1], [BK.toe, base - 0.03]];
      const far = [[-0.4, yW - 0.4], [0.9, yW + 0.2], [0.9, yW + 0.2], [0.9, yW + 0.2], [2.6, yW + 0.28], [5, null]];
      const prof = near.map((q, k) => {
        const u = q[0] + (far[k][0] - q[0]) * t, xz = P(u);
        const yf = far[k][1] === null ? LH(xz[0], xz[1]) - 0.08 : far[k][1];
        return [xz[0], q[1] + (yf - q[1]) * t, xz[1]];
      });
      const toe = prof[prof.length - 1], uToe = BK.toe + (5 - BK.toe) * t;
      RIVER.out.forEach((uo, k) => {
        let u = uToe + (uo - uToe) * oF;
        if (sd === inside) u = Math.max(uToe + 0.5 * (k + 1) * oF, Math.min(u, cap - hw - (2 - k) * 2));
        const xz = P(u), y = toe[1] + (LH(xz[0], xz[1]) - RIVER.drop - toe[1]) * oF;
        prof.push([xz[0], y, xz[1]]);
      });
      if (!wet) for (const q of prof) q[1] = LH(q[0], q[2]) - RIVER.drop; // behind the waterfall's face: only the valley floor (hidden)
      const v = [0]; // T134g: metres along the profile from its foot in the water (the rock texture's v)
      for (let k = 1; k < prof.length; k++) v.push(v[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1], prof[k][2] - prof[k - 1][2]));
      return { sd, prof, v, outer: Math.hypot(prof.at(-1)[0] - p.x, prof.at(-1)[2] - p.z) };
    });
    return { s, p, hw, dB, t, oF, wet, lat, sides };
  });
  // T134g: metres along each bank (at its lip), the rock texture's u: the stones keep their size round the bends
  for (let k = 0; k < 2; k++) sections.forEach((S2, i) => {
    const a = S2.sides[k].prof[3], b = i ? sections[i - 1].sides[k].prof[3] : a;
    S2.sides[k].u = i ? sections[i - 1].sides[k].u + Math.hypot(a[0] - b[0], a[2] - b[2]) : 0;
  });

  // ---- the water, the banks and the valley ribbon ----
  g.part = "river"; glaze.part = "river"; rock.part = "river";
  // T134g: near the bridge the bank is rock all over (the wet foot darker, the cliff, the top in the light, the slope to the plain); further
  // out the T134e sugar-sand banks as before
  const NEAR_COLS = ["rockD", "rock", "rock", "rockL", "rock"], FAR_COLS = ["toasted", "toasted", "caramelL", "SAND", "biscuit"], RM = ROCK.m;
  for (let i = 0; i < sections.length - 1; i++) {
    const A = sections[i], B = sections[i + 1];
    if (A.wet && B.wet) {
      const e = (Sx, sd) => { const o = Sx.hw + RIVER.edge; return [Sx.p.x + Sx.lat[0] * sd * o, yW, Sx.p.z + Sx.lat[1] * sd * o]; };
      const a0 = e(A, 1), a1 = e(A, -1), b0 = e(B, 1), b1 = e(B, -1);
      uvQuad(a0, a1, b1, b0, [[-A.s * kS, vAcross(0)], [-A.s * kS, vAcross(1)], [-B.s * kS, vAcross(1)], [-B.s * kS, vAcross(0)]], "choc");
    }
    const near = (A.t + B.t) / 2 < 0.5, edgeRock = (A.t + B.t) / 2 < RIVER.rockEdge; // T134g: the rock edge at the water lasts a little longer (a softer change to sand)
    for (let k = 0; k < 2; k++) {
      const pa = A.sides[k].prof, pb = B.sides[k].prof, sd = A.sides[k].sd, va = A.sides[k].v, vb = B.sides[k].v;
      const toWater = [-sd * (A.lat[0] + B.lat[0]) / 2, 0.25, -sd * (A.lat[1] + B.lat[1]) / 2];
      for (let j = 0; j < pa.length - 1; j++) {
        const q = [pa[j], pb[j], pb[j + 1], pa[j + 1]];
        const m = [(q[0][0] + q[2][0]) / 2, (q[0][2] + q[2][2]) / 2];
        let cc = j < 5 ? (near ? NEAR_COLS : FAR_COLS)[j] : null;
        if (!A.wet || !B.wet) cc = null;
        const want = near && j < 3 ? toWater : UP;
        if (cc && !near && edgeRock && j < 3) cc = NEAR_COLS[j];
        if (cc && (near || (edgeRock && j < 3))) { // T134g: u = sd * metres along the bank (it runs to the right as seen from the water), v along the profile
          const ua = (sd * A.sides[k].u) / RM, ub = (sd * B.sides[k].u) / RM;
          rockQuad(...q, [[ua, va[j] / RM], [ub, vb[j] / RM], [ub, vb[j + 1] / RM], [ua, va[j + 1] / RM]], C[cc], want);
          continue;
        }
        if (cc === "SAND") cc = i % 2 ? "caramelL" : "waffle";
        quad(g, ...q, cc ? C[cc] : groundColour(m[0], m[1]), want);
      }
    }
  }

  // ---- swirl streaks (pointed cream / caramel ribbons floating on the water and swaying across it; the glaze glints run along them) ----
  glaze.part = "streaks";
  const lens = (s0, L, off, w, sway, ph, cc, lift, n = 4) => { // a pointed ribbon from s0, L long, centred off * hw across (swaying), w wide
    const row = [];
    for (let k = 0; k <= n; k++) {
      const s = s0 + (L * k) / n, p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx], o = hw * (off + sway * Math.sin(ph + (k * 3) / n)), ww = (w / 2) * Math.sin((Math.PI * k) / n), y = yW + lift;
      row.push({ s, l: [p.x + lat[0] * (o + ww), y, p.z + lat[1] * (o + ww)], r: [p.x + lat[0] * (o - ww), y, p.z + lat[1] * (o - ww)] });
    }
    for (let k = 0; k < n; k++) { const a = row[k], b = row[k + 1]; uvQuad(a.l, a.r, b.r, b.l, [[-a.s * kS, 0.62], [-a.s * kS, 0.66], [-b.s * kS, 0.66], [-b.s * kS, 0.62]], cc); }
  };
  { const rnd = rng(1340), sw = R.falls ? R.sFace + 18 : 4;
    for (let n = 0; n < RIVER.streaks; n++) {
      const sA = sw + ((n + rnd() * 0.8) / RIVER.streaks) * (R.len - sw - 50), p = R.at(sA);
      lens(sA, 9 + rnd() * 9, (rnd() - 0.5) * 0.9, 0.35 + rnd() * 0.3, 0.25, rnd() * 6, n % 3 ? "caramelL" : "van", 0.03 + 0.02 * smooth((R.distB(p.x, p.z) - 40) / 80));
    } }

  // ---- the rapids (where it narrows): foam chevrons on the water and two biscuit rocks ----
  const rapids = [];
  for (const r of S.rapids || []) {
    const sR = R.sB + r;
    glaze.part = "rapids";
    [[-6, -0.35], [-3, 0.3], [-1, -0.05], [1.5, 0.45], [3, -0.5], [5, 0.1]].forEach(([ds, off], j) => lens(sR + ds, 3.2, off, 0.45, 0.04, j, "van", 0.05, 2));
    g.part = "rapids";
    const p = R.at(sR + 1.5), hw = R.hwAt(sR + 1.5), lat = [-p.tz, p.tx];
    [[0.62, 1.0, "graham"], [-0.55, 0.85, "aged"]].forEach(([f, rr, cc], j) => {
      const cx = p.x + lat[0] * f * hw, cz = p.z + lat[1] * f * hw, poly = [];
      for (let k = 0; k < 5; k++) { const a = ((k * 72 + j * 31) * Math.PI) / 180, q = rr * (0.85 + 0.3 * ((k * 3 + j) % 4) / 3); poly.push([cx + Math.cos(a) * q, cz + Math.sin(a) * q]); }
      prism(g, poly, yW - 0.6, yW + 0.42, C.biscuit, C[cc]);
    });
    rapids.push({ s: sR, x: p.x, z: p.z });
  }

  // ---- bank props near the bridge: a biscuit jetty, stepping-stone gumdrops, candy reeds, wafer rocks ----
  g.part = "bankProps";
  const props = [];
  const onBank = (dsB, sd, u) => { // a point on the bank dsB metres (arc) from the bridge, side sd, u past the water edge; its height
    const s = R.sB + dsB, p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx], t = smooth((R.distB(p.x, p.z) - RIVER.style[0]) / (RIVER.style[1] - RIVER.style[0]));
    const top = yW + topRel * (1 - t) + 0.25 * t;
    return { x: p.x + lat[0] * sd * (hw + u), z: p.z + lat[1] * sd * (hw + u), y: top, p, lat, hw, s };
  };
  { // the jetty: off the north bank west of the bridge, out over the water (a biscuit deck on two cocoa posts)
    const a = onBank(-17, 1, 0.7), b = onBank(-17, 1, -2.6), y = a.y - 0.08;
    slab(g, { x: a.x, y, z: a.z }, { x: b.x, y, z: b.z }, { x: a.p.tx, z: a.p.tz }, 1.5, 0.18, C.graham, C.grahamD);
    for (const sd of [-1, 1]) { const q = [b.x + a.p.tx * sd * 0.6, b.z + a.p.tz * sd * 0.6]; stick(g, [q[0], yW - 0.4, q[1]], [q[0], y + 0.25, q[1]], 0.16, C.cocoa); }
    props.push({ kind: "jetty", x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }
  { // stepping-stone gumdrops across the water east of the bridge
    const cols = ["straw", "mint", "lemon", "lavB"];
    for (let k = 0; k < 4; k++) {
      const s = R.sB + 22 + (k % 2) * 0.9, p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx], f = -0.72 + (k * 1.44) / 3;
      const x = p.x + lat[0] * f * hw, z = p.z + lat[1] * f * hw, cc = C[cols[k]];
      frustum(g, x, z, 0.62, 0.42, yW - 0.4, yW + 0.32, 5, cc, { top: cc, rot: k * 20 });
      props.push({ kind: "gumdrop", x, z, r: 0.62 });
    }
  }
  { // candy reeds: two clusters on the banks
    for (const [dsB, sd] of [[-27, -1], [30, 1]]) {
      const c = onBank(dsB, sd, 1.6);
      for (let k = 0; k < 3; k++) {
        const ox = c.lat[0] * sd * (k - 1) * 0.35 + c.p.tx * (k - 1) * 0.5, oz = c.lat[1] * sd * (k - 1) * 0.35 + c.p.tz * (k - 1) * 0.5, h = 1.5 + 0.35 * ((k + 1) % 3);
        const x = c.x + ox, z = c.z + oz;
        stick(g, [x, c.y - 0.6, z], [x, c.y + h, z], 0.07, C.pista, 3); // (T142: down into the bank's slope)
        stick(g, [x, c.y + h - 0.05, z], [x, c.y + h + 0.42, z], 0.18, k === 1 ? C.straw : C.toasted, 3);
      }
      props.push({ kind: "reeds", x: c.x, z: c.z });
    }
  }
  { // wafer rocks on the shelves (T134g: in the boulders' colours, they lie on the rock bank now)
    for (const [dsB, sd, rr] of [[-9, -1, 0.75], [12, 1, 0.65], [26, -1, 0.9]]) {
      const c = onBank(dsB, sd, 1.1), poly = [];
      for (let k = 0; k < 5; k++) { const a = ((k * 72 + dsB * 7) * Math.PI) / 180, q = rr * (0.8 + 0.4 * ((k * 2 + 1) % 3) / 2); poly.push([c.x + Math.cos(a) * q, c.z + Math.sin(a) * q]); }
      prism(g, poly, c.y - 0.8, c.y + rr * 0.55, C.boulderL, C.boulder); // (T142: down into the bank's slope: its water side hung over it)
      props.push({ kind: "waferRock", x: c.x, z: c.z, r: rr * 1.2 });
    }
  }
  // T134g: chunky rounded boulders along the waterline near the bridge (the key art): against the cliff foot, half in the chocolate
  g.part = "bankRocks";
  const boulders = [];
  { const BO = BOULDERS, rnd = rng(BO.seed), n = BO.sides, sun = [0.6, 0, 0.8];
    const keepOff = [[-17, 1, 2.6], [22.45, 1, 2.0], [22.45, -1, 2.0]]; // the jetty; the stepping stones reach both banks
    for (const sd of [1, -1]) for (const dir of [-1, 1]) {
      for (let ds = BO.from + rnd() * 0.6; ds < BO.to;) {
        const r = BO.r[0] + rnd() * (BO.r[1] - BO.r[0]), h = BO.h[0] + rnd() * (BO.h[1] - BO.h[0]), yaw = rnd() * Math.PI * 2, gapNext = rnd() < BO.skip;
        const dsB = dir * (ds + r), s = R.sB + dsB, p = R.at(s), hw = R.hwAt(s), lat = [-p.tz, p.tx], o = hw - BO.inset * r;
        const cx = p.x + lat[0] * sd * o, cz = p.z + lat[1] * sd * o;
        ds += 2 * r + 0.15 + rnd() * 0.5 + (gapNext ? 1.6 + rnd() * 1.2 : 0);
        if (Math.abs(cx) < BO.bridgeX + r) continue;
        if (keepOff.some(([d, s2, w]) => s2 === sd && Math.abs(dsB - d) < w + r)) continue;
        // the pebble: a ring under the water, the widest ring, a smaller top ring and a raised centre (long along the river)
        const T = [p.tx, p.tz], ringAt = (rad, y, turn) => Array.from({ length: n }, (_, k) => {
          const a = yaw + turn + (k * 2 * Math.PI) / n, q = rad * (0.86 + 0.28 * hash2(k, boulders.length, 17)), u = Math.cos(a) * q * 1.3, w = Math.sin(a) * q;
          return [cx + T[0] * u + lat[0] * w, y, cz + T[1] * u + lat[1] * w];
        });
        const r0 = ringAt(r * 0.92, yW - 0.14, 0), r1 = ringAt(r, yW + h * 0.42, 0.25), r2 = ringAt(r * 0.6, yW + h * 0.9, 0.5), top = [cx, yW + h, cz];
        const ctr = [cx, yW + h * 0.35, cz], out = (a, b) => [(a[0] + b[0]) / 2 - ctr[0], (a[1] + b[1]) / 2 - ctr[1], (a[2] + b[2]) / 2 - ctr[2]];
        const lit = (a, b) => { const m = out(a, b); return m[0] * sun[0] + m[2] * sun[2] > 0 ? C.boulder : C.boulderD; };
        for (let k = 0; k < n; k++) {
          const k1 = (k + 1) % n;
          quad(g, r0[k], r0[k1], r1[k1], r1[k], lit(r0[k], r1[k1]), out(r0[k], r1[k1]));
          quad(g, r1[k], r1[k1], r2[k1], r2[k], lit(r1[k], r2[k1]), out(r1[k], r2[k1]));
          tri(g, r2[k], r2[k1], top, C.boulderL, out(r2[k], top));
        }
        boulders.push({ x: cx, z: cz, r: r * 1.3 * 1.14, h, sd, dsB, s }); // r: its widest reach (long along the river, the ring jitter)
      }
    }
  }

  // ---- the chocolate waterfall: a layered caramel-cake cliff with a notch; the river pours from a cave in it ----
  let falls = null;
  if (F) {
    const cf = cliffFrame(hub), W = cf.W, CL = F.cliff, top = yW + CL.h, lipY = yW + F.lip, y0 = yW - 3, hn = F.w / 2 + 0.6, wd = CL.w / 2, dd = CL.d;
    g.part = "falls";
    const poly = (pts) => pts.map(([a, b]) => W(a, b));
    const bands = (y1) => { // the cake layers up to y1 (caramel cake, cream fillings, a crust and a frosting cap on the top)
      const L = [[y0, yW + 0.36 * CL.h, "toasted"], [yW + 0.36 * CL.h, yW + 0.36 * CL.h + 1.0, "caramelL"], [yW + 0.36 * CL.h + 1.0, y1 - 3.4, "toasted"], [y1 - 3.4, y1 - 2.6, "van"], [y1 - 2.6, y1 - 0.9, "crust"], [y1 - 0.9, y1, "frost"]];
      return L.filter((b) => b[0] < y1 - 1e-6 && b[1] > b[0]).map((b) => [b[0], Math.min(b[1], y1), b[2]]);
    };
    const block = (pts, y1, topCol) => { const pl = poly(pts), bs = bands(y1); bs.forEach(([a, b, cc], k) => prism(g, pl, a, b, k === bs.length - 1 && topCol ? C[topCol] : null, C[cc])); return pl; };
    const Lb = block([[-wd, 5], [-wd * 0.62, 1.6], [-wd * 0.3, 0.5], [-hn, 0], [-hn, dd], [-wd * 0.8, dd - 1]], top, "frost");
    const Rb = block([[hn, 0], [wd * 0.35, 0.8], [wd * 0.7, 2.2], [wd, 5], [wd * 0.85, dd - 1.5], [hn, dd]], top - 2.6, "frost");
    block([[-hn, 9], [hn, 9], [hn, dd], [-hn, dd]], top, "frost");
    block([[-hn, 0], [hn, 0], [hn, 9], [-hn, 9]], lipY, null);
    // frosting drips down the front edges of the two big blocks
    for (const [pl, y1, ks] of [[Lb, top, [0, 1, 2]], [Rb, top - 2.6, [0, 1, 2]]]) for (const k of ks) {
      const a = pl[k], b = pl[k + 1], cx = pl.reduce((s, q) => s + q[0], 0) / pl.length, cz = pl.reduce((s, q) => s + q[1], 0) / pl.length;
      drips(g, a, b, y1 - 0.9, 3, 1.4, C.frost, [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz]);
    }
    // the cave mouth at the back of the notch (dark chocolate, 3 cm proud of the wall)
    { const fw = [cf.fwd[0], 0, cf.fwd[1]], P3 = (a, y) => { const q = W(a, 9 - 0.03); return [q[0], y, q[1]]; };
      quad(g, P3(-hn + 0.7, lipY + 0.01), P3(hn - 0.7, lipY + 0.01), P3(hn - 0.7, lipY + 2.0), P3(-hn + 0.7, lipY + 2.0), C.cocoaD, fw);
      tri(g, P3(-hn + 0.7, lipY + 2.0), P3(hn - 0.7, lipY + 2.0), P3(0, lipY + 3.0), C.cocoaD, fw); }
    // the channel on the notch floor and the falling sheet (the glaze flows out of the cave, over the lip and down)
    glaze.part = "falls";
    const kF = 0.1, P3 = (a, b, y) => { const q = W(a, b); return [q[0], y, q[1]]; };
    { const a0 = P3(-hn, 9, lipY), a1 = P3(hn, 9, lipY), b1 = P3(hn, 0, lipY), b0 = P3(-hn, 0, lipY);
      uvQuad(a0, a1, b1, b0, [[0, vAcross(0)], [0, vAcross(1)], [-9 * kS, vAcross(1)], [-9 * kS, vAcross(0)]], "choc"); }
    const drop = lipY - yW, prof = [[0, 0], [-0.8, 0.5], [-1.3, 0.2 * drop], [-1.6, 0.55 * drop], [-1.75, drop - 0.02]]; // (b, fall)
    let arc = 0;
    const rows = prof.map(([b, f], k) => {
      if (k) arc += Math.hypot(b - prof[k - 1][0], f - prof[k - 1][1]);
      const hwF = hn + 0.9 * (f / drop), y = lipY - f;
      return { arc, pts: [P3(-hwF, b, y), P3(0, b - 0.25 * Math.sin((Math.PI * k) / 4), y), P3(hwF, b, y)] };
    });
    const toView = [cf.fwd[0], 0.15, cf.fwd[1]]; // downstream: toward the hub
    for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < 2; j++) {
      const A = rows[k], B = rows[k + 1], u0 = -9 * kS - A.arc * kF, u1 = -9 * kS - B.arc * kF;
      uvQuad(A.pts[j], A.pts[j + 1], B.pts[j + 1], B.pts[j], [[u0, vAcross(j / 2)], [u0, vAcross((j + 1) / 2)], [u1, vAcross((j + 1) / 2)], [u1, vAcross(j / 2)]], "choc", toView);
    }
    // the foam ring where it lands (glaze ripples running outward) and foam lumps
    glaze.part = "foam";
    const imp = W(0, -1.75), nF = 12, ri = 1.2, ro = 6;
    for (let k = 0; k < nF; k++) {
      const a0 = (k * 2 * Math.PI) / nF, a1 = ((k + 1) * 2 * Math.PI) / nF, y = yW + 0.04;
      const pp = (a, r) => [imp[0] + Math.cos(a) * r, y, imp[1] + Math.sin(a) * r];
      uvQuad(pp(a0, ri), pp(a1, ri), pp(a1, ro), pp(a0, ro), [[-ri * 0.62, V.pool], [-ri * 0.62, V.pool], [-ro * 0.62, V.pool], [-ro * 0.62, V.pool]], "van");
    }
    g.part = "foam";
    [[-2.6, -0.6, 1.2], [2.4, -0.9, 1.1], [-0.9, -2.6, 1.3], [1.6, -3.4, 0.9]].forEach(([a, b, r]) => { const q = W(a, b - 1.75); ball(g, q[0], yW - 0.15, q[1], r, 5, C.frost, { sy: 0.5, half: true }); });
    falls = { x: imp[0], z: imp[1], lipY, top, face: cf.o, centre: cf.centre, r: cf.r };
  }
  const tris = (g.indices.length + glaze.indices.length + rock.indices.length) / 3;
  return { geo: g, glaze, rock, tris, counts, sections, falls, rapids, props, boulders };
}
