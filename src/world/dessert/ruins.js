// T139: the look of Spoke 4 Crumbly Biscuit Ruins (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 5 (team/plans/
// dessert-world-biome-list.html, "Crumbly Biscuit Ruins": graham ruin slabs, peppermint pinwheels, cracked pillars, bridge segments,
// peppermint rails; broken spans, separated slabs; graham, dark graham, aged, peppermint red / white). Built from the shared kit (kit.js) in
// palette colours, plus the seal purple of the flow map (SEAL below: the seal plinths only).
//
//   ruinsPlan(stage)    stage = assembleStage(candy-s4.json) (+ `key`, `ruins` from the file). Returns the plan: the decor items sorted into
//                       RU.cell m cells, the fall floors (groundAt(x, z): the crumbs in the pits, -Infinity elsewhere; main.js resets a fall
//                       once she sinks 1.5 m into them), the spinning pinwheels (spinners: spokeDecor.js turns them), zoneAt(d).
//   buildRuinsCell(plan, key) -> { opaque, glaze, recv, sugar, glow, tris }: the cell's plain and items. opaque = plain vertex-coloured
//                       facets (matSpokeOpaque: the ruin walls, the plain, the landmarks); glaze = the golden crumbs in the pits with uvs
//                       (matSpokeGlaze with the crumb texture, crumbTex.js; it does not flow); recv = flat decor over walkable floors (crumbs,
//                       sprinkles, the key's inlay: shadow receivers); sugar = the icing, the chocolate bar, the peppermint and every walkable
//                       beat top (matSpokeSugar, receivers: her shadow shows); glow = none.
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
//   - the sunken courtyard: thick crumbling walls round it with icing on their broken tops, the graham block steps down and up, the three seal
//     plinths (cracked biscuit columns with the purple seal on top), the arch gate's piers and broken arch;
//   - the broken columns and pillars of the beats (cracked, fluted, a graham cap = the top she stands on), the start arch, the ruin platform
//     with its broken colonnade and the key's inlay; floor bits (crumbs, sprinkles) on every path.
import { col, newGeo, tri, quad, UP, DOWN, frustum, box, ball, drips, caneStick, stick } from "./kit.js";
import { createRibbon, ribbonPointAt } from "../ribbon.js";
import { closestOnRail } from "../../logic/rail.js";
import { keySpot } from "../../logic/dessertKeys.js";
export { crumbImage } from "./crumbTex.js"; // the look's glaze texture (spokeDecor.js): golden crumbs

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
  const zoneAt = (dRail) => { const d = dRail / scale; let z = RU.zones[0][1]; for (const [d0, name] of RU.zones) if (d >= d0) z = name; return z; };
  const court = Rf.court || null, pits = Rf.pits || [];
  const courtD = (x, z) => (court ? lineDist(court.pts, x, z).d : Infinity);
  const baseAt = (x, z) => plainAt(x, z) - 0.3;
  const ribbons = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.barrier) continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    const m = ribbonPointAt(rb, rb.length / 2);
    const kind = court && courtD(m.x, m.z) < 1 ? "court" : "path";
    ribbons.push({ piece: p, rb, kind });
  }
  // which ribbon ends join another ribbon (no end wall there), which face a pit (the pit's ruin piers stand beside them)
  const ends = ribbons.flatMap((r) => [{ r, s: 0, q: ribbonPointAt(r.rb, 0) }, { r, s: r.rb.length, q: ribbonPointAt(r.rb, r.rb.length) }]);
  for (const e of ends) e.joined = ends.some((f) => f !== e && f.r !== e.r && Math.hypot(f.q.x - e.q.x, f.q.z - e.q.z) < 0.4 && Math.abs(f.q.y - e.q.y) < 0.3);
  const plan = { stage, Rf, rail, rail2: rail.map((p) => [p[0], p[2]]), cum, railLen, scale, zoneAt, court, pits, baseAt, ribbons, ends, floors: Rf.floors || [], cells: new Map(), spinners: Rf.spinners || [] };
  plan.groundAt = (x, z) => fallFloorAt(plan.floors, x, z);
  plan.items = planItems(plan);
  for (const it of plan.items) {
    const k = cellKey(it.x, it.z);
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
  const add = (x, z, kind, build) => items.push({ x, z, kind, build });
  const rnd = rng(4139);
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
        add(mx, mz, isBridge ? "deck" : "body", (gO, gG, gR, gS) => {
          const out = [(a.lx + b.lx) / 2, 0, (a.lz + b.lz) / 2];
          const base0 = isBridge ? a.y - 1.4 : baseAt(a.x, a.z), base1 = isBridge ? b.y - 1.4 : baseAt(b.x, b.z), base = Math.min(base0, base1);
          if (isBridge) { // the block deck: graham blocks (one tone per 2 m block), a flat underside (drawn once, from the left side)
            quad(gO, [a.x, base, a.z], [b.x, base, b.z], [b.x, a.y - RU.cap, b.z], [a.x, a.y - RU.cap, a.z], col(i % 4 < 2 ? "graham" : "biscuit"), out);
            if (side === 1) quad(gO, [a.x, base, a.z], [b.x, base, b.z], [b.x - b.lx * 2 * (rb.hw + RU.rim), base, b.z - b.lz * 2 * (rb.hw + RU.rim)], [a.x - a.lx * 2 * (rb.hw + RU.rim), base, a.z - a.lz * 2 * (rb.hw + RU.rim)], col("grahamD"), DOWN);
          } else if (Math.max(a.y, b.y) - RU.cap > base + 0.05) slopedWall(gO, [a.x, a.z], [b.x, b.z], base0, base1, Math.max(base0, a.y - RU.cap), Math.max(base1, b.y - RU.cap), out, salt);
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
      add(q.x, q.z, "pier", (gO, gG, gR, gS) => {
        const yaw = Math.atan2(q.tx, q.tz), w = 2 * rb.hw + 0.6, top = q.y - 1.48, b = baseAt(q.x, q.z);
        const c = Math.cos(yaw), s = Math.sin(yaw), W = (lx, lz) => [q.x + lx * c + lz * s, q.z - lx * s + lz * c], corners = [W(w / 2, 1.1), W(-w / 2, 1.1), W(-w / 2, -1.1), W(w / 2, -1.1)];
        for (let k = 0; k < 4; k++) { const A = corners[k], B = corners[(k + 1) % 4], m = [(A[0] + B[0]) / 2 - q.x, 0, (A[1] + B[1]) / 2 - q.z]; wall(gO, A, B, b, top - 0.3, m, 2); quad(gS, [A[0], top - 0.3, A[1]], [B[0], top - 0.3, B[1]], [B[0], top, B[1]], [A[0], top, A[1]], col("frost"), m); }
      });
    }
    // the end walls (not where it joins another ribbon): across the path and its rims, down to the plain (a pit's end face)
    for (const e of ends.filter((q) => q.r === R && !q.joined)) {
      const q = e.q, dir = e.s === 0 ? -1 : 1, lx = -q.tz, lz = q.tx, w = rb.hw + RU.rim, out = [q.tx * dir, 0, q.tz * dir];
      const A = [q.x + lx * w, q.z + lz * w], B = [q.x - lx * w, q.z - lz * w], yt = q.y - 0.08;
      add(q.x, q.z, "endwall", (gO, gG, gR, gS) => {
        const base = isBridge ? yt - 1.4 : Math.min(baseAt(A[0], A[1]), baseAt(B[0], B[1]));
        if (yt - RU.cap > base) wall(gO, A, B, base, yt - RU.cap, out, salt);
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
      add((a.x + b.x) / 2 + a.lx * sd * hw, (a.z + b.z) / 2 + a.lz * sd * hw, "pitwall", (gO, gG, gR, gS) => {
        slopedWall(gO, Ai, Bi, p.crumbs - 0.4, p.crumbs - 0.4, ya - 0.3, yb - 0.3, inw, salt);
        slopedWall(gO, Bo, Ao, baseAt(Bo[0], Bo[1]), baseAt(Ao[0], Ao[1]), yb - 0.3, ya - 0.3, out, salt);
        for (const [P0, P1, o] of [[Ai, Bi, inw], [Ao, Bo, out]]) quad(gS, [P0[0], ya - 0.3, P0[1]], [P1[0], yb - 0.3, P1[1]], [P1[0], yb, P1[1]], [P0[0], ya, P0[1]], col("frost"), o); // the icing band
        quad(gS, [Ai[0], ya, Ai[1]], [Bi[0], yb, Bi[1]], [Bo[0], yb, Bo[1]], [Ao[0], ya, Ao[1]], toward(col("frost"), 0.3), UP); // the broken top
        if (k % 2 === 0) drips(gS, Ai, Bi, Math.min(ya, yb) - 0.28, 2, 0.5, col("frost"), inw);
        for (const [end, P0, P1, y, q, o] of [[k === 0, Ai, Ao, ya, a, -1], [k === ns - 1, Bi, Bo, yb, b, 1]]) { // the run's two ends: closed faces
          if (!end) continue;
          const f = [q.tx * o, 0, q.tz * o];
          slopedWall(gO, P0, P1, p.crumbs - 0.4, baseAt(P1[0], P1[1]), y - 0.3, y - 0.3, f, salt);
          quad(gS, [P0[0], y - 0.3, P0[1]], [P1[0], y - 0.3, P1[1]], [P1[0], y, P1[1]], [P0[0], y, P0[1]], col("frost"), f);
        }
      });
    }
  }
  // -- the ruin piers at the pit ends beside the paths (json.ruins.piers; solid colliders in the stage file): graham blocks from the plain up past
  //    the walls, an icing cap with drips, a peppermint on top --
  for (const pr of Rf.piers || []) {
    const c = Math.cos(pr.yaw), s = Math.sin(pr.yaw), W = (lx, lz) => [pr.x + lx * c + lz * s, pr.z - lx * s + lz * c], a = pr.w / 2, b = pr.d / 2, top = pr.top;
    add(pr.x, pr.z, "pier", (gO, gG, gR, gS) => {
      const C = [W(a, b), W(-a, b), W(-a, -b), W(a, -b)];
      for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - pr.x, 0, (A[1] + B[1]) / 2 - pr.z]; slopedWall(gO, A, B, baseAt(A[0], A[1]), baseAt(B[0], B[1]), top - 0.35, top - 0.35, mo, 1); quad(gS, [A[0], top - 0.35, A[1]], [B[0], top - 0.35, B[1]], [B[0], top, B[1]], [A[0], top, A[1]], col("frost"), mo); drips(gS, A, B, top - 0.33, 2, 0.5, col("frost"), mo); }
      quad(gS, [C[0][0], top, C[0][1]], [C[1][0], top, C[1][1]], [C[2][0], top, C[2][1]], [C[3][0], top, C[3][1]], toward(col("frost"), 0.3), UP);
      ball(gS, pr.x, top + 0.05, pr.z, Math.min(a, b) * 0.6, 8, col("pepR"), { sy: 0.4, half: true });
    });
  }

  // -- the sunken courtyard: thick crumbling walls on both sides (inner face from the crumbs up, broken icing top, outer face to the plain) --
  if (court) {
    const W = polyWalker(court.pts), L = W.len, hw = court.hw, t = court.t, n = Math.max(1, Math.ceil(L / 3)), salt = 2;
    const jag = (k) => 0.5 * hash2(k, 11, 5) * (k % 3 === 0 ? 1.6 : 1);
    const crumbsAt = (x, z) => { let y = court.floor; for (const p of pits) if (p.court && lineDist(p.pts, x, z).d < hw + 1.5) y = Math.min(y, p.crumbs); return y; };
    for (const sd of [1, -1]) for (let k = 0; k < n; k++) {
      const a = W.at((L * k) / n), b = W.at((L * (k + 1)) / n), ya = court.top - jag(k), yb = court.top - jag(k + 1);
      const Ai = [a.x + a.lx * sd * hw, a.z + a.lz * sd * hw], Bi = [b.x + b.lx * sd * hw, b.z + b.lz * sd * hw], Ao = [a.x + a.lx * sd * (hw + t), a.z + a.lz * sd * (hw + t)], Bo = [b.x + b.lx * sd * (hw + t), b.z + b.lz * sd * (hw + t)];
      const inw = [-(a.lx + b.lx) * sd / 2, 0, -(a.lz + b.lz) * sd / 2], out = inw.map((v) => -v), first = k === 0, last = k === n - 1;
      add((a.x + b.x) / 2 + a.lx * sd * hw, (a.z + b.z) / 2 + a.lz * sd * hw, "courtwall", (gO, gG, gR, gS) => {
        const fl = Math.min(crumbsAt(a.x, a.z), crumbsAt(b.x, b.z)) - 0.4;
        slopedWall(gO, Ai, Bi, fl, fl, ya - 0.3, yb - 0.3, inw, salt);
        slopedWall(gO, Bo, Ao, baseAt(Bo[0], Bo[1]), baseAt(Ao[0], Ao[1]), yb - 0.3, ya - 0.3, out, salt);
        for (const [P0, P1, o] of [[Ai, Bi, inw], [Ao, Bo, out]]) quad(gS, [P0[0], ya - 0.3, P0[1]], [P1[0], yb - 0.3, P1[1]], [P1[0], yb, P1[1]], [P0[0], ya, P0[1]], col("frost"), o);
        quad(gS, [Ai[0], ya, Ai[1]], [Bi[0], yb, Bi[1]], [Bo[0], yb, Bo[1]], [Ao[0], ya, Ao[1]], toward(col("frost"), 0.3), UP);
        if (k % 2 === 0) drips(gS, Ai, Bi, Math.min(ya, yb) - 0.28, 3, 0.55, col("frost"), inw);
        for (const [end, P0, P1, y, q] of [[first, Ai, Ao, ya, a], [last, Bi, Bo, yb, b]]) { // the run's two ends: closed faces
          if (!end) continue;
          const o = end === first && P0 === Ai ? [-q.tx, 0, -q.tz] : [q.tx, 0, q.tz];
          slopedWall(gO, P0, P1, Math.min(fl, baseAt(P1[0], P1[1])), baseAt(P1[0], P1[1]), y - 0.3, y - 0.3, o, salt);
          quad(gS, [P0[0], y - 0.3, P0[1]], [P1[0], y - 0.3, P1[1]], [P1[0], y, P1[1]], [P0[0], y, P0[1]], col("frost"), o);
        }
        if (k % 5 === 2) { const q = W.at((L * (k + 0.5)) / n, sd * (hw + t / 2)); ball(gS, q.x, (ya + yb) / 2 + 0.05, q.z, 0.4, 8, col(k % 2 ? "pepR" : "mint"), { sy: 0.45, half: true }); } // a candy on the wall top
      });
    }
  }
  // the pit ends in the courtyard: from each courtyard floor ribbon's end down to the crumbs (graham slabs, an icing band)
  for (const R of ribbons.filter((r) => r.kind === "court")) {
    for (const e of ends.filter((q) => q.r === R && !q.joined)) {
      const q = e.q, dir = e.s === 0 ? -1 : 1, lx = -q.tz, lz = q.tx, w = R.rb.hw, out = [q.tx * dir, 0, q.tz * dir];
      const A = [q.x + lx * w, q.z + lz * w], B = [q.x - lx * w, q.z - lz * w], yt = q.y - 0.08;
      let crumbs = null; for (const p of pits) if (p.court && lineDist(p.pts, q.x, q.z).d < 1.5) crumbs = p.crumbs;
      if (crumbs === null) continue; // (the ends at the steps: the blocks are there)
      add(q.x, q.z, "endwall", (gO, gG, gR, gS) => {
        wall(gO, A, B, crumbs - 0.4, yt - RU.cap, out, 1);
        quad(gS, [A[0], yt - RU.cap, A[1]], [B[0], yt - RU.cap, B[1]], [B[0], yt, B[1]], [A[0], yt, A[1]], col("frost"), out);
        drips(gS, A, B, yt - RU.cap + 0.02, 6, 0.45, col("frost"), out);
      });
    }
  }
  // the graham block steps (down and up): a block each, its top = the collision top (receiving), slab layers on its faces, an icing nose
  for (const st of Rf.steps || []) {
    add(st.x, st.z, "step", (gO, gG, gR, gS) => {
      const c = Math.cos(st.yaw), s = Math.sin(st.yaw), W = (lx, lz) => [st.x + lx * c + lz * s, st.z - lx * s + lz * c], a = st.w / 2, b = st.d / 2;
      const C = [W(a, b), W(-a, b), W(-a, -b), W(a, -b)];
      for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - st.x, 0, (A[1] + B[1]) / 2 - st.z]; wall(gO, A, B, st.base, st.top - 0.25, mo, 3); quad(gS, [A[0], st.top - 0.25, A[1]], [B[0], st.top - 0.25, B[1]], [B[0], st.top, B[1]], [A[0], st.top, A[1]], col("graham"), mo); }
      quad(gS, [C[0][0], st.top, C[0][1]], [C[1][0], st.top, C[1][1]], [C[2][0], st.top, C[2][1]], [C[3][0], st.top, C[3][1]], col("graham"), UP); // the top she stands on
      for (let k = 1; k < 4; k++) { const A = W(-a + 0.3, -b + (st.d * k) / 4), B = W(a - 0.3, -b + (st.d * k) / 4); flatBit(gR, (A[0] + B[0]) / 2, st.top + 0.008, (A[1] + B[1]) / 2, st.yaw + Math.PI / 2, 0.02, a - 0.4, "grahamD"); } // dock-hole lines
      for (let k = 0; k < 7; k++) { const p = W((k - 3) * a / 3.6, b * 0.55); flatBit(gR, p[0], st.top + 0.009, p[1], st.yaw, 0.045, 0.045, "grahamD"); } // dock holes
    });
  }
  // the arch gate: two piers from the landing up past the doors (they slide into them), a broken arch over the opening with a seal emblem
  if (Rf.gate) {
    const G = Rf.gate, c = Math.cos(G.yaw), s = Math.sin(G.yaw), W = (lx, lz) => [G.x + lx * c + lz * s, G.z - lx * s + lz * c];
    const top = G.y + G.h + 0.6, outer = court ? court.hw + court.t : G.open + 3;
    add(G.x, G.z, "arch", (gO, gG, gR, gS) => {
      for (const sd of [1, -1]) {
        const l0 = sd * G.open, l1 = sd * outer, C = [W(l0, G.pier / 2), W(l1, G.pier / 2), W(l1, -G.pier / 2), W(l0, -G.pier / 2)];
        for (let k = 0; k < 4; k++) { const A = C[k], B = C[(k + 1) % 4], mo = [(A[0] + B[0]) / 2 - (C[0][0] + C[2][0]) / 2, 0, (A[1] + B[1]) / 2 - (C[0][1] + C[2][1]) / 2]; wall(gO, A, B, G.y - 0.1, top, mo, 1); }
        quad(gS, [C[0][0], top, C[0][1]], [C[1][0], top, C[1][1]], [C[2][0], top, C[2][1]], [C[3][0], top, C[3][1]], col("frost"), UP);
      }
      // the arch over the opening: a band of graham voussoirs (closed boxes) from pier to pier, the middle one broken off a little lower
      const nA = 9;
      for (let k = 0; k < nA; k++) {
        const f0 = k / nA, f1 = (k + 1) / nA, l0 = -G.open + 2 * G.open * f0, l1 = -G.open + 2 * G.open * f1, h0 = Math.sin(Math.PI * f0) * 1.6, h1 = Math.sin(Math.PI * f1) * 1.6;
        const lm = (l0 + l1) / 2, hm = (h0 + h1) / 2, p = W(lm, 0), broken = k === 4 ? 0.35 : 0;
        box(gO, p[0], top + hm + 0.45 - broken / 2, p[1], (l1 - l0) * 1.02, 0.9 - broken, G.pier * 0.9, G.yaw, col(k % 2 ? "graham" : "biscuit"), { top: col("frost") });
      }
      // the seal emblem over the arch's keystone (both faces): a purple ring
      for (const f of [1, -1]) { const p = W(0, f * (G.pier * 0.45 + 0.02)); for (let k = 0; k < 12; k++) { const a0 = (k / 12) * 2 * Math.PI, a1 = ((k + 1) / 12) * 2 * Math.PI, R0 = 0.35, R1 = 0.6, y = top + 2.25, P = (r, a) => [p[0] + Math.cos(a) * r * c, y + Math.sin(a) * r, p[1] - Math.cos(a) * r * s]; quad(gS, P(R0, a0), P(R1, a0), P(R1, a1), P(R0, a1), k % 2 ? SEAL.base : SEAL.light, [s * f, 0, c * f]); } }
    });
  }

  // -- the beat pieces drawn over their colliders: broken columns (rest tops), pillars, seal plinths; the pinwheel post --
  for (const p of stage.pieces) {
    if (p.type !== "disc" || !(p.ruin === "rest" || p.ruin === "pillar" || p.ruin === "plinth")) continue;
    const top = p.y + p.h / 2, bottom = p.y - p.h / 2, n = p.ruin === "plinth" ? 16 : 12, rr = p.r / Math.cos(Math.PI / n), salt = Math.floor(rnd() * 4);
    add(p.x, p.z, p.ruin === "plinth" ? "plinth" : "column", (gO, gG, gR, gS) => {
      // the shaft (fluted slab bands), slightly narrower than the cap; cracks down its side; an icing collar under the cap
      const shaft = p.r * (p.ruin === "plinth" ? 0.86 : 0.8);
      columnSides(gO, p.x, p.z, shaft, bottom, top - 0.45, 10, salt);
      for (let k = 0; k < 2; k++) { const a = salt * 1.3 + k * 2.6, x = p.x + Math.sin(a) * shaft * 1.003, z = p.z + Math.cos(a) * shaft * 1.003; for (let j = 0; j < 3; j++) { const y0 = top - 0.6 - j * 0.7 - k * 0.4; beam(gO, [x, y0, z], [x + Math.cos(a) * 0.12 * (j % 2 ? 1 : -1), y0 - 0.7, z - Math.sin(a) * 0.12 * (j % 2 ? 1 : -1)], 0.05, "cocoaD"); } }
      frustum(gS, p.x, p.z, shaft * 1.04, rr, top - 0.45, top - 0.2, n, col("frost"), {}); // the icing collar
      for (let k = 0; k < n; k += 2) { const a0 = (k / n) * 360 * DEG, a1 = ((k + 1) / n) * 360 * DEG; drips(gS, [p.x + Math.cos(a0) * rr * 0.995, p.z + Math.sin(a0) * rr * 0.995], [p.x + Math.cos(a1) * rr * 0.995, p.z + Math.sin(a1) * rr * 0.995], top - 0.43, 1, 0.45 + 0.2 * (k % 3), col("frost"), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]); }
      if (p.ruin === "plinth") { // the seal: purple rings and a rune star, flat at the top (the whole top is the seal)
        frustum(gS, p.x, p.z, rr, rr, top - 0.2, top, n, col("graham"), {});
        for (let k = 0; k < n; k++) {
          const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, Pq = (r, a) => [p.x + Math.cos(a) * r, top, p.z + Math.sin(a) * r];
          tri(gS, Pq(0, 0), Pq(rr * 0.3, a0), Pq(rr * 0.3, a1), SEAL.light, UP);
          quad(gS, Pq(rr * 0.3, a0), Pq(rr * 0.62, a0), Pq(rr * 0.62, a1), Pq(rr * 0.3, a1), k % 2 ? SEAL.base : SEAL.dark, UP);
          quad(gS, Pq(rr * 0.62, a0), Pq(rr * 0.72, a0), Pq(rr * 0.72, a1), Pq(rr * 0.62, a1), SEAL.light, UP);
          quad(gS, Pq(rr * 0.72, a0), Pq(rr, a0), Pq(rr, a1), Pq(rr * 0.72, a1), SEAL.base, UP);
        }
      } else { // a graham cap: its top = the collision top, dock holes on it
        frustum(gS, p.x, p.z, rr, rr, top - 0.2, top, n, col("graham"), { top: col("graham") });
        for (let k = 0; k < 5; k++) { const a = k * 1.26 + salt, r = p.r * 0.5; flatBit(gR, p.x + Math.cos(a) * r, top + 0.008, p.z + Math.sin(a) * r, a, 0.045, 0.045, "grahamD"); }
      }
    });
  }
  if (Rf.pinwheel) { // the pinwheel post: a peppermint candy-cane pole from the crumbs up (its spinning wheel is a spinner)
    const q = Rf.pinwheel;
    add(q.x, q.z, "post", (gO, gG, gR, gS) => { caneStick(gS, [q.x, q.crumbs - 0.3, q.z], [q.x, q.y + 3.3, q.z], 0.5, ["pepR", "pepW"].map(col), 0.5, 6); frustum(gO, q.x, q.z, 0.9, 0.6, q.crumbs - 0.2, q.crumbs + 0.5, 8, col("grahamD"), { top: col("graham") }); });
  }

  // the spinning pinwheels' stands (the wheels are spokeDecor.js meshes): a broken column from the plain up to just under the wheel, a stick hub
  for (const sp of plan.spinners) {
    if (sp.flat) continue; // (the pinwheel post's own wheel: its post is the "post" item)
    const cx = sp.x, cz = sp.z, top = sp.y - sp.r - 0.25;
    add(cx, cz, "spinnerPost", (gO, gG, gR, gS) => {
      columnSides(gO, cx, cz, 0.8, baseAt(cx, cz), top, 10, 1);
      frustum(gS, cx, cz, 0.92, 0.85, top, top + 0.2, 10, col("frost"), { top: toward(col("frost"), 0.3) });
      stick(gS, [cx, top + 0.2, cz], [cx, sp.y, cz], 0.22, col("stick"));
    });
  }

  // -- the chocolate-bar bridge: segmented chocolate (flat tops at the walking height, shallow grooves), licorice ropes on peppermint posts --
  if (Rf.choc) {
    const W = polyWalker(Rf.choc.pts), L = W.len, hw = Rf.choc.hw, n = Math.max(1, Math.round(L / 1.3));
    for (let k = 0; k < n; k++) {
      const s0 = (L * k) / n, s1 = (L * (k + 1)) / n, a = W.at(s0), b = W.at(s1), y = a.y, m = W.at((s0 + s1) / 2);
      add(m.x, m.z, "choc", (gO, gG, gR, gS) => {
        const P = (q, l, dy) => [q.x + q.lx * l, y + dy, q.z + q.lz * l], g2 = 0.06, aI = W.at(s0 + g2), bI = W.at(s1 - g2);
        // the segment's top (flat at y), its groove shoulders 0.02 down at both ends, the sides, the underside
        quad(gS, P(aI, hw - 0.12, 0), P(bI, hw - 0.12, 0), P(bI, -hw + 0.12, 0), P(aI, -hw + 0.12, 0), toward(col("choc"), 0.08), UP);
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
        if (k % 2 === 0) for (const sd of [1, -1]) { // the peppermint posts (just outside the bar) and the licorice rope between them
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
      for (let k = 0; k < 3; k++) { const lat = (rnd() * 2 - 1) * (rb.hw - 0.4), fwd = rnd() - 0.5; bits.push({ x: q.x - q.tz * lat + q.tx * fwd, z: q.z + q.tx * lat + q.tz * fwd, a: rnd() * Math.PI, crumb: rnd() < 0.45, c: rnd() }); }
      add(q.x, q.z, "bits", (gO, gG, g) => {
        for (const b of bits) {
          if (b.crumb) { const w = 0.05 + 0.05 * b.c; flatBit(g, b.x, q.y + 0.012, b.z, b.a, w, w * 0.8, b.c < 0.5 ? "grahamD" : "waffle2"); }
          else flatBit(g, b.x, q.y + 0.012, b.z, b.a, 0.035, 0.11, SPR[Math.floor(b.c * SPR.length)]);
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
    add(sp.x, sp.z, "pedestal", (gO, gG, g) => { // an inlay flush with the path (<= 0.03 m proud: she walks over it to the key)
      frustum(g, sp.x, sp.z, 0.95, 0.9, sp.floor - 0.02, sp.floor + 0.015, 12, col("grahamD"), { top: col("graham") });
      frustum(g, sp.x, sp.z, 0.6, 0.58, sp.floor + 0.015, sp.floor + 0.028, 12, col("frost"), { top: SEAL.light });
    });
  }

  // -- the landmarks on the plain: ruin towers, broken arches, chocolate-chip boulders, crumb mounds, pinwheels on sticks, broken columns --
  const busy = [];
  for (const R of ribbons) for (let s = 0; s <= R.rb.length; s += 2) { const q = ribbonPointAt(R.rb, s); busy.push([q.x, q.z, R.rb.hw + RU.rim + 3]); }
  for (const p of pits) for (const q of p.pts) busy.push([q[0], q[2], p.hw + 3]);
  if (court) for (const q of court.pts) busy.push([q[0], q[2], court.hw + court.t + 3]);
  const free = (x, z, r) => busy.every(([bx, bz, br]) => Math.hypot(x - bx, z - bz) > br + r);
  const xs = plan.rail.map((p) => p[0]), zs = plan.rail.map((p) => p[2]);
  const X0 = Math.min(...xs) - 70, X1 = Math.max(...xs) + 70, Z0 = Math.min(...zs) - 70, Z1 = Math.max(...zs) + 70;
  const nearRail = (x, z) => lineDist(plan.rail2, x, z).d;
  const marks = [];
  for (let k = 0; k < 1200 && marks.length < 30; k++) {
    const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0), kind = ["tower", "column", "chip", "arch", "pinwheel", "mound", "column", "tower", "chip", "pinwheel"][marks.length % 10];
    const r = { tower: 4.5, column: 1.4, chip: 3, arch: 6, pinwheel: 2, mound: 4 }[kind], d = nearRail(x, z);
    if (d < (kind === "column" ? 9 : 16) || d > 85 || !free(x, z, r) || marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + r + 5)) continue;
    marks.push({ x, z, r, kind, s: 0.75 + rnd() * 0.6, seed: k });
  }
  for (const m of marks) {
    const y = plainAt(m.x, m.z) - 0.2, S = m.s, x = m.x, z = m.z, rr = rng(m.seed + 11), yaw = rr() * 6.28;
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
export function buildRuinsCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts), glow = newGeo(counts);
  if (!cell) return { opaque, glaze, recv, sugar, glow, tris: 0 };
  const [ci, cj] = key.split(",").map(Number), x0 = ci * RU.cell, z0 = cj * RU.cell;
  opaque.part = "ground";
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const x = x0 + (a * RU.cell) / 4, z = z0 + (b * RU.cell) / 4; near = Math.min(near, lineDist(plan.rail2, x, z).d); }
  const n = near < 30 ? RU.grid[0] : near < 80 ? RU.grid[1] : RU.grid[2], G = RU.cell / n;
  const H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(plainAt(x0 + i * G, z0 + j * G)); }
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
    for (const g of [opaque, glaze, recv, sugar, glow]) g.part = it.kind;
    it.build(opaque, glaze, recv, sugar, glow);
  }
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length + glow.indices.length) / 3;
  return { opaque, glaze, recv, sugar, glow, tris, counts };
}
