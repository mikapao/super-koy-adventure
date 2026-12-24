// T137: the look of Spoke 2 Marshmallow Meadow (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 3 (team/plans/
// dessert-world-biome-list.html, "Marshmallow Meadow / Jelly Canyon": marshmallow white, meadow pink, lavender, jelly lime, jelly berry, plus
// the tall candy canes the owner asked for). Built from the shared kit (kit.js) in palette colours only (col() throws for anything else).
//
//   meadowPlan(stage)    stage = assembleStage(candy-s2.json) (+ `key`, `pond`, `climb`, `spire`, `court` from the file). Returns the plan:
//                        the pond and the spire's puddle (where the syrup / the melted cream lie), the decor items sorted into MB.cell m
//                        cells, zoneAt(d) (which map beat a rail distance is in).
//   buildMeadowCell(plan, key) -> { opaque, glaze, recv, sugar, glow, tris }: the cell's ground and items. opaque = plain vertex-coloured
//                        facets (matSpokeOpaque); glaze = the syrup and the melted cream with uvs (matSpokeGlaze: one texture scroll moves
//                        every surface); recv = flat decor she stands on (floor bits, the cone-top deck: shadow receivers); sugar = the glossy
//                        marshmallow / jelly / gumdrop / ice-cream solids, every walkable top included (matSpokeSugar, shadow receivers);
//                        glow = the jelly lanterns (matSpokeGlow, lit by themselves).
//
// What is drawn (decor only, no colliders: the walls, plinth, ledge, islands, gumdrops and pillars are the stage file's barrier pieces, drawn
// here exactly over their collision shapes; the drums and the moving islands / turntable pads are actors/hazards.js):
//   - the ground: a soft pastel meadow (pink, lavender, cream, pale green patches) at MB.plainY with gentle mounds away from the path, carved
//     into the pink syrup pond (beat B) and the melted-cream puddle round the ice-cream spire (beat C);
//   - mini marshmallow curbs along every closed path edge, sprinkles and sugar crumbs on the paths (receivers), a strawberry start arch;
//   - beat A: the marshmallow wall, the plinth, the big wall and its small ledge (rounded puffy blocks, pink tops), marshmallow stacks along
//     the court's sides, candy canes;
//   - beat B: the syrup (glaze) with ripple rings round the lantern islands, the 3 lantern islands (glossy marshmallow) with their jelly
//     lanterns (glowing), jelly cubes and mini mallows on the shores;
//   - beat C: the ice-cream spire (soft-serve tiers with drips and a cherry), the 3 ice-cream pillars (wafer columns, scoop tops), the gumdrop
//     steps, the turntable's pivot post, the wafer cone under the cone-top deck, the key's pedestal;
//   - all over the meadow: tall candy canes (with hooks), marshmallow stacks, jelly cubes, mini mallows.
import { col, newGeo, tri, quad, UP, prism, frustum, box, ball, drips, facetY, facetLow } from "./kit.js";
import { createRibbon, ribbonPointAt, ribbonEdgeOpen, ribbonLocal } from "../ribbon.js";
import { createWalkTest } from "../decor/edging.js";
import { closestOnRail } from "../../logic/rail.js";
import { keySpot } from "../../logic/dessertKeys.js";
export { flowImage } from "./riverbank.js"; // the same calm flow glints (spokeDecor.js makes the look's glaze texture from it)

export const MB = {
  cell: 90,                      // metres per decor cell (built near Mikoy, dropped when far: spokeDecor.js)
  plainY: -0.3, waterY: -0.85, bedY: -2.4, creamY: -0.9,
  mapLen: 379.3, // T137b: the pond is 107 m (was 100: wider hops), station 2 is 58 m, station 9 45.5 m; T137d: the pond is 107.8 m (winding islands)
  zones: [[0, "lawn"], [88, "court"], [132, "shore"], [148, "pond"], [255.8, "shore"], [269.8, "meadow"], [315.3, "climb"], [365.3, "top"]],
  pond: { hw: 13, shore: 5 },    // the pond: half width round its rail (the islands' line), the bank's width
  puddle: { hw: 6.5, shore: 4 }, // the melted-cream puddle round the climb
  curb: { step: 0.78, r: 0.31, h: 0.34, out: 0.36 }, // T142: out 0.36 (was 0.24: the mini mallows reached 7 cm into her walking strip)
  grid: [22, 12, 6],
  // flow: the texture scrolls `rate` tiles a second; a surface maps u = -(metres along its flow) * k: the syrup drifts 0.3 m/s, the cream 0.2
  flow: { rate: 0.06, k: { pond: 0.2, cream: 0.06 }, across: 1 / 9 },
};
const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
export const cellKey = (x, z) => `${Math.floor(x / MB.cell)},${Math.floor(z / MB.cell)}`;
const toward = (c, k) => [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k]; // a palette colour glazed toward white

// distance from (x, z) to a polyline [{ x, z }] (and the arc length there)
function lineDist(pts, x, z) {
  let best = Infinity, sBest = 0, s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
    const u = clamp01(((x - a.x) * dx + (z - a.z) * dz) / L2), d = Math.hypot(x - a.x - dx * u, z - a.z - dz * u);
    if (d < best) { best = d; sBest = s + u * L; }
    s += L;
  }
  return { d: best, s: sBest };
}

