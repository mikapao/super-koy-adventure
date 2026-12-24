// T139: the look of Spoke 4 Crumbly Biscuit Ruins (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 5 (team/plans/
// dessert-world-biome-list.html, "Crumbly Biscuit Ruins": graham ruin slabs, peppermint pinwheels, cracked pillars, bridge segments,
// peppermint rails; broken spans, separated slabs; graham, dark graham, aged, peppermint red / white). Built from the shared kit (kit.js) in
// palette colours, plus the seal purple of the flow map (SEAL below: the seal plinths only).
//
//   ruinsPlan(stage)    stage = assembleStage(candy-s4.json) (+ `key`, `ruins` from the file). Returns the plan: the decor items sorted into
//                       RU.cell m cells, the fall floors (groundAt(x, z): the crumbs in the pits, -Infinity elsewhere; main.js resets a fall
//                       once she sinks 1.5 m into them), the spinning pinwheels (spinners: spokeDecor.js turns them), zoneAt(d).
//   buildRuinsCell(plan, key) -> { opaque, glaze, recv, sugar, glow, biscuit, tris }: the cell's plain and items. opaque = plain vertex-coloured
//                       facets (matSpokeOpaque: the plain, the landmarks, cracks); glaze = the golden crumbs in the pits with uvs (matSpokeGlaze
//                       with the crumb texture, crumbTex.js; it does not flow); biscuit (T139b) = every baked graham surface with uvs (the ruin
//                       walls, cliffs, piers, the block bridge, steps, columns and caps, the courtyard's paving and terrace, the seal pedestals:
//                       matSpokeBiscuit with the biscuit texture, biscuitTex.js; receivers: walkable tops are in it); sugar = the icing, the
//                       chocolate bar, the peppermint, the floor bits and the key's inlay (matSpokeSugar, receivers: her shadow shows); recv,
//                       glow = none (T139b: the floor bits moved into the sugar mesh, so the extra biscuit mesh costs no draw call).
//   pinwheelGeo(r, o)   a peppermint pinwheel candy (a round swirl disc, red / white, a stick hub) in its own frame (spinners, the pinwheel post).
//
// What is drawn (decor only, no colliders: the columns, pillars, plinths, steps and walls are the stage file's barrier pieces, drawn here over
// their collision shapes; the crumble tiles, the spans, the pinwheel pads, the biscuit slab and the gate doors are actors/hazards.js):
//   - the plain far below (RU.plainY) in pale biscuit / cream / aged patches with ruin towers, broken arches, chocolate-chip boulders, crumb
//     mounds and peppermint pinwheels on sticks standing on it;
//   - under every path outside the courtyard a graham cliff: an icing rim along both edges, an icing cap with drips, stacked graham slabs with
//     dark seams down to the plain (walls follow the path's slope at both ends); the block bridge (station 4) is a deck of graham blocks on
//     two piers with peppermint rails; the chocolate-bar bridge a segmented chocolate bar with licorice ropes on peppermint posts;
//   - the pits (beat A, the collapse run, the courtyard's three): golden crumbs at the bottom, crumbling graham walls along both sides with
//     icing drips on their broken tops, a ruin pier at each end (beats A and C);
//   - T139b: the open sunken courtyard (json.ruins.court): graham paving, the crumb pits of the three seal challenges, the raised back
//     terrace, thick crumbling walls all round with icing on their broken tops, broken columns in its free corners; the graham block steps
//     down and up, the three seal pedestals (sealGeo.js; the medallions are actors), the arch gate's piers, broken arch and seal ring;
//   - the broken columns and pillars of the beats (cracked, fluted, a graham cap = the top she stands on), the start arch, the ruin platform
//     with its broken colonnade and the key's inlay; floor bits (crumbs, sprinkles) on every path.
import { col, newGeo, tri, quad, UP, DOWN, frustum, box, ball, drips, caneStick, stick, facetY, facetLow } from "./kit.js";
import { createRibbon, ribbonPointAt } from "../ribbon.js";
import { closestOnRail } from "../../logic/rail.js";
import { keySpot } from "../../logic/dessertKeys.js";
export { crumbImage } from "./crumbTex.js"; // the look's glaze texture (spokeDecor.js): golden crumbs
import { biscuitUVs } from "./biscuitTex.js"; // T139b: the baked biscuit surface (the cells' biscuit geo: uvs per face)
export { biscuitImage } from "./biscuitTex.js";
import { drawSealPedestal, drawSealRingFrame } from "./sealGeo.js"; // T139b: the seal pedestals, the gate's seal ring

export const RU = {
  cell: 90,                 // metres per decor cell (built near Mikoy, dropped when far: spokeDecor.js)
  plainY: 0,                // the plain far below the ruins
  mapLen: 412,
  zones: [[0, "terrace"], [24, "road"], [94, "tiles"], [134, "bridge"], [150, "court"], [286, "turn"], [294, "collapse"], [374, "choc"], [394, "top"]],
  rim: 1.5,                 // the icing rim beyond a path edge (covers the trail's banks: 1.4 m out, 2.6 m down)
  cap: 0.4,                 // the icing cap band at the top of a cliff wall
  layer: [1.3, 0.22],       // graham slab / dark seam heights (absolute bands from the plain, the same on every wall)
  layered: 6.5,             // only the top 6.5 m of a wall is in slabs (below: plain dark graham down to the plain)
  grid: [16, 9, 5],
  flow: { rate: 0, k: 0.32 }, // the crumbs do not flow (the texture's uvs are planar: x, z * k)
  pier: { len: 2.0, out: 0.06 }, // a ruin pier at each pit end (beats A and C): 2 m long, its inner face 0.06 m out of the path's cliff wall
};
// The seal purple (the flow map's `seal` #9B5DE5) and its lighter / darker tones: the seal plinths' tops only.
export const SEAL = { base: [0x9b / 255, 0x5d / 255, 0xe5 / 255], light: [0xc9 / 255, 0xb6 / 255, 0xf0 / 255], dark: [0x6a / 255, 0x3a / 255, 0xa8 / 255] };
const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
export const cellKey = (x, z) => `${Math.floor(x / RU.cell)},${Math.floor(z / RU.cell)}`;
const toward = (c, k) => [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k]; // a palette colour glazed toward white

// distance from (x, z) to a polyline [[x, z] | [x, y, z] | {x, z}] (and the arc length there, the index of its segment)
const PX = (p) => (Array.isArray(p) ? p[0] : p.x), PZ = (p) => (Array.isArray(p) ? p[p.length - 1] : p.z);
export function lineDist(pts, x, z) {
  let best = Infinity, sBest = 0, s = 0, iBest = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = PX(pts[i]), az = PZ(pts[i]), dx = PX(pts[i + 1]) - ax, dz = PZ(pts[i + 1]) - az, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
    const u = clamp01(((x - ax) * dx + (z - az) * dz) / L2), d = Math.hypot(x - ax - dx * u, z - az - dz * u);
    if (d < best) { best = d; sBest = s + u * L; iBest = i; }
    s += L;
  }
  return { d: best, s: sBest, i: iBest };
}
// A walker over a polyline [[x, y, z], ...]: the point s m along it (y interpolated), lat m to its LEFT, its tangent; len.
export function polyWalker(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const len = cum[cum.length - 1];
  const at = (s, lat = 0) => {
    const c = Math.max(0, Math.min(len, s)), e = s - c;
    let i = 1; while (i < pts.length - 1 && cum[i] < c) i++;
    const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, f = (c - cum[i - 1]) / L, tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L;
    return { x: a[0] + (b[0] - a[0]) * f + tx * e - tz * lat, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f + tz * e + tx * lat, tx, tz, lx: -tz, lz: tx };
  };
  return { at, len, cum };
}

// ---- the fall floors (stage.groundAt) ----
/** The fall floor at (x, z): the crumbs' height in a pit when (x, z) is over it, else -Infinity. */
export function fallFloorAt(floors, x, z) {
  let y = -Infinity;
  for (const f of floors || []) if (f.y > y && lineDist(f.pts, x, z).d <= f.hw) y = f.y;
  return y;
}

/** The plain's height at (x, z) (gentle mounds, far below the ruins). */
export function plainAt(x, z) {
  return RU.plainY + (noise2(x / 34, z / 34, 15) - 0.5) * 2.4 + (noise2(x / 9, z / 9, 18) - 0.5) * 0.5;
}

