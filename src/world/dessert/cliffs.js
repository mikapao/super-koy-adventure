// T138: the look of Spoke 3 Cupcake Cliffs (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 4 (team/plans/
// dessert-world-biome-list.html, "Cupcake Cliffs": stepped sponge tiers, flat ledges; cocoa sponge, dark cocoa, wafer biscuit, frosting
// pink, vanilla cream, plus the sundaes and ice-cream cones the owner asked for). Built from the shared kit (kit.js) in palette colours only
// (col() throws for anything else).
//
//   cliffsPlan(stage)   stage = assembleStage(candy-s3.json) (+ `key`, `cliffs` from the file). Returns the plan: the decor items sorted into
//                       CB.cell m cells, the fall floors (groundAt(x, z): the cream in the cave pits, the cracks and the crevasse, -Infinity
//                       elsewhere; main.js resets a fall once she sinks 1.5 m into it), zoneAt(d).
//   buildCliffsCell(plan, key) -> { opaque, glaze, recv, sugar, glow, tris }: the cell's plain and items. opaque = plain vertex-coloured
//                       facets (matSpokeOpaque); glaze = the cream in the pits / cracks and the valve's pour, with uvs (matSpokeGlaze, the flow
//                       loop); recv = flat decor over walkable floors (floor bits, the key pedestal) and the tunnel's inner shell (shadow
//                       receivers, and blob / camera surfaces: the follow camera keeps inside the tunnel); sugar = the glossy frosting / cream
//                       / wafer solids, every walkable beat top included (matSpokeSugar, receivers); glow = the cave's sprinkle lights, the
//                       step lights' rings, the candle flame (matSpokeGlow, lit by themselves).
//
// What is drawn (decor only, no colliders: the step lights, ledges, plaza and swirl are the stage file's barrier pieces, drawn here over
// their collision shapes; the liner pads, the wafer platform, the cream lift and the drips are actors/hazards.js):
//   - the plain far below (CB.plainY) in pastel cream / pink / mint patches, with giant sundaes, ice-cream cones, cupcakes, candy canes and a
//     candy-cane zipline (decor only) standing on it as landmarks;
//   - under every path outside the tunnel a sponge-cake cliff: a frosting rim (with sprinkles) along both edges, a frosting cap with drips,
//     cocoa sponge and vanilla cream layers down to the plain (or down to the cupcake top it stands on): the switchback legs stack into
//     stepped tiers; the cracks / the crevasse are slots with cream at the bottom;
//   - the wrapper cave: a chain of giant cupcakes (pleated paper wrappers, frosting domes, a cherry) with the tunnel through their bases: a
//     pleated wrapper inside, a cocoa sponge vault, warm sprinkle lights, cream pits with the step lights and the liners' candle; a wafer
//     frame round the mouth and the portal; the open cut of station 5 with tapering frosting parapets;
//   - the valve ledge's open valve (stand-in), the drip tracks over the drip lanes;
//   - the summit cupcake: its wrapper, the frosting plaza (the catch floor), the ledge columns, the cream swirl, the summit ridge, the giant
//     cherry by the end gate, the key's pedestal.
import { col, newGeo, tri, quad, UP, DOWN, prism, frustum, box, ball, drips, caneStick, facetY, facetLow } from "./kit.js";
import { createRibbon, ribbonPointAt, ribbonLocal, ribbonElevation } from "../ribbon.js";
import { closestOnRail } from "../../logic/rail.js";
import { keySpot } from "../../logic/dessertKeys.js";
export { creamImage } from "./creamTex.js"; // T138b: the look's glaze texture (spokeDecor.js; it was the caramel's flow glints, riverbank.js)

export const CB = {
  cell: 90,                   // metres per decor cell (built near Mikoy, dropped when far: spokeDecor.js)
  plainY: 0,                  // the plain far below the cliffs
  mapLen: 430,
  zones: [[0, "terrace"], [24, "ledge"], [94, "cave"], [214, "switch"], [316, "rim"], [356, "climb"], [404, "summit"]],
  rim: 1.5,                   // the frosting rim beyond a path edge (covers the trail's banks: 1.4 m out, 2.6 m down)
  cap: 0.45,                  // the frosting cap band at the top of a cliff wall
  layer: [1.9, 0.5],          // sponge / cream filling layer heights (absolute bands from the plain, the same on every wall)
  layered: 8,                 // only the top 8 m of a wall is layered (below: plain cocoa sponge down to the plain)
  grid: [16, 9, 5],
  // flow: the texture scrolls `rate` tiles a second; a surface maps u = -(metres along its flow) * k (cream 0.25 m/s, the valve's pour 1 m/s)
  flow: { rate: 0.06, k: { cream: 0.24, pour: 0.28 }, across: 1 / 5 },
};
export const PARAPET = { t: 0.6, frost: 0.4 }; // T138b: the open cut's parapets: thickness on the rim, frosting band at the top
// T138b: the chocolate benches beside the path in the wrapper cave: pillowy chocolate-bar segments (`len` m each, grooves between them) across
// the floor from the path edge (lat[0] = the path's half width) into the tunnel wall; h = the bulge over the floor at each lat, along = the
// rise inside a segment (v 0..1: groove, shoulder, shoulder, groove; k = the bulge's scale there)
export const BENCH = { len: 3, lat: [3.0, 3.1, 3.35, 3.9, 4.85, 5.95], h: [0, 0.17, 0.33, 0.44, 0.46, 0.38], v: [0, 0.16, 0.84, 1], k: [0.6, 1, 1, 0.6] };
const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
export const cellKey = (x, z) => `${Math.floor(x / CB.cell)},${Math.floor(z / CB.cell)}`;
const CREAM_TINT = "marsh"; // T138b: the cream's vertex colour (near white: the cream texture paints the pink and vanilla, creamTex.js)
const toward = (c, k) => [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k]; // a palette colour glazed toward white

// distance from (x, z) to a polyline [[x, z] | [x, y, z] | {x, z}] (and the arc length there, the index of its segment)
const PX = (p) => (Array.isArray(p) ? p[0] : p.x), PZ = (p) => (Array.isArray(p) ? p[p.length - 1] : p.z);
function lineDist(pts, x, z) {
  let best = Infinity, sBest = 0, s = 0, iBest = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = PX(pts[i]), az = PZ(pts[i]), dx = PX(pts[i + 1]) - ax, dz = PZ(pts[i + 1]) - az, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
    const u = clamp01(((x - ax) * dx + (z - az) * dz) / L2), d = Math.hypot(x - ax - dx * u, z - az - dz * u);
    if (d < best) { best = d; sBest = s + u * L; iBest = i; }
    s += L;
  }
  return { d: best, s: sBest, i: iBest };
}

// ---- the fall floors (stage.groundAt) ----
/** The fall floor at (x, z): the cream's height in a cave pit / a crack / the crevasse when (x, z) is over it, else -Infinity. */
export function fallFloorAt(floors, x, z) {
  let y = -Infinity;
  for (const f of floors || []) if (f.y > y && lineDist(f.pts, x, z).d <= f.hw) y = f.y;
  return y;
}

// ---- the plan ----
export function cliffsPlan(stage) {
  const C = stage.cliffs || {};
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const railLen = cum[cum.length - 1], scale = railLen / CB.mapLen;
  const zoneAt = (dRail) => { const d = dRail / scale; let z = CB.zones[0][1]; for (const [d0, name] of CB.zones) if (d >= d0) z = name; return z; };
  const tunnel = C.tunnel || { pts: [], hw: 5.8, h: 6, cut: { pts: [], hw: 5.8, h: 4 } };
  const cut = tunnel.cut || { pts: [], hw: 5.8, h: 4 };
  const plaza = C.plaza || null;
  const cakes = (C.cupcakes || []).map((c, i) => ({ ...c, i }));
  if (plaza) cakes.push({ x: plaza.x, z: plaza.z, r: plaza.r, top: plaza.y - 0.6, kind: "summit", dome: false, plaza: true, i: cakes.length });
  // what a cliff body stands on at (x, z): the highest flat-topped cupcake under it (the plaza: its frosting top), else the plain
  const baseAt = (x, z) => {
    let y = plainAt(x, z) - 0.3; // T138b: into the plain's mounds (it was the flat plain level - 0.4: the walls hung over the dips)
    for (const c of cakes) if (Math.hypot(x - c.x, z - c.z) < c.r - 0.3) y = Math.max(y, c.plaza ? plaza.y - 0.05 : c.top + (c.dome ? 0 : 0.35));
    return y;
  };
  // the path ribbons: a tunnel ribbon has no body (the tunnel shell is round it); the cut's ribbons get parapets
  const tunnelD = (x, z) => (tunnel.pts.length > 1 ? lineDist(tunnel.pts, x, z).d : Infinity), cutD = (x, z) => (cut.pts.length > 1 ? lineDist(cut.pts, x, z).d : Infinity);
  const ribbons = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.barrier) continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    const m = ribbonPointAt(rb, rb.length / 2), a = ribbonPointAt(rb, 0), b = ribbonPointAt(rb, rb.length);
    // (the assembler joins neighbouring ribbons: one ribbon may run from the tunnel through the cut onto a leg; each sample is classified)
    const kindAt = (q) => (tunnelD(q.x, q.z) < 0.6 ? "tunnel" : cutD(q.x, q.z) < 0.6 ? "cut" : "path");
    const kind = [m, a, b].every((q) => kindAt(q) === "tunnel") ? "tunnel" : "path";
    ribbons.push({ piece: p, rb, kind, kindAt });
  }
  // which ribbon ends join another ribbon (no end wall there)
  const ends = ribbons.flatMap((r) => [{ r, s: 0, q: ribbonPointAt(r.rb, 0) }, { r, s: r.rb.length, q: ribbonPointAt(r.rb, r.rb.length) }]);
  for (const e of ends) e.joined = ends.some((f) => f !== e && f.r !== e.r && Math.hypot(f.q.x - e.q.x, f.q.z - e.q.z) < 0.4 && Math.abs(f.q.y - e.q.y) < 0.3);
  const plan = { stage, C, rail, rail2: rail.map((p) => [p[0], p[2]]), cum, railLen, scale, zoneAt, tunnel, cut, plaza, cakes, baseAt, ribbons, ends, floors: C.floors || [], cells: new Map() };
  plan.groundAt = (x, z) => fallFloorAt(plan.floors, x, z);
  plan.items = planItems(plan);
  for (const it of plan.items) {
    const k = cellKey(it.x, it.z);
    if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    plan.cells.get(k).items.push(it);
  }
  const xs = rail.map((p) => p[0]), zs = rail.map((p) => p[2]), reach = 170;
  for (let i = Math.floor((Math.min(...xs) - reach) / CB.cell); i <= Math.floor((Math.max(...xs) + reach) / CB.cell); i++)
    for (let j = Math.floor((Math.min(...zs) - reach) / CB.cell); j <= Math.floor((Math.max(...zs) + reach) / CB.cell); j++) {
      const k = `${i},${j}`;
      if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    }
  return plan;
}