// ---- the plan ----
export function meadowPlan(stage) {
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const railLen = cum[cum.length - 1], scale = railLen / MB.mapLen;
  const railAt = (d) => {
    d = Math.max(0, Math.min(railLen, d));
    let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
    const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = clamp01((d - cum[i - 1]) / L);
    const tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L;
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx, tz, lx: -tz, lz: tx };
  };
  const M = (d) => railAt(d * scale);
  const zoneAt = (dRail) => { const d = dRail / scale; let z = MB.zones[0][1]; for (const [d0, name] of MB.zones) if (d >= d0) z = name; return z; };
  const dOf = (x, z) => closestOnRail(rail, { x, z }).t;
  const walk = createWalkTest(stage.pieces);

  const ribbons = [], samples = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.wall || p.barrier) continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    const list = [], n = Math.max(1, Math.ceil(rb.length));
    for (let i = 0; i <= n; i++) { const s = (rb.length * i) / n, q = ribbonPointAt(rb, s); list.push({ ...q, s, hw: rb.hw, rb }); }
    list.forEach((q) => { q.d = dOf(q.x, q.z); q.zone = zoneAt(q.d); });
    ribbons.push({ piece: p, rb, list });
    samples.push(...list);
  }
  const solids = stage.pieces.filter((p) => p.barrier && (p.mallow || p.lanternPost));
  // path footprints (x, z, half width) for the ground's distance field: the ribbons and the beat solids
  const HC = 10, hash = new Map();
  const putFoot = (f) => { const k = `${Math.floor(f.x / HC)},${Math.floor(f.z / HC)}`; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(f); };
  samples.forEach((q) => putFoot({ x: q.x, z: q.z, hw: q.hw }));
  for (const p of solids) {
    if (p.type === "disc") putFoot({ x: p.x, z: p.z, hw: p.r });
    else { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), n = Math.ceil(p.d); for (let i = 0; i <= n; i++) { const lz = -p.d / 2 + (p.d * i) / n; putFoot({ x: p.x + lz * s, z: p.z + lz * c, hw: p.w / 2 }); } }
  }
  // the dry banks of the paths (ribbon footprints, without the last hw m before an open end: an open end over the syrup is a sheer marshmallow
  // pier face, the bank only runs along its sides)
  const DC = 10, dry = new Map();
  for (const { rb, list } of ribbons) for (const q of list) {
    if ((rb.openStart && q.s < rb.hw + 0.3) || (rb.openEnd && q.s > rb.length - rb.hw - 0.3)) continue;
    const k = `${Math.floor(q.x / DC)},${Math.floor(q.z / DC)}`; if (!dry.has(k)) dry.set(k, []); dry.get(k).push({ x: q.x, z: q.z, hw: q.hw, y: q.y });
  }
  const dryNear = (x, z, R = 12) => { // { d: metres past the nearest dry path edge, y: that path's height }
    let best = R, y = 0;
    const i0 = Math.floor((x - R) / DC), i1 = Math.floor((x + R) / DC), j0 = Math.floor((z - R) / DC), j1 = Math.floor((z + R) / DC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const list = dry.get(`${i},${j}`); if (list) for (const f of list) { const d = Math.hypot(x - f.x, z - f.z) - f.hw; if (d < best) { best = d; y = f.y; } } }
    return { d: best, y };
  };
  const dryDist = (x, z, R = 12) => dryNear(x, z, R).d;
  const edgeDist = (x, z, R = 40) => {
    let best = R;
    const i0 = Math.floor((x - R) / HC), i1 = Math.floor((x + R) / HC), j0 = Math.floor((z - R) / HC), j1 = Math.floor((z + R) / HC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = hash.get(`${i},${j}`);
      if (list) for (const f of list) { const d = Math.hypot(x - f.x, z - f.z) - f.hw; if (d < best) best = d; }
    }
    return best;
  };

  // the pond: round its rail (stations 6-7: the islands' line), from a little before the near shore to a little past the far one
  const span = (d0, d1, step = 2) => { const out = []; for (let d = d0; d <= d1 + 1e-6; d += step) { const p = M(d); out.push({ x: p.x, z: p.z }); } return out; };
  const pondLine = span(144, 259.8);
  let pondLen = 0; for (let i = 1; i < pondLine.length; i++) pondLen += Math.hypot(pondLine[i].x - pondLine[i - 1].x, pondLine[i].z - pondLine[i - 1].z);
  // the puddle round the climb (stations 10-13) and the spire
  const climbLine = span(313.3, 367.3, 1);
  const spire = stage.spire ? { ...stage.spire } : (() => { const p = M(340); return { x: p.x + p.lx * 11, z: p.z + p.lz * 11, y: 0 }; })();
  { // the spire's base radius: clear of every climb piece and the turntable's circle by 1.6 m (at most 6.5 m)
    let near = Infinity;
    for (const p of solids) if (p.beat === "C" || p.pillar) near = Math.min(near, Math.hypot(p.x - spire.x, p.z - spire.z) - (p.r || 1));
    const T = stage.climb && stage.climb.turntable;
    if (T) near = Math.min(near, Math.hypot(T.x - spire.x, T.z - spire.z) - T.r - 1.4);
    for (const m of stage.movers || []) if (m.orbit) near = Math.min(near, Math.hypot(m.orbit.x - spire.x, m.orbit.z - spire.z) - m.orbit.r - 1.4);
    spire.r = Math.max(2.5, Math.min(6.5, near - 1.6));
  }
  const puddleD = (x, z) => Math.min(lineDist(climbLine, x, z).d - MB.puddle.hw, Math.hypot(x - spire.x, z - spire.z) - spire.r - 3.5);
  const plan = {
    stage, rail, railLen, scale, railAt, M, zoneAt, walk, samples, ribbons, solids, edgeDist, dryDist, dryNear, pondLine, pondLen, climbLine, spire, puddleD,
    cells: new Map(), counts: {},
  };
  plan.items = planItems(plan);
  for (const it of plan.items) {
    const k = cellKey(it.x, it.z);
    if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    plan.cells.get(k).items.push(it);
  }
  const xs = rail.map((p) => p[0]), zs = rail.map((p) => p[2]), reach = 170;
  for (let i = Math.floor((Math.min(...xs) - reach) / MB.cell); i <= Math.floor((Math.max(...xs) + reach) / MB.cell); i++)
    for (let j = Math.floor((Math.min(...zs) - reach) / MB.cell); j <= Math.floor((Math.max(...zs) + reach) / MB.cell); j++) {
      const k = `${i},${j}`;
      if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    }
  return plan;
}