// ---- small builders ----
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
const SPR = ["pepR", "mint", "lemon", "lav", "straw", "pepW"];
const flatBit = (g, x, y, z, a, w, l, colour) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + u * c + v * s, y, z - u * s + v * c]; quad(g, P(-w, -l), P(w, -l), P(w, l), P(-w, l), col(colour), UP); };
// the stacked graham slabs of every ruin wall: absolute bands (the same heights everywhere, so the ruins read as one masonry): [y0, y1, colour]
function layerBands(y0, y1, salt = 0) {
  const out = [], [sp, sm] = RU.layer, P = sp + sm;
  let y = y0;
  while (y < y1 - 1e-6) {
    const ph = ((y - RU.plainY) % P + P) % P, inSeam = ph >= sp - 1e-6;
    let next = Math.min(y1, y + Math.max(0.02, inSeam ? P - ph : sp - ph));
    if (y1 - next < 0.05) next = y1;
    const k = Math.floor((y - RU.plainY) / P) + salt;
    out.push([y, next, inSeam ? "grahamD" : k % 4 === 1 ? "biscuit" : k % 4 === 3 ? "waffle2" : "graham"]);
    y = next;
  }
  return out;
}
// One wall quad from a to b ([x, z]) whose bottom / top slope (yb0 / yt0 at a, yb1 / yt1 at b): every absolute band clipped to it at both
// ends (a band ending inside the quad becomes a triangle), so walls along a rising path meet their icing cap and their neighbours without
// steps or wedge gaps (the T138b slopedWall). Under the top RU.layered m: plain dark graham.
function slopedWall(g, a, b, yb0, yb1, yt0, yt1, out, salt = 0) {
  if (yt0 - yb0 < 0.01 && yt1 - yb1 < 0.01) return;
  const m0 = Math.min(yt0, Math.max(yb0, yt0 - RU.layered)), m1 = Math.min(yt1, Math.max(yb1, yt1 - RU.layered)), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const Q = (lo0, hi0, lo1, hi1, c) => { if (hi0 - lo0 < 1e-4 && hi1 - lo1 < 1e-4) return; quad(g, [a[0], lo0, a[1]], [b[0], lo1, b[1]], [b[0], hi1, b[1]], [a[0], hi0, a[1]], col(c), out); };
  Q(Math.min(yb0, m0), m0, Math.min(yb1, m1), m1, "grahamD");
  for (const [y0, y1, c] of layerBands(Math.min(m0, m1), Math.max(yt0, yt1), salt)) Q(cl(y0, m0, yt0), cl(y1, m0, yt0), cl(y0, m1, yt1), cl(y1, m1, yt1), c);
}
const wall = (g, a, b, yb, yt, out, salt = 0) => slopedWall(g, a, b, yb, yb, yt, yt, out, salt);
// A broken column's shaft (n-sided, fluted in two tones: the slab bands) from y0 to y1 round (x, z), radius r.
function columnSides(g, x, z, r, y0, y1, n = 10, salt = 0) {
  const ym = Math.max(y0, y1 - 4.6); // (the top 4.6 m in slab bands, plain dark graham below)
  if (ym > y0 + 0.05) frustum(g, x, z, r, r, y0, ym, n, col("grahamD"), { rot: salt * 7 });
  const flute = { graham: "biscuit", biscuit: "waffle2", waffle2: "graham", grahamD: "grahamD" }; // (the flutes: two palette tones a band)
  for (const [ya, yb, c] of layerBands(ym, y1, salt)) frustum(g, x, z, r, r, ya, yb, n, col(c), { alt: [col(c), col(flute[c] || c)], rot: salt * 7 });
}
// A peppermint pinwheel candy in its own frame: a round disc (radius r, thickness t) in the local x-y plane facing +z (a wheel standing on
// edge; `flat`: in the x-z plane, facing up), red / white swirl wedges on both faces, a white rim band; a closed solid.
export function pinwheelGeo(r, o = {}) {
  const g = o.g || newGeo(), n = o.n || 16, t = o.t || Math.max(0.12, r * 0.14), flat = !!o.flat;
  const P = (rr, a, s) => { const x = Math.cos(a) * rr, y = Math.sin(a) * rr; return flat ? [x, s * t / 2, y] : [x, y, s * t / 2]; };
  const FN = (s) => (flat ? [0, s, 0] : [0, 0, s]);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, sw = 0.55; // the swirl: each wedge's outer edge turned on
    for (const s of [1, -1]) {
      const c = col(k % 2 ? "pepW" : "pepR");
      tri(g, P(0, 0, s), P(r * 0.55, a0 + sw * 0.35, s), P(r * 0.55, a1 + sw * 0.35, s), c, FN(s));
      quad(g, P(r * 0.55, a0 + sw * 0.35, s), P(r, a0 + sw, s), P(r, a1 + sw, s), P(r * 0.55, a1 + sw * 0.35, s), c, FN(s));
    }
    const m = (a0 + a1) / 2 + sw, out = flat ? [Math.cos(m), 0, Math.sin(m)] : [Math.cos(m), Math.sin(m), 0];
    quad(g, P(r, a0 + sw, 1), P(r, a1 + sw, 1), P(r, a1 + sw, -1), P(r, a0 + sw, -1), col(k % 2 ? "pepR" : "pepW"), out);
  }
  return g;
}

// ---- the plan ----
export function ruinsPlan(stage) {
  const Rf = stage.ruins || {};
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const railLen = cum[cum.length - 1], scale = railLen / RU.mapLen;
  const zones = Array.isArray(Rf.zones) ? Rf.zones : RU.zones.map(([d0, name]) => [d0 * scale, name]); // T139b: the file's zones are rail metres
  const zoneAt = (dRail) => { let z = zones[0][1]; for (const [d0, name] of zones) if (dRail >= d0) z = name; return z; };
  const court = Rf.court || null, pits = Rf.pits || [];
  const baseAt = (x, z) => plainAt(x, z) - 0.3;
  const ribbons = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.barrier) continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    const m = ribbonPointAt(rb, rb.length / 2);
    const kind = "path"; // (T139b: the courtyard's floor is raw paving, no ribbon)
    ribbons.push({ piece: p, rb, kind });
  }
  // which ribbon ends join another ribbon (no end wall there), which face a pit (the pit's ruin piers stand beside them)
  const ends = ribbons.flatMap((r) => [{ r, s: 0, q: ribbonPointAt(r.rb, 0) }, { r, s: r.rb.length, q: ribbonPointAt(r.rb, r.rb.length) }]);
  for (const e of ends) e.joined = ends.some((f) => f !== e && f.r !== e.r && Math.hypot(f.q.x - e.q.x, f.q.z - e.q.z) < 0.4 && Math.abs(f.q.y - e.q.y) < 0.3);
  const plan = { stage, Rf, rail, rail2: rail.map((p) => [p[0], p[2]]), cum, railLen, scale, zoneAt, court, pits, baseAt, ribbons, ends, floors: Rf.floors || [], cells: new Map(), spinners: Rf.spinners || [] };
  plan.groundAt = (x, z) => fallFloorAt(plan.floors, x, z);
  plan.items = planItems(plan);
  for (const it of plan.items) {
    // T139b: the route's items go to the cell of the nearest rail point (a wall piece that spills over a cell border does not open two more
    // meshes in a cell of its own: the build window keeps <= 32 draw calls); the landmarks on the plain stay in their own cells
    const home = it.route ? closestOnRail(plan.rail, { x: it.x, z: it.z }).point : it;
    const k = cellKey(home.x, home.z);
    if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    plan.cells.get(k).items.push(it);
  }
  const xs = rail.map((p) => p[0]), zs = rail.map((p) => p[2]), reach = 170;
  for (let i = Math.floor((Math.min(...xs) - reach) / RU.cell); i <= Math.floor((Math.max(...xs) + reach) / RU.cell); i++)
    for (let j = Math.floor((Math.min(...zs) - reach) / RU.cell); j <= Math.floor((Math.max(...zs) + reach) / RU.cell); j++) {
      const k = `${i},${j}`;
      if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    }
  return plan;
}