/** The plain's height at (x, z) (gentle mounds, far below the cliffs). */
export function plainAt(x, z) {
  return CB.plainY + (noise2(x / 34, z / 34, 5) - 0.5) * 2.4 + (noise2(x / 9, z / 9, 8) - 0.5) * 0.5;
}

// ---- small builders (palette names only) ----
// A closed square beam from a to b ([x, y, z]), t thick.
function beam(g, a, b, t, colour) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1e-6) return;
  const u = d.map((v) => v / L), ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]];
  const pl = Math.hypot(...p); p = p.map((v) => (v / pl) * (t / 2));
  const q = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  const Cc = (o, i, j) => [o[0] + p[0] * i + q[0] * j, o[1] + p[1] * i + q[1] * j, o[2] + p[2] * i + q[2] * j];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]], cc = col(colour);
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4], m = [p[0] * (i0 + i1) + q[0] * (j0 + j1), p[1] * (i0 + i1) + q[1] * (j0 + j1), p[2] * (i0 + i1) + q[2] * (j0 + j1)];
    quad(g, Cc(a, i0, j0), Cc(a, i1, j1), Cc(b, i1, j1), Cc(b, i0, j0), cc, m);
  }
  quad(g, ...ring.map(([i, j]) => Cc(a, i, j)), cc, u.map((v) => -v));
  quad(g, ...ring.map(([i, j]) => Cc(b, i, j)), cc, u);
}
const SPR = ["straw", "mint", "lemon", "lav", "cherry", "pepW"];
const flatBit = (g, x, y, z, a, w, l, colour) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + u * c + v * s, y, z - u * s + v * c]; quad(g, P(-w, -l), P(w, -l), P(w, l), P(-w, l), col(colour), UP); };
// the sponge-cake layering of every cliff wall: absolute bands (the same heights everywhere, so the tiers read as one cake): [y0, y1, colour]
function layerBands(y0, y1, salt = 0) {
  const out = [], [sp, cr] = CB.layer, P = sp + cr;
  let y = y0;
  while (y < y1 - 1e-6) {
    const ph = ((y - CB.plainY) % P + P) % P, inCream = ph >= sp - 1e-6;
    let next = Math.min(y1, y + Math.max(0.02, inCream ? P - ph : sp - ph)); // (never a step under 2 cm: float rounding at a band edge)
    if (y1 - next < 0.05) next = y1;
    out.push([y, next, inCream ? "van" : (Math.floor((y - CB.plainY) / P) + salt) % 3 === 2 ? "cocoaD" : "cocoa"]);
    y = next;
  }
  return out;
}
// One vertical wall quad from a to b ([x, z]) between heights yb..yt, split into the cake's bands; `out` = the outward normal.
function layeredWall(g, a, b, yb, yt, out, salt = 0) {
  const ym = Math.max(yb, yt - CB.layered);
  if (ym > yb + 0.05) quad(g, [a[0], yb, a[1]], [b[0], yb, b[1]], [b[0], ym, b[1]], [a[0], ym, a[1]], col("cocoaD"), out);
  for (const [y0, y1, c] of layerBands(ym, yt, salt)) quad(g, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col(c), out);
}
// T138b: the same wall when its bottom / top slope (yb0 / yt0 at a, yb1 / yt1 at b): every absolute band is clipped to the wall at both ends
// (a band that ends inside the quad becomes a triangle), so walls along a rising path meet their frosting cap and their neighbours without
// steps or wedge gaps (T138 drew each 2 m piece flat at its lower end: the owner saw the stepped, floating cake layers at the cave exit).
function slopedWall(g, a, b, yb0, yb1, yt0, yt1, out, salt = 0) {
  if (yt0 - yb0 < 0.01 && yt1 - yb1 < 0.01) return;
  const m0 = Math.min(yt0, Math.max(yb0, yt0 - CB.layered)), m1 = Math.min(yt1, Math.max(yb1, yt1 - CB.layered)), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const Q = (lo0, hi0, lo1, hi1, c) => { if (hi0 - lo0 < 1e-4 && hi1 - lo1 < 1e-4) return; quad(g, [a[0], lo0, a[1]], [b[0], lo1, b[1]], [b[0], hi1, b[1]], [a[0], hi0, a[1]], col(c), out); };
  Q(Math.min(yb0, m0), m0, Math.min(yb1, m1), m1, "cocoaD"); // plain cocoa sponge under the layered top 8 m
  for (const [y0, y1, c] of layerBands(Math.min(m0, m1), Math.max(yt0, yt1), salt)) Q(cl(y0, m0, yt0), cl(y1, m0, yt0), cl(y0, m1, yt1), cl(y1, m1, yt1), c);
}
const FROST = { terrace: "straw", ledge: "straw", cave: "van", switch: "straw", rim: "meadow", climb: "van", summit: "straw" };

// A cupcake-liner pleat ring (frustum) with zig-zag relief: n pleats, radius r0 at y0, r1 at y1, alternating colours; `skip(k, y0, y1)` leaves a
// quad out (the tunnel's hole through a wrapper).
function pleatRing(g, cx, cz, r0, r1, y0, y1, n, cols, skip, rot = 0) {
  for (let k = 0; k < n; k++) {
    const a0 = rot + (k / n) * 2 * Math.PI, a1 = rot + ((k + 1) / n) * 2 * Math.PI, z0 = k % 2 ? 1.018 : 0.985, z1 = k % 2 ? 0.985 : 1.018;
    if (skip && skip(k, (a0 + a1) / 2, y0, y1)) continue;
    const A = [cx + Math.sin(a0) * r0 * z0, y0, cz + Math.cos(a0) * r0 * z0], B = [cx + Math.sin(a1) * r0 * z1, y0, cz + Math.cos(a1) * r0 * z1];
    const Cq = [cx + Math.sin(a1) * r1 * z1, y1, cz + Math.cos(a1) * r1 * z1], D = [cx + Math.sin(a0) * r1 * z0, y1, cz + Math.cos(a0) * r1 * z0];
    const m = (a0 + a1) / 2;
    quad(g, A, B, Cq, D, col(cols[k % cols.length]), [Math.sin(m), 0, Math.cos(m)]);
  }
}
// A frosting dome: rings of (radius, height) from the rim up to a swirl tip; drips hang from the first ring.
function frostingDome(g, cx, cz, rims, n, colour, light, rot = 0) {
  for (let i = 0; i < rims.length - 1; i++) {
    const [ra, ya] = rims[i], [rb, yb] = rims[i + 1];
    frustum(g, cx, cz, ra, rb, ya, yb, n, col(i % 2 ? light : colour), { rot: rot + i * 7, top: i === rims.length - 2 ? col(light) : null });
  }
}