/** How far (x, z) is inside the water: { pond (m past the pond's edge, < 0 = in the syrup), puddle (the same for the melted cream) }. */
export function waterAt(plan, x, z) {
  const L = lineDist(plan.pondLine, x, z), end = Math.min(L.s, plan.pondLen - L.s); // the pond narrows to round ends at both shores
  return { pond: L.d - MB.pond.hw * (0.55 + 0.45 * smooth(end / 16)), puddle: plan.puddleD(x, z) };
}
/** Ground height at (x, z): { y, e (metres past the nearest path edge), w (metres past the nearest water edge) }. */
export function groundAt(plan, x, z) {
  const e = plan.edgeDist(x, z);
  const dn = plan.dryNear(x, z), wa = waterAt(plan, x, z), w = Math.max(Math.min(wa.pond, wa.puddle), MB.pond.shore - dn.d * 1.3); // the paths keep dry banks
  let y = MB.plainY + (noise2(x / 6, z / 6, 3) - 0.5) * 0.14 * smooth((e - 2) / 4);
  let mound = smooth((e - 10) / 40) * (2.2 + 3.2 * noise2(x / 38, z / 38, 9)) + smooth((e - 5) / 16) * 0.55 * noise2(x / 11, z / 11, 4);
  mound *= smooth((w - 3) / 16);
  y += mound;
  if (dn.d < 12) y = Math.min(y, dn.y - 0.22 + Math.max(0, dn.d - 0.4) * 0.45); // never over a path: a little under its edge, rising away from it
  if (w < MB.pond.shore) y = lerp(MB.bedY, y, smooth((w + 1.5) / (MB.pond.shore + 1.5)));
  return { y, e, w, pond: wa.pond < wa.puddle };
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
  const C = (o, i, j) => [o[0] + p[0] * i + q[0] * j, o[1] + p[1] * i + q[1] * j, o[2] + p[2] * i + q[2] * j];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]], cc = col(colour);
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4], m = [p[0] * (i0 + i1) + q[0] * (j0 + j1), p[1] * (i0 + i1) + q[1] * (j0 + j1), p[2] * (i0 + i1) + q[2] * (j0 + j1)];
    quad(g, C(a, i0, j0), C(a, i1, j1), C(b, i1, j1), C(b, i0, j0), cc, m);
  }
  quad(g, ...ring.map(([i, j]) => C(a, i, j)), cc, u.map((v) => -v));
  quad(g, ...ring.map(([i, j]) => C(b, i, j)), cc, u);
}
// A tall candy cane: a striped shaft from (x, y0, z) up h m, t thick, its hook curling toward `yaw` (radians), stripes a / b.
function cane(g, x, y0, z, h, t, yaw, a = "caneR", b = "pepW") {
  const band = 0.62, n = Math.max(2, Math.round((h - 0.5) / band)), top = y0 + h - 0.55;
  for (let i = 0; i < n; i++) beam(g, [x, y0 - 0.1 + ((top - y0 + 0.1) * i) / n, z], [x, y0 - 0.1 + ((top - y0 + 0.1) * (i + 1)) / n, z], t, i % 2 ? b : a);
  const R = 0.5, fx = Math.sin(yaw), fz = Math.cos(yaw), seg = 4;
  let prev = [x, top, z];
  for (let k = 1; k <= seg; k++) { // the hook: a half circle over and down
    const th = (k / seg) * Math.PI, p = [x + fx * R * (1 - Math.cos(th)), top + R * Math.sin(th), z + fz * R * (1 - Math.cos(th))];
    beam(g, prev, p, t * (k % 2 ? 1 : 0.94), k % 2 ? a : b); prev = p; // (T142: alternate thickness: the joints' side faces never share a plane)
  }
}
// A rounded rectangle outline (convex, [[x, z]...]) round (cx, cz) turned by yaw: half sizes a (local x) / b (local z), corner radius rr.
function roundRect(cx, cz, yaw, a, b, rr, seg = 3) {
  const c = Math.cos(yaw), s = Math.sin(yaw), pts = [];
  const corners = [[a - rr, b - rr, 0], [-(a - rr), b - rr, 90], [-(a - rr), -(b - rr), 180], [a - rr, -(b - rr), 270]];
  for (const [lx, lz, a0] of corners) for (let k = 0; k <= seg; k++) { const t = (a0 + (k / seg) * 90) * DEG, px = lx + Math.cos(t) * rr, pz = lz + Math.sin(t) * rr; pts.push([cx + px * c + pz * s, cz - px * s + pz * c]); }
  return pts;
}
// A puffy marshmallow block exactly over an obox collider (p): sides from `bottom` to the top, a soft inset upper edge, a pink top (sugar).
const MALLOW_TOP = { wall: "meadow", plinth: "lavB", bigWall: "meadow", ledge: "straw" };
function mallowBlock(g, p, bottom) {
  // T142: a narrow soft edge (2-4 cm, corners rounded 0.12 m): the drawn top covers the collision top out to its edge (her feet were up to
  // 0.2 m over the old wide bevel and its rounded corners)
  const top = p.y + p.h / 2, a = p.w / 2, b = p.d / 2, rr = Math.min(0.12, a * 0.3, b * 0.3), topCol = MALLOW_TOP[p.mallow] || "meadow";
  prism(g, roundRect(p.x, p.z, p.yaw, a, b, rr), bottom, top - 0.045, col("marsh"), col("marsh"), col("marsh"));
  prism(g, roundRect(p.x, p.z, p.yaw, a - 0.02, b - 0.02, Math.max(0.06, rr - 0.02)), top - 0.045, top - 0.02, col("marsh"), toward(col(topCol), 0.55), col("marsh"));
  prism(g, roundRect(p.x, p.z, p.yaw, a - 0.035, b - 0.035, Math.max(0.05, rr - 0.035)), top - 0.02, top, col(topCol), toward(col(topCol), 0.3), col(topCol));
  // soft seams down the sides (stacked marshmallows): thin lighter bands, a little proud of the faces
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), W = (lx, y, lz) => [p.x + lx * c + lz * s, y, p.z - lx * s + lz * c];
  for (let y = top - 0.75; y > bottom + 0.4; y -= 0.8) {
    for (const sg of [-1, 1]) {
      quad(g, W(-a + rr, y, sg * (b + 0.005)), W(a - rr, y, sg * (b + 0.005)), W(a - rr, y + 0.07, sg * (b + 0.005)), W(-a + rr, y + 0.07, sg * (b + 0.005)), toward(col("lavB"), 0.5), [s * sg, 0, c * sg]);
      quad(g, W(sg * (a + 0.005), y, -b + rr), W(sg * (a + 0.005), y, b - rr), W(sg * (a + 0.005), y + 0.07, b - rr), W(sg * (a + 0.005), y + 0.07, -b + rr), toward(col("lavB"), 0.5), [c * sg, 0, -s * sg]);
    }
  }
}
// A marshmallow stack: 2-3 big soft cylinders, each a little turned and smaller, palette whites / pinks / lavenders.
const STACK_COLS = [["marsh", "meadow"], ["meadow", "marsh"], ["lavB", "marsh"], ["marsh", "lavB"]];
function mallowStack(g, x, z, y0, r, n, seed) {
  const r0 = rng(seed);
  let y = y0 - 0.1;
  for (let k = 0; k < n; k++) {
    const rr = r * (1 - k * 0.14), h = rr * (0.95 + r0() * 0.25), cc = STACK_COLS[Math.floor(r0() * STACK_COLS.length)];
    frustum(g, x + (r0() - 0.5) * 0.2, z + (r0() - 0.5) * 0.2, rr, rr * 0.97, y, y + h, 8, col(cc[0]), { top: col(cc[1]), rot: r0() * 40 }); // (no bottom: they stand on the ground / on each other)
    y += h - 0.02;
  }
}
// A jelly cube: a cube with a lighter inset top and a highlight on one face.
const JELLY = [["limeB", "lime"], ["magB", "mag"], ["lemon", "lampY"], ["lav", "lavB"], ["mint", "pista"]];
function jellyCube(g, x, y0, z, s, yaw, k) {
  const [a, b] = JELLY[k % JELLY.length];
  box(g, x, y0 + s / 2 - 0.02, z, s, s, s, yaw, col(a), { top: col(b) });
  const c = Math.cos(yaw), sn = Math.sin(yaw), W = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c], h = s / 2 + 0.008; // (T142: 8 mm off the face)
  quad(g, W(-s * 0.32, y0 + s * 0.55, -h), W(-s * 0.08, y0 + s * 0.55, -h), W(-s * 0.08, y0 + s * 0.85, -h), W(-s * 0.32, y0 + s * 0.85, -h), col("frost"), [-sn, 0, -c]);
}