// ---- the items ----
function planItems(plan) {
  const { ribbons, ends, baseAt, court, pits, Rf, stage } = plan;
  const items = [];
  let route = true; // (false for the landmarks on the plain)
  const add = (x, z, kind, build, uv = null) => items.push({ x, z, kind, build, uv, route }); // uv: the biscuit uv frame (biscuitTex.js biscuitUVs options)
  const rnd = rng(4139);
  // T142: floor bits never overlap (one plane: two colours z-fight) and keep off the key's inlay
  const taken = new Map(), bitKey = (x, z) => `${Math.floor(x)},${Math.floor(z)}`, keyAt = stage.goal && stage.key ? keySpot(stage.goal, stage.key) : null;
  const bitFree = (x, z, r) => { if (keyAt && Math.hypot(x - keyAt.x, z - keyAt.z) < 1.0 + r) return false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of taken.get(bitKey(x + i, z + j)) || []) if (Math.hypot(b.x - x, b.z - z) < b.r + r + 0.03) return false; return true; };
  const take = (x, z, r) => { const k = bitKey(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push({ x, z, r }); };
  const dOf = (x, z) => closestOnRail(plan.rail, { x, z }).t;
  const zoneOf = (x, z) => plan.zoneAt(dOf(x, z));
  const bridgeZone = (x, z) => zoneOf(x, z) === "bridge";

  // -- the graham cliffs under every path outside the courtyard (rim, cap, drips, slab walls; the block bridge's deck and piers) --
  for (const R of ribbons) {
    if (R.kind === "court") continue;
    const { rb } = R, n = Math.max(2, Math.ceil(rb.length / (rb.length > 30 ? 2.0 : 1.4))), S = [];
    for (let i = 0; i <= n; i++) S.push(ribbonPointAt(rb, (rb.length * i) / n));
    const kAt = (i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], ds = Math.max(1e-6, (Math.min(S.length - 1, i + 1) - Math.max(0, i - 1)) * rb.length / n); return (a.tx * b.tz - a.tz * b.tx) / ds; };
    const isBridge = bridgeZone(S[Math.floor(n / 2)].x, S[Math.floor(n / 2)].z), salt = Math.floor(rnd() * 4);
    for (const side of [1, -1]) { // + = left
      const E = S.map((q, i) => {
        const k = kAt(i), inner = side * k > 1e-6 ? Math.max(0.05, 1 / Math.abs(k) - rb.hw) : Infinity, rim = Math.min(RU.rim, inner * 0.95);
        const lx = -q.tz * side, lz = q.tx * side;
        return { x: q.x + lx * (rb.hw + rim), z: q.z + lz * (rb.hw + rim), ix: q.x + lx * (rb.hw - 0.06), iz: q.z + lz * (rb.hw - 0.06), y: q.y - 0.08, lx, lz };
      });
      for (let i = 0; i < n; i++) {
        const a = E[i], b = E[i + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        add(mx, mz, isBridge ? "deck" : "body", (gO, gG, gR, gS, gW, gB) => {
          const out = [(a.lx + b.lx) / 2, 0, (a.lz + b.lz) / 2];
          const base0 = isBridge ? a.y - 1.4 : baseAt(a.x, a.z), base1 = isBridge ? b.y - 1.4 : baseAt(b.x, b.z), base = Math.min(base0, base1);
          if (isBridge) { // the block deck: graham blocks (one tone per 2 m block), a flat underside (drawn once, from the left side)
            quad(gB, [a.x, base, a.z], [b.x, base, b.z], [b.x, a.y - RU.cap, b.z], [a.x, a.y - RU.cap, a.z], col(i % 4 < 2 ? "graham" : "biscuit"), out);
            if (side === 1) quad(gB, [a.x, base, a.z], [b.x, base, b.z], [b.x - b.lx * 2 * (rb.hw + RU.rim), base, b.z - b.lz * 2 * (rb.hw + RU.rim)], [a.x - a.lx * 2 * (rb.hw + RU.rim), base, a.z - a.lz * 2 * (rb.hw + RU.rim)], col("grahamD"), DOWN);
          } else if (Math.max(a.y, b.y) - RU.cap > base + 0.05) slopedWall(gB, [a.x, a.z], [b.x, b.z], base0, base1, Math.max(base0, a.y - RU.cap), Math.max(base1, b.y - RU.cap), out, salt);
          quad(gS, [a.x, a.y - RU.cap, a.z], [b.x, b.y - RU.cap, b.z], [b.x, b.y, b.z], [a.x, a.y, a.z], col("frost"), out); // the icing cap
          quad(gS, [a.ix, a.y, a.iz], [b.ix, b.y, b.iz], [b.x, b.y, b.z], [a.x, a.y, a.z], col("frost"), UP); // the icing rim
          if (i % 2 === 0) drips(gS, [a.x, a.z], [b.x, b.z], Math.min(a.y, b.y) - RU.cap + 0.02, 2, 0.3 + 0.2 * ((i * 7) % 3) / 2, col("frost"), out);
          if (i % 3 === 1) { const x = (a.ix + a.x) / 2, z = (a.iz + a.z) / 2; flatBit(gS, x, a.y + 0.012, z, i * 1.7, 0.035, 0.11, SPR[i % SPR.length]); }
          if (isBridge && i % 2 === 0) { // the peppermint rail: a striped post every 2 m (on the rim, outside her strip) and a licorice rope
            const p = [(a.ix + a.x) / 2 + out[0] * 0.3, a.y, (a.iz + a.z) / 2 + out[2] * 0.3];
            caneStick(gS, p, [p[0], p[1] + 1.1, p[2]], 0.16, ["pepR", "pepW"].map(col), 0.22);
            ball(gS, p[0], p[1] + 1.18, p[2], 0.13, 6, col("pepR"));
            const bq = E[Math.min(n, i + 2)], p2 = [(bq.ix + bq.x) / 2 + out[0] * 0.3, bq.y, (bq.iz + bq.z) / 2 + out[2] * 0.3];
            if (i + 2 <= n) beam(gS, [p[0], p[1] + 0.9, p[2]], [p2[0], p2[1] + 0.9, p2[2]], 0.07, "licorice");
          }
        });
      }
    }
    if (isBridge) for (const f of [0.22, 0.78]) { // the bridge's two piers (graham blocks down to the plain, an icing band under the deck)
      const q = ribbonPointAt(rb, rb.length * f);
      add(q.x, q.z, "pier", (gO, gG, gR, gS, gW, gB) => {
        const yaw = Math.atan2(q.tx, q.tz), w = 2 * rb.hw + 0.6, top = q.y - 1.48, b = baseAt(q.x, q.z);
        const c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [q.x + lx * c + lz * s, q.z - lx * s + lz * c], corners = [W(w / 2, 1.1), W(-w / 2, 1.1), W(-w / 2, -1.1), W(w / 2, -1.1)];
        for (let k = 0; k < 4; k++) { const A = corners[k], B = corners[(k + 1) % 4], m = [(A[0] + B[0]) / 2 - q.x, 0, (A[1] + B[1]) / 2 - q.z]; wall(gB, A, B, b, top - 0.3, m, 2); quad(gS, [A[0], top - 0.3, A[1]], [B[0], top - 0.3, B[1]], [B[0], top, B[1]], [A[0], top, A[1]], col("frost"), m); }
      });
    }
    // the end walls (not where it joins another ribbon): across the path and its rims, down to the plain (a pit's end face)
    for (const e of ends.filter((q) => q.r === R && !q.joined)) {
      const q = e.q, dir = e.s === 0 ? -1 : 1, lx = -q.tz, lz = q.tx, w = rb.hw + RU.rim, out = [q.tx * dir, 0, q.tz * dir];
      const A = [q.x + lx * w, q.z + lz * w], B = [q.x - lx * w, q.z - lz * w], yt = q.y - 0.08;
      add(q.x, q.z, "endwall", (gO, gG, gR, gS, gW, gB) => {
        const base = isBridge ? yt - 1.4 : Math.min(baseAt(A[0], A[1]), baseAt(B[0], B[1]));
        if (yt - RU.cap > base) wall(gB, A, B, base, yt - RU.cap, out, salt);
        quad(gS, [A[0], yt - RU.cap, A[1]], [B[0], yt - RU.cap, B[1]], [B[0], yt, B[1]], [A[0], yt, A[1]], col("frost"), out);
        drips(gS, A, B, yt - RU.cap + 0.02, 5, 0.45, col("frost"), out);
      });
    }
  }

  // -- the pits: the crumbs, the crumbling side walls with their broken tops, the ruin piers at both ends (beats A and C) --
  for (const p of pits) {
    const W = polyWalker(p.pts), L = W.len, hw = p.hw, salt = Math.floor(rnd() * 4);
    // the crumbs: one strip from wall to wall, uvs planar (x, z) * k (the texture tiles seamlessly in the world)
    const m = Math.max(1, Math.ceil(L / 2)), mid = W.at(L / 2);
    add(mid.x, mid.z, "crumbs", (gO, gG) => {
      gG.uvAt = (q) => [q[0] * RU.flow.k, q[2] * RU.flow.k];
      for (let k = 0; k < m; k++) {
        const a = W.at(-0.3 + ((L + 0.6) * k) / m), b = W.at(-0.3 + ((L + 0.6) * (k + 1)) / m), C = (q, l) => [q.x + q.lx * l, p.crumbs, q.z + q.lz * l];
        quad(gG, C(a, hw + 0.05), C(b, hw + 0.05), C(b, -hw - 0.05), C(a, -hw - 0.05), col("marsh"), UP); // (near white: the crumb texture paints it)
      }
      gG.uvAt = null;
    });
    // crumb lumps and chocolate chips lying on the crumbs
    const nl = Math.round(L * 0.35);
    for (let k = 0; k < nl; k++) { const q = W.at(rnd() * L, (rnd() * 2 - 1) * (hw - 0.4)), r = 0.18 + rnd() * 0.3, chip = rnd() < 0.25; add(q.x, q.z, "lumps", (gO) => { if (chip) frustum(gO, q.x, q.z, r * 0.9, 0.04, p.crumbs - 0.05, p.crumbs + r * 1.1, 6, col("cocoaD"), { rot: k * 13 }); else ball(gO, q.x, p.crumbs - r * 0.25, q.z, r, 6, col(k % 3 ? "graham" : "biscuit"), { sy: 0.6, half: true }); }); }
    if (p.court) continue; // (the courtyard's walls are the court's)
    // the side walls: 0.6 m thick from the crumbs up to a broken top (wallTop - 0..0.45), the outer face down to the plain
    const t = 0.6, ns = Math.max(1, Math.ceil(L / 3));
    const jag = (k) => (p.bridge ? 0 : 0.45 * hash2(k, 7, salt + 3));
    for (const sd of [1, -1]) for (let k = 0; k < ns; k++) {
      const a = W.at((L * k) / ns), b = W.at((L * (k + 1)) / ns), ya = p.wallTop - jag(k), yb = p.wallTop - jag(k + 1);
      const Ai = [a.x + a.lx * sd * hw, a.z + a.lz * sd * hw], Bi = [b.x + b.lx * sd * hw, b.z + b.lz * sd * hw], Ao = [a.x + a.lx * sd * (hw + t), a.z + a.lz * sd * (hw + t)], Bo = [b.x + b.lx * sd * (hw + t), b.z + b.lz * sd * (hw + t)];
      const inw = [-(a.lx + b.lx) * sd / 2, 0, -(a.lz + b.lz) * sd / 2], out = inw.map((v) => -v);
      add((a.x + b.x) / 2 + a.lx * sd * hw, (a.z + b.z) / 2 + a.lz * sd * hw, "pitwall", (gO, gG, gR, gS, gW, gB) => {
        slopedWall(gB, Ai, Bi, p.crumbs - 0.4, p.crumbs - 0.4, ya - 0.3, yb - 0.3, inw, salt);
        slopedWall(gB, Bo, Ao, baseAt(Bo[0], Bo[1]), baseAt(Ao[0], Ao[1]), yb - 0.3, ya - 0.3, out, salt);
        for (const [P0, P1, o] of [[Ai, Bi, inw], [Ao, Bo, out]]) quad(gS, [P0[0], ya - 0.3, P0[1]], [P1[0], yb - 0.3, P1[1]], [P1[0], yb, P1[1]], [P0[0], ya, P0[1]], col("frost"), o); // the icing band
        quad(gS, [Ai[0], ya, Ai[1]], [Bi[0], yb, Bi[1]], [Bo[0], yb, Bo[1]], [Ao[0], ya, Ao[1]], toward(col("frost"), 0.3), UP); // the broken top
        if (k % 2 === 0) drips(gS, Ai, Bi, Math.min(ya, yb) - 0.28, 2, 0.5, col("frost"), inw);
        for (const [end, P0, P1, y, q, o] of [[k === 0, Ai, Ao, ya, a, -1], [k === ns - 1, Bi, Bo, yb, b, 1]]) { // the run's two ends: closed faces
          if (!end) continue;
          const f = [q.tx * o, 0, q.tz * o];
          slopedWall(gB, P0, P1, Math.min(p.crumbs - 0.4, baseAt(P0[0], P0[1])), baseAt(P1[0], P1[1]), y - 0.3, y - 0.3, f, salt); // (T142: down to the plain at both corners: its inner corner stopped under the crumbs, an open triangle under it)
          quad(gS, [P0[0], y - 0.3, P0[1]], [P1[0], y - 0.3, P1[1]], [P1[0], y, P1[1]], [P0[0], y, P0[1]], col("frost"), f);
        }
      });
    }
  }
  // -- the ruin piers at the pit ends beside the paths (json.ruins.piers; solid colliders in the stage file): graham blocks from the plain up past
  //    the walls, an icing cap with drips, a peppermint on top --
  for (const pr of Rf.piers || []) {
    const c = Math.cos(pr.yaw), s = Math.sin(pr.yaw), W = (lx, lz) => [pr.x + lx * c + lz * s, pr.z - lx * s + lz * c], a = pr.w / 2, b = pr.d / 2, top = pr.top;
    add(pr.x, pr.z, "pier", (gO, gG, gR, gS, gW, gB) => {
      const C = [W(a, b), W(-a, b), W(-a, -b), W(a, -b)];
      for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - pr.x, 0, (A[1] + B[1]) / 2 - pr.z]; slopedWall(gB, A, B, baseAt(A[0], A[1]), baseAt(B[0], B[1]), top - 0.35, top - 0.35, mo, 1); quad(gS, [A[0], top - 0.35, A[1]], [B[0], top - 0.35, B[1]], [B[0], top, B[1]], [A[0], top, A[1]], col("frost"), mo); drips(gS, A, B, top - 0.33, 2, 0.5, col("frost"), mo); }
      quad(gS, [C[0][0], top, C[0][1]], [C[1][0], top, C[1][1]], [C[2][0], top, C[2][1]], [C[3][0], top, C[3][1]], toward(col("frost"), 0.3), UP);
      ball(gS, pr.x, top + 0.05, pr.z, Math.min(a, b) * 0.6, 8, col("pepR"), { sy: 0.4, half: true });
    });
  }

  // -- T139b: the open sunken courtyard (json.ruins.court; the courtyard frame: u along it from the bottom of the steps, v to its left): the
  //    graham paving (biscuit, a calm two-tone grid of 4 m slabs), the crumb pits cut into it (their broken edges down to the crumbs, an icing
  //    band, drips), the raised back terrace, the thick crumbling walls all round (one run each side from the bridge down the steps, round the
  //    courtyard and up the steps to the gate: mitred corners, broken icing tops), the broken columns in its free corners --
  if (court) {
    const F = court.frame, fx = Math.sin(F.yaw), fz = Math.cos(F.yaw), CW = (u, v) => [F.ox + u * fx - v * fz, F.oz + u * fz + v * fx];
    const uvTop = { top: { ox: F.ox, oz: F.oz, yaw: F.yaw } }, Y = court.floorY;
    const inPoly = (u, v) => { let ins = false; const P = court.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ui, vi] = P[i], [uj, vj] = P[j]; if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) ins = !ins; } return ins; };
    const isFloor = (u, v) => inPoly(u, v) && court.floor.some(([u0, u1, v0, v1]) => u > u0 && u < u1 && v > v0 && v < v1);
    // Sutherland-Hodgman against the courtyard polygon (convex; its winding either way)
    const clip = (poly) => { const C = court.poly, sg = Math.sign(C.reduce((s2, p, i) => { const q = C[(i + 1) % C.length]; return s2 + (p[0] * q[1] - q[0] * p[1]); }, 0)); let out = poly; for (let i = 0; i < C.length && out.length; i++) { const a = C[i], b = C[(i + 1) % C.length], side = (p) => sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), inp = out; out = []; for (let k = 0; k < inp.length; k++) { const p = inp[k], q = inp[(k + 1) % inp.length], sp = side(p), sq = side(q); if (sp >= 0) out.push(p); if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } } return out; };
    // the paving: 4 m slabs (two tones), cut to each floor rect and the courtyard outline; one item per slab row (so the cells stream it)
    const SL = 4;
    for (const [u0, u1, v0, v1] of court.floor) {
      for (let i = Math.floor(u0 / SL); i * SL < u1 - 1e-6; i++) {
        const a0 = Math.max(u0, i * SL), a1 = Math.min(u1, (i + 1) * SL), m = CW((a0 + a1) / 2, (v0 + v1) / 2);
        add(m[0], m[1], "floor", (gO, gG, gR, gS, gW, gB) => {
          for (let j = Math.floor((v0 + 17) / SL); j * SL - 17 < v1 - 1e-6; j++) {
            const b0 = Math.max(v0, j * SL - 17), b1 = Math.min(v1, (j + 1) * SL - 17), pl = clip([[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
            if (pl.length < 3) continue;
            const W3 = pl.map(([u, v]) => { const w = CW(u, v); return [w[0], Y, w[1]]; });
            for (let k = 1; k < W3.length - 1; k++) tri(gB, W3[0], W3[k], W3[k + 1], col((i + j) % 2 ? "biscuit" : "waffle2"), UP);
          }
        }, uvTop);
      }
    }
    // the pit edges: where a pit borders the paving, the floor's broken face down into the crumbs (biscuit), an icing band and drips (sugar)
    for (const pit of court.pits) {
      const [u0, u1, v0, v1] = pit.rect, edges = [[[u0, v0], [u1, v0], [0, -1]], [[u1, v0], [u1, v1], [1, 0]], [[u1, v1], [u0, v1], [0, 1]], [[u0, v1], [u0, v0], [-1, 0]]];
      for (const [A, B, o] of edges) {
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / 0.5)), on = [];
        for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, u = A[0] + (B[0] - A[0]) * f + o[0] * 0.05, v = A[1] + (B[1] - A[1]) * f + o[1] * 0.05; on.push(isFloor(u, v)); }
        for (let k = 0; k < n;) {
          if (!on[k]) { k++; continue; }
          let e = k; while (e < n && on[e]) e++;
          for (let s0 = k; s0 < e; s0 += 6) { // (pieces of <= 3 m)
            const s1 = Math.min(e, s0 + 6), P0 = [A[0] + ((B[0] - A[0]) * s0) / n, A[1] + ((B[1] - A[1]) * s0) / n], P1 = [A[0] + ((B[0] - A[0]) * s1) / n, A[1] + ((B[1] - A[1]) * s1) / n];
            const a = CW(...P0), b = CW(...P1), inw = [-(o[0] * fx - o[1] * fz), 0, -(o[0] * fz + o[1] * fx)], mid = CW((P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2);
            add(mid[0], mid[1], "pitedge", (gO, gG, gR, gS, gW, gB) => {
              wall(gB, a, b, pit.crumbs - 0.4, Y - 0.22, inw, 1);
              quad(gS, [a[0], Y - 0.22, a[1]], [b[0], Y - 0.22, b[1]], [b[0], Y - 0.012, b[1]], [a[0], Y - 0.012, a[1]], col("frost"), inw);
              drips(gS, a, b, Y - 0.21, Math.max(1, Math.round((s1 - s0) / 2)), 0.45, col("frost"), inw);
            });
          }
          k = e;
        }
      }
      // the crumbs (planar world uvs like the ravines) and crumb lumps / chocolate chips on them
      const c0 = CW(pit.rect[0], pit.rect[2]), c1 = CW(pit.rect[1], pit.rect[2]), c2 = CW(pit.rect[1], pit.rect[3]), c3 = CW(pit.rect[0], pit.rect[3]), mid = CW((u0 + u1) / 2, (v0 + v1) / 2);
      add(mid[0], mid[1], "crumbs", (gO, gG) => { gG.uvAt = (q) => [q[0] * RU.flow.k, q[2] * RU.flow.k]; quad(gG, [c0[0], pit.crumbs, c0[1]], [c1[0], pit.crumbs, c1[1]], [c2[0], pit.crumbs, c2[1]], [c3[0], pit.crumbs, c3[1]], col("marsh"), UP); gG.uvAt = null; });
      const nl = Math.round((u1 - u0) * (v1 - v0) * 0.06);
      for (let k = 0; k < nl; k++) { const q = CW(u0 + 0.5 + rnd() * (u1 - u0 - 1), v0 + 0.5 + rnd() * (v1 - v0 - 1)), r = 0.18 + rnd() * 0.32, chip = rnd() < 0.25; add(q[0], q[1], "lumps", (gO) => { if (chip) frustum(gO, q[0], q[1], r * 0.9, 0.04, pit.crumbs - 0.05, pit.crumbs + r * 1.1, 6, col("cocoaD"), { rot: k * 13 }); else ball(gO, q[0], pit.crumbs - r * 0.25, q[1], r, 6, col(k % 3 ? "graham" : "biscuit"), { sy: 0.6, half: true }); }); }
    }
    // the raised back terrace: its top (a toasted bevel round its open edges), its faces down into the crumbs where the moat is
    if (court.terrace) {
      const [u0, u1, v0, v1] = court.terrace.rect, T = court.terrace.top, m = CW((u0 + u1) / 2, (v0 + v1) / 2), crumbs = court.crumbs, bv = 0.12, dr = 0.022;
      add(m[0], m[1], "terrace", (gO, gG, gR, gS, gW, gB) => {
        const P = (u, v, y) => { const w = CW(u, v); return [w[0], y, w[1]]; };
        quad(gB, P(u0 + bv, v0 + bv, T), P(u1, v0 + bv, T), P(u1, v1, T), P(u0 + bv, v1, T), col("graham"), UP);
        quad(gB, P(u0, v0, T - dr), P(u1, v0, T - dr), P(u1, v0 + bv, T), P(u0 + bv, v0 + bv, T), col("grahamD"), UP); // the toasted bevel (the moat sides)
        quad(gB, P(u0, v0, T - dr), P(u0 + bv, v0 + bv, T), P(u0 + bv, v1, T), P(u0, v1, T - dr), col("grahamD"), UP);
        for (const [A, B, o] of [[[u0, v0], [u1, v0], [0, -1]], [[u0, v1], [u0, v0], [-1, 0]]]) {
          const a = CW(...A), b = CW(...B), out = [o[0] * fx - o[1] * fz, 0, o[0] * fz + o[1] * fx];
          wall(gB, a, b, crumbs - 0.4, T - dr, out, 2);
          drips(gS, a, b, T - 0.06, 4, 0.5, col("frost"), out);
        }
      }, uvTop);
    }
    // the walls: two runs of mitred straight faces (inside on the right of the walk), in pieces of <= 3 m
    const t = court.t, jag = (k) => 0.5 * hash2(k, 11, 5) * (k % 3 === 0 ? 1.6 : 1), salt = 2, fl = court.crumbs - 0.4;
    for (const run of court.runs) {
      const pts = run.pts, nP = pts.length, dirs = [], outs = [];
      for (let i = 0; i < nP - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz); dirs.push([dx / L, dz / L]); }
      for (let i = 0; i < nP; i++) { // the outer line's points (mitred): outside = left of the walk
        const n0 = i > 0 ? [-dirs[i - 1][1], dirs[i - 1][0]] : null, n1 = i < nP - 1 ? [-dirs[i][1], dirs[i][0]] : null;
        let m = n0 && n1 ? [n0[0] + n1[0], n0[1] + n1[1]] : n0 || n1; const ml = Math.hypot(m[0], m[1]) || 1; m = [m[0] / ml, m[1] / ml];
        const k = t / Math.max(0.35, m[0] * (n0 || n1)[0] + m[1] * (n0 || n1)[1]);
        outs.push([pts[i][0] + m[0] * k, pts[i][1] + m[1] * k]);
      }
      let gk = 0;
      for (let i = 0; i < nP - 1; i++) {
        const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), n = Math.max(1, Math.ceil(L / 3));
        for (let k = 0; k < n; k++, gk++) {
          const f0 = k / n, f1 = (k + 1) / n, Lp = (A, B, f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
          const Ai = Lp(pts[i], pts[i + 1], f0), Bi = Lp(pts[i], pts[i + 1], f1), Ao = Lp(outs[i], outs[i + 1], f0), Bo = Lp(outs[i], outs[i + 1], f1);
          const ya = court.top - jag(gk), yb = court.top - jag(gk + 1), inw = [dirs[i][1], 0, -dirs[i][0]], out = inw.map((v) => -v);
          const first = i === 0 && k === 0, last = i === nP - 2 && k === n - 1, kk = gk;
          add((Ai[0] + Bi[0]) / 2, (Ai[1] + Bi[1]) / 2, "courtwall", (gO, gG, gR, gS, gW, gB) => {
            slopedWall(gB, Ai, Bi, fl, fl, ya - 0.3, yb - 0.3, inw, salt);
            slopedWall(gB, Bo, Ao, baseAt(Bo[0], Bo[1]), baseAt(Ao[0], Ao[1]), yb - 0.3, ya - 0.3, out, salt);
            for (const [P0, P1, o] of [[Ai, Bi, inw], [Ao, Bo, out]]) quad(gS, [P0[0], ya - 0.3, P0[1]], [P1[0], yb - 0.3, P1[1]], [P1[0], yb, P1[1]], [P0[0], ya, P0[1]], col("frost"), o);
            quad(gS, [Ai[0], ya, Ai[1]], [Bi[0], yb, Bi[1]], [Bo[0], yb, Bo[1]], [Ao[0], ya, Ao[1]], toward(col("frost"), 0.3), UP);
            if (kk % 2 === 0) drips(gS, Ai, Bi, Math.min(ya, yb) - 0.28, 3, 0.55, col("frost"), inw);
            for (const [end, P0, P1, y, o] of [[first, Ai, Ao, ya, [-dirs[i][0], 0, -dirs[i][1]]], [last, Bi, Bo, yb, [dirs[i][0], 0, dirs[i][1]]]]) { // the run's two ends: closed faces
              if (!end) continue;
              slopedWall(gB, P0, P1, Math.min(fl, baseAt(P1[0], P1[1])), baseAt(P1[0], P1[1]), y - 0.3, y - 0.3, o, salt);
              quad(gS, [P0[0], y - 0.3, P0[1]], [P1[0], y - 0.3, P1[1]], [P1[0], y, P1[1]], [P0[0], y, P0[1]], col("frost"), o);
            }
            if (kk % 5 === 2) { const q = [(Ai[0] + Bi[0] + Ao[0] + Bo[0]) / 4, (Ai[1] + Bi[1] + Ao[1] + Bo[1]) / 4]; ball(gS, q[0], (ya + yb) / 2 + 0.05, q[1], 0.4, 8, col(kk % 2 ? "pepR" : "mint"), { sy: 0.45, half: true }); } // a candy on the wall top
          });
        }
      }
    }
    // the broken columns in the free corners (solid colliders in the stage file): a fluted graham shaft, an icing cap, a crack
    for (const c of court.cols || []) add(c.x, c.z, "courtcol", (gO, gG, gR, gS, gW, gB) => {
      columnSides(gB, c.x, c.z, c.r, Y - 0.3, c.top, 10, 1);
      frustum(gS, c.x, c.z, c.r * 1.12, c.r * 1.02, c.top, c.top + 0.22, 10, col("frost"), { top: toward(col("frost"), 0.3) });
      beam(gO, [c.x + c.r * 1.003, c.top - 0.5, c.z], [c.x + c.r * 1.003 - 0.1, c.top - 1.2, c.z + 0.05], 0.05, "cocoaD");
    }, { cyl: { cx: c.x, cz: c.z, r: c.r } });
  }
  // the graham block steps (down and up): a block each, its top = the collision top (a toasted bevel round it), slab layers on its faces
  for (const [si, st] of (Rf.steps || []).entries()) {
    add(st.x, st.z, "step", (gO, gG, gR, gS, gW, gB) => {
      const ins = si % 2 ? 0.009 : 0; // (T142: every other block 4 mm inside its footprint: neighbouring blocks overlap and shared their side planes)
      const c = Math.cos(st.yaw), s = Math.sin(st.yaw), W = (lx, lz) => [st.x + lx * c + lz * s, st.z - lx * s + lz * c], a = st.w / 2 - ins, b = st.d / 2 - ins, bv = 0.12, dr = 0.022;
      const C = [W(a, b), W(-a, b), W(-a, -b), W(a, -b)], I = [W(a - bv, b - bv), W(-a + bv, b - bv), W(-a + bv, -b + bv), W(a - bv, -b + bv)];
      for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - st.x, 0, (A[1] + B[1]) / 2 - st.z]; wall(gB, A, B, st.base, st.top - 0.25, mo, 3); quad(gB, [A[0], st.top - 0.25, A[1]], [B[0], st.top - 0.25, B[1]], [B[0], st.top - dr, B[1]], [A[0], st.top - dr, A[1]], col("biscuit"), mo); }
      quad(gB, ...I.map((p) => [p[0], st.top, p[1]]), col("graham"), UP); // the top she stands on
      for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], Ai = I[k], Bi = I[(k + 1) % 4]; quad(gB, [A[0], st.top - dr, A[1]], [B[0], st.top - dr, B[1]], [Bi[0], st.top, Bi[1]], [Ai[0], st.top, Ai[1]], col("grahamD"), UP); } // the toasted bevel
    }, { top: { ox: st.x, oz: st.z, yaw: st.yaw } });
  }
  // the arch gate: two piers from the landing up past the doors (they slide into them), a broken arch over the opening, the seal ring on it
  if (Rf.gate) {
    const G = Rf.gate, c = Math.cos(G.yaw), s = Math.sin(G.yaw), W = (lx, lz) => [G.x + lx * c + lz * s, G.z - lx * s + lz * c];
    const top = G.y + G.h + 0.6, outer = (G.hw || 4.5) + (court ? court.t : 1.6);
    add(G.x, G.z, "arch", (gO, gG, gR, gS, gW, gB) => {
      for (const sd of [1, -1]) {
        const l0 = sd * G.open, l1 = sd * outer, C = [W(l0, G.pier / 2), W(l1, G.pier / 2), W(l1, -G.pier / 2), W(l0, -G.pier / 2)];
        for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - (C[0][0] + C[2][0]) / 2, 0, (A[1] + B[1]) / 2 - (C[0][1] + C[2][1]) / 2]; wall(gB, A, B, G.y - 0.1, top, mo, 1); }
        quad(gS, [C[0][0], top, C[0][1]], [C[1][0], top, C[1][1]], [C[2][0], top, C[2][1]], [C[3][0], top, C[3][1]], col("frost"), UP);
      }
      // the arch over the opening: a band of graham voussoirs (closed boxes) from pier to pier, the middle one broken off a little lower
      const nA = 9;
      for (let k = 0; k < nA; k++) {
        const f0 = k / nA, f1 = (k + 1) / nA, l0 = -G.open + 2 * G.open * f0, l1 = -G.open + 2 * G.open * f1, h0 = Math.sin(Math.PI * f0) * 1.6, h1 = Math.sin(Math.PI * f1) * 1.6;
        const lm = (l0 + l1) / 2, hm = (h0 + h1) / 2, p = W(lm, 0), broken = k === 4 ? 0.35 : 0;
        box(gB, p[0], top + hm + 0.45 - broken / 2 + (k % 2 ? 0.012 : 0), p[1], (l1 - l0) * 1.02, 0.9 - broken, G.pier * (k % 2 ? 0.9 : 0.87), G.yaw, col(k % 2 ? "graham" : "biscuit"), { top: col("frost") });
      }
      drawSealRingFrame(gB, gS, G); // T139b: the round plaque with the 3 sockets (the small seal medallions in them are actors: they light one by one)
    });
  }

  // -- the beat pieces drawn over their colliders: broken columns (rest tops), pillars (baked biscuit: a fluted shaft, a cap with a toasted
  //    bevel, its top = the collision top), the seal pedestals (sealGeo.js: their medallions are actors); the pinwheel post --
  for (const p of stage.pieces) {
    if (p.type !== "disc" || !(p.ruin === "rest" || p.ruin === "pillar" || p.ruin === "plinth")) continue;
    if (p.ruin === "plinth") { // T139b: a seal pedestal (json.ruins.seals: the rim, the knobs; the medallion disc over it is drawn by its actor)
      const sd = (Rf.seals || []).find((q) => q.i === p.sealBase);
      if (sd) add(p.x, p.z, "plinth", (gO, gG, gR, gS, gW, gB) => drawSealPedestal(gB, gS, sd), { cyl: { cx: p.x, cz: p.z, r: 1.7 } });
      continue;
    }
    const top = p.y + p.h / 2, bottom = p.y - p.h / 2, n = 12, rr = p.r / Math.cos(Math.PI / n), salt = Math.floor(rnd() * 4);
    add(p.x, p.z, "column", (gO, gG, gR, gS, gW, gB) => {
      // the shaft (fluted slab bands), slightly narrower than the cap; cracks down its side; an icing collar under the cap
      const shaft = p.r * 0.8;
      columnSides(gB, p.x, p.z, shaft, bottom, top - 0.45, 10, salt);
      for (let k = 0; k < 2; k++) { const a = salt * 1.3 + k * 2.6, x = p.x + Math.sin(a) * shaft * Math.cos(Math.PI / 10), z = p.z + Math.cos(a) * shaft * Math.cos(Math.PI / 10); /* (T142: on the 10-sided shaft's face, not off its corners) */ for (let j = 0; j < 3; j++) { const y0 = top - 0.6 - j * 0.7 - k * 0.4; beam(gO, [x, y0, z], [x + Math.cos(a) * 0.12 * (j % 2 ? 1 : -1), y0 - 0.7, z - Math.sin(a) * 0.12 * (j % 2 ? 1 : -1)], 0.05, "cocoaD"); } }
      frustum(gS, p.x, p.z, shaft * 1.04, rr, top - 0.45, top - 0.2, n, col("frost"), {}); // the icing collar
      // T142: the drips hang from the collar's top edge on its face (from top - 0.43 they hung in the air beside its narrow foot)
      for (let k = 0; k < n; k += 2) { const a0 = (k / n) * 360 * DEG, a1 = ((k + 1) / n) * 360 * DEG, rd = rr * Math.cos(Math.PI / n) - 0.035; drips(gS, [p.x + Math.cos(a0) * rd, p.z + Math.sin(a0) * rd], [p.x + Math.cos(a1) * rd, p.z + Math.sin(a1) * rd], top - 0.22, 1, 0.3 + 0.15 * (k % 3), col("frost"), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]); }
      // the biscuit cap: its side, a toasted bevel ring (0.022 m down at its edge), the flat top = the collision top
      const ri = rr - 0.12, dr = 0.022;
      frustum(gB, p.x, p.z, rr, rr, top - 0.2, top - dr, n, col("graham"), {});
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, Pq = (r, a, y) => [p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r];
        quad(gB, Pq(rr, a0, top - dr), Pq(rr, a1, top - dr), Pq(ri, a1, top), Pq(ri, a0, top), col("grahamD"), UP);
        tri(gB, Pq(0, 0, top), Pq(ri, a0, top), Pq(ri, a1, top), col("graham"), UP);
      }
    }, { cyl: { cx: p.x, cz: p.z, r: p.r * 0.8 }, top: { ox: p.x, oz: p.z, yaw: 0 } });
  }
  if (Rf.pinwheel) { // the pinwheel post: a peppermint candy-cane pole from the crumbs up (its spinning wheel is a spinner)
    const q = Rf.pinwheel;
    add(q.x, q.z, "post", (gO, gG, gR, gS) => { caneStick(gS, [q.x, q.crumbs - 0.3, q.z], [q.x, q.y + 3.3, q.z], 0.5, ["pepR", "pepW"].map(col), 0.5, 6); frustum(gO, q.x, q.z, 0.9, 0.6, q.crumbs - 0.2, q.crumbs + 0.5, 8, col("grahamD"), { top: col("graham") }); });
  }

  // the spinning pinwheels' stands (the wheels are spokeDecor.js meshes): a broken column from the plain up to just under the wheel, a stick hub
  // (T139b: a courtyard pinwheel stands on one of its broken columns: only the stick)
  for (const sp of plan.spinners) {
    if (sp.flat) continue; // (the pinwheel post's own wheel: its post is the "post" item)
    const cx = sp.x, cz = sp.z, top = sp.y - sp.r - 0.25, onCol = court && (court.cols || []).find((c) => Math.hypot(c.x - cx, c.z - cz) < 0.01);
    add(cx, cz, "spinnerPost", (gO, gG, gR, gS, gW, gB) => {
      if (onCol) { stick(gS, [cx, onCol.top + 0.2, cz], [cx, sp.y, cz], 0.2, col("stick")); return; }
      columnSides(gB, cx, cz, 0.8, baseAt(cx, cz), top, 10, 1);
      frustum(gS, cx, cz, 0.92, 0.85, top, top + 0.2, 10, col("frost"), { top: toward(col("frost"), 0.3) });
      stick(gS, [cx, top + 0.2, cz], [cx, sp.y, cz], 0.22, col("stick"));
    }, { cyl: { cx, cz, r: 0.8 } });
  }

  // -- the chocolate-bar bridge: segmented chocolate (flat tops at the walking height, shallow grooves), licorice ropes on peppermint posts --
  if (Rf.choc) {
    const W = polyWalker(Rf.choc.pts), L = W.len, hw = Rf.choc.hw, n = Math.max(1, Math.round(L / 1.3));
    for (let k = 0; k < n; k++) {
      const s0 = (L * k) / n, s1 = (L * (k + 1)) / n, a = W.at(s0), b = W.at(s1), y = a.y, m = W.at((s0 + s1) / 2);
      add(m.x, m.z, "choc", (gO, gG, gR, gS) => {
        const P = (q, l, dy) => [q.x + q.lx * l, y + dy, q.z + q.lz * l], g2 = 0.06, aI = W.at(s0 + g2), bI = W.at(s1 - g2);
        // the segment's top (flat at y), its groove shoulders 0.02 down at both ends, the sides, the underside
        quad(gS, P(aI, hw - 0.12, 0.006), P(bI, hw - 0.12, 0.006), P(bI, -hw + 0.12, 0.006), P(aI, -hw + 0.12, 0.006), toward(col("choc"), 0.08), UP); // (T142: 6 mm over the bridge path drawn under it: no shared plane)
        quad(gS, P(a, hw - 0.12, -0.02), P(aI, hw - 0.12, 0), P(aI, -hw + 0.12, 0), P(a, -hw + 0.12, -0.02), col("cocoa"), [-(a.tx), 0.5, -(a.tz)]);
        quad(gS, P(bI, hw - 0.12, 0), P(b, hw - 0.12, -0.02), P(b, -hw + 0.12, -0.02), P(bI, -hw + 0.12, 0), col("cocoa"), [b.tx, 0.5, b.tz]);
        for (const sd of [1, -1]) { // the rounded long edges (a bevel), the side down to the underside
          quad(gS, P(aI, sd * (hw - 0.12), 0), P(bI, sd * (hw - 0.12), 0), P(bI, sd * hw, -0.1), P(aI, sd * hw, -0.1), col("choc"), [a.lx * sd, 0.6, a.lz * sd]);
          quad(gS, P(a, sd * (hw - 0.12), -0.02), P(aI, sd * (hw - 0.12), 0), P(aI, sd * hw, -0.1), P(a, sd * hw, -0.1), col("cocoa"), [a.lx * sd - a.tx, 0.6, a.lz * sd - a.tz]);
          quad(gS, P(bI, sd * (hw - 0.12), 0), P(b, sd * (hw - 0.12), -0.02), P(b, sd * hw, -0.1), P(bI, sd * hw, -0.1), col("cocoa"), [a.lx * sd + b.tx, 0.6, a.lz * sd + b.tz]);
          quad(gS, P(a, sd * hw, -0.1), P(b, sd * hw, -0.1), P(b, sd * hw, -0.7), P(a, sd * hw, -0.7), col("cocoa"), [a.lx * sd, 0, a.lz * sd]);
        }
        quad(gS, P(a, hw, -0.7), P(b, hw, -0.7), P(b, -hw, -0.7), P(a, -hw, -0.7), col("cocoaD"), DOWN);
        if (k === 0 || k === n - 1) { const q = k === 0 ? a : b, d = k === 0 ? -1 : 1; quad(gS, P(q, hw, -0.7), P(q, -hw, -0.7), P(q, -hw, k === 0 ? -0.02 : -0.02), P(q, hw, -0.02), col("cocoaD"), [q.tx * d, 0, q.tz * d]); }
        if (k % 2 === 0 && k + 2 < n) for (const sd of [1, -1]) { // the peppermint posts (just outside the bar) and the licorice rope between them (T142: not on the end platform: they stood in her way there)
          const p = P(m, sd * (hw + 0.14), -0.7), p2 = k + 2 <= n ? W.at(Math.min(L, (s0 + s1) / 2 + (2 * L) / n)) : null;
          caneStick(gS, p, [p[0], y + 1.1, p[2]], 0.16, ["pepR", "pepW"].map(col), 0.25);
          ball(gS, p[0], y + 1.18, p[2], 0.14, 6, col("pepW"));
          if (p2) { const e = [p2.x + p2.lx * sd * (hw + 0.14), y + 0.9, p2.z + p2.lz * sd * (hw + 0.14)], mid = [(p[0] + e[0]) / 2, y + 0.72, (p[2] + e[2]) / 2]; beam(gS, [p[0], y + 0.9, p[2]], mid, 0.08, k % 4 ? "licRed" : "licorice"); beam(gS, mid, e, 0.08, k % 4 ? "licRed" : "licorice"); }
        }
      });
    }
  }

  // -- floor bits: crumbs and sprinkles on every path and the chocolate bar (the receiving mesh: her shadow shows on them) --
  for (const R of ribbons) {
    const { rb } = R;
    for (let s = 0.5; s < rb.length - 0.3; s += 1) {
      const q = ribbonPointAt(rb, s), bits = [];
      for (let k = 0; k < 3; k++) { const lat = (rnd() * 2 - 1) * (rb.hw - 0.4), fwd = rnd() - 0.5, b = { x: q.x - q.tz * lat + q.tx * fwd, z: q.z + q.tx * lat + q.tz * fwd, a: rnd() * Math.PI, crumb: rnd() < 0.45, c: rnd(), y: ribbonPointAt(rb, s + fwd).y }; if (!bitFree(b.x, b.z, 0.13)) continue; take(b.x, b.z, 0.13); bits.push(b); } // (T142: no overlaps, each at its own height)
      add(q.x, q.z, "bits", (gO, gG, gR, g) => { // (T139b: in the sugar mesh: receiving)
        for (const b of bits) {
          if (b.crumb) { const w = 0.05 + 0.05 * b.c; flatBit(g, b.x, b.y + 0.012, b.z, b.a, w, w * 0.8, b.c < 0.5 ? "grahamD" : "waffle2"); }
          else flatBit(g, b.x, b.y + 0.012, b.z, b.a, 0.035, 0.11, SPR[Math.floor(b.c * SPR.length)]);
        }
      });
    }
  }

  // -- the start arch (two broken graham columns and a slab lintel with peppermints), the ruin platform's colonnade, the key's inlay --
  { const R0 = ribbons.find((r) => r.kind === "path"), q = ribbonPointAt(R0.rb, 0), lx = -q.tz, lz = q.tx, bx = q.x - q.tx * 1.6, bz = q.z - q.tz * 1.6, yaw = Math.atan2(q.tx, q.tz), w = R0.rb.hw + 0.5;
    add(bx, bz, "startArch", (g) => {
      for (const f of [-1, 1]) { const x = bx + lx * f * w, z = bz + lz * f * w; columnSides(g, x, z, 0.6, q.y - 0.3, q.y + 3.0, 10, f > 0 ? 1 : 2); frustum(g, x, z, 0.75, 0.75, q.y + 3.0, q.y + 3.25, 10, col("frost"), { top: col("frost") }); }
      box(g, bx, q.y + 3.55, bz, 2 * w + 1.6, 0.55, 1.0, yaw, col("graham"), { top: col("frost") });
      for (let k = -3; k <= 3; k++) { const x = bx + lx * k * (w / 3.2), z = bz + lz * k * (w / 3.2); ball(g, x, q.y + 3.55, z - 0, 0.22, 6, col(k % 2 ? "pepR" : "pepW")); }
    }); }
  if (stage.goal) { // the ruin platform: broken columns round the key platform's sides (outside the path), each standing on its own rim spot
    const g0 = stage.goal, fx = Math.sin(g0.yaw), fz = Math.cos(g0.yaw), rx = fz, rz = -fx;
    for (const [along, side, h] of [[-9, 1, 3.4], [-9, -1, 2.1], [-4.5, 1, 1.4], [-4.5, -1, 3.0], [1.5, 1, 2.6], [1.5, -1, 1.8]]) {
      const x = g0.x + fx * along + rx * side * 5.1, z = g0.z + fz * along + rz * side * 5.1, y = g0.y;
      add(x, z, "colonnade", (gO, gG, gR, gS) => { columnSides(gO, x, z, 0.55, baseAt(x, z), y + h, 8, Math.round(h)); frustum(gS, x, z, 0.62, 0.55, y + h, y + h + 0.18, 10, col("frost"), { top: toward(col("frost"), 0.3) }); });
    }
  }
  if (stage.goal && stage.key) {
    const sp = keySpot(stage.goal, stage.key);
    add(sp.x, sp.z, "pedestal", (gO, gG, gR, g) => { // an inlay flush with the path (<= 0.03 m proud: she walks over it to the key; T139b: sugar mesh)
      frustum(g, sp.x, sp.z, 0.95, 0.9, sp.floor - 0.02, sp.floor + 0.015, 12, col("grahamD"), { top: col("graham") });
      frustum(g, sp.x, sp.z, 0.6, 0.58, sp.floor + 0.015, sp.floor + 0.028, 12, col("frost"), { top: SEAL.light });
    });
  }

  // -- the landmarks on the plain: ruin towers, broken arches, chocolate-chip boulders, crumb mounds, pinwheels on sticks, broken columns --
  const busy = [];
  for (const R of ribbons) for (let s = 0; s <= R.rb.length; s += 2) { const q = ribbonPointAt(R.rb, s); busy.push([q.x, q.z, R.rb.hw + RU.rim + 3]); }
  for (const p of pits) for (const q of p.pts) busy.push([q[0], q[2], p.hw + 3]);
  if (court) for (let i = 0; i < court.polyW.length; i++) { const a = court.polyW[i], b = court.polyW[(i + 1) % court.polyW.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 0; k <= n; k++) busy.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, court.t + 3]); }
  for (const run of court ? court.runs : []) for (const q of run.pts) busy.push([q[0], q[1], court.t + 3]);
  const inCourt = (x, z) => { if (!court) return false; let ins = false; const P = court.polyW; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
  const free = (x, z, r) => !inCourt(x, z) && busy.every(([bx, bz, br]) => Math.hypot(x - bx, z - bz) > br + r);
  const xs = plan.rail.map((p) => p[0]), zs = plan.rail.map((p) => p[2]);
  const X0 = Math.min(...xs) - 70, X1 = Math.max(...xs) + 70, Z0 = Math.min(...zs) - 70, Z1 = Math.max(...zs) + 70;
  const nearRail = (x, z) => lineDist(plan.rail2, x, z).d;
  const marks = [];
  route = false;
  for (let k = 0; k < 1200 && marks.length < 30; k++) {
    const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0), kind = ["tower", "column", "chip", "arch", "pinwheel", "mound", "column", "tower", "chip", "pinwheel"][marks.length % 10];
    const r = { tower: 4.5, column: 1.4, chip: 3, arch: 6, pinwheel: 2, mound: 4 }[kind], d = nearRail(x, z);
    if (d < (kind === "column" ? 9 : 16) || d > 85 || !free(x, z, r) || marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + r + 5)) continue;
    marks.push({ x, z, r, kind, s: 0.75 + rnd() * 0.6, seed: k });
  }
  for (const m of marks) {
    const S = m.s, x = m.x, z = m.z, rr = rng(m.seed + 11), yaw = rr() * 6.28;
    const y = (() => { const R = ({ tower: 3.6, column: 1.05, chip: 2.4, mound: 3.6, pinwheel: 0.3, arch: 2.0 }[m.kind] || 1.5) * S; let lo = drawnGroundAt(plan, x, z); for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI; lo = Math.min(lo, drawnGroundAt(plan, x + Math.cos(a) * R, z + Math.sin(a) * R)); } return lo - 0.2; })(); // (T142: the drawn plain's lowest point under its foot)
    if (m.kind === "tower") add(x, z, "tower", (g) => { // a broken round ruin tower: slab bands, a jagged top with icing, a window slot
      const R = 3.6 * S, H = (9 + rr() * 7) * S;
      columnSides(g, x, z, R, y, y + H, 12, m.seed % 4);
      for (let k = 0; k < 12; k++) { const a0 = (k / 12) * 360 * DEG, a1 = ((k + 1) / 12) * 360 * DEG, h = (k % 3 === 0 ? 1.4 : k % 2 ? 0.5 : 0.9) * S, P = (a, yy) => [x + Math.cos(a) * R * 1.01, yy, z + Math.sin(a) * R * 1.01]; quad(g, P(a0, y + H), P(a1, y + H), P(a1, y + H + h), P(a0, y + H + h), col("graham"), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]); quad(g, P(a0, y + H + h), P(a1, y + H + h), [x + Math.cos(a1) * R * 0.75, y + H + h, z + Math.sin(a1) * R * 0.75], [x + Math.cos(a0) * R * 0.75, y + H + h, z + Math.sin(a0) * R * 0.75], col("frost"), UP); }
      frustum(g, x, z, R * 0.75, R * 0.75, y + H - 1, y + H + 0.2, 12, col("grahamD"), { top: col("grahamD") });
    });
    else if (m.kind === "column") add(x, z, "column", (g) => { const h = (6 + rr() * 8) * S; columnSides(g, x, z, 0.9 * S, y, y + h, 10, m.seed % 4); frustum(g, x, z, 1.05 * S, 0.95 * S, y + h, y + h + 0.35, 10, col("frost"), { top: col("frost") }); if (rr() < 0.5) ball(g, x, y + h + 0.45, z, 0.5 * S, 8, col("pepR"), { sy: 0.4 }); });
    else if (m.kind === "chip") add(x, z, "chip", (g) => frustum(g, x, z, 2.4 * S, 0.1, y - 0.2, y + 2.6 * S, 8, col(rr() < 0.5 ? "cocoaD" : "choc"), { rot: yaw / DEG, bottom: col("cocoaD") }));
    else if (m.kind === "mound") add(x, z, "mound", (g) => { ball(g, x, y - 0.4, z, 3.6 * S, 10, col("biscuit"), { sy: 0.45, half: true }); for (let k = 0; k < 5; k++) ball(g, x + (rr() - 0.5) * 5 * S, y + 0.2, z + (rr() - 0.5) * 5 * S, 0.5 * S, 6, col(k % 2 ? "graham" : "grahamD"), { sy: 0.7 }); });
    else if (m.kind === "pinwheel") add(x, z, "pinwheelStick", (g) => { // a peppermint pinwheel candy on a stick (static)
      const h = (6 + rr() * 3) * S, R = 2.2 * S; stick(g, [x, y, z], [x, y + h - R * 0.3, z], 0.35 * S, col("stick"));
      const w = pinwheelGeo(R), c = Math.cos(yaw), s = Math.sin(yaw), base = g.positions.length / 3;
      for (let i = 0; i < w.positions.length; i += 3) { const lx = w.positions[i], ly = w.positions[i + 1], lz = w.positions[i + 2]; g.positions.push(x + lx * c + lz * s, y + h + ly, z - lx * s + lz * c); const nx = w.normals[i], ny = w.normals[i + 1], nz = w.normals[i + 2]; g.normals.push(nx * c + nz * s, ny, -nx * s + nz * c); }
      for (const v of w.colors) g.colors.push(v);
      for (const i of w.indices) g.indices.push(i + base);
      g.counts[g.part] = (g.counts[g.part] || 0) + w.indices.length / 3;
    });
    else add(x, z, "ruinArch", (g) => { // a broken arch: two graham posts and a half lintel
      const c = Math.cos(yaw), s = Math.sin(yaw), w2 = 3.2 * S, h = 7 * S;
      for (const f of [-1, 1]) { const px = x + c * f * w2, pz = z - s * f * w2; box(g, px, y + (f > 0 ? h : h * 0.7) / 2, pz, 1.4 * S, f > 0 ? h : h * 0.7, 1.4 * S, yaw, col(f > 0 ? "graham" : "biscuit"), { top: col("frost") }); }
      box(g, x + c * w2 * 0.35, y + h + 0.5 * S, z - s * w2 * 0.35, w2 * 1.5, 1.0 * S, 1.3 * S, yaw, col("grahamD"), { top: col("frost") });
    });
  }
  void DOWN; void Rf;
  return items;
}