// ---- the items ----
function planItems(plan) {
  const { ribbons, ends, cakes, baseAt, tunnel, cut, plaza, C, stage } = plan;
  const items = [];
  const add = (x, z, kind, build) => items.push({ x, z, kind, build });
  const rnd = rng(3138);
  // T142: floor bits never overlap (one plane: two colours z-fight) and keep off the key's inlay
  const taken = new Map(), bitKey = (x, z) => `${Math.floor(x)},${Math.floor(z)}`, keyAt = stage.goal && stage.key ? keySpot(stage.goal, stage.key) : null;
  const bitFree = (x, z, r) => { if (keyAt && Math.hypot(x - keyAt.x, z - keyAt.z) < 1.0 + r) return false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of taken.get(bitKey(x + i, z + j)) || []) if (Math.hypot(b.x - x, b.z - z) < b.r + r + 0.03) return false; return true; };
  const take = (x, z, r) => { const k = bitKey(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push({ x, z, r }); };
  const dOf = (x, z) => closestOnRail(plan.rail, { x, z }).t;
  const frostAt = (x, z) => FROST[plan.zoneAt(dOf(x, z))] || "straw";
  // T142: the drawn plain's lowest point under a round footprint (a ring of 24 points and the centre): where a foot must reach down to
  const ground = (x, z) => drawnGroundAt(plan, x, z);
  const ringLow = (x, z, r) => { let y = ground(x, z); for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI; y = Math.min(y, ground(x + Math.sin(a) * r, z + Math.cos(a) * r)); } return y; };
  // T142: drips on a round n-sided face of radius R (its corners): the chord sits inside the face, so the drips (pushed 3 cm out) touch it
  const onFace = (R, n) => R * Math.cos(Math.PI / n) - 0.035;

  // -- the cliff bodies under every path outside the tunnel (rim, cap, drips, layered walls, end walls; the cut's parapets) --
  for (const R of ribbons) {
    if (R.kind === "tunnel") continue;
    const { rb } = R, n = Math.max(2, Math.ceil(rb.length / (rb.length > 30 ? 2.0 : 1.4))), S = [];
    for (let i = 0; i <= n; i++) S.push(ribbonPointAt(rb, (rb.length * i) / n));
    const kAt = (i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], ds = Math.max(1e-6, (Math.min(S.length - 1, i + 1) - Math.max(0, i - 1)) * rb.length / n); return (a.tx * b.tz - a.tz * b.tx) / ds; };
    const frost = frostAt(S[Math.floor(n / 2)].x, S[Math.floor(n / 2)].z), salt = Math.floor(rnd() * 3);
    for (const side of [1, -1]) { // + = left
      const E = S.map((q, i) => {
        const k = kAt(i), inner = side * k > 1e-6 ? Math.max(0.05, 1 / Math.abs(k) - rb.hw) : Infinity, rim = Math.min(CB.rim, inner * 0.95);
        const lx = -q.tz * side, lz = q.tx * side;
        return { x: q.x + lx * (rb.hw + rim), z: q.z + lz * (rb.hw + rim), ix: q.x + lx * (rb.hw - 0.06), iz: q.z + lz * (rb.hw - 0.06), y: q.y - 0.08, lx, lz };
      });
      const K = S.map((q) => R.kindAt(q));
      for (let i = 0; i < n; i++) {
        if (K[i] === "tunnel" && K[i + 1] === "tunnel") continue; // inside the tunnel: the shell is round it
        const a = E[i], b = E[i + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        add(mx, mz, "body", (gO, gG, gR, gS) => {
          const out = [(a.lx + b.lx) / 2, 0, (a.lz + b.lz) / 2], yt = Math.min(a.y, b.y), base = Math.min(baseAt(a.x, a.z), baseAt(b.x, b.z));
          if (base > yt - 0.05) return; // (it stands on the plaza at its own height: no wall)
          if (Math.max(a.y, b.y) - CB.cap > base + 0.05) slopedWall(gO, [a.x, a.z], [b.x, b.z], base, base, Math.max(base, a.y - CB.cap), Math.max(base, b.y - CB.cap), out, salt); // T138b: up to the cap at both ends
          quad(gS, [a.x, Math.max(base, a.y - CB.cap), a.z], [b.x, Math.max(base, b.y - CB.cap), b.z], [b.x, b.y, b.z], [a.x, a.y, a.z], col(frost), out); // the frosting cap
          quad(gS, [a.ix, a.y, a.iz], [b.ix, b.y, b.iz], [b.x, b.y, b.z], [a.x, a.y, a.z], toward(col(frost), 0.25), UP); // the rim
          if (i % 2 === 0) drips(gS, [a.x, a.z], [b.x, b.z], Math.min(a.y, b.y) - CB.cap + 0.02, 2, 0.35 + 0.25 * ((i * 7) % 3) / 2, col(frost), out);
          if (i % 3 === 1) { const f = 0.5, x = a.ix + (a.x - a.ix) * f, z = a.iz + (a.z - a.iz) * f; flatBit(gS, x, a.y + 0.012, z, i * 1.7, 0.035, 0.11, SPR[i % SPR.length]); }
        });
      }
      if (K.some((k) => k === "cut")) { // the open cut: frosting parapets that taper from the portal (TUNNEL cut h) to 0.6 m at leg 1
        // T138b: one continuous parapet per side (0.6 m thick on the outer part of the rim): every piece starts where the last one ended
        // (sloped bottom on the rim, sloped top: no steps, no wedge spikes), its bottom sits exactly on the rim, the run's two ends are closed
        const cutLen = cut.pts.length > 1 ? lineDist(cut.pts, cut.pts[cut.pts.length - 1][0], cut.pts[cut.pts.length - 1][2]).s : 1, h0 = cut.h || 4;
        const hAt = (q) => 0.6 + (h0 - 0.6) * smooth(1 - lineDist(cut.pts, q.x, q.z).s / (cutLen + 1e-6));
        const T = PARAPET.t, F = PARAPET.frost, V = S.map((q, i) => ({ o: [E[i].x, E[i].z], n: [E[i].x - E[i].lx * T, E[i].z - E[i].lz * T], y0: E[i].y, top: E[i].y + hAt(q), l: [E[i].lx, E[i].lz] }));
        const isCut = (i) => i >= 0 && i < n && K[i] === "cut" && K[i + 1] === "cut";
        for (let i = 0; i < n; i++) {
          if (!isCut(i)) continue;
          const a = V[i], b = V[i + 1], first = !isCut(i - 1), last = !isCut(i + 1);
          add((a.o[0] + b.o[0]) / 2, (a.o[1] + b.o[1]) / 2, "parapet", (gO, gG, gR, gS) => {
            const out = [(a.l[0] + b.l[0]) / 2, 0, (a.l[1] + b.l[1]) / 2], inw = out.map((v) => -v), P = (p, y) => [p[0], y, p[1]];
            slopedWall(gO, a.o, b.o, a.y0, b.y0, a.top - F, b.top - F, out, 1); // the outer face (it carries on the cliff wall under the rim)
            slopedWall(gO, a.n, b.n, a.y0, b.y0, a.top - F, b.top - F, inw, 1); // the inner face (toward the path)
            for (const [p, q, o] of [[a.o, b.o, out], [a.n, b.n, inw]]) quad(gS, P(p, a.top - F), P(q, b.top - F), P(q, b.top), P(p, a.top), col("straw"), o); // the frosting band
            quad(gS, P(a.n, a.top), P(b.n, b.top), P(b.o, b.top), P(a.o, a.top), col("van"), UP); // the cream top
            if (i % 2 === 0) drips(gS, a.n, b.n, Math.min(a.top, b.top) - F + 0.02, 2, 0.4, col("straw"), inw);
            for (const [v, w, end] of [[a, b, first], [b, a, last]]) { // the run's ends: a closed face across the parapet
              if (!end) continue;
              const d = [v.o[0] - w.o[0], 0, v.o[1] - w.o[1]];
              slopedWall(gO, v.n, v.o, v.y0, v.y0, v.top - F, v.top - F, d, 1);
              quad(gS, P(v.n, v.top - F), P(v.o, v.top - F), P(v.o, v.top), P(v.n, v.top), col("straw"), d);
            }
          });
        }
      }
    }
    // the end walls (not where it joins another ribbon): across the path and its rims, down to what it stands on
    for (const e of ends.filter((q) => q.r === R && !q.joined && R.kindAt(q.q) !== "tunnel")) {
      const q = e.q, dir = e.s === 0 ? -1 : 1, lx = -q.tz, lz = q.tx, w = rb.hw + CB.rim, out = [q.tx * dir, 0, q.tz * dir];
      const A = [q.x + lx * w, q.z + lz * w], B = [q.x - lx * w, q.z - lz * w], yt = q.y - 0.08;
      add(q.x, q.z, "endwall", (gO, gG, gR, gS) => {
        const base = Math.min(baseAt(A[0], A[1]), baseAt(B[0], B[1]));
        if (yt - CB.cap > base) layeredWall(gO, A, B, base, yt - CB.cap, out, salt);
        quad(gS, [A[0], yt - CB.cap, A[1]], [B[0], yt - CB.cap, B[1]], [B[0], yt, B[1]], [A[0], yt, A[1]], col(frost), out);
        drips(gS, A, B, yt - CB.cap + 0.02, 5, 0.5, col(frost), out);
      });
    }
  }

  // -- the slots: the cracks in leg 1 and the crevasse on leg 4 (inward side walls down to the cream, the cream, outer panels down to the base) --
  for (const sl of C.slots || []) {
    const dx = sl.b.x - sl.a.x, dz = sl.b.z - sl.a.z, L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L, lx = -tz, lz = tx, w = sl.hw + CB.rim;
    const P = (s, lat, y) => [sl.a.x + tx * s + lx * lat, y, sl.a.z + tz * s + lz * lat];
    add((sl.a.x + sl.b.x) / 2, (sl.a.z + sl.b.z) / 2, "slot", (gO, gG, gR, gS) => {
      const yt = sl.y - 0.08, base = Math.min(baseAt(sl.a.x, sl.a.z), baseAt(sl.b.x, sl.b.z));
      for (const sd of [1, -1]) {
        const a = P(0, sd * w, 0), b = P(L, sd * w, 0); // (T142: no 5 cm past its ends: there they lay on the legs' cliff faces, two colours in one plane)
        layeredWall(gO, [a[0], a[2]], [b[0], b[2]], sl.cream - 0.3, yt - CB.cap, [-lx * sd, 0, -lz * sd], 2); // inner face (into the slot)
        layeredWall(gO, [b[0], b[2]], [a[0], a[2]], base, yt - CB.cap, [lx * sd, 0, lz * sd], 2); // outer face
        quad(gS, P(0, sd * w, yt - CB.cap), P(L, sd * w, yt - CB.cap), P(L, sd * w, yt), P(0, sd * w, yt), col("straw"), [lx * sd, 0, lz * sd]);
        quad(gS, P(0, sd * w, yt - CB.cap), P(L, sd * w, yt - CB.cap), P(L, sd * w, yt), P(0, sd * w, yt), col("straw"), [-lx * sd, 0, -lz * sd]);
        drips(gS, [P(0, sd * w, 0)[0], P(0, sd * w, 0)[2]], [P(L, sd * w, 0)[0], P(L, sd * w, 0)[2]], yt - CB.cap, Math.max(1, Math.round(L / 0.8)), 0.45, col("straw"), [-lx * sd, 0, -lz * sd]);
      }
      gG.uvAt = (q) => [-(q[0] * tx + q[2] * tz) * CB.flow.k.cream, (q[0] * lx + q[2] * lz) * CB.flow.across];
      quad(gG, P(-0.1, -w, sl.cream), P(L + 0.1, -w, sl.cream), P(L + 0.1, w, sl.cream), P(-0.1, w, sl.cream), col(CREAM_TINT), UP); // (T138b: the cream texture paints it)
      gG.uvAt = null;
      const nb = Math.max(2, Math.round(L * 1.2));
      for (let k = 0; k < nb; k++) { const q = P(((k + 0.5) / nb) * L, (((k * 37) % 10) / 10 - 0.5) * 2 * sl.hw, sl.cream + 0.02); ball(gS, q[0], q[1], q[2], 0.16 + 0.06 * (k % 3), 6, col(k % 2 ? "straw" : "frost"), { sy: 0.5, half: true }); } // cream bubbles
    });
  }

  // -- the tunnel: the inner shell, its floor, the pits' cream and end walls, the sprinkle lights; the mouth and portal frames --
  if (tunnel.pts.length > 1) {
    const T = tunnel.pts, hw = tunnel.hw, H = tunnel.h, n = T.length;
    const tcum = [0]; for (let i = 1; i < n; i++) tcum.push(tcum[i - 1] + Math.hypot(T[i][0] - T[i - 1][0], T[i][2] - T[i - 1][2]));
    const pitRange = (C.pits || []).map((p) => { const a = lineDist(T, p.from.x, p.from.z).s, b = lineDist(T, p.to.x, p.to.z).s; return { a, b, cream: p.cream, p }; });
    const frame = (i) => { const a = T[Math.max(0, i - 1)], b = T[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L; return { x: T[i][0], y: T[i][1], z: T[i][2], tx, tz, lx: -tz, lz: tx }; };
    const PROF = [[-1, -2.8], [-1, 3.0], [-0.86, 4.5], [-0.52, 5.55], [0, H], [0.52, 5.55], [0.86, 4.5], [1, 3.0], [1, -2.8]]; // lat (x hw, + = left) / dy
    const ringAt = (i) => { const f = frame(i), pl = i % 2 ? 0.1 : -0.06; return PROF.map(([l, dy], k) => { const wob = (k === 0 || k === 1 || k === 7 || k === 8) ? pl : 0; const lat = l * (hw + wob); return [f.x + f.lx * lat, f.y + dy, f.z + f.lz * lat]; }); };
    const STEP = 1; // one ring per tunnel point (1 m): the pleats alternate ring by ring
    for (let i = 0; i < n - 1; i += STEP) {
      const j = Math.min(n - 1, i + STEP), A = ringAt(i), B = ringAt(j), f = frame(i), axis = [f.x, f.y + 2.4, f.z];
      add(f.x, f.z, "tunnel", (gO, gG, gR) => {
        for (let k = 0; k < PROF.length - 1; k++) {
          const wall = k === 0 || k === 7, vault = k >= 2 && k <= 5, cc = wall ? (i % 2 ? "straw" : "van") : vault ? ((i + k) % 4 === 0 ? "cocoaD" : (i + k) % 2 ? "choc" : "cocoa") : (i % 2 ? "meadow" : "frost");
          const m = [(A[k][0] + B[k + 1][0]) / 2, (A[k][1] + B[k + 1][1]) / 2, (A[k][2] + B[k + 1][2]) / 2];
          quad(gR, A[k], B[k], B[k + 1], A[k + 1], col(cc), [axis[0] - m[0], axis[1] - m[1], axis[2] - m[2]]);
        }
      });
      if (i % 2 === 0) { // the sprinkle lights: a warm bulb on each wall every 2 m (alternating colours), strung on a cocoa cord
        const LC = ["lampY", "lampP", "lampC", "lemon"];
        add(f.x, f.z, "lights", (gO, gG, gR, gS, gL) => {
          for (const sd of [1, -1]) {
            const x = f.x + f.lx * sd * (hw - 0.2), z = f.z + f.lz * sd * (hw - 0.2), y = f.y + 2.9 + 0.25 * Math.sin(i * 0.9);
            ball(gL, x, y, z, 0.24, 4, col(LC[(i / 2 + (sd > 0 ? 0 : 2)) % 4]));
            const fj = frame(Math.min(n - 1, i + 2)), x2 = fj.x + fj.lx * sd * (hw - 0.2), z2 = fj.z + fj.lz * sd * (hw - 0.2), y2 = fj.y + 2.9 + 0.25 * Math.sin((i + 2) * 0.9);
            beam(gO, [x, y + 0.15, z], [x2, y2 + 0.15, z2], 0.04, "cocoaD");
          }
        });
      }
    }
    // T138b: a point of the tunnel at arc length s (its rail, interpolated between the 1 m rings), lat m to the left, dy over the floor
    const Ltun = tcum[n - 1];
    const tunAt = (sv, lat, dy) => {
      sv = Math.max(0, Math.min(Ltun, sv));
      let i = 0; while (i < n - 2 && tcum[i + 1] < sv) i++;
      const u = (sv - tcum[i]) / Math.max(1e-6, tcum[i + 1] - tcum[i]), A = frame(i), B = frame(i + 1);
      let tx = A.tx + (B.tx - A.tx) * u, tz = A.tz + (B.tz - A.tz) * u; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      return [A.x + (B.x - A.x) * u - tz * lat, A.y + (B.y - A.y) * u + dy, A.z + (B.z - A.z) * u + tx * lat];
    };
    const tunTan = (sv) => { const a = tunAt(sv - 0.05, 0, 0), b = tunAt(sv + 0.05, 0, 0), L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L]; };
    // the cream across each pit: one strip from wall to wall, uvs by arc length along the tunnel (u) and metres across (v), so the cream
    // texture runs on without a seam from quad to quad (T138 mapped each 1 m quad on its own ring's axes: a jump in the texture every metre)
    for (const r of pitRange) {
      const a0 = r.a - 0.2, b0 = r.b + 0.2, m = Math.max(1, Math.ceil(b0 - a0)), mid = tunAt((a0 + b0) / 2, 0, 0);
      add(mid[0], mid[2], "cream", (gO, gG) => {
        for (let k = 0; k < m; k++) {
          const sa = a0 + ((b0 - a0) * k) / m, sb = a0 + ((b0 - a0) * (k + 1)) / m, C = (sv, lat) => { const q = tunAt(sv, lat, 0); return [q[0], r.cream, q[2]]; };
          const uv = new Map([[0, [-sa * CB.flow.k.cream, hw * CB.flow.across]], [1, [-sb * CB.flow.k.cream, hw * CB.flow.across]], [2, [-sb * CB.flow.k.cream, -hw * CB.flow.across]], [3, [-sa * CB.flow.k.cream, -hw * CB.flow.across]]]);
          const Q = [C(sa, hw), C(sb, hw), C(sb, -hw), C(sa, -hw)];
          gG.uvAt = (q) => uv.get(Q.findIndex((v) => v[0] === q[0] && v[2] === q[2]));
          quad(gG, Q[0], Q[1], Q[2], Q[3], col(CREAM_TINT), UP);
          gG.uvAt = null;
        }
      });
    }
    // the chocolate benches on the floor beside the path (outside the pits): pillowy chocolate-bar segments, the light catches their crowns,
    // the lip toward the path and the grooves fall into shade; closed at every end (a pit edge, the mouth, the portal) down to the floor
    { const runs = []; let s0 = 0;
      for (const r of [...pitRange].sort((p, q) => p.a - q.a)) { if (r.a - s0 > 0.5) runs.push([s0, r.a]); s0 = Math.max(s0, r.b); }
      if (Ltun - s0 > 0.5) runs.push([s0, Ltun]);
      const B = BENCH, base = -0.06, colAt = (ia, ib) => (ia === 0 ? col("cocoaD") : ia === 1 || ib === 0 || ib === B.v.length - 2 ? col("cocoa") : ia === 3 ? toward(col("choc"), 0.14) : col("choc")); // (the crown catches the light)
      for (const [ra, rb] of runs) {
        const m = Math.max(1, Math.round((rb - ra) / B.len));
        for (let k = 0; k < m; k++) {
          const sa = ra + ((rb - ra) * k) / m, sb = ra + ((rb - ra) * (k + 1)) / m, mid = tunAt((sa + sb) / 2, 0, 0), first = k === 0, last = k === m - 1;
          // T142: a closed cocoa foot under the bar down into the trail's bank (beside the path the bank falls away: the bench hung over it)
          add(mid[0], mid[2], "benchFoot", (gO) => {
            for (const sd of [1, -1]) {
              const l0 = sd * B.lat[0], l1 = sd * B.lat[B.lat.length - 1], y0 = base - 2.2, y1 = base - 0.01, C8 = [];
              for (const sv of [sa, sb]) for (const l of [l0, l1]) for (const dy of [y0, y1]) C8.push(tunAt(sv, l, dy));
              const ctr = tunAt((sa + sb) / 2, (l0 + l1) / 2, (y0 + y1) / 2), F = (i, j, k, m) => { const q = [C8[i], C8[j], C8[k], C8[m]], c = [(q[0][0] + q[2][0]) / 2 - ctr[0], (q[0][1] + q[2][1]) / 2 - ctr[1], (q[0][2] + q[2][2]) / 2 - ctr[2]]; quad(gO, ...q, col("cocoaD"), c); };
              F(0, 1, 3, 2); F(4, 5, 7, 6); F(0, 1, 5, 4); F(2, 3, 7, 6); F(0, 2, 6, 4); F(1, 3, 7, 5);
            }
          });
          add(mid[0], mid[2], "bench", (gO, gG, gR, gS) => {
            for (const sd of [1, -1]) {
              const Pt = (iv, ia) => tunAt(sa + (sb - sa) * B.v[iv], sd * B.lat[ia], base + B.h[ia] * B.k[iv]);
              for (let iv = 0; iv < B.v.length - 1; iv++) for (let ia = 0; ia < B.lat.length - 1; ia++) quad(gS, Pt(iv, ia), Pt(iv + 1, ia), Pt(iv + 1, ia + 1), Pt(iv, ia + 1), colAt(ia, iv), UP);
              for (const [iv, end] of [[0, first], [B.v.length - 1, last]]) { // the closed end of a run
                if (!end) continue;
                const t = tunTan(sa + (sb - sa) * B.v[iv]), want = iv === 0 ? t.map((v) => -v) : t, sv = sa + (sb - sa) * B.v[iv];
                for (let ia = 0; ia < B.lat.length - 1; ia++) quad(gS, tunAt(sv, sd * B.lat[ia], base), tunAt(sv, sd * B.lat[ia + 1], base), Pt(iv, ia + 1), Pt(iv, ia), col("cocoaD"), want);
              }
            }
          });
        }
      }
    }
    // the pits' end walls: across the tunnel from the path's end down into the cream
    for (const r of pitRange) {
      for (const [s, dir] of [[r.a, 1], [r.b, -1]]) {
        let i = 0; while (i < n - 2 && tcum[i + 1] < s) i++;
        const f = frame(i), u = (s - tcum[i]) / Math.max(1e-6, tcum[Math.min(n - 1, i + 1)] - tcum[i]), x = T[i][0] + (T[Math.min(n - 1, i + 1)][0] - T[i][0]) * u, z = T[i][2] + (T[Math.min(n - 1, i + 1)][2] - T[i][2]) * u, y = T[i][1] + (T[Math.min(n - 1, i + 1)][1] - T[i][1]) * u;
        const A = [x + f.lx * hw, z + f.lz * hw], B = [x - f.lx * hw, z - f.lz * hw];
        add(x, z, "pitwall", (gO, gG, gR, gS) => {
          layeredWall(gO, A, B, r.cream - 0.4, y - 0.3, [f.tx * dir, 0, f.tz * dir], 1);
          quad(gS, [A[0], y - 0.3, A[1]], [B[0], y - 0.3, B[1]], [B[0], y - 0.06, B[1]], [A[0], y - 0.06, A[1]], col("van"), [f.tx * dir, 0, f.tz * dir]);
          drips(gS, A, B, y - 0.28, 7, 0.45, col("van"), [f.tx * dir, 0, f.tz * dir]);
        });
      }
    }
    // the mouth and the portal: a wafer frame (two posts and a lintel, closed boxes) with frosting drips and candy dots
    const frameAt = (i, inward, name) => {
      const f = frame(i), back = inward, yaw = Math.atan2(f.tx, f.tz) + (back < 0 ? Math.PI : 0);
      const W = hw + 0.7 + 1.6, depth = 3.6, cx = f.x + f.tx * back * (depth / 2 - 0.9), cz = f.z + f.tz * back * (depth / 2 - 0.9), y0 = f.y - 0.8, yTop = f.y + H + 1.7;
      add(f.x, f.z, name, (gO, gG, gR, gS) => {
        const LP = (lat) => [cx + f.lx * lat, cz + f.lz * lat];
        for (const sd of [1, -1]) { const p = LP(sd * (hw + 0.7 + 1.6 - 1.2)); box(gS, p[0], (y0 + yTop - 1.3) / 2, p[1], 2.4, yTop - 1.3 - y0, depth, yaw, col("waferB"), { top: col("waferL") }); }
        const p = LP(0); box(gS, p[0], yTop - 0.95, p[1], 2 * W, 1.9, depth, yaw, col("waferB"), { top: col("straw") });
        // the arch's frosting edge with drips, and a row of candy dots over the opening
        const fo = [f.tx * -back, 0, f.tz * -back], E = (lat) => [cx - f.tx * back * (depth / 2 + 0.02) + f.lx * lat, cz - f.tz * back * (depth / 2 + 0.02) + f.lz * lat];
        drips(gS, E(W), E(-W), yTop - 0.05, 12, 0.7, col("straw"), fo);
        for (let k = -4; k <= 4; k++) { const q = E(k * 1.15); ball(gS, q[0], yTop - 1.15, q[1], 0.2, 6, col(["cherry", "mint", "lemon"][(k + 9) % 3])); }
        for (const sd of [1, -1]) for (let y = y0 + 0.9; y < yTop - 1.6; y += 1.2) { const q = E(sd * (hw + 0.7 + 1.6 - 1.2)); frustum(gS, q[0], q[1], 0.16, 0.12, y, y + 0.12, 6, col("waferTan"), { top: col("waferTan") }); } // wafer studs
      });
    };
    frameAt(0, 1, "mouth");
    frameAt(n - 1, -1, "portal");
  }

  // -- the giant cupcakes (the cave chain, the summit cupcake): pleated wrappers with the tunnel's hole, frosting caps, domes, cherries --
  const WRAP = [["straw", "van"], ["mint", "van"], ["lav", "van"], ["meadow", "frost"]];
  const tunnelHole = (x, z, y0, y1) => {
    for (const [pts, hw, h] of [[tunnel.pts, tunnel.hw, tunnel.h], [cut.pts, cut.hw, cut.h]]) {
      if (!pts || pts.length < 2) continue;
      const L = lineDist(pts, x, z);
      if (L.d > hw + 0.7 + 0.6) continue;
      const p = pts[L.i], fy = Array.isArray(p) ? p[1] : 0;
      if (y1 > fy - 3.2 && y0 < fy + h + 0.4) return true;
    }
    return false;
  };
  for (const c of cakes) {
    const cols = WRAP[c.i % WRAP.length], N = 2 * Math.round(Math.max(24, (2 * Math.PI * c.r) / (c.plaza ? 2.0 : 1.6)) / 2), wTop = c.plaza ? plaza.y - 0.75 : c.top - 0.35, y0 = Math.min(CB.plainY - 0.6, ringLow(c.x, c.z, c.r * 1.02) - 0.2); // (T142: down to the drawn plain all round)
    const rows = []; for (let y = y0; y < wTop - 1e-6;) { const y1 = Math.min(wTop, y < 9 ? 10 : y + 3.2); rows.push([y, y1]); y = y1; } // (one tall row under the tunnel's floor)
    const rAt = (y) => c.r * (y < 10 ? 0.9 + 0.1 * clamp01((y - y0) / (10 - y0)) : 1);
    const rot = c.i * 0.37;
    // the wrapper in angular slices (each slice its own item, so a giant cupcake spreads over the cells it stands in)
    const SL = Math.max(1, Math.round(N / 12));
    for (let k0 = 0; k0 < N; k0 += SL) {
      const am = rot + ((k0 + SL / 2) / N) * 2 * Math.PI;
      add(c.x + Math.sin(am) * c.r, c.z + Math.cos(am) * c.r, "wrapper", (gO) => {
        for (const [ya, yb] of rows) pleatRing(gO, c.x, c.z, rAt(ya), rAt(yb), ya, yb, N, cols, (k, am2) => k < k0 || k >= k0 + SL || tunnelHole(c.x + Math.sin(am2) * c.r, c.z + Math.cos(am2) * c.r, ya, yb), rot);
        // the wrapper's paper rim at the top
        pleatRing(gO, c.x, c.z, c.r * 1.0, c.r * 1.02, wTop, wTop + 0.18, N, ["frost"], (k, am2) => k < k0 || k >= k0 + SL || tunnelHole(c.x + Math.sin(am2) * c.r, c.z + Math.cos(am2) * c.r, wTop, wTop + 0.18), rot);
      });
    }
    const frost = c.plaza ? "straw" : ["straw", "van", "meadow", "mint"][c.i % 4], light = c.plaza ? "meadow" : ["meadow", "frost", "frost", "frost"][c.i % 4];
    const capY = c.plaza ? plaza.y - 0.03 : c.top + 0.25, NC = Math.max(18, Math.round(N / 3));
    // T142b: a drip whose tip would hang over a path (its strip and the trail's banks, BANK_OUT m past its edge) within 1.5 m is left out:
    // where the rim walk comes in under the summit cupcake's cap a drip hung 1.0 m over the walk's bank (the cap bulges 1.6 m out past
    // the wrapper there, nothing under it but the path)
    const BANK_OUT = 1.4, overPath = (x, z, foot) => ribbons.some(({ rb, kind }) => { if (kind === "tunnel") return false; const L = ribbonLocal(rb, x, z); return !!L && L.s > -BANK_OUT && L.s < rb.length + BANK_OUT && Math.abs(L.t) < rb.hw + BANK_OUT && foot - ribbonElevation(rb, Math.max(0, Math.min(rb.length, L.s))) < 1.5 && foot > ribbonElevation(rb, Math.max(0, Math.min(rb.length, L.s))) - 3; });
    add(c.x, c.z, "frosting", (gO, gG, gR, gS) => {
      // the frosting cap: it bulges out over the wrapper's top edge, drips hang down from it
      frustum(gS, c.x, c.z, c.r * 1.0, c.r * 1.07, wTop + 0.12, capY - 0.25, NC, col(frost), { rot: rot / DEG });
      frustum(gS, c.x, c.z, c.r * 1.07, c.r * 1.04, capY - 0.25, capY, NC, col(light), { rot: rot / DEG, top: c.dome || c.plaza ? null : col(light) }); // (the plaza's top is drawn as the walkable frosting below)
      for (let k = 0; k < NC; k += 1) {
        const a0 = rot + (k / NC) * 2 * Math.PI, a1 = rot + ((k + 1) / NC) * 2 * Math.PI, rr = onFace(c.r * 1.068, NC); // (T142: on the cap's face; at 1.072 r they hung up to 0.2 m off it)
        const len = (k % 3 === 0 ? 1.4 : 0.7) + 0.35 * ((k * 5) % 3), am = (a0 + a1) / 2;
        if (overPath(c.x + Math.sin(am) * rr, c.z + Math.cos(am) * rr, capY - 0.3 - len)) continue;
        drips(gS, [c.x + Math.sin(a0) * rr, c.z + Math.cos(a0) * rr], [c.x + Math.sin(a1) * rr, c.z + Math.cos(a1) * rr], capY - 0.3, 1, len, col(frost), [Math.sin(am), 0, Math.cos(am)]);
      }
      if (c.dome) {
        const R = c.r * 1.04, h = Math.min(7, c.r * 0.5);
        frostingDome(gS, c.x, c.z, [[R, capY], [R * 0.93, capY + h * 0.3], [R * 0.76, capY + h * 0.6], [R * 0.5, capY + h * 0.84], [R * 0.2, capY + h], [0.05, capY + h * 1.02]], Math.max(14, Math.round(NC * 0.75)), frost, light, rot / DEG);
        // sprinkles all over the dome
        for (let k = 0; k < 26; k++) { const an = k * 2.399 + c.i, f = 0.25 + 0.65 * ((k * 37) % 100) / 100, y = capY + h * (1 - f * f) * 0.98 + 0.05, rr = R * f; beam(gS, [c.x + Math.sin(an) * rr, y, c.z + Math.cos(an) * rr], [c.x + Math.sin(an + 0.05) * rr, y + 0.06, c.z + Math.cos(an + 0.05) * rr + 0.25], 0.12, SPR[k % SPR.length]); }
        if (c.kind === "mouth") { ball(gS, c.x, capY + h + 1.4, c.z, 1.5, 10, col("cherry")); beam(gS, [c.x, capY + h + 2.7, c.z], [c.x + 0.6, capY + h + 4.2, c.z + 0.3], 0.16, "toasted"); }
        else ball(gS, c.x, capY + h + 0.35, c.z, 0.6, 8, col(["cherry", "straw", "lemon"][c.i % 3]));
      }
    });
  }

  // -- the summit: the plaza's top (the catch floor) with sprinkles, the rim roll, the cream swirl, the ledge columns, the summit ridge, the cherry --
  if (plaza) {
    const P = plaza, N = 48;
    for (let s0 = 0; s0 < N; s0 += 8) add(P.x + Math.sin((s0 + 4) / N * 2 * Math.PI) * P.r * 0.6, P.z + Math.cos((s0 + 4) / N * 2 * Math.PI) * P.r * 0.6, "plaza", (gO, gG, gR, gS) => {
      for (let k = s0; k < s0 + 8; k++) { // the top: a fan of wedges in two tones (receiving, she stands on it)
        const a0 = (k / N) * 2 * Math.PI, a1 = ((k + 1) / N) * 2 * Math.PI, Q = (r, a) => [P.x + Math.sin(a) * r, P.y - 0.03, P.z + Math.cos(a) * r];
        tri(gS, [P.x, P.y - 0.03, P.z], Q(P.r * 0.5, a0), Q(P.r * 0.5, a1), col("van"), UP);
        quad(gS, Q(P.r * 0.5, a0), Q(P.r * 1.04, a0), Q(P.r * 1.04, a1), Q(P.r * 0.5, a1), col(k % 2 ? "frost" : "van"), UP);
      }
    });
    const rr = rng(77);
    for (let k = 0; k < 260; k++) { const a = rr() * 2 * Math.PI, r = Math.sqrt(rr()) * P.r * 0.98, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r, an = rr() * Math.PI, c = SPR[k % SPR.length]; if (!bitFree(x, z, 0.18)) continue; take(x, z, 0.18); add(x, z, "bits", (gO, gG, gR) => flatBit(gR, x, P.y - 0.015, z, an, 0.05, 0.16, c)); } // (T142: no two overlap)
    // the rim roll (a soft frosting roll on the edge; the invisible barrier ring stands over it), open where the rim walk comes in
    const rim = stage.pieces.filter((p) => p.plazaRim);
    // (T142: as thick as its collider (0.6 reached 5-7 cm into her room) and every other one 2 cm thinner: the joints share no plane)
    for (const [k, p] of rim.entries()) add(p.x, p.z, "rimRoll", (gO, gG, gR, gS) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), h = p.d / 2 - 0.05; beam(gS, [p.x - s * h, P.y + 0.2, p.z - c * h], [p.x + s * h, P.y + 0.2, p.z + c * h], k % 2 ? 0.44 : 0.46, k % 2 ? "straw" : "meadow"); });
  }
  if (C.swirl) { // the cream swirl: soft-serve tiers (vanilla / strawberry) with drips, sprinkles and a swirl tip
    const S = C.swirl, tiers = 6, H = S.top - S.y0;
    add(S.x, S.z, "swirl", (gO, gG, gR, gS) => {
      let y = S.y0 - 0.05;
      for (let k = 0; k < tiers; k++) {
        const f0 = k / tiers, f1 = (k + 1) / tiers, r0 = S.r * (1 - 0.55 * f0), r1 = S.r * (1 - 0.55 * f1), h = H / tiers, cc = k % 2 ? "straw" : "van";
        frustum(gS, S.x, S.z, r0, r1 * 1.1, y, y + h * 0.72, 14, col(cc), { rot: k * 17, bottom: k === 0 ? col(cc) : null });
        frustum(gS, S.x, S.z, r1 * 1.1, r1 * 0.95, y + h * 0.72, y + h, 14, col(cc), { rot: k * 17, top: col(cc) });
        for (let j = 0; j < 14; j += 2) { const a0 = ((j * 360) / 14 + k * 17) * DEG, a1 = (((j + 1) * 360) / 14 + k * 17) * DEG, rr = onFace(r1 * 1.1, 14); /* (T142: on the tier's face) */ drips(gS, [S.x + Math.sin(a0) * rr, S.z + Math.cos(a0) * rr], [S.x + Math.sin(a1) * rr, S.z + Math.cos(a1) * rr], y + h * 0.72, 2, 0.7, col(k % 2 ? "van" : "straw"), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
        y += h;
      }
      frustum(gS, S.x, S.z, S.r * 0.43, 0.04, y, y + 2.2, 10, col("straw"), { rot: 9 });
      // sprinkles: T142: on each tier's lower face (its radius at that height; they hung up to 1.1 m off the swirl)
      { let yy = S.y0 - 0.05, kk = 0;
        for (let k = 0; k < tiers; k++) {
          const f0 = k / tiers, f1 = (k + 1) / tiers, r0 = S.r * (1 - 0.55 * f0), r1 = S.r * (1 - 0.55 * f1), h = H / tiers;
          for (const u of [0.25, 0.5, 0.75]) { const an = kk * 2.1, r = onFace(r0 + (r1 * 1.1 - r0) * u, 14) + 0.01, y1 = yy + h * 0.72 * u; beam(gS, [S.x + Math.sin(an) * r, y1, S.z + Math.cos(an) * r], [S.x + Math.sin(an + 0.06) * r, y1 + 0.22, S.z + Math.cos(an + 0.06) * r], 0.08, SPR[kk % SPR.length]); kk++; }
          yy += h;
        } }
    });
  }
  // the beat pieces drawn over their colliders: the cave's step lights (tight discs), the climb's ledge columns and landing (tight oboxes)
  for (const p of stage.pieces) {
    if (p.cliff === "stepLight") {
      const top = p.y + p.h / 2, cream = (C.pits && C.pits[0] && C.pits[0].cream) || top - 2;
      add(p.x, p.z, "stepLight", (gO, gG, gR, gS, gL) => {
        frustum(gS, p.x, p.z, p.r * 0.55, p.r * 0.7, cream - 0.6, top - 0.32, 10, col("van"), { rot: 9 }); // a cream column out of the pit
        frustum(gS, p.x, p.z, p.r * 0.96, p.r, top - 0.32, top - 0.1, 14, col("waferB"), { bottom: col("waferTan"), rot: 4 });
        frustum(gS, p.x, p.z, p.r, p.r * 0.97, top - 0.1, top, 14, col("waferL"), { top: col("waferL"), rot: 4 }); // the wafer top she stands on
        for (let k = 0; k < 3; k++) { const o = (k - 1) * p.r * 0.5; beam(gS, [p.x - p.r * 0.6, top + 0.006, p.z + o], [p.x + p.r * 0.6, top + 0.006, p.z + o], 0.04, "waferTan"); beam(gS, [p.x + o, top + 0.006, p.z - p.r * 0.6], [p.x + o, top + 0.006, p.z + p.r * 0.6], 0.04, "waferTan"); } // the wafer grid (T138b: <= 0.03 m proud of the top)
        for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI + 0.2; ball(gL, p.x + Math.sin(a) * p.r * 0.985, top - 0.2, p.z + Math.cos(a) * p.r * 0.985, 0.1, 4, col(["lampY", "lampP", "lampC", "lemon"][k % 4])); } // the sprinkle lights round the rim
      });
    } else if (p.cliff === "ledge" || p.cliff === "landing") {
      const top = p.y + p.h / 2, bottom = p.y - p.h / 2, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      add(p.x, p.z, "ledge", (gO, gG, gR, gS) => {
        const W = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c], a = p.w / 2, b = p.d / 2;
        const corners = [W(a, b), W(-a, b), W(-a, -b), W(a, -b)];
        // the column: cocoa sponge and vanilla cream bands (absolute), a pink frosting collar under the wafer slab with drips
        for (let k = 0; k < 4; k++) { const A = corners[k], B = corners[(k + 1) % 4], mx = (A[0] + B[0]) / 2 - p.x, mz = (A[1] + B[1]) / 2 - p.z; layeredWall(gO, A, B, bottom, top - 0.75, [mx, 0, mz], 1); quad(gS, [A[0], top - 0.75, A[1]], [B[0], top - 0.75, B[1]], [B[0], top - 0.4, B[1]], [A[0], top - 0.4, A[1]], col("straw"), [mx, 0, mz]); drips(gS, A, B, top - 0.73, 3, 0.5, col("straw"), [mx, 0, mz]); }
        box(gS, p.x, top - 0.2, p.z, p.w, 0.4, p.d, p.yaw, col("waferB"), { top: col("waferL") }); // the wafer slab (its top = the collision top)
        for (let k = 1; k < 4; k++) { const A = W(-a + 0.2, -b + (p.d * k) / 4), B = W(a - 0.2, -b + (p.d * k) / 4); beam(gS, [A[0], top + 0.004, A[1]], [B[0], top + 0.004, B[1]], 0.05, "waferTan"); const D = W(-a + (p.w * k) / 4, -b + 0.2), E = W(-a + (p.w * k) / 4, b - 0.2); beam(gS, [D[0], top + 0.004, D[1]], [E[0], top + 0.004, E[1]], 0.05, "waferTan"); } // (T138b: <= 0.03 m proud)
      });
    }
  }
  // the summit ridge (under the summit top: a cream ridge down to the plaza) is drawn as the path's cliff body; the giant cherry by the gate
  if (stage.goal) {
    const g0 = stage.goal, fx = Math.sin(g0.yaw), fz = Math.cos(g0.yaw), rx = fz, rz = -fx;
    const cx = g0.x - fx * 3 + rx * 6.2, cz = g0.z - fz * 3 + rz * 6.2, y = g0.y;
    add(cx, cz, "cherry", (gO, gG, gR, gS) => {
      frustum(gS, cx, cz, 2.2, 1.6, y - 4, y + 0.3, 12, col("van"), { top: col("frost") }); // a cream dollop on the ridge's shoulder
      for (let k = 0; k < 12; k += 2) { const a0 = (k / 12) * 2 * Math.PI, a1 = ((k + 1) / 12) * 2 * Math.PI; drips(gS, [cx + Math.sin(a0) * onFace(1.72, 12), cz + Math.cos(a0) * onFace(1.72, 12)], [cx + Math.sin(a1) * onFace(1.72, 12), cz + Math.cos(a1) * onFace(1.72, 12)], y - 0.6, 2, 0.8, col("frost"), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
      ball(gS, cx, y + 2.1, cz, 2.0, 12, col("cherry"));
      ball(gS, cx - 0.6, y + 2.9, cz - 0.6, 0.45, 6, toward(col("cherry"), 0.6)); // its shine
      let prev = [cx, y + 3.9, cz];
      for (let k = 1; k <= 5; k++) { const t = k / 5, p = [cx + 1.6 * t * t, y + 3.9 + 2.6 * Math.sin(t * 1.4), cz + 0.5 * t]; beam(gS, prev, p, 0.22, "toasted"); prev = p; }
    });
  }

  // -- the valve ledge: an open chocolate valve (static stand-in) on the uphill side of the checkpoint pad: a pipe out of the next tier's wall,
  //    a red wheel turned open, pink frosting pouring from its spout into a little wafer cup on the rim beside the path --
  if (C.valve) {
    const V = C.valve, fx = Math.sin(V.yaw), fz = Math.cos(V.yaw), lx = fz * V.side, lz = -fx * V.side; // lx / lz: from the path's centre toward the valve (side -1 = left)
    add(V.x, V.z, "valve", (gO, gG, gR, gS) => {
      const B = (lat, along = 0) => [V.x + lx * lat + fx * along, V.z + lz * lat + fz * along]; // lat: m from the path's centre line
      const y = V.y + 1.7, wall = 2.75, spout = 2.68; // (T142: the cup 0.18 m further out: it stood 0.11 m in her way)
      const p0 = B(wall + 0.6), p1 = B(spout);
      beam(gS, [p0[0], y, p0[1]], [p1[0], y, p1[1]], 0.42, "choc"); // the pipe out of the wall
      frustum(gS, p1[0], p1[1], 0.27, 0.27, y - 0.55, y - 0.15, 8, col("cocoaD"), { top: col("cocoaD"), bottom: col("cocoaD") }); // the spout
      const w = B(wall - 0.05, 0), wy = y + 0.7; // the wheel on its stem, turned open
      beam(gS, [w[0], y + 0.15, w[1]], [w[0], wy, w[1]], 0.12, "cocoaD");
      for (let k = 0; k < 8; k++) { const a0 = (k / 8) * 2 * Math.PI, a1 = ((k + 1) / 8) * 2 * Math.PI, R = 0.55; beam(gS, [w[0] + Math.sin(a0) * R, wy, w[1] + Math.cos(a0) * R], [w[0] + Math.sin(a1) * R, wy, w[1] + Math.cos(a1) * R], 0.11, "caneR"); if (k % 2 === 0) beam(gS, [w[0], wy, w[1]], [w[0] + Math.sin(a0) * R, wy, w[1] + Math.cos(a0) * R], 0.07, "pepW"); }
      ball(gS, w[0], wy, w[1], 0.14, 6, col("cherry"));
      // the pour (a flowing pink ribbon, two faces) and the wafer cup it falls into
      gG.uvAt = (q) => [-(q[1]) * CB.flow.k.pour, (q[0] * fx + q[2] * fz) * 0.5];
      const s0 = [p1[0], y - 0.55, p1[1]], s1 = [p1[0], V.y + 0.3, p1[1]];
      for (const sd of [1, -1]) quad(gG, [s0[0] + fx * 0.13, s0[1], s0[2] + fz * 0.13], [s0[0] - fx * 0.13, s0[1], s0[2] - fz * 0.13], [s1[0] - fx * 0.16, s1[1], s1[2] - fz * 0.16], [s1[0] + fx * 0.16, s1[1], s1[2] + fz * 0.16], col("straw"), [-lx * sd, 0, -lz * sd]);
      gG.uvAt = null;
      frustum(gS, s1[0], s1[2], 0.26, 0.32, V.y - 0.1, V.y + 0.32, 10, col("waferB"), { top: col("straw"), bottom: col("waferB") });
    });
  }
  // -- the drip tracks over the drip lanes: a pink streak down the uphill tier's wall and a frosting spout where the drips form --
  for (const d of C.drips || []) {
    const dx = d.to.x - d.from.x, dz = d.to.z - d.from.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; // down the slide
    add(d.from.x, d.from.z, "dripTrack", (gO, gG, gR, gS) => {
      const x = d.from.x - ux * 0.05, z = d.from.z - uz * 0.05, y = d.from.y, px = -uz, pz = ux;
      for (let k = 0; k < 4; k++) quad(gS, [x + px * 0.5, y + 0.05 + k * 0.32, z + pz * 0.5], [x - px * 0.5, y + 0.05 + k * 0.32, z - pz * 0.5], [x - px * (0.45 - k * 0.05), y + 0.37 + k * 0.32, z - pz * (0.45 - k * 0.05)], [x + px * (0.45 - k * 0.05), y + 0.37 + k * 0.32, z + pz * (0.45 - k * 0.05)], col(k % 2 ? "meadow" : "straw"), [ux, 0, uz]);
      ball(gS, x + ux * 0.1, y + 1.55, z + uz * 0.1, 0.42, 8, col("straw"), { sy: 0.8 });
    });
  }

  // -- floor bits: sprinkles and wafer crumbs on every path (the receiving mesh: her shadow shows on them) --
  for (const R of ribbons) {
    const { rb } = R;
    for (let s = 0.5; s < rb.length - 0.3; s += 1) {
      const q = ribbonPointAt(rb, s), bits = [];
      for (let k = 0; k < 2; k++) { const lat = (rnd() * 2 - 1) * (rb.hw - 0.4), fwd = rnd() - 0.5, b = { x: q.x - q.tz * lat + q.tx * fwd, z: q.z + q.tx * lat + q.tz * fwd, a: rnd() * Math.PI, crumb: rnd() < 0.25, c: rnd(), y: ribbonPointAt(rb, s + fwd).y }; if (!bitFree(b.x, b.z, 0.14)) continue; take(b.x, b.z, 0.14); bits.push(b); } // (T142: no overlaps; each at the path's own height)
      add(q.x, q.z, "bits", (gO, gG, g) => {
        for (const b of bits) {
          if (b.crumb) { const w = 0.05 + 0.05 * b.c; prism(g, [[b.x - w, b.z - w * 0.7], [b.x + w * 0.9, b.z - w * 0.5], [b.x + w * 0.7, b.z + w], [b.x - w * 0.8, b.z + w * 0.8]], b.y - 0.03, b.y + 0.04, col("waferB"), col("waferTan")); }
          else flatBit(g, b.x, b.y + 0.012, b.z, b.a, 0.035, 0.11, SPR[Math.floor(b.c * SPR.length)]);
        }
      });
    }
  }

  // -- the start arch (the gate back to the hub): two mini cupcakes as posts and a frosting lintel with candy dots --
  { const R0 = ribbons.find((r) => r.kind === "path"), q = ribbonPointAt(R0.rb, 0), lx = -q.tz, lz = q.tx, bx = q.x - q.tx * 1.6, bz = q.z - q.tz * 1.6, yaw = Math.atan2(q.tx, q.tz), w = R0.rb.hw + 0.5;
    add(bx, bz, "arch", (g) => {
      for (const f of [-1, 1]) { const x = bx + lx * f * w, z = bz + lz * f * w; pleatRing(g, x, z, 0.62, 0.8, q.y - 0.1, q.y + 1.5, 12, ["straw", "van"]); frostingDome(g, x, z, [[0.86, q.y + 1.5], [0.8, q.y + 1.9], [0.55, q.y + 2.25], [0.2, q.y + 2.45], [0.03, q.y + 2.5]], 10, "meadow", "frost"); ball(g, x, q.y + 2.65, z, 0.2, 6, col("cherry")); }
      box(g, bx, q.y + 3.1, bz, 2 * w + 1.4, 0.5, 0.8, yaw, col("straw"), { top: col("frost") });
      for (let k = -4; k <= 4; k++) ball(g, bx + lx * k * (w / 4.2), q.y + 2.8, bz + lz * k * (w / 4.2), 0.15, 6, col(["cherry", "mint", "lemon"][(k + 9) % 3]));
    }); }
  if (stage.goal && stage.key) {
    const sp = keySpot(stage.goal, stage.key);
    add(sp.x, sp.z, "pedestal", (gO, gG, g) => {
      // T138b: an inlay flush with the path (<= 0.03 m proud: she walks over it to the key; it was a 0.11 m step she sank into)
      frustum(g, sp.x, sp.z, 0.95, 0.9, sp.floor - 0.02, sp.floor + 0.015, 12, col("waferB"), { top: col("straw") });
      frustum(g, sp.x, sp.z, 0.6, 0.58, sp.floor + 0.015, sp.floor + 0.028, 12, col("frost"), { top: col("cherry") });
    });
  }

  // -- the landmarks on the plain: giant sundaes, ice-cream cones, cupcakes, candy canes; the candy-cane zipline (decor only) --
  const busy = [];
  for (const R of ribbons) for (let s = 0; s <= R.rb.length; s += 2) { const q = ribbonPointAt(R.rb, s); busy.push([q.x, q.z, R.rb.hw + CB.rim + 3]); }
  for (const c of cakes) busy.push([c.x, c.z, c.r * 1.08 + 3]);
  const free = (x, z, r) => busy.every(([bx, bz, br]) => Math.hypot(x - bx, z - bz) > br + r);
  const xs = plan.rail.map((p) => p[0]), zs = plan.rail.map((p) => p[2]);
  const X0 = Math.min(...xs) - 70, X1 = Math.max(...xs) + 70, Z0 = Math.min(...zs) - 70, Z1 = Math.max(...zs) + 70;
  const nearRail = (x, z) => lineDist(plan.rail2, x, z).d;
  const marks = [];
  for (let k = 0; k < 900 && marks.length < 24; k++) {
    const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0), kind = ["sundae", "cone", "cake", "cane", "cone", "sundae", "cake", "lolly"][marks.length % 8];
    const r = { sundae: 4.5, cone: 3.2, cake: 4.2, cane: 1.5, lolly: 2.2 }[kind], d = nearRail(x, z);
    if (d < 16 || d > 85 || !free(x, z, r) || marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + r + 5)) continue;
    marks.push({ x, z, r, kind, s: 0.75 + rnd() * 0.6, seed: k });
  }
  for (const m of marks) {
    const S = m.s, x = m.x, z = m.z, rr = rng(m.seed + 11), y = ringLow(x, z, ({ sundae: 1.6, cone: 2.6, cake: 4.2, cane: 0.7, lolly: 0.5 }[m.kind] || 1) * S) - 0.2; // (T142: on the drawn plain's lowest point under its foot)
    if (m.kind === "sundae") add(x, z, "sundae", (g) => { const gS = g; // a glass sundae cup on a stem: scoops, whipped cream, sauce, a cherry, a wafer
      frustum(g, x, z, 1.6 * S, 1.2 * S, y, y + 0.5 * S, 10, col("frost"), { top: col("frost") });
      frustum(g, x, z, 0.38 * S, 0.38 * S, y + 0.5 * S, y + 3.2 * S, 8, col("cyan"));
      frustum(g, x, z, 0.5 * S, 3.2 * S, y + 3.2 * S, y + 6.2 * S, 12, col("cyan"), { bottom: col("cyanD") });
      frustum(g, x, z, 3.15 * S, 3.15 * S, y + 6.0 * S, y + 6.3 * S, 12, col("cyanD"), { top: col("van") });
      const sc = ["straw", "van", "mint", "choc"].sort(() => rr() - 0.5);
      for (let k = 0; k < 3; k++) { const a = k * 2.1, px = x + Math.sin(a) * 1.3 * S, pz = z + Math.cos(a) * 1.3 * S; ball(gS, px, y + 7.1 * S, pz, 1.45 * S, 10, col(sc[k])); }
      ball(gS, x, y + 8.5 * S, z, 1.35 * S, 10, col(sc[3]));
      frustum(gS, x, z, 1.1 * S, 0.05, y + 9.4 * S, y + 11.2 * S, 10, col("frost"), { bottom: col("frost"), rot: 15 }); // whipped cream
      for (let k = 0; k < 10; k += 2) { const a0 = (k / 10) * 6.283, a1 = ((k + 1) / 10) * 6.283; drips(gS, [x + Math.sin(a0) * 1.05 * S, z + Math.cos(a0) * 1.05 * S], [x + Math.sin(a1) * 1.05 * S, z + Math.cos(a1) * 1.05 * S], y + 8.9 * S, 2, 1.0 * S, col("choc"), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
      ball(gS, x, y + 11.6 * S, z, 0.6 * S, 8, col("cherry"));
      beam(gS, [x + 0.9 * S, y + 7.5 * S, z], [x + 2.2 * S, y + 11 * S, z + 0.4 * S], 0.5 * S, "waferL");
    });
    else if (m.kind === "cone") add(x, z, "cone", (g) => { const gS = g; // an ice-cream cone standing on its tip in a cream puddle: wafer cone, two scoops, drips
      frustum(g, x, z, 2.6 * S, 2.2 * S, y - 0.1, y + 0.25, 10, col("van"), { top: col("van") });
      frustum(g, x, z, 0.15, 2.4 * S, y + 0.05, y + 8 * S, 12, col("waferL"), { alt: [col("waferL"), col("waferTan")], top: col("waferTan"), rot: 7 }); // (T142: turned off the puddle's facets)
      // (T142: no wafer ridge rings round the cone any more: they lay in (or a few mm off) the cone's own face planes and z-fought; the alternating
      // wafer facets carry the pattern)
      const a = ["straw", "mint", "lav", "lemon", "choc"], c1 = a[Math.floor(rr() * a.length)], c2 = a[Math.floor(rr() * a.length)];
      ball(gS, x, y + 8.9 * S, z, 2.5 * S, 10, col(c1)); ball(gS, x + 0.3 * S, y + 11.6 * S, z - 0.2 * S, 1.9 * S, 10, col(c2));
      for (let k = 0; k < 12; k += 2) { const a0 = (k / 12) * 6.283, a1 = ((k + 1) / 12) * 6.283; drips(gS, [x + Math.sin(a0) * 2.15 * S, z + Math.cos(a0) * 2.15 * S], [x + Math.sin(a1) * 2.15 * S, z + Math.cos(a1) * 2.15 * S], y + 8.4 * S, 1, 1.4 * S, col(c1), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
    });
    else if (m.kind === "cake") add(x, z, "cake", (g) => { const gS = g; // a small (house-sized) cupcake: pleated wrapper, frosting dome, a cherry
      const r = 3.6 * S, cc = [["straw", "van"], ["mint", "van"], ["lav", "frost"]][m.seed % 3];
      pleatRing(g, x, z, r * 0.85, r, y - 0.1, y + 4 * S, 20, cc);
      frostingDome(gS, x, z, [[r * 1.08, y + 4 * S], [r * 0.95, y + 5.3 * S], [r * 0.7, y + 6.4 * S], [r * 0.35, y + 7.1 * S], [0.04, y + 7.4 * S]], 16, ["straw", "meadow", "mint"][m.seed % 3], "frost");
      ball(gS, x, y + 7.9 * S, z, 0.7 * S, 8, col("cherry"));
    });
    else if (m.kind === "cane") add(x, z, "cane", (g) => { const h = (9 + rr() * 5) * S; caneStick(g, [x, y, z], [x, y + h, z], 0.7 * S, ["caneR", "pepW"].map(col), 1.0 * S, 6); let prev = [x, y + h, z]; const yaw = rr() * 6.28; for (let k = 1; k <= 4; k++) { const th = (k / 4) * Math.PI, p = [x + Math.sin(yaw) * 1.4 * S * (1 - Math.cos(th)), y + h + 1.4 * S * Math.sin(th), z + Math.cos(yaw) * 1.4 * S * (1 - Math.cos(th))]; caneStick(g, prev, p, 0.7 * S, [col(k % 2 ? "pepW" : "caneR")], 9, 6); prev = p; } });
    else add(x, z, "lolly", (g) => { const gS = g; // a swirl lollipop on a stick
      beam(g, [x, y, z], [x, y + 7 * S, z], 0.3 * S, "stick");
      const n = 14, R = 2.3 * S, a = ["straw", "mint", "lemon", "lav"][m.seed % 4], yaw = rr() * Math.PI, c = Math.cos(yaw), s = Math.sin(yaw);
      for (let k = 0; k < n; k++) { const a0 = (k / n) * 6.283, a1 = ((k + 1) / n) * 6.283, P = (r, an, d) => [x + (Math.cos(an) * r) * c + d * s, y + 8.6 * S + Math.sin(an) * r, z - (Math.cos(an) * r) * s + d * c]; for (const d of [-0.2, 0.2]) tri(gS, P(0, 0, d), P(R, a0, d), P(R, a1, d), col(k % 2 ? a : "pepW"), [s * Math.sign(d), 0, c * Math.sign(d)]); quad(gS, P(R, a0, -0.2), P(R, a1, -0.2), P(R, a1, 0.2), P(R, a0, 0.2), col(a), [Math.cos((a0 + a1) / 2) * c, Math.sin((a0 + a1) / 2), -Math.cos((a0 + a1) / 2) * s]); }
    });
  }
  { // the candy-cane zipline: two tall cane towers (one beside the terrace, one by a cone far out on the plain) and a striped cable between
    const q = ribbonPointAt(ribbons[0].rb, Math.min(14, ribbons[0].rb.length)), lx = -q.tz, lz = q.tx;
    const A = [q.x + lx * 14, q.z + lz * 14], B = [A[0] + q.tx * 30 + lx * 46, A[1] + q.tz * 30 + lz * 46];
    const ya = plainAt(A[0], A[1]), yb = plainAt(B[0], B[1]), ha = q.y + 9, hb = 9;
    add(A[0], A[1], "zipline", (g) => { const gS = g;
      caneStick(g, [A[0], ya, A[1]], [A[0], ha, A[1]], 0.6, ["caneR", "pepW"].map(col), 0.9, 6);
      caneStick(g, [B[0], yb, B[1]], [B[0], yb + hb, B[1]], 0.6, ["caneR", "pepW"].map(col), 0.9, 6);
      ball(gS, A[0], ha + 0.4, A[1], 0.6, 8, col("cherry")); ball(gS, B[0], yb + hb + 0.4, B[1], 0.6, 8, col("cherry"));
      const n = 14; let prev = [A[0], ha - 0.4, A[1]];
      for (let k = 1; k <= n; k++) { const t = k / n, p = [A[0] + (B[0] - A[0]) * t, ha - 0.4 + (yb + hb - 0.4 - ha + 0.4) * t - 3.2 * Math.sin(Math.PI * t), A[1] + (B[1] - A[1]) * t]; beam(g, prev, p, 0.12, k % 2 ? "caneR" : "pepW"); prev = p; }
      const t = 0.32, p = [A[0] + (B[0] - A[0]) * t, ha - 0.4 + (yb + hb - ha) * t - 3.2 * Math.sin(Math.PI * t), A[1] + (B[1] - A[1]) * t]; // a little wafer seat hanging on the line
      beam(g, p, [p[0], p[1] - 1.4, p[2]], 0.06, "cocoaD"); box(gS, p[0], p[1] - 1.5, p[2], 0.9, 0.18, 0.5, Math.atan2(B[0] - A[0], B[1] - A[1]), col("waferB"), { top: col("straw") });
    });
  }
  void UP; void DOWN; void prism;
  return items;
}

// ---- one cell: the plain under it, its items ----
const RECV_KINDS = new Set(["bits", "pedestal", "tunnel"]);
// ---- T142: the drawn plain (the cell's facets; props and walls stand on it, not on the smooth plainAt) ----
function groundGrid(plan, key) {
  if (!plan.grids) plan.grids = new Map();
  let gr = plan.grids.get(key);
  if (gr) return gr;
  const [ci, cj] = key.split(",").map(Number), x0 = ci * CB.cell, z0 = cj * CB.cell;
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const x = x0 + (a * CB.cell) / 4, z = z0 + (b * CB.cell) / 4; near = Math.min(near, lineDist(plan.rail2, x, z).d); }
  const n = near < 30 ? CB.grid[0] : near < 80 ? CB.grid[1] : CB.grid[2], G = CB.cell / n;
  const H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(plainAt(x0 + i * G, z0 + j * G)); }
  gr = { x0, z0, n, G, H, h: (i, j) => H[i][j] };
  plan.grids.set(key, gr);
  return gr;
}
/** T142: the height of the drawn plain facet at (x, z). */
export function drawnGroundAt(plan, x, z) { return facetY(groundGrid(plan, cellKey(x, z)), x, z); }

export function buildCliffsCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts), glow = newGeo(counts);
  if (!cell) return { opaque, glaze, recv, sugar, glow, tris: 0 };
  opaque.part = "ground";
  const { x0, z0, n, G, H } = groundGrid(plan, key); // T142: shared with drawnGroundAt (props stand on these facets)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const P = (a, b) => [x0 + (i + a) * G, H[i + a][j + b], z0 + (j + b) * G];
    const cx = x0 + (i + 0.5) * G, cz = z0 + (j + 0.5) * G, nz = noise2(cx / 40, cz / 40, 11), nb = noise2(cx / 13, cz / 13, 4);
    const c = nz > 0.76 ? "mint" : nz < 0.3 ? "meadow" : nb > 0.6 ? "frost" : "van"; // calm, large patches (one colour per quad)
    tri(opaque, P(0, 0), P(1, 0), P(1, 1), col(c), UP);
    tri(opaque, P(0, 0), P(1, 1), P(0, 1), col(c), UP);
  }
  if (n < CB.grid[0]) { // a coarser cell: a 1 m skirt down its borders hides slits where a finer neighbour's border bends
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([i, 0, i + 1, 0, [0, 0, -1]], [i, n, i + 1, n, [0, 0, 1]], [0, i, 0, i + 1, [-1, 0, 0]], [n, i, n, i + 1, [1, 0, 0]]);
    for (const [i0, j0, i1, j1, out] of ring) {
      const a = [x0 + i0 * G, H[i0][j0], z0 + j0 * G], b = [x0 + i1 * G, H[i1][j1], z0 + j1 * G];
      quad(opaque, a, b, [b[0], b[1] - 1, b[2]], [a[0], a[1] - 1, a[2]], col("van"), out);
    }
  }
  for (const it of cell.items) {
    for (const g of [opaque, glaze, recv, sugar, glow]) g.part = it.kind;
    it.build(opaque, glaze, recv, sugar, glow);
  }
  void RECV_KINDS;
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length + glow.indices.length) / 3;
  return { opaque, glaze, recv, sugar, glow, tris, counts };
}