// ---- the items ----
function planItems(plan) {
  const { samples, ribbons, solids, walk, stage, M } = plan;
  const items = [];
  const add = (x, z, kind, build) => items.push({ x, z, kind, build });
  const rnd = rng(2371);
  const C = MB.curb;
  const busyNear = (x, z, r) => plan.edgeDist(x, z, r + 6) < r;
  const wet = (x, z, pad = 0) => { const w = waterAt(plan, x, z); return Math.min(w.pond, w.puddle) < pad; };
  const ground = (x, z) => drawnGroundAt(plan, x, z); // T142: the drawn ground facets (props stand on what is drawn)

  // -- mini marshmallow curbs along every closed path edge (and rows across closed ends) --
  const MCOL = ["marsh", "meadow", "marsh", "lavB"];
  // T142: each a little taller or shorter than its neighbours (on the inside of a bend they overlap: no shared top plane), its foot down to
  // the drawn ground beside a raised path
  const curbAt = (x, y, z, k) => { const y0 = Math.min(y - 0.6, ground(x, z) - 0.1); add(x, z, "curb", (g) => frustum(g, x, z, C.r, C.r * 0.92, y0, y + C.h + (k % 3) * 0.025, 5, col(MCOL[k % 4]), { top: col(k % 4 === 1 ? "straw" : "marsh"), rot: k * 13 })); }; // (no bottom: it stands in the ground)
  const clearOf = (rb, x, z, r) => { const L = ribbonLocal(rb, x, z); return L ? Math.max(0, rb.hw + 0.035 + r - Math.abs(L.t)) : 0; }; // how far a round curb reaches into the ribbon's strip
  let ck = 0;
  for (const { rb } of ribbons) {
    for (const side of [1, -1]) {
      for (let s = C.step / 2; s < rb.length; s += C.step) {
        if (ribbonEdgeOpen(rb, s, side)) continue;
        if ((rb.openStart && s < 0.9) || (rb.openEnd && s > rb.length - 0.9)) continue; // (T142: the pier's corner post stands there)
        const q = ribbonPointAt(rb, s), ex = q.x - q.tz * side * (rb.hw + 0.4), ez = q.z + q.tx * side * (rb.hw + 0.4);
        if (walk(ex, ez, q.y)) continue;
        let off = rb.hw + C.out; off += clearOf(rb, q.x - q.tz * side * off, q.z + q.tx * side * off, C.r); // (pushed out on the inside of a bend)
        const cx = q.x - q.tz * side * off, cz = q.z + q.tx * side * off;
        if ([0, 1, 2, 3].some((k) => walk(cx + Math.cos(k * Math.PI / 2) * (C.r + 0.035), cz + Math.sin(k * Math.PI / 2) * (C.r + 0.035), q.y))) continue; // (T142: never in another path's strip)
        curbAt(cx, q.y, cz, ck++);
      }
    }
    for (const end of [0, 1]) {
      if (end ? rb.openEnd : rb.openStart) { // an open end over the syrup / the cream (a pier face down to the bed) or up on the cone top (a wafer slab face)
        const s = end ? rb.length : 0, q = ribbonPointAt(rb, s), out = end ? 1 : -1, yaw = Math.atan2(q.tx, q.tz), high = q.y > 2;
        const cx = q.x + q.tx * out * 0.16, cz = q.z + q.tz * out * 0.16, y0 = high ? q.y - 0.9 : MB.bedY;
        add(cx, cz, "pier", (gO, gG, gR, gS) => {
          box(gS, cx, (y0 + q.y - 0.01) / 2, cz, 2 * rb.hw + (high ? 0.4 : 3.2), q.y - 0.01 - y0, 0.34, yaw, col(high ? "waferL" : "marsh"), { top: col(high ? "waferTan" : "meadow") });
          // T142: the corner posts stand outside her walking strip (they reached 0.17 m into it) and rise from the pier's foot (they hung in the air);
          // none at the high deck ends (they hung over the path below)
          if (!high) for (const f of [-1, 1]) { const px = q.x - q.tz * f * (rb.hw + 0.47) + q.tx * out * 0.1, pz = q.z + q.tx * f * (rb.hw + 0.47) + q.tz * out * 0.1; frustum(gS, px, pz, 0.52, 0.52, y0, q.y + 0.02, 8, col("marsh"), { rot: 11, top: col("marsh") }); mallowStack(gS, px, pz, q.y + 0.02, 0.42, 1, 31 + f + Math.round(q.x)); }
        });
        continue;
      }
      const s = end ? rb.length : 0, q = ribbonPointAt(rb, s), out = end ? 1 : -1;
      if ([-0.6, 0, 0.6].some((f) => walk(q.x + q.tx * out * 0.5 - q.tz * f * rb.hw, q.z + q.tz * out * 0.5 + q.tx * f * rb.hw, q.y))) continue;
      const n = Math.max(2, Math.round((2 * rb.hw + 0.8) / C.step));
      for (let k = 0; k < n; k++) { const f = -rb.hw - 0.4 + ((k + 0.5) * (2 * rb.hw + 0.8)) / n, cx = q.x - q.tz * f + q.tx * out * C.out, cz = q.z + q.tx * f + q.tz * out * C.out; if ([0, 1, 2, 3].some((j) => walk(cx + Math.cos(j * Math.PI / 2) * (C.r + 0.035), cz + Math.sin(j * Math.PI / 2) * (C.r + 0.035), q.y))) continue; curbAt(cx, q.y, cz, ck++); }
    }
  }

  // -- floor bits: sprinkles and sugar crumbs on the paths (in the receiving mesh: her shadow shows on them) --
  const SPR = ["straw", "mint", "lemon", "lav", "cherry", "limeB"];
  const flatBit = (g, x, y, z, a, w, l, colour) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + u * c + v * s, y, z - u * s + v * c]; quad(g, P(-w, -l), P(w, -l), P(w, l), P(-w, l), col(colour), UP); };
  // T142: two bits never overlap (one plane over the path: an overlap of two colours z-fights); each at the path's height where it lies
  const taken = new Map(), bitKey = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  const bitFree = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of taken.get(bitKey(x + i, z + j)) || []) if (Math.hypot(b.x - x, b.z - z) < b.r + r + 0.03) return false; return true; };
  for (const { rb } of ribbons) {
    for (let s = 0.5; s < rb.length - 0.3; s += 1) {
      const q = ribbonPointAt(rb, s), bits = [];
      for (let k = 0; k < 4; k++) {
        const lat = (rnd() * 2 - 1) * (rb.hw - 0.5), fwd = rnd() - 0.5;
        const b = { x: q.x - q.tz * lat + q.tx * fwd, z: q.z + q.tx * lat + q.tz * fwd, a: rnd() * Math.PI, crumb: rnd() < 0.2, c: rnd(), y: ribbonPointAt(rb, s + fwd).y };
        const br = b.crumb ? 0.15 : 0.12;
        if (!bitFree(b.x, b.z, br)) continue;
        const kk = bitKey(b.x, b.z); if (!taken.has(kk)) taken.set(kk, []); taken.get(kk).push({ x: b.x, z: b.z, r: br });
        bits.push(b);
      }
      add(q.x, q.z, "bits", (gO, gG, g) => {
        for (const b of bits) {
          if (b.crumb) { const w = 0.05 + 0.05 * b.c; prism(g, [[b.x - w, b.z - w * 0.7], [b.x + w * 0.9, b.z - w * 0.5], [b.x + w * 0.7, b.z + w], [b.x - w * 0.8, b.z + w * 0.8]], b.y - 0.03, b.y + 0.04, col("marsh"), col("frost")); }
          else flatBit(g, b.x, b.y + 0.012, b.z, b.a, 0.035, 0.11, SPR[Math.floor(b.c * SPR.length)]);
        }
      });
    }
  }

  // -- the beat solids: marshmallow blocks (beat A), lantern islands (beat B), gumdrops and ice-cream pillars (beat C), lantern posts --
  const GUM = [["limeB", "lime"], ["magB", "mag"], ["lemon", "lampY"], ["mint", "pista"], ["lav", "lavB"]];
  let gk = 0;
  for (const p of solids) {
    if (p.type === "obox") {
      const bottom = p.mallow === "ledge" ? p.y - p.h / 2 - 0.05 : MB.plainY - 0.2;
      add(p.x, p.z, "mallowBlock", (gO, gG, gR, gS) => mallowBlock(gS, p, bottom));
    } else if (p.mallow === "island") {
      const top = p.y + p.h / 2;
      add(p.x, p.z, "island", (gO, gG, gR, gS) => {
        frustum(gS, p.x, p.z, p.r * 1.03, p.r * 1.0, MB.bedY, top - 0.22, 16, col("marsh"), { bottom: col("marsh") });
        // (T142: the top as wide as the tight collider: she stood up to 0.11 m over the old narrowed rim)
        frustum(gS, p.x, p.z, p.r, p.r * 1.0, top - 0.22, top - 0.03, 16, toward(col("meadow"), 0.5), { bottom: col("marsh") });
        frustum(gS, p.x, p.z, p.r * 1.0, p.r * 1.0 / Math.cos(Math.PI / 16) * 0.995, top - 0.03, top, 16, col("meadow"), { top: col("meadow"), bottom: col("marsh") });
        for (let k = 0; k < 16; k += 2) { // glossy drips of pink glaze over the rim
          const a0 = (k / 16) * 2 * Math.PI, a1 = ((k + 1) / 16) * 2 * Math.PI, rr = p.r * 0.955; // (T142: on the rim's face; at 1.01 r they hung 5 cm in front of it)
          drips(gS, [p.x + Math.sin(a0) * rr, p.z + Math.cos(a0) * rr], [p.x + Math.sin(a1) * rr, p.z + Math.cos(a1) * rr], top - 0.18, 2, 0.22, toward(col("meadow"), 0.3), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]);
        }
        for (let k = 0; k < 12; k++) { // a glossy band on the top
          const a0 = (k / 12) * 2 * Math.PI, a1 = ((k + 1) / 12) * 2 * Math.PI, Q = (r, a) => [p.x + Math.sin(a) * r, top + 0.006, p.z + Math.cos(a) * r];
          quad(gS, Q(p.r * 0.5, a0), Q(p.r * 0.5, a1), Q(p.r * 0.72, a1), Q(p.r * 0.72, a0), toward(col("meadow"), k % 2 ? 0.25 : 0.4), UP);
        }
      });
      add(p.x, p.z, "ripple", (gO, gG) => { // ripple rings on the syrup round the island (flowing outward)
        const n = 20;
        for (const [r0, r1, c] of [[p.r * 1.06, p.r * 1.06 + 0.35, "meadow"], [p.r * 1.06 + 1.1, p.r * 1.06 + 1.35, "meadow"]]) {
          for (let k = 0; k < n; k++) {
            const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, Q = (r, a) => [p.x + Math.sin(a) * r, MB.waterY + 0.012, p.z + Math.cos(a) * r];
            gG.uvAt = (q) => [-Math.hypot(q[0] - p.x, q[2] - p.z) * MB.flow.k.pond, 0.5]; quad(gG, Q(r0, a0), Q(r0, a1), Q(r1, a1), Q(r1, a0), col(c), UP); gG.uvAt = null;
          }
        }
      });
    } else if (p.mallow === "gumdrop") {
      const top = p.y + p.h / 2, [a, b] = GUM[gk++ % GUM.length];
      add(p.x, p.z, "gumdrop", (gO, gG, gR, gS) => {
        // a gumdrop on a candy stick: the stick down into the cream, the sugared drop (wide at its foot, its flat top the step)
        frustum(gO, p.x, p.z, p.r * 0.32, p.r * 0.3, MB.creamY - 0.6, top - 0.95, 6, col(gk % 2 ? "pepW" : "marsh"), { rot: gk * 11 });
        frustum(gS, p.x, p.z, p.r * 0.5, p.r * 1.0, top - 1.15, top - 0.55, 10, col(a), { bottom: col(a), rot: gk * 11 });
        frustum(gS, p.x, p.z, p.r * 1.0, p.r * 0.96, top - 0.55, top - 0.08, 10, col(a), { bottom: col(a), rot: gk * 11 });
        frustum(gS, p.x, p.z, p.r * 0.96, p.r * 0.84, top - 0.08, top, 10, toward(col(a), 0.25), { top: col(b), bottom: col(a), rot: gk * 11 });
        for (let k = 0; k < 7; k++) { const an = k * 0.9 + gk, rr = p.r * (0.2 + 0.08 * (k % 5)), x = p.x + Math.sin(an) * rr, z = p.z + Math.cos(an) * rr; prism(gS, [[x - 0.05, z - 0.04], [x + 0.05, z - 0.04], [x + 0.04, z + 0.05], [x - 0.04, z + 0.05]], top - 0.01, top + 0.025, col("marsh"), col("frost"), col("marsh")); } // sugar grains
      });
    } else if (p.mallow === "pillar") {
      const top = p.y + p.h / 2, scoop = ["straw", "mint", "lav"][(p.pillar - 1) % 3], light = ["meadow", "pista", "lavB"][(p.pillar - 1) % 3];
      add(p.x, p.z, "pillar", (gO, gG, gR, gS) => {
        frustum(gO, p.x, p.z, p.r * 0.86, p.r * 0.9, MB.creamY - 0.6, top - 0.95, 12, col("waferL"), { bottom: col("waferL"), alt: [col("waferL"), col("waferTan")] }); // the wafer column
        for (let y = MB.creamY + 0.2; y < top - 1.2; y += 1.1) frustum(gO, p.x, p.z, p.r * 0.905, p.r * 0.905, y, y + 0.12, 12, col("waferTan"), { top: col("waferTan"), bottom: col("waferTan") }); // wafer ridges
        frustum(gS, p.x, p.z, p.r * 0.92, p.r * 1.0, top - 0.95, top - 0.3, 14, col(scoop), { bottom: col(scoop) }); // the scoop
        frustum(gS, p.x, p.z, p.r * 1.0, p.r, top - 0.3, top, 14, col(scoop), { top: col(light), bottom: col(scoop) }); // (T142: its top as wide as the collider: she stood 0.2 m over the narrowed rim)
        for (let k = 0; k < 14; k += 2) { const a0 = (k / 14) * 2 * Math.PI, a1 = ((k + 1) / 14) * 2 * Math.PI, rr = p.r * 0.93; drips(gS, [p.x + Math.sin(a0) * rr, p.z + Math.cos(a0) * rr], [p.x + Math.sin(a1) * rr, p.z + Math.cos(a1) * rr], top - 0.6, 2, 0.5, col(scoop), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
        for (let k = 0; k < 10; k++) { const an = k * 0.63, rr = p.r * (0.3 + 0.06 * (k % 6)); flatBit(gS, p.x + Math.sin(an) * rr, top + 0.008, p.z + Math.cos(an) * rr, an, 0.035, 0.11, SPR[k % SPR.length]); } // sprinkles
      });
    } else if (p.lanternPost) { // a candy-stick post with a glowing jelly lantern on top
      const y0 = p.y - p.h / 2, y1 = y0 + 2.2, lc = ["lampP", "lampY", "lampC"][(p.lanternPost - 1) % 3]; // (T142: a 2.2 m post; its collider now reaches up to the lantern's cherry)
      add(p.x, p.z, "lantern", (gO, gG, gR, gS, gL) => {
        frustum(gS, p.x, p.z, p.r * 1.0, p.r * 0.94, y0 - 0.02, y0 + 0.18, 8, col("lavB"), { top: col("marsh"), bottom: col("lavB") }); // (T142: inside its collider: she walked through the wider ring)
        for (let k = 0; k < 4; k++) beam(gS, [p.x, y0 + 0.15 + ((y1 - y0 - 0.5) * k) / 4, p.z], [p.x, y0 + 0.15 + ((y1 - y0 - 0.5) * (k + 1)) / 4, p.z], p.r * 1.1, k % 2 ? "pepW" : "magB");
        const ly = y1 - 0.35;
        frustum(gS, p.x, p.z, 0.32, 0.5, ly, ly + 0.12, 8, col("magB"), { bottom: col("magB"), top: col("magB") });
        frustum(gL, p.x, p.z, 0.42, 0.46, ly + 0.12, ly + 0.62, 8, col(lc), { rot: 22.5 }); // the glowing jelly body
        frustum(gL, p.x, p.z, 0.46, 0.3, ly + 0.62, ly + 0.8, 8, col(lc), { top: col(lc), rot: 22.5 });
        frustum(gS, p.x, p.z, 0.36, 0.08, ly + 0.8, ly + 1.0, 8, col("magB"), { bottom: col("magB") });
        ball(gS, p.x, ly + 1.07, p.z, 0.09, 6, col("lemon"));
      });
    }
  }

  // -- the court (beat A): marshmallow stacks along both sides (just outside the invisible barriers) --
  const court = stage.court;
  for (const p of stage.pieces.filter((q) => q.courtSide)) {
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw), n = Math.round(p.d / 1.9);
    const side = court ? Math.sign((p.x - court.x) * Math.cos(court.yaw) - (p.z - court.z) * Math.sin(court.yaw)) || 1 : 1; // + = right of the court
    for (let k = 0; k < n; k++) {
      const lz = -p.d / 2 + ((k + 0.5) * p.d) / n, x = p.x + lz * sn + c * side * 1.3, z = p.z + lz * c - sn * side * 1.3, seed = 400 + k + Math.round(p.x); // (T142: 0.2 m further out: they reached into the court)
      add(x, z, "stack", (g) => mallowStack(g, x, z, p.y - p.h / 2, 0.95, 2 + (k % 2), seed));
    }
  }

  // -- the meadow: tall candy canes (rows along station 2, scattered elsewhere), marshmallow stacks, jelly cubes, mini mallows --
  const dRange = (d0, d1) => ribbons.flatMap((r) => r.list).filter((q) => q.d / plan.scale >= d0 && q.d / plan.scale <= d1);
  const canesAt = (q, side, off, h) => {
    const x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
    if (busyNear(x, z, 0.8) || wet(x, z, 1)) return;
    const y = facetLow(ground, x, z, 0.2), yaw = Math.atan2(q.tx, q.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2); // the hooks curl over the path (T142: on the drawn ground)
    add(x, z, "cane", (g) => cane(g, x, y, z, h, 0.26, yaw, rnd() < 0.5 ? "caneR" : "magB", "pepW"));
  };
  for (const q of dRange(30, 90)) if (Math.round(q.s) % 6 === 2) for (const side of [1, -1]) canesAt(q, side, q.hw + 1.2 + rnd() * 0.8, 4.4 + rnd() * 1.8); // station 2: between tall canes
  for (const q of samples) {
    const z0 = q.zone;
    if (z0 === "pond" || z0 === "climb" || z0 === "top" || Math.round(q.s) % 5 !== 1) continue;
    const side = rnd() < 0.5 ? 1 : -1, off = q.hw + 2.2 + rnd() * 9, x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
    if (busyNear(x, z, 1.4) || wet(x, z, 1.5)) continue;
    const y = ground(x, z), pick = rnd(); // (T142: the drawn ground; each prop's foot reaches its lowest point below)
    if (pick < 0.12 && z0 !== "lawn") canesAt(q, side, off, 3.6 + rnd() * 2.4);
    else if (pick < 0.5) { const seed = Math.floor(rnd() * 1e6), r = 0.6 + rnd() * 0.5; add(x, z, "stack", (g) => mallowStack(g, x, z, facetLow(ground, x, z, r * 1.05), r, 1 + Math.floor(rnd() * 3), seed)); }
    else if (pick < 0.72) { const s = 0.45 + rnd() * 0.45, yaw = rnd() * Math.PI, k = Math.floor(rnd() * 5); add(x, z, "jelly", (g) => jellyCube(g, x, facetLow(ground, x, z, s * 0.72), z, s, yaw, k)); }
    else { const list = []; for (let k = 0; k < 4; k++) list.push([x + (rnd() - 0.5) * 1.6, z + (rnd() - 0.5) * 1.6, rnd()]); add(x, z, "mini", (g) => { for (const [mx, mz, c] of list) { const my = facetLow(ground, mx, mz, 0.2); frustum(g, mx, mz, 0.2, 0.19, my - 0.05, my + 0.26, 6, col(c < 0.5 ? "marsh" : c < 0.8 ? "meadow" : "lavB"), { top: col("marsh"), rot: c * 60 }); } }); }
  }
  // farther out: big marshmallow stacks and canes on the mounds (seen through the haze)
  for (let k = 0; k < 90; k++) {
    const q = samples[Math.floor(rnd() * samples.length)], side = rnd() < 0.5 ? 1 : -1, off = 14 + rnd() * 46;
    const x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
    if (busyNear(x, z, 4) || wet(x, z, 2)) continue;
    const seed = 900 + k;
    if (rnd() < 0.7) { const r = 1.2 + rnd() * 1.2; add(x, z, "stack", (g) => mallowStack(g, x, z, facetLow(ground, x, z, r * 1.05), r, 2 + Math.floor(rnd() * 2), seed)); }
    else { const h = 5 + rnd() * 3, yaw = rnd() * 6.28, y = facetLow(ground, x, z, 0.25); add(x, z, "cane", (g) => cane(g, x, y, z, h, 0.34, yaw, rnd() < 0.5 ? "caneR" : "magB", "pepW")); }
  }
  // jelly cubes and mini mallows on the pond's shores
  for (let s = 0; s < plan.pondLine.length; s += 2) {
    const p = plan.pondLine[s];
    for (const side of [1, -1]) {
      const a = plan.pondLine[Math.min(plan.pondLine.length - 1, s + 1)], tx = a.x - p.x, tz = a.z - p.z, L = Math.hypot(tx, tz) || 1;
      const off = MB.pond.hw + 1.5 + rnd() * 3, x = p.x - (tz / L) * side * off, z = p.z + (tx / L) * side * off;
      if (busyNear(x, z, 1.2) || wet(x, z, 0.8)) continue;
      const sz = 0.5 + rnd() * 0.5, yaw = rnd() * 3, k = Math.floor(rnd() * 5), y = facetLow(ground, x, z, sz * 0.72);
      add(x, z, "jelly", (g) => jellyCube(g, x, y, z, sz, yaw, k));
    }
  }

  // -- beat C: the ice-cream spire, the turntable's pivot post, the wafer cone under the cone-top deck --
  { const S = plan.spire, tiers = 7, H = 24;
    add(S.x, S.z, "spire", (g, gl, gR, gS) => {
      frustum(gS, S.x, S.z, S.r * 1.15, S.r * 1.05, MB.creamY - 0.8, MB.creamY + 1.1, 16, col("marsh"), { bottom: col("marsh"), top: col("marsh") }); // the melted foot
      let y = MB.creamY + 1.0;
      for (let k = 0; k < tiers; k++) { // soft-serve swirl tiers, each a bit smaller and turned, alternating strawberry / vanilla, drips
        const f0 = k / tiers, f1 = (k + 1) / tiers, r0 = S.r * (1 - 0.82 * f0), r1 = S.r * (1 - 0.82 * f1), h = (H / tiers) * (1 - 0.2 * f0), cc = k % 2 ? "marsh" : "straw";
        frustum(gS, S.x, S.z, r0, r1 * 1.08, y, y + h * 0.72, 12, col(cc), { rot: k * 17, bottom: col(cc) });
        frustum(gS, S.x, S.z, r1 * 1.08, r1 * 0.9, y + h * 0.72, y + h, 12, col(cc), { rot: k * 17, top: col(cc) });
        for (let j = 0; j < 12; j += 2) { const a0 = ((j * 30 + k * 17) * Math.PI) / 180, a1 = (((j + 1) * 30 + k * 17) * Math.PI) / 180, rr = r1 * 1.085; drips(gS, [S.x + Math.cos(a0) * rr, S.z + Math.sin(a0) * rr], [S.x + Math.cos(a1) * rr, S.z + Math.sin(a1) * rr], y + h * 0.72, 2, 0.6 * (1 - f0 * 0.6), col(k % 2 ? "straw" : "marsh"), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]); }
        y += h * 0.92;
      }
      ball(gS, S.x, y + 0.6, S.z, 0.9, 10, col("cherry"));
      beam(gS, [S.x, y + 1.3, S.z], [S.x + 0.3, y + 2.4, S.z + 0.2], 0.08, "toasted");
      // sprinkles: T142: on the tiers' lower faces (their radius there; they hung up to 2.6 m off the spire)
      { let yy = MB.creamY + 1.0, kk = 0;
        for (let k = 0; k < tiers; k++) {
          const f0 = k / tiers, f1 = (k + 1) / tiers, r0 = S.r * (1 - 0.82 * f0), r1 = S.r * (1 - 0.82 * f1), h = (H / tiers) * (1 - 0.2 * f0);
          for (const u of [0.3, 0.62]) { const an = kk * 2.1, r = (r0 + (r1 * 1.08 - r0) * u) * Math.cos(Math.PI / 12) - 0.02, y1 = yy + h * 0.72 * u; beam(gS, [S.x + Math.cos(an) * r, y1, S.z + Math.sin(an) * r], [S.x + Math.cos(an + 0.08) * r, y1 + 0.22, S.z + Math.sin(an + 0.08) * r], 0.07, SPR[kk % SPR.length]); kk++; }
          yy += h * 0.92;
        } }
    }); }
  const T = stage.climb && stage.climb.turntable;
  if (T) add(T.x, T.z, "pivot", (g, gl, gR, gS) => {
    frustum(g, T.x, T.z, 0.62, 0.5, MB.creamY - 0.6, T.top - 0.95, 10, col("waferL"), { bottom: col("waferL"), alt: [col("waferL"), col("waferTan")] });
    frustum(gS, T.x, T.z, 0.62, 0.66, T.top - 0.95, T.top - 0.6, 10, col("caneR"), { bottom: col("caneR"), top: col("pepW") });
    ball(gS, T.x, T.top - 0.42, T.z, 0.3, 8, col("cherry"));
  });
  if (stage.goal) { // the wafer cone under the cone-top deck (the goal pad + station 14): a giant ice-cream cone, its rim under the deck's far half
    const g0 = stage.goal, fx = Math.sin(g0.yaw), fz = Math.cos(g0.yaw), cx = g0.x - fx * 3.5, cz = g0.z - fz * 3.5, top = g0.y;
    add(cx, cz, "cone", (g, gl, gR, gS) => {
      frustum(g, cx, cz, 0.3, 4.7, MB.plainY + 0.2, top - 0.9, 12, col("waferL"), { bottom: col("waferTan"), alt: [col("waferL"), col("waferTan")] }); // (T142: its rim under the whole scoop)
      for (let y = 1.2; y < top - 1.6; y += 1.6) { const f = (y - (MB.plainY + 0.2)) / (top - 0.9 - MB.plainY - 0.2), r = 0.3 + (4.7 - 0.3) * f; frustum(g, cx, cz, r * 1.01, r * 1.01 + 0.03, y, y + 0.12, 12, col("waferTan"), { top: col("waferTan"), bottom: col("waferTan") }); }
      frustum(gS, cx, cz, 4.5, 4.7, top - 0.9, top - 0.35, 14, col("straw"), { bottom: col("straw"), top: col("meadow") }); // the scoop rim under the deck
      for (let k = 0; k < 14; k += 2) { const a0 = (k / 14) * 2 * Math.PI, a1 = ((k + 1) / 14) * 2 * Math.PI; drips(gS, [cx + Math.sin(a0) * 4.72, cz + Math.cos(a0) * 4.72], [cx + Math.sin(a1) * 4.72, cz + Math.cos(a1) * 4.72], top - 0.4, 2, 0.6, col("straw"), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]); }
    });
  }

  // -- the start arch (the gate back to the hub) and the key's pedestal --
  { const q = ribbonPointAt(ribbons[0].rb, 0), lx = -q.tz, lz = q.tx, bx = q.x - q.tx * 1.6, bz = q.z - q.tz * 1.6, yaw = Math.atan2(q.tx, q.tz);
    add(bx, bz, "arch", (g) => {
      for (const f of [-1, 1]) { const x = bx + lx * f * 4.1, z = bz + lz * f * 4.1; mallowStack(g, x, z, q.y, 0.6, 3, 77 + f); }
      box(g, bx, q.y + 3.0, bz, 9.4, 0.5, 0.9, yaw, col("meadow"), { top: col("marsh") });
      for (let k = -4; k <= 4; k++) ball(g, bx + lx * k * 1.0, q.y + 2.7, bz + lz * k * 1.0, 0.16, 6, col(["cherry", "mint", "lemon"][(k + 9) % 3]));
    }); }
  if (stage.goal && stage.key) {
    const sp = keySpot(stage.goal, stage.key);
    add(sp.x, sp.z, "pedestal", (gO, gG, g) => {
      frustum(g, sp.x, sp.z, 0.95, 0.85, sp.floor - 0.02, sp.floor + 0.07, 12, col("lavB"), { top: col("meadow") });
      frustum(g, sp.x, sp.z, 0.6, 0.55, sp.floor + 0.07, sp.floor + 0.11, 12, col("marsh"), { top: col("magB") });
    });
  }
  void M;
  return items;
}