// ---- one cell: the plain under it, its items ----
// ---- T142: the drawn plain (the cell's facets; props and walls stand on it, not on the smooth plainAt) ----
function groundGrid(plan, key) {
  if (!plan.grids) plan.grids = new Map();
  let gr = plan.grids.get(key);
  if (gr) return gr;
  const [ci, cj] = key.split(",").map(Number), x0 = ci * RU.cell, z0 = cj * RU.cell;
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const x = x0 + (a * RU.cell) / 4, z = z0 + (b * RU.cell) / 4; near = Math.min(near, lineDist(plan.rail2, x, z).d); }
  const n = near < 30 ? RU.grid[0] : near < 80 ? RU.grid[1] : RU.grid[2], G = RU.cell / n;
  const H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(plainAt(x0 + i * G, z0 + j * G)); }
  gr = { x0, z0, n, G, H, h: (i, j) => H[i][j] };
  plan.grids.set(key, gr);
  return gr;
}
/** T142: the height of the drawn plain facet at (x, z). */
export function drawnGroundAt(plan, x, z) { return facetY(groundGrid(plan, cellKey(x, z)), x, z); }

export function buildRuinsCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts), glow = newGeo(counts), biscuit = newGeo(counts, { uv: true });
  if (!cell) return { opaque, glaze, recv, sugar, glow, biscuit, tris: 0 };
  opaque.part = "ground";
  const { x0, z0, n, G, H } = groundGrid(plan, key); // T142: shared with drawnGroundAt (props stand on these facets)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const P = (a, b) => [x0 + (i + a) * G, H[i + a][j + b], z0 + (j + b) * G];
    const cx = x0 + (i + 0.5) * G, cz = z0 + (j + 0.5) * G, nz = noise2(cx / 40, cz / 40, 21), nb = noise2(cx / 13, cz / 13, 24);
    const c = nz > 0.74 ? "mint" : nz < 0.3 ? "aged" : nb > 0.6 ? "waffle" : "wafer"; // calm, large patches (one colour per quad)
    tri(opaque, P(0, 0), P(1, 0), P(1, 1), col(c), UP);
    tri(opaque, P(0, 0), P(1, 1), P(0, 1), col(c), UP);
  }
  if (n < RU.grid[0]) { // a coarser cell: a 1 m skirt down its borders hides slits where a finer neighbour's border bends
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([i, 0, i + 1, 0, [0, 0, -1]], [i, n, i + 1, n, [0, 0, 1]], [0, i, 0, i + 1, [-1, 0, 0]], [n, i, n, i + 1, [1, 0, 0]]);
    for (const [i0, j0, i1, j1, out] of ring) {
      const a = [x0 + i0 * G, H[i0][j0], z0 + j0 * G], b = [x0 + i1 * G, H[i1][j1], z0 + j1 * G];
      quad(opaque, a, b, [b[0], b[1] - 1, b[2]], [a[0], a[1] - 1, a[2]], col("wafer"), out);
    }
  }
  for (const it of cell.items) {
    for (const g of [opaque, glaze, recv, sugar, glow, biscuit]) g.part = it.kind;
    const t0 = biscuit.indices.length / 3;
    it.build(opaque, glaze, recv, sugar, glow, biscuit);
    biscuitUVs(biscuit, t0, biscuit.indices.length / 3, it.uv || {}); // T139b: the baked surface's uvs, face by face (holes stay square)
  }
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length + glow.indices.length + biscuit.indices.length) / 3;
  return { opaque, glaze, recv, sugar, glow, biscuit, tris, counts };
}