// ---- one cell: its ground facets, the syrup / cream over the carved parts, its items ----
const RECV_KINDS = new Set(["bits", "pedestal"]);
// ---- T142: the drawn ground (the cell's facets; props stand on it, not on the smooth groundAt) ----
function groundGrid(plan, key) {
  if (!plan.grids) plan.grids = new Map();
  let gr = plan.grids.get(key);
  if (gr) return gr;
  const [ci, cj] = key.split(",").map(Number), x0 = ci * MB.cell, z0 = cj * MB.cell;
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const h = groundAt(plan, x0 + (a * MB.cell) / 4, z0 + (b * MB.cell) / 4); near = Math.min(near, h.e, h.w); }
  const n = near < 12 ? MB.grid[0] : near < 45 ? MB.grid[1] : MB.grid[2], G = MB.cell / n;
  const H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(groundAt(plan, x0 + i * G, z0 + j * G)); }
  gr = { x0, z0, n, G, H, h: (i, j) => H[i][j].y };
  plan.grids.set(key, gr);
  return gr;
}
/** T142: the height of the drawn ground facet at (x, z). */
export function drawnGroundAt(plan, x, z) { return facetY(groundGrid(plan, cellKey(x, z)), x, z); }

export function buildMeadowCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts), glow = newGeo(counts);
  if (!cell) return { opaque, glaze, recv, sugar, glow, tris: 0 };
  opaque.part = "ground";
  const { x0, z0, n, G, H } = groundGrid(plan, key); // T142: shared with drawnGroundAt (props stand on these facets)
  glaze.part = "water";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const P = (a, b) => [x0 + (i + a) * G, H[i + a][j + b].y, z0 + (j + b) * G];
    const hs = [H[i][j], H[i + 1][j], H[i][j + 1], H[i + 1][j + 1]];
    const cx = x0 + (i + 0.5) * G, cz = z0 + (j + 0.5) * G, w = Math.min(...hs.map((h) => h.w)), y = Math.max(...hs.map((h) => h.y));
    if (w < 1.5) { // the syrup (pink) / the melted cream (vanilla) over the carved facet; u drifts along x (pond) / z (cream)
      const pond = hs.some((h) => h.pond), wy = pond ? MB.waterY : MB.creamY, k = pond ? MB.flow.k.pond : MB.flow.k.cream;
      glaze.uvAt = (q) => [-(pond ? q[0] : q[2]) * k, (pond ? q[2] : q[0]) * (pond ? MB.flow.across : MB.flow.across / 3)];
      const Q = (a, b) => [x0 + (i + a) * G, wy, z0 + (j + b) * G];
      quad(glaze, Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1), col(pond ? "straw" : "meadow"), UP);
      glaze.uvAt = null;
    }
    if (hs.every((h) => h.e < -1.2)) continue; // under a path: never seen
    const nz = noise2(cx / 14, cz / 14, 11), r = hash2(Math.floor(cx * 3), Math.floor(cz * 3), 5);
    const pick = (salt) => {
      if (y < MB.waterY + 0.05) return "lavB";                      // the bed under the syrup
      if (w < 1.8) return salt ? "marsh" : "frost";                  // the sugary shore
      const rr = hash2(Math.floor(cx * 3) + salt, Math.floor(cz * 3), 7);
      if (y > MB.plainY + 2) return nz > 0.58 ? "lavB" : rr < 0.12 ? "marsh" : "meadow"; // the mounds
      const base = nz > 0.66 ? "pista" : nz < 0.3 ? "lavB" : "meadow";
      return rr < 0.03 ? "marsh" : base;
    };
    tri(opaque, P(0, 0), P(1, 0), P(1, 1), col(pick(0)), UP);
    tri(opaque, P(0, 0), P(1, 1), P(0, 1), col(pick(1)), UP);
    void r;
  }
  if (n < MB.grid[0]) { // a coarser cell: a 1 m skirt down its borders hides the slits where a finer neighbour's border bends
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([i, 0, i + 1, 0, [0, 0, -1]], [i, n, i + 1, n, [0, 0, 1]], [0, i, 0, i + 1, [-1, 0, 0]], [n, i, n, i + 1, [1, 0, 0]]);
    for (const [i0, j0, i1, j1, out] of ring) {
      const a = [x0 + i0 * G, H[i0][j0].y, z0 + j0 * G], b = [x0 + i1 * G, H[i1][j1].y, z0 + j1 * G];
      quad(opaque, a, b, [b[0], b[1] - 1, b[2]], [a[0], a[1] - 1, a[2]], col("meadow"), out);
    }
  }
  for (const it of cell.items) {
    for (const g of [opaque, glaze, recv, sugar, glow]) g.part = it.kind;
    it.build(opaque, glaze, RECV_KINDS.has(it.kind) ? recv : recv, sugar, glow);
  }
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length + glow.indices.length) / 3;
  return { opaque, glaze, recv, sugar, glow, tris, counts };
}
