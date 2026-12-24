// T136: the look of Spoke 1 Caramel Riverbank (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 2 (team/plans/
// dessert-world-biome-list.html): amber caramel river with light-caramel ripples, toasted riverbank curbs, crust-brown bank walls, biscuit
// bank tops, hollow and segmented biscuit logs, biscuit rafts (the rafts themselves are the moving platforms, actors/hazards.js). Built from
// the shared kit (kit.js) in palette colours only (col() throws for anything else).
//
//   riverbankPlan(stage)  stage = assembleStage(candy-s1.json) (+ `key` from the file). Returns the plan: the river, the floodgate channel and
//                         the reservoir (centre lines, widths), the waterfall spot, the decor items sorted into CELL x CELL m cells, and
//                         zoneAt(d) (which map beat a rail distance is in).
//   buildRiverbankCell(plan, key) -> { opaque, glaze, tris }: the cell's ground and items. opaque = vertex-coloured flat facets
//                         (matSpokeOpaque), glaze = the flowing surfaces with uvs (matSpokeGlaze: the hub's glaze texture, u = -(distance
//                         along the flow) * k, so one texture scroll moves every surface downstream).
//
// What is drawn (decor only: no colliders; the walking surface is the trail of the path pieces, the theme has no edging here):
//   - the ground: a faceted biscuit / caramel plain at RB.plainY, gentle dunes rising away from the path, carved into a valley under the
//     river and the channel; the reservoir is a raised basin west of the dam;
//   - the caramel river (T136b: about 50 m wide where it crosses the path, from the jetty past the macaron island and the stepping stones,
//     narrower up and down stream, both ends 190 m out in the haze), the floodgate channel (from the open floodgate in the dam, south
//     beside the canal path, into the river on the right of the far bank), the reservoir behind the dam: glaze water with ripple streaks and floating biscuit flakes;
//   - toasted riverbank curbs along every closed path edge outside the grotto (and along the water's edges), jetty faces at the open ends
//     over water, macaron shells round the stepping stones, candy reeds on the banks, hollow and segmented biscuit logs (the debris lane);
//   - the floodgate (towers, beam, the raised gate, caramel pouring into the channel) and the 2 pressure plates on the dam (stand-in: open);
//   - the grotto: rock-candy crystal walls along both sides of the climb (low over the overlook), crystal clusters, the grotto mouth arch,
//     a caramel waterfall from a toasted cliff into a pool below the overlook;
//   - floor bits: sprinkles and crumbs on the paths, rock-candy chips in the grotto, wafer tiles on the landing; the start arch; the key's
//     pedestal plate;
//   - T136d: the canal breaks (gapRun brooks): a small caramel side stream through each gap, from the dunes on the left into the floodgate
//     channel (glaze water like the channel, carved into the ground), wafer edges on both lips (in the shadow-receiving mesh); the rock-candy
//     pillars of the pillar hops (crystal columns down to the catch floor, a white sugar rim on each top: receiving); the crystal lift's shaft
//     (a rock-candy face under the upper ledge, two crystal spires beside it; the lift itself is a mover, actors/hazards.js).
import { col, newGeo, tri, quad, UP, prism, frustum, box, stick, ball, drips, FLAT_UV, facetY, facetLow } from "./kit.js";
import { createRibbon, ribbonPointAt, ribbonEdgeOpen, ribbonLocal, ribbonElevation } from "../ribbon.js";
import { createWalkTest } from "../decor/edging.js";
import { closestOnRail } from "../../logic/rail.js";
import { keySpot } from "../../logic/dessertKeys.js";

export const RB = {
  cell: 90,                      // metres per decor cell (built near Mikoy, dropped when far: spokeDecor.js)
  plainY: -0.75, waterY: -0.95, bedY: -2.4, reservoirY: 0.25,
  // the S1 map's length (dessert-spoke-maps.html; T136b: the river beat's stations 4 + 5 are 35 m + 18 m, the raft relay and the stones);
  // zones are in map metres, scaled to the built rail
  mapLen: 395,
  // T137b/c: the stepping stones are 0.86 m longer than the map (gaps of 1.5 m: a tight stone holds only under her centre, so a walk cannot cross): map metres past `shiftAt` are that much further on the rail
  shiftAt: 146, shift: 0.86,
  zones: [[0, "bank"], [80, "river"], [157, "canal"], [197, "dam"], [227, "debris"], [267, "grotto"]],
  // T136b: the river is about 50 m wide where it crosses the path (the jetty to the far end of the stepping stones)
  // (full width for crossFull m of the river each side of the crossing, back to hw over crossReach m: T136 had 12 and 34 for a 30 m crossing)
  river: { hwCross: 25, hw: 10, crossFull: 4, crossReach: 24, reach: 190, from: 93, to: 144.37 },
  channel: { hw: 4 },
  stream: { hw: 1.25 },          // T136d: the side streams through the canal breaks (half width)
  curb: { len: 1.7, step: 1.9, depth: 0.6, out: 0.33, top: 0.42, under: 0.45 },
  grid: [22, 12, 6],             // ground facets per cell side: near the path / water (~4 m), the middle distance (7.5 m), far out (15 m)
  crystal: { step: 2.2, r: 1.5, off: 1.45 },
  // the flow texture (flowImage) scrolls its u at `rate` tiles a second; a surface maps u = -(metres along its flow) * k, so it flows rate / k
  // metres a second: the river 0.6 m/s, the channel 0.5, the pour through the floodgate 1.5, the waterfall 3, the pools' ripples 0.3 (outward)
  flow: { rate: 0.06, k: { river: 0.1, channel: 0.12, pour: 0.04, fall: 0.02, pool: 0.2 }, across: 1 / 9 },
};
/** The flow texture (64 x 64 RGBA, tiles both ways): soft long highlights (1.0) and troughs (0.74) on 0.86, so the caramel shows calm
 *  moving glints instead of the hub glaze's busy dashes (the river is 30 m wide). Grey: it multiplies the vertex colours. */
export function flowImage() {
  const N = 64, data = new Uint8Array(N * N * 4), r = rng(77), blobs = [];
  for (let k = 0; k < 14; k++) blobs.push({ x: r() * N, y: r() * N, lx: 7 + r() * 12, ly: 1.4 + r() * 2.2, a: r() < 0.62 ? 0.16 : -0.12 });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0.86;
    for (const b of blobs) {
      let dx = Math.abs(x - b.x), dy = Math.abs(y - b.y); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      v += b.a * Math.exp(-((dx / b.lx) ** 2 + (dy / b.ly) ** 2));
    }
    const c = Math.round(Math.max(0.6, Math.min(1, v)) * 255), i = (y * N + x) * 4;
    data[i] = c; data[i + 1] = c; data[i + 2] = c; data[i + 3] = 255;
  }
  return { data, w: N, h: N };
}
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
export const cellKey = (x, z) => `${Math.floor(x / RB.cell)},${Math.floor(z / RB.cell)}`;

// ---- polylines (river, channel): resampled Catmull-Rom curves with per-point half widths ----
function catmull(ctrl, step) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push({ x: ctrl[ctrl.length - 1].x, z: ctrl[ctrl.length - 1].z });
  let s = 0;
  out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; });
  out.forEach((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  return out;
}
/** Nearest point of a water line to (x, z): { d (distance to the centre line), hw (half width there), s, i }. */
export function nearestOnLine(line, x, z) {
  let best = { d: Infinity, i: 0 };
  for (let i = 0; i < line.pts.length - 1; i++) {
    const a = line.pts[i], b = line.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    const u = clamp01(((x - a.x) * dx + (z - a.z) * dz) / L2), px = a.x + dx * u, pz = a.z + dz * u, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, i, u, s: a.s + (b.s - a.s) * u, hw: a.hw + (b.hw - a.hw) * u };
  }
  return best;
}

// ---- the plan ----
export function riverbankPlan(stage) {
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const railLen = cum[cum.length - 1], scale = (railLen - RB.shift) / RB.mapLen;
  const railAt = (d) => {
    d = Math.max(0, Math.min(railLen, d));
    let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
    const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = clamp01((d - cum[i - 1]) / L);
    const tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L;
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx, tz, lx: -tz, lz: tx }; // (lx, lz) = left
  };
  const M = (d) => railAt(d * scale + (d >= RB.shiftAt ? RB.shift : 0)); // a point at map metres d
  const mapOf = (dRail) => (dRail >= RB.shiftAt * scale + RB.shift ? dRail - RB.shift : dRail) / scale; // rail metres -> map metres
  const zoneAt = (dRail) => { const d = mapOf(dRail); let z = RB.zones[0][1]; for (const [d0, name] of RB.zones) if (d >= d0) z = name; return z; };
  const dOf = (x, z) => closestOnRail(rail, { x, z }).t;
  const walk = createWalkTest(stage.pieces);

  // path samples (every 1 m of every walkable ribbon) and the ledge blocks, with their zone
  const ribbons = [], samples = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.wall || p.barrier) continue;
    const rb = createRibbon(p);
    if (!rb) continue;
    const list = [], n = Math.max(1, Math.ceil(rb.length));
    for (let i = 0; i <= n; i++) {
      const s = (rb.length * i) / n, q = ribbonPointAt(rb, s);
      list.push({ ...q, s, hw: rb.hw, rb });
    }
    const dMid = dOf(list[Math.floor(list.length / 2)].x, list[Math.floor(list.length / 2)].z);
    list.forEach((q) => { q.d = p.side ? dMid : dOf(q.x, q.z); q.zone = zoneAt(q.d); });
    ribbons.push({ piece: p, rb, list });
    samples.push(...list);
  }
  const stairs = stage.pieces.filter((p) => p.type === "obox" && p.stair);
  const discs = stage.pieces.filter((p) => p.type === "disc");
  // spatial hash of "path footprints" (x, z, half width, y) for the ground's distance field
  const HC = 10, hash = new Map();
  const putFoot = (f) => { const k = `${Math.floor(f.x / HC)},${Math.floor(f.z / HC)}`; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(f); };
  samples.forEach((q) => putFoot({ x: q.x, z: q.z, hw: q.hw, y: q.y }));
  for (const b of stairs) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), n = Math.ceil(b.d);
    for (let i = 0; i <= n; i++) { const lz = -b.d / 2 + (b.d * i) / n; putFoot({ x: b.x + lz * s, z: b.z + lz * c, hw: b.w / 2, y: b.y + b.h / 2 }); }
  }
  discs.forEach((p) => putFoot({ x: p.x, z: p.z, hw: p.r, y: p.y + p.h / 2 }));
  /** Distance from (x, z) to the nearest path edge (negative under the path), searched within `R` m. */
  const edgeDist = (x, z, R = 40) => {
    let best = R;
    const i0 = Math.floor((x - R) / HC), i1 = Math.floor((x + R) / HC), j0 = Math.floor((z - R) / HC), j1 = Math.floor((z + R) / HC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = hash.get(`${i},${j}`);
      if (list) for (const f of list) { const d = Math.hypot(x - f.x, z - f.z) - f.hw; if (d < best) best = d; }
    }
    return best;
  };

  // ---- the river: crosses the path square-on between the jetty tip and the landing; upstream it runs back south along the left (west)
  // of the bank path, downstream out east ----
  const jettyTip = M(RB.river.from), landing = M(RB.river.to); // T136b: from the jetty's foot to past the stepping stones
  const dJ = dOf(jettyTip.x, jettyTip.z), dL = dOf(landing.x, landing.z), C = railAt((dJ + dL) / 2);
  const u = { x: C.tx, z: C.tz }, nL = { x: C.lx, z: C.lz };
  const P0 = M(0), P30 = M(30), P65 = M(65);
  const off = (p, l, f = 0) => ({ x: p.x + p.lx * l + p.tx * f, z: p.z + p.lz * l + p.tz * f });
  const riverCtrl = [
    off(P0, 46, -200), off(P0, 42, -70), off(P30, 36), off(P65, 36),
    { x: C.x + nL.x * 40 - u.x * 14, z: C.z + nL.z * 40 - u.z * 14 },
    { x: C.x + nL.x * 20, z: C.z + nL.z * 20 }, { x: C.x, z: C.z }, // T136b: straight across the path for 20 m each way (the river is 50 m wide here)
    { x: C.x - nL.x * 20, z: C.z - nL.z * 20 },
    { x: C.x - nL.x * 60 + u.x * 14, z: C.z - nL.z * 60 + u.z * 14 }, { x: C.x - nL.x * 200 + u.x * 50, z: C.z - nL.z * 200 + u.z * 50 },
  ];
  const river = { name: "river", pts: catmull(riverCtrl, 3), y: RB.waterY, k: RB.flow.k.river };
  { const c = nearestOnLine(river, C.x, C.z); const sC = c.s;
    river.pts.forEach((p) => { p.hw = lerp(RB.river.hwCross, RB.river.hw, smooth((Math.abs(p.s - sC) - RB.river.crossFull) / RB.river.crossReach)); });
    river.sCross = sC; }

  // ---- the floodgate channel: from the gate at the dam's foot south beside the canal path (on its right), into the river on the right of
  // the far bank (T136b: the stepping stones now stand in the river itself) ----
  const R = (d, l, f = 0) => { const p = M(d); return { x: p.x - p.lx * l + p.tx * f, z: p.z - p.lz * l + p.tz * f }; }; // l m to the right
  const chCtrl = [R(201, 9.2), R(191, 11), R(173, 11), R(159, 11), R(150, 11.5), R(143, 12)]; // (T142: the floodgate's near tower stood 0.8 m in the dam path: its start 2.7 m further right)
  const nearRiver = nearestOnLine(river, chCtrl[chCtrl.length - 1].x, chCtrl[chCtrl.length - 1].z);
  const rp = river.pts[Math.max(0, nearRiver.i - 2)];
  chCtrl.push({ x: rp.x, z: rp.z });
  const channel = { name: "channel", pts: catmull(chCtrl, 2.5), y: RB.waterY, k: RB.flow.k.channel };
  channel.pts.forEach((p) => { p.hw = RB.channel.hw; });

  // ---- the reservoir behind the dam (left of the dam path): a raised caramel basin ----
  const dam0 = M(203), dam1 = M(225), damMid = M(214);
  const resC = { x: damMid.x + damMid.lx * 17, z: damMid.z + damMid.lz * 17 };
  const reservoir = { x: resC.x, z: resC.z, rx: 12, rz: 9, yaw: Math.atan2(dam1.x - dam0.x, dam1.z - dam0.z), y: RB.reservoirY };

  // ---- the waterfall: off the outside (right) of the overlook bend, pouring from a toasted cliff into a pool on the plain ----
  // (ahead and to the right of the bend's start, so it is in view while she walks round the overlook; it faces the overlook's middle)
  const ov0 = M(341), ovMid = M(349), fx0 = ov0.x + ov0.tx * 20 - ov0.lx * 18, fz0 = ov0.z + ov0.tz * 20 - ov0.lz * 18;
  const fall = { x: fx0, z: fz0, top: 16, pool: RB.plainY + 0.3, yaw: Math.atan2(ovMid.x - fx0, ovMid.z - fz0), w: 4.2, poolR: 5 };

  // ---- T136d: the side streams through the canal breaks (gapRun brooks): from the dunes on the left (upstream), along the gap's cut line under
  // the path, into the floodgate channel on the right ----
  const streams = (stage.brooks || []).map((b, i) => {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), K = Math.tan(b.angle || 0);
    let dx = -fz + fx * K, dz = fx + fz * K; const l = Math.hypot(dx, dz); dx /= l; dz /= l; // along the cut line, toward the left (+ = left)
    const P = (f) => ({ x: b.x + dx * f, z: b.z + dz * f });
    const ctrl = [P(20), P(11), P(4), P(0), P(-4)];
    const to = nearestOnLine(channel, P(-9).x, P(-9).z);
    const cp = channel.pts[Math.min(channel.pts.length - 1, to.i + 1)];
    if (to.d < 20) ctrl.push({ x: (P(-4).x + cp.x) / 2, z: (P(-4).z + cp.z) / 2 }, { x: cp.x, z: cp.z }); else ctrl.push(P(-12));
    const w = { name: `stream${i}`, stream: true, brook: b, pts: catmull(ctrl, 1.5), y: RB.waterY - 0.006, k: RB.flow.k.channel };
    w.pts.forEach((q) => { q.hw = lerp(0.45, RB.stream.hw, smooth(q.s / 6)); });
    return w;
  });
  const waters = [river, channel, ...streams];
  const plan = {
    stage, rail, railLen, scale, railAt, M, mapOf, zoneAt, walk, samples, ribbons, stairs, discs, edgeDist, river, channel, streams, reservoir, fall, waters,
    cells: new Map(), counts: {},
  };
  plan.items = planItems(plan);
  for (const it of plan.items) {
    const k = cellKey(it.x, it.z);
    if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    plan.cells.get(k).items.push(it);
  }
  // ground cells: every cell within the reach of the path or the waters
  const xs = rail.map((p) => p[0]), zs = rail.map((p) => p[2]);
  const reach = 170;
  for (let i = Math.floor((Math.min(...xs) - reach) / RB.cell); i <= Math.floor((Math.max(...xs) + reach) / RB.cell); i++)
    for (let j = Math.floor((Math.min(...zs) - reach) / RB.cell); j <= Math.floor((Math.max(...zs) + reach) / RB.cell); j++) {
      const k = `${i},${j}`;
      if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    }
  return plan;
}

/** Ground height at (x, z) and how wet it is: { y, u (metres past the nearest water edge), e (metres past the nearest path edge) }. */
export function groundAt(plan, x, z) {
  const e = plan.edgeDist(x, z);
  let y = RB.plainY + (noise2(x / 7, z / 7, 3) - 0.5) * 0.16 * smooth((e - 2.5) / 5);
  let dune = smooth((e - 14) / 46) * (3 + 3.5 * noise2(x / 45, z / 45, 9)) + smooth((e - 6) / 20) * 0.6 * noise2(x / 13, z / 13, 4);
  let u = Infinity;
  for (const w of plan.waters) {
    const n = nearestOnLine(w, x, z);
    const uw = n.d - n.hw;
    if (n.s < 1e-6 && w.name === "channel") continue; // the channel starts at the floodgate (no carve behind it)
    u = Math.min(u, uw);
  }
  dune *= smooth((u - 3) / 18);
  // the reservoir basin: a raised rim round it
  const R = plan.reservoir, c = Math.cos(R.yaw), s = Math.sin(R.yaw), lx = (x - R.x) * c - (z - R.z) * s, lz = (x - R.x) * s + (z - R.z) * c;
  const rr = Math.hypot(lx / R.rx, lz / R.rz);
  dune *= smooth((rr - 1.3) / 0.8);
  y += dune;
  if (rr < 1.35) y = Math.max(y, lerp(R.y - 0.6, RB.plainY, smooth((rr - 0.95) / 0.4))); // the basin floor under the water
  if (u < 1.4) y = lerp(RB.bedY, y, smooth((u + 2.5) / 3.9)); // the river / channel valley: banks into the bed
  return { y, u, e, rr };
}

// ---- small builders (palette names only) ----
// A horizontal log from a to b ([x, y, z]), radius r, n sides; hollow = a dark hole in each end (crust) inside a biscuit ring.
function log(g, a, b, r, n, side, { hollow = false, ends = "biscuit", segs = 1, gapCol = "crust" } = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), ax = d.map((v) => v / L);
  const ref = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]];
  const pl = Math.hypot(...p); p = p.map((v) => v / pl);
  const q = [ax[1] * p[2] - ax[2] * p[1], ax[2] * p[0] - ax[0] * p[2], ax[0] * p[1] - ax[1] * p[0]];
  const ringAt = (o, rr) => Array.from({ length: n }, (_, k) => { const t = (k / n) * 2 * Math.PI + 0.3; return [o[0] + (p[0] * Math.cos(t) + q[0] * Math.sin(t)) * rr, o[1] + (p[1] * Math.cos(t) + q[1] * Math.sin(t)) * rr, o[2] + (p[2] * Math.cos(t) + q[2] * Math.sin(t)) * rr]; });
  const gap = segs > 1 ? -0.03 : 0, segL = (L - gap * (segs - 1)) / segs; // T142: the segments overlap 3 cm (with 6 cm gaps the middle one hung in the air); the joints still read by their radius steps
  for (let sg = 0; sg < segs; sg++) {
    const f0 = sg * (segL + gap), f1 = f0 + segL;
    const o0 = [a[0] + ax[0] * f0, a[1] + ax[1] * f0, a[2] + ax[2] * f0], o1 = [a[0] + ax[0] * f1, a[1] + ax[1] * f1, a[2] + ax[2] * f1];
    const rS = r * (segs > 1 ? 0.96 + 0.04 * ((sg * 7) % 3) : 1);
    const A = ringAt(o0, rS), B = ringAt(o1, rS);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n, m = [(A[k][0] + B[j][0]) / 2 - (o0[0] + o1[0]) / 2, (A[k][1] + B[j][1]) / 2 - (o0[1] + o1[1]) / 2, (A[k][2] + B[j][2]) / 2 - (o0[2] + o1[2]) / 2]; quad(g, A[k], A[j], B[j], B[k], side, m); }
    for (const [o, ring, out] of [[o0, A, ax.map((v) => -v)], [o1, B, ax]]) {
      if (hollow) {
        const inner = ringAt(o, rS * 0.6), deep = [o[0] - out[0] * 0.25, o[1] - out[1] * 0.25, o[2] - out[2] * 0.25];
        for (let k = 0; k < n; k++) { const j = (k + 1) % n; quad(g, ring[k], ring[j], inner[j], inner[k], ends, out); tri(g, deep, inner[k], inner[j], gapCol, out); }
      } else for (let k = 0; k < n; k++) tri(g, o, ring[k], ring[(k + 1) % n], ends, out);
    }
  }
}
// A faceted rock-candy crystal: a hexagonal prism from y0 to y1 with a pointed tip, turned by rot (deg), leaning by (lx, lz) m at the tip.
function crystal(g, x, z, r, y0, y1, colour, tipCol, rot = 0, lean = [0, 0], n = 6) {
  const tip = Math.min(r * 1.6, (y1 - y0) * 0.45);
  frustum(g, x, z, r, r * 0.92, y0, y1 - tip, n, col(colour), { rot });
  const P = (k) => { const a = (rot + (k * 360) / n) * DEG; return [x + Math.cos(a) * r * 0.92, y1 - tip, z + Math.sin(a) * r * 0.92]; };
  const T = [x + lean[0], y1, z + lean[1]];
  for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1), m = [(a[0] + b[0]) / 2 - x, 0.6, (a[2] + b[2]) / 2 - z]; tri(g, a, b, T, col(tipCol), m); }
}
const CRYSTAL_COLS = [["lavB", "marsh"], ["meadow", "van"], ["cyan", "marsh"], ["mint", "cyan"], ["lav", "lavB"], ["meadow", "marsh"]];

// A glaze quad with its own uvs (corner -> uv).
function gq(gl, a, b, c, d, uv, colour, want = UP) {
  const m = new Map([[a, uv[0]], [b, uv[1]], [c, uv[2]], [d, uv[3]]]);
  gl.uvAt = (p) => m.get(p) || FLAT_UV; quad(gl, a, b, c, d, col(colour), want); gl.uvAt = null;
}

// ---- the items ----
function planItems(plan) {
  const { samples, ribbons, stairs, discs, walk, stage, river, channel, streams, reservoir, fall, M } = plan;
  const items = [];
  const add = (x, z, kind, build) => items.push({ x, z, kind, build });
  const rnd = rng(1361);
  const C = RB.curb;
  const busyNear = (x, z, r) => plan.edgeDist(x, z, r + 6) < r;

  // -- curbs along closed path edges (outside the grotto), rows across closed ends with nothing beyond, jetty faces at open ends over water --
  const ground = (x, z) => drawnGroundAt(plan, x, z); // T142: the drawn ground facets (props stand on what is drawn)
  const curb = (q, side, along, dots = true) => { // q = a point on the edge line { x, y, z, tx, tz }, side +1 left / -1 right
    const lx = -q.tz * side, lz = q.tx * side, yaw = Math.atan2(q.tx, q.tz);
    const cx = q.x + lx * C.out, cz = q.z + lz * C.out, y1 = q.y + C.top;
    // T142: the foot reaches the drawn ground under all four bottom corners (beside a raised path, a side niche or a bank it hung in the air)
    let y0 = q.y - C.under;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) y0 = Math.min(y0, ground(cx + lx * u * C.depth / 2 + q.tx * v * along / 2, cz + lz * u * C.depth / 2 + q.tz * v * along / 2) - 0.1);
    add(cx, cz, "curb", (g) => {
      box(g, cx, (y0 + y1) / 2, cz, C.depth, y1 - y0, along, yaw, col("toasted"), { top: col("biscuit"), noBottom: true }); // toasted sides, a biscuit top
      if (dots) for (const f of [-0.45, 0.4]) { // crust dots on the path side
        const px = cx - lx * (C.depth / 2 + 0.005) + q.tx * f * along * 0.5, pz = cz - lz * (C.depth / 2 + 0.005) + q.tz * f * along * 0.5, py = y1 - 0.32;
        tri(g, [px - q.tx * 0.08, py - 0.07, pz - q.tz * 0.08], [px + q.tx * 0.08, py - 0.07, pz + q.tz * 0.08], [px, py + 0.08, pz], col("crust"), [-lx, 0, -lz]);
      }
    });
  };
  // T136d: a wafer edge on a canal break's lip: the ribbon end along its cut line, a wafer face down into the stream (checker squares) and a pale
  // wafer strip on the path's edge (all in the shadow-receiving mesh: she stands on the strip)
  const waferLip = (rb, end, b) => {
    const K = end ? rb.endK || 0 : rb.startK || 0, s0 = end ? rb.length : 0, out = end ? 1 : -1, q = ribbonPointAt(rb, s0);
    const at = (t, inset = 0) => [q.x - q.tz * t + q.tx * (K * t - out * inset), q.y, q.z + q.tx * t + q.tz * (K * t - out * inset)]; // t + = left
    const cx = q.x, cz = q.z;
    add(cx, cz, "waferLip", (gO, gG, g) => {
      const n = 6, hw = rb.hw + 0.1, nrm = [q.tx * out, 0, q.tz * out];
      for (let k = 0; k < n; k++) {
        const t0 = -hw + (2 * hw * k) / n, t1 = -hw + (2 * hw * (k + 1)) / n, A = at(t0, -0.02), B = at(t1, -0.02);
        const y0 = q.y - 0.02, y1 = q.y - 0.42, y2 = RB.bedY;
        quad(g, [A[0], y0, A[2]], [B[0], y0, B[2]], [B[0], y1, B[2]], [A[0], y1, A[2]], col(k % 2 ? "wafer" : "waferL"), nrm);
        quad(g, [A[0], y1, A[2]], [B[0], y1, B[2]], [B[0], y2, B[2]], [A[0], y2, A[2]], col(k % 2 ? "waferL" : "waferTan"), nrm);
        // T142: the strip follows the path's own height at each corner (the cut runs at an angle across a sloping path)
        const C = at(t0, 0.32), D = at(t1, 0.32), yy = (t, inset) => ribbonElevation(rb, s0 + K * t - out * inset) + 0.01;
        quad(g, [A[0], yy(t0, -0.02), A[2]], [B[0], yy(t1, -0.02), B[2]], [D[0], yy(t1, 0.32), D[2]], [C[0], yy(t0, 0.32), C[2]], col(k % 2 ? "waferL" : "wafer"), UP);
      }
    });
  };
  for (const { piece, rb, list } of ribbons) {
    const grotto = list[0].zone === "grotto" && list[list.length - 1].zone === "grotto";
    if (!grotto) {
      for (const side of [1, -1]) {
        for (let s = C.step / 2; s < rb.length; s += C.step) {
          const q = ribbonPointAt(rb, s);
          if (plan.zoneAt(plan.samples.length ? closestOnRail(plan.rail, q).t : 0) === "grotto") continue;
          // T142: the whole curb (both ends, 0.3 m past them) along a closed edge with no path beyond it (a curb reaching into a side niche's
          // mouth or over an open edge stood in her way)
          const ends = [s - C.len / 2 - 0.3, s, s + C.len / 2 + 0.3];
          if (ends.some((u) => ribbonEdgeOpen(rb, u, side))) continue;
          if (ends.some((u) => { const qq = ribbonPointAt(rb, u); return walk(qq.x - qq.tz * side * (rb.hw + 0.35), qq.z + qq.tx * side * (rb.hw + 0.35), q.y) || walk(qq.x - qq.tz * side * (rb.hw + C.out), qq.z + qq.tx * side * (rb.hw + C.out), q.y) && Math.abs(u - s) > 0.1; })) continue; // another path carries on beyond this edge
          // T142: on the inside of a bend the straight curb's ends cut into the curved edge: push it out until both inner corners clear it
          let push = 0;
          for (const v of [-1, 1]) { const ix = q.x - q.tz * side * (rb.hw + C.out - C.depth / 2) + q.tx * v * C.len / 2, iz = q.z + q.tx * side * (rb.hw + C.out - C.depth / 2) + q.tz * v * C.len / 2, L = ribbonLocal(rb, ix, iz); if (L) push = Math.max(push, rb.hw + 0.035 - Math.abs(L.t)); }
          curb({ x: q.x - q.tz * side * (rb.hw + push), y: q.y, z: q.z + q.tx * side * (rb.hw + push), tx: q.tx, tz: q.tz }, side, C.len);
        }
      }
    }
    for (const end of [0, 1]) {
      const s = end ? rb.length : 0, q = ribbonPointAt(rb, s), out = end ? 1 : -1;
      const ox = q.x + q.tx * out * 0.5, oz = q.z + q.tz * out * 0.5;
      const beyond = [-0.6, 0, 0.6].some((f) => walk(ox - q.tz * f * rb.hw, oz + q.tx * f * rb.hw, q.y)) || stairs.some((b) => { const dx = ox - b.x, dz = oz - b.z, c = Math.cos(b.yaw), sn = Math.sin(b.yaw); return Math.abs(dx * c - dz * sn) <= b.w / 2 + 0.2 && Math.abs(dx * sn + dz * c) <= b.d / 2 + 0.8; });
      if (beyond) continue;
      const open = end ? rb.openEnd : rb.openStart;
      // T136d: no curbs / jetty faces in the grotto's new ends: the catch floor under the pillars and the lift's lower floor end under walls and
      // blocks; the shelf before the pillars (a face block) and the lift's upper ledge (its rock-candy face, below) are open ends
      if (piece.catch || piece.liftLow || (open && plan.zoneAt(closestOnRail(plan.rail, q).t) === "grotto")) continue;
      const brook = open && (stage.brooks || []).find((b) => Math.hypot(b.x - q.x, b.z - q.z) < b.gap / 2 + 1.2);
      if (brook) { waferLip(rb, end, brook); continue; } // T136d: a canal break: a wafer edge over the side stream
      if (!open) { // a row of curbs across the closed end
        const n = Math.max(2, Math.round((2 * rb.hw + 1.2) / C.step));
        for (let k = 0; k < n; k++) {
          const f = -rb.hw - 0.6 + ((k + 0.5) * (2 * rb.hw + 1.2)) / n;
          const e = { x: q.x - q.tz * f + q.tx * out * 0.02, y: q.y, z: q.z + q.tx * f + q.tz * out * 0.02, tx: q.tz * out, tz: -q.tx * out };
          curb({ ...e, tx: -q.tz, tz: q.tx }, -out * 1, ((2 * rb.hw + 1.2) / n) * 0.92);
        }
        continue;
      }
      // an open end over water: the biscuit jetty face, a toasted cap and two log posts
      const lx = -q.tz, lz = q.tx, yaw = Math.atan2(lx, lz);
      const fx = q.x + q.tx * out * 0.12, fz = q.z + q.tz * out * 0.12;
      add(fx, fz, "jetty", (g) => {
        box(g, fx, (q.y - 0.05 + RB.bedY) / 2, fz, 0.24, q.y - 0.05 - RB.bedY, 2 * rb.hw + 0.3, yaw, col("biscuit"), { noBottom: true });
        box(g, fx, q.y - 0.02, fz, 0.28, 0.1, 2 * rb.hw + 0.34, yaw, col("toasted"), { noBottom: true }); // (T142: a 2 cm lip over the face, not 6 cm out over the water)
        for (const f of [-1, 1]) {
          const px = q.x + lx * f * (rb.hw + 0.05) + q.tx * out * 0.2, pz = q.z + lz * f * (rb.hw + 0.05) + q.tz * out * 0.2;
          frustum(g, px, pz, 0.26, 0.24, RB.waterY - 0.6, q.y + 0.35, 7, col("biscuit"), { top: col("caramelL") });
        }
      });
    }
  }

  // -- floor bits: sprinkles and crumbs on the paths, rock-candy chips in the grotto, wafer tiles on the landing --
  const SPR = ["straw", "mint", "cherry", "lemon", "stick"], CRUMB = ["crust", "toasted", "biscuit"];
  const flatBit = (g, x, y, z, a, w, l, colour) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + u * c + v * s, y, z - u * s + v * c]; quad(g, P(-w, -l), P(w, -l), P(w, l), P(-w, l), col(colour), UP); };
  // T142: two floor bits never overlap (they lie in one plane over the path: an overlap of two colours z-fights) and none lies on a canal
  // break's wafer lip
  const taken = new Map(), bitKey = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  const plateSpots = (() => { const damR = ribbons.find((r) => r.list.some((q) => q.zone === "dam" && q.y > 0.9)); if (!damR) return []; const on = damR.list.filter((q) => q.zone === "dam" && q.y > 0.95); return [0.33, 0.7].map((f) => on[Math.floor(on.length * f)]); })(); // (the pressure plates below)
  const bitFree = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of taken.get(bitKey(x + i, z + j)) || []) if (Math.hypot(b.x - x, b.z - z) < b.r + r + 0.03) return false; return true; };
  const take = (x, z, r) => { const k = bitKey(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push({ x, z, r }); };
  for (const { piece, rb } of ribbons) {
    for (let s = 0.5; s < rb.length - 0.3; s += 1) {
      const q = ribbonPointAt(rb, s), zone = plan.zoneAt(closestOnRail(plan.rail, q).t);
      const bits = [];
      for (let k = 0; k < (zone === "grotto" ? 2 : 4); k++) {
        const lat = (rnd() * 2 - 1) * (rb.hw - 0.45), fwd = rnd() - 0.5;
        const b = { x: q.x - q.tz * lat + q.tx * fwd, z: q.z + q.tx * lat + q.tz * fwd, a: rnd() * Math.PI, crumb: rnd() < (zone === "grotto" ? 0.5 : 0.18), c: rnd(), y: ribbonPointAt(rb, s + fwd).y }; // (T142: its own height: the path slopes)
        const cut = Math.abs(lat) * Math.max(Math.abs(rb.startK || 0), Math.abs(rb.endK || 0)), lip = (stage.brooks || []).length && (s + fwd < 0.6 + cut || s + fwd > rb.length - 0.6 - cut);
        const br = b.crumb ? 0.19 : 0.13;
        if (lip || !bitFree(b.x, b.z, br) || plateSpots.some((pq) => Math.hypot(pq.x - b.x, pq.z - b.z) < 1.05)) continue;
        take(b.x, b.z, br); bits.push(b);
      }
      add(q.x, q.z, "bits", (g) => {
        for (const b of bits) {
          if (b.crumb) {
            const cc = zone === "grotto" ? ["lavB", "meadow", "cyan"][Math.floor(b.c * 3)] : CRUMB[Math.floor(b.c * 3)];
            const w = 0.07 + 0.06 * b.c;
            prism(g, [[b.x - w, b.z - w * 0.7], [b.x + w * 0.9, b.z - w * 0.5], [b.x + w * 0.7, b.z + w], [b.x - w * 0.8, b.z + w * 0.8]], b.y - 0.03, b.y + 0.05, col(cc), col(cc));
          } else flatBit(g, b.x, b.y + 0.014, b.z, b.a, 0.035, 0.11, SPR[Math.floor(b.c * SPR.length)]);
        }
      });
    }
    // station 1, the wafer landing: wafer tiles over the first 30 m
    if (rb.def === ribbons[0].piece) {
      for (let s = 0; s < 30 * plan.scale - 2; s += 2) {
        const a = ribbonPointAt(rb, s), b = ribbonPointAt(rb, s + 2), y = a.y + 0.008;
        add(a.x, a.z, "wafer", (gO, gG, g) => { // T136c: the tiles go in the shadow-receiving mesh (a plain layer 8 mm over the path hid Mikoy's shadow)
          for (let k = 0; k < 3; k++) {
            const f0 = -rb.hw + 0.4 + (k * (2 * rb.hw - 0.8)) / 3, f1 = f0 + (2 * rb.hw - 0.8) / 3 - 0.08;
            const P = (p, f) => [p.x - p.tz * f, y, p.z + p.tx * f];
            quad(g, P(a, f0), P(a, f1), P(b, f1), P(b, f0), col((Math.round(s / 2) + k) % 2 ? "wafer" : "waferL"), UP);
          }
        });
      }
    }
  }
  for (const b of stairs) { // a white sugar nosing along each ledge's front edge (the steps read from the follow camera)
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), top = b.y + b.h / 2, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const P = (lx, lz, y) => [b.x + lx * c + lz * s, y, b.z - lx * s + lz * c], hw = b.w / 2 - 0.02, z0 = -b.d / 2;
    add(b.x - fx * b.d / 2, b.z - fz * b.d / 2, "nosing", (g) => {
      quad(g, P(-hw, z0 - 0.012, top - 0.16), P(hw, z0 - 0.012, top - 0.16), P(hw, z0 - 0.012, top + 0.004), P(-hw, z0 - 0.012, top + 0.004), col("marsh"), [-fx, 0, -fz]);
      quad(g, P(-hw, z0, top + 0.006), P(hw, z0, top + 0.006), P(hw, z0 + 0.22, top + 0.006), P(-hw, z0 + 0.22, top + 0.006), col("marsh"), UP); // (T142: not 1 cm out over the step below)
    });
  }
  for (const b of stairs) { // rock-candy chips on the ledge tops
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), top = b.y + b.h / 2, n = Math.round(b.d * 1.5), pts = [];
    for (let k = 0; k < n; k++) { const q = [(rnd() * 2 - 1) * (b.w / 2 - 0.4), (rnd() * 2 - 1) * (b.d / 2 - 0.3), rnd()], x = b.x + q[0] * c + q[1] * s, z = b.z - q[0] * s + q[1] * c; if (!bitFree(x, z, 0.13)) continue; take(x, z, 0.13); pts.push(q); } // (T142: no two overlap)
    add(b.x, b.z, "bits", (g) => {
      for (const [lx, lz, r] of pts) {
        const x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c, w = 0.06 + 0.06 * r, cc = ["lavB", "meadow", "cyan", "marsh"][Math.floor(r * 4)];
        prism(g, [[x - w, z - w * 0.7], [x + w * 0.9, z - w * 0.5], [x + w * 0.7, z + w], [x - w * 0.8, z + w * 0.8]], top - 0.02, top + 0.028, col(cc), col(cc)); // (T142: <= 0.03 m proud: she stands on them)
      }
    });
  }

  // -- macaron shells round the stepping stones --
  // T136c: the island and the stones wear a soft sugar glaze (the `sugar` mesh: broad low sheen, receives Mikoy's shadow): a lighter glaze band on
  // the top, a pale lip and short glaze drips round the rim. Flat facets, no texture.
  const glazeOf = (c, k) => [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k]; // a palette colour tinted toward white (the glaze)
  discs.forEach((p, i) => {
    if (p.pillar) return; // T136d: the rock-candy pillars (below)
    // T142b: the top as wide as where she stands on the tight stone (her centre within its radius + TIGHT_PAD 0.12 m, collision.js); the stone
    // (trail.js stoneGeometry, a fitted stone) is no wider than its collider, so the shell wraps it (it was 1.04 r + 0.15 wide: she fell off
    // while her feet were still over the drawn top); its cap 0.02 m over the collider top (was 0.05 m: her feet sank into it), over the stone
    const top = p.y + p.h / 2, r = (p.r + (p.tight ? 0.12 : 0)) / 0.9, shells = [["straw", "meadow"], ["mint", "pista"], ["lav", "lavB"]][i % 3];
    add(p.x, p.z, "macaron", (gO, gG, g) => {
      frustum(g, p.x, p.z, r * 0.97, r * 0.9, top - 0.3, top + 0.02, 12, col(shells[0]), { top: col(shells[1]) }); // wraps the stone
      frustum(g, p.x, p.z, r * 0.84, r * 0.84, top - 0.48, top - 0.3, 12, col("van"));
      frustum(g, p.x, p.z, r * 0.86, r * 0.97, top - 0.82, top - 0.48, 12, col(shells[0]));
      frustum(g, p.x, p.z, r * 0.97, r * 0.97, RB.bedY, top - 0.82, 8, col(shells[0]), { top: col(shells[0]) }); // (T142: capped: the shell above stands on it)
      const lip = glazeOf(col(shells[1]), 0.6), bandA = glazeOf(col(shells[1]), 0.16), bandB = glazeOf(col(shells[1]), 0.3), n = 12;
      frustum(g, p.x, p.z, r * 0.938, r * 0.912, top - 0.1, top + 0.02, n, lip); // the pale glaze lip round the top edge
      for (let k = 0; k < n; k++) { // a wet-glaze band: a slightly lighter ring on the top, broken into facets
        const a0 = (k * 2 * Math.PI) / n, a1 = ((k + 1) * 2 * Math.PI) / n, q = (rr, a) => [p.x + Math.sin(a) * rr, top + 0.028, p.z + Math.cos(a) * rr];
        quad(g, q(r * 0.46, a0), q(r * 0.46, a1), q(r * 0.74, a1), q(r * 0.74, a0), k % 2 ? bandA : bandB, UP);
      }
      for (let k = 0; k < n; k += 2) { // short glaze drips down the side
        const a0 = (k * 2 * Math.PI) / n, a1 = ((k + 1) * 2 * Math.PI) / n, rr = r * 0.925, A = [p.x + Math.sin(a0) * rr, 0, p.z + Math.cos(a0) * rr], B = [p.x + Math.sin(a1) * rr, 0, p.z + Math.cos(a1) * rr];
        drips(g, [A[0], A[2]], [B[0], B[2]], top - 0.02, 2, 0.16, lip, [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]);
      }
    });
  });

  // -- T136d: the rock-candy pillars of the pillar hops: a faceted crystal column (it wraps the stone) from under the catch floor to the top,
  // lighter facets, a white sugar rim round the top (the edge reads; receiving), crystal points round the foot --
  // T142b: 18 facets whose flats lie on the collider's edge (corners 1.5 % out, 2 cm on a 1.4 m pillar): the column no longer stands 0.28 m
  // past its collider over the catch floor (it was 1.1 r + 0.14 wide, round the old 1.08 r stone); the fitted stone (trail.js) stays inside
  const PILLAR_N = 18;
  discs.filter((p) => p.pillar).forEach((p, i) => {
    const top = p.y + p.h / 2, bot = p.y - p.h / 2, rc = p.r / Math.cos(Math.PI / PILLAR_N) + 0.002, cc = CRYSTAL_COLS[(i * 2 + 1) % CRYSTAL_COLS.length], rot = i * 17;
    const feet = []; // T142: no crystal points round the foot any more (they stood on the catch floor where she walks, with no collider)
    add(p.x, p.z, "pillar", (g, gl, gR) => {
      frustum(g, p.x, p.z, rc, rc, bot, top - 0.05, PILLAR_N, col(cc[0]), { rot, alt: [col(cc[0]), col(cc[1]), col(cc[0])] }); // (T142: straight: no flare past the stone's rim at the foot)
      frustum(g, p.x, p.z, rc, rc * 0.995, top - 0.05, top - 0.002, PILLAR_N, col("marsh"), { rot });
      for (let k = 0; k < PILLAR_N; k++) { // the sugar rim on top (she stands on it: in the receiving mesh)
        const a0 = (rot + (k * 360) / PILLAR_N) * DEG, a1 = (rot + ((k + 1) * 360) / PILLAR_N) * DEG, Q = (r, a) => [p.x + Math.cos(a) * r, top + 0.012, p.z + Math.sin(a) * r];
        quad(gR, Q(rc * 0.995, a0), Q(rc * 0.995, a1), Q(p.r * 0.86, a1), Q(p.r * 0.86, a0), col(k % 2 ? "marsh" : "frost"), UP);
      }
      const floorY = bot + 1; // (the pillar reaches 1 m under the catch floor)
      for (const [x, z, r, h, c, rr] of feet) crystal(g, x, z, r, floorY - 0.1, floorY + h, c[0], c[1], rr, [0, 0], 5);
    });
  });

  // -- T136d: the crystal lift's shaft: a rock-candy face under the upper ledge's start, two crystal spires beside the shaft --
  for (const m of (stage.movers || []).filter((q) => q.elevator)) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), rx = Math.cos(m.yaw), rz = -Math.sin(m.yaw), low = m.from.y - m.h, high = m.to.y;
    const P = (al, lat) => [m.from.x + fx * al + rx * lat, m.from.z + fz * al + rz * lat];
    const hw = 2.5 + 0.3, faceAt = m.d / 2 + 0.6 + 0.3; // (the grotto path is 5 m wide; the upper ledge starts liftGap 0.6 m past the lift)
    const [fcx, fcz] = P(faceAt, 0);
    add(fcx, fcz, "liftShaft", (g) => {
      const bands = [[low - 0.3, low + (high - low) * 0.4, "lavB"], [low + (high - low) * 0.4, low + (high - low) * 0.48, "marsh"], [low + (high - low) * 0.48, high - 0.03, "meadow"]];
      for (const [y0, y1, c] of bands) box(g, fcx, (y0 + y1) / 2, fcz, 2 * hw, y1 - y0, 0.6, m.yaw, col(c), { top: col("lavB"), noBottom: true });
      for (let k = -2; k <= 2; k++) { const [x, z] = P(m.d / 2 + 0.6 + 0.02, k * 1.05); crystal(g, x - fx * 0.05, z - fz * 0.05, 0.16 + 0.05 * ((k + 5) % 2), high - 0.9 - 0.25 * ((k + 7) % 3), high - 0.25, k % 2 ? "cyan" : "lav", "marsh", k * 25, [-fx * 0.12, -fz * 0.12], 4); }
      for (const side of [-1, 1]) {
        const [x, z] = P(0, side * (hw + 1.0));
        crystal(g, x, z, 0.75, low - 0.5, high + 2.2, side > 0 ? "cyan" : "lav", "marsh", 20 + side * 15, [0, 0], 6);
        crystal(g, x + rx * side * 0.7 + fx * 0.6, z + rz * side * 0.7 + fz * 0.6, 0.38, low - 0.3, high + 0.6, "mint", "marsh", 40, [0.15, 0.1], 5);
      }
    });
  }

  // -- the river, the channel: glaze water strips, ripple streaks, biscuit flakes; curbs along the banks; candy reeds --
  for (const w of [river, channel, ...streams]) { // (T136d: and the side streams)
    const pts = w.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      add((a.x + b.x) / 2, (a.z + b.z) / 2, "water", (g, gl) => {
        const ext = w.stream ? 0.7 : 1.6, A = (p, f) => [p.x - p.tz * f, w.y, p.z + p.tx * f];
        const al = a.hw + ext, bl = b.hw + ext;
        const v = (f) => f * RB.flow.across; // across the water: the texture tiles every 9 m
        gq(gl, A(a, -al), A(a, al), A(b, bl), A(b, -bl), [[-a.s * w.k, v(-al)], [-a.s * w.k, v(al)], [-b.s * w.k, v(bl)], [-b.s * w.k, v(-bl)]], w.stream ? "caramelL" : "caramel"); // (T136d: the side streams lighter, so they read in their narrow beds)
      });
    }
    // ripple streaks (light caramel, pointed) and flakes on the water
    for (let s = 4; s < pts[pts.length - 1].s - 4; s += w === river ? 5 : 4) {
      const n = nearestIdx(pts, s), p = pts[n], lat = (rnd() * 2 - 1) * (p.hw - 1.5), L = 2.2 + rnd() * 2.6, flake = rnd() < 0.35, fc = rnd();
      add(p.x, p.z, "streak", (g, gl) => {
        const A = (f, sl) => { const q = pts[nearestIdx(pts, s + sl)]; return [q.x - q.tz * f, w.y + 0.015, q.z + q.tx * f]; };
        const v = lat * RB.flow.across;
        const a = A(lat, -L / 2), b = A(lat - 0.18, 0), c = A(lat, L / 2), d = A(lat + 0.18, 0);
        gl.uvAt = (q) => [-(s + (q === a ? -L / 2 : q === c ? L / 2 : 0)) * w.k, v];
        tri(gl, a, b, c, col("caramelL"), UP); tri(gl, a, c, d, col("caramelL"), UP); gl.uvAt = null;
        if (flake) { const fx = p.x - p.tz * (lat * 0.5 + 1), fz = p.z + p.tx * (lat * 0.5 + 1), r = 0.22 + 0.15 * fc;
          prism(g, [[fx - r, fz - r * 0.6], [fx + r * 0.8, fz - r * 0.7], [fx + r, fz + r * 0.5], [fx - r * 0.6, fz + r]], w.y - 0.02, w.y + 0.04, col(fc < 0.5 ? "biscuit" : "crust"), col("toasted")); }
      });
    }
    // bank curbs and reeds along both water edges (not where a path is near; T136d: none along the small side streams)
    for (let s = 1; !w.stream && s < pts[pts.length - 1].s - 1; s += C.step) {
      const p = pts[nearestIdx(pts, s)];
      for (const side of [1, -1]) {
        const ex = p.x - p.tz * side * (p.hw + 0.3), ez = p.z + p.tx * side * (p.hw + 0.3);
        const ed = plan.edgeDist(ex, ez, 75);
        if (ed < 2.2 || ed > 70) continue; // not where a path comes down to the water; not out in the haze
        if (otherWaterCovers(plan, w, ex, ez)) continue;
        const e = { x: p.x - p.tz * side * p.hw, y: RB.plainY + 0.12, z: p.z + p.tx * side * p.hw, tx: p.tx, tz: p.tz };
        curb(e, side, C.len * 0.95, false);
        if (rnd() < 0.12) {
          const rx = ex - p.tz * side * (1.2 + rnd() * 1.4), rz = ez + p.tx * side * (1.2 + rnd() * 1.4);
          if (!busyNear(rx, rz, 1.2)) reeds(rx, rz, rnd);
        }
      }
    }
  }
  function reeds(x, z, r) {
    const list = [];
    for (let k = 0; k < 3 + Math.floor(r() * 3); k++) list.push([x + (r() - 0.5) * 1.2, z + (r() - 0.5) * 1.2, 0.8 + r() * 0.9, r()]);
    add(x, z, "reeds", (g) => {
      for (const [rx, rz, h, c] of list) {
        const y0 = ground(rx, rz) - 0.06; // T142: on the drawn facet (the smooth groundAt is up to 2 m off between the grid points)
        stick(g, [rx, y0, rz], [rx + 0.06, y0 + h, rz + 0.04], 0.05, col("pista"), 3);
        frustum(g, rx + 0.06, rz + 0.04, 0.08, 0.05, y0 + h - 0.05, y0 + h + 0.32, 4, col(c < 0.5 ? "toasted" : "caramel"));
      }
    });
  }
  // reeds along the bank path and the canal (outside the curbs)
  for (const q of samples) {
    if (!(q.zone === "bank" || q.zone === "canal" || q.zone === "debris") || Math.round(q.s) % 7 !== 3 || rnd() > 0.4) continue;
    const side = rnd() < 0.5 ? 1 : -1, off = q.hw + 1.4 + rnd() * 2;
    const x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
    if (busyNear(x, z, 0.9) || inAnyWater(plan, x, z, 0.8)) continue;
    reeds(x, z, rnd);
  }

  // -- the reservoir: glaze surface, its rim of curbs; the dam walls; the floodgate; 2 pressure plates --
  { const R = reservoir, c = Math.cos(R.yaw), s = Math.sin(R.yaw), n = 28;
    const P = (k, f = 1) => { const a = (k / n) * 2 * Math.PI, lx = Math.cos(a) * R.rx * f, lz = Math.sin(a) * R.rz * f; return [R.x + lx * c + lz * s, R.y, R.z - lx * s + lz * c]; };
    add(R.x, R.z, "reservoir", (g, gl) => {
      const ctr = [R.x, R.y, R.z];
      for (let k = 0; k < n; k++) {
        const a = P(k, 1.05), b = P(k + 1, 1.05), uvOf = (q) => [-Math.hypot(q[0] - R.x, q[2] - R.z) * RB.flow.k.pool, Math.atan2(q[2] - R.z, q[0] - R.x) * 0.8];
        gl.uvAt = uvOf; tri(gl, ctr, a, b, col("caramel"), UP); gl.uvAt = null;
        const a2 = P(k, 1.12), b2 = P(k + 1, 1.12), m = [(a2[0] + b2[0]) / 2 - R.x, 0, (a2[2] + b2[2]) / 2 - R.z];
        const yaw = Math.atan2(b2[0] - a2[0], b2[2] - a2[2]), cx = (a2[0] + b2[0]) / 2, cz = (a2[2] + b2[2]) / 2, L = Math.hypot(b2[0] - a2[0], b2[2] - a2[2]);
        if (!busyNear(cx, cz, 0.6)) box(g, cx + m[0] * 0.02, (RB.plainY - 0.3 + R.y + 0.45) / 2, cz + m[2] * 0.02, 0.6, R.y + 0.45 - RB.plainY + 0.3, L + 0.1, yaw, col("toasted"), { top: col("biscuit"), noBottom: true });
      }
    }); }
  for (const { rb, list } of ribbons) { // the dam: crust-brown walls down both sides of the dam path
    if (!list.some((q) => q.zone === "dam")) continue;
    for (let s = 0; s < rb.length; s += 2) {
      const q = ribbonPointAt(rb, s), z0 = plan.zoneAt(closestOnRail(plan.rail, q).t);
      if (z0 !== "dam" || q.y < 0.35) continue;
      const q2 = ribbonPointAt(rb, Math.min(rb.length, s + 2.05));
      for (const side of [1, -1]) {
        const lx = -q.tz * side, lz = q.tx * side, off = rb.hw + C.out + C.depth / 2 + 0.02;
        add(q.x + lx * off, q.z + lz * off, "dam", (g) => {
          const A = [q.x + lx * off, q.z + lz * off], B = [q2.x - q2.tz * side * off, q2.z + q2.tx * side * off];
          quad(g, [A[0], q.y - 0.45, A[1]], [B[0], q2.y - 0.45, B[1]], [B[0], RB.bedY, B[1]], [A[0], RB.bedY, A[1]], col("crust"), [lx, 0, lz]);
          for (let y = q.y - 0.9; y > RB.waterY; y -= 0.55) quad(g, [A[0] + lx * 0.01, y, A[1] + lz * 0.01], [B[0] + lx * 0.01, y + q2.y - q.y, B[1] + lz * 0.01], [B[0] + lx * 0.01, y + q2.y - q.y - 0.08, B[1] + lz * 0.01], [A[0] + lx * 0.01, y - 0.08, A[1] + lz * 0.01], col("toasted"), [lx, 0, lz]);
        });
      }
    }
  }
  { // the floodgate at the dam's foot (right side) over the channel's start: two biscuit towers, a toasted beam, the gate raised (open)
    const g0 = channel.pts[0], p = M(201), lx = -p.lx, lz = -p.lz; // right of the path
    const across = { x: g0.tx, z: g0.tz }, side = { x: -g0.tz, z: g0.tx };
    const top = 2.6;
    add(g0.x, g0.z, "floodgate", (g, gl) => {
      for (const f of [-1, 1]) {
        const tx = g0.x + side.x * f * (RB.channel.hw + 0.7), tz = g0.z + side.z * f * (RB.channel.hw + 0.7);
        box(g, tx, (RB.bedY + top) / 2, tz, 1.2, top - RB.bedY, 1.2, Math.atan2(across.x, across.z), col("biscuit"), { top: col("caramelL"), noBottom: true });
        frustum(g, tx, tz, 0.55, 0.1, top, top + 0.7, 6, col("toasted"));
      }
      const yaw = Math.atan2(side.x, side.z);
      box(g, g0.x, top - 0.31, g0.z, 0.6, 0.58, 2 * RB.channel.hw + 2.5, yaw, col("toasted"), { top: col("caramel") }); // (T142: 2 cm under the towers' tops and 5 cm short of their outer faces: no shared planes)
      box(g, g0.x - across.x * 0.1, top - 1.1, g0.z - across.z * 0.1, 0.22, 1.0, 2 * RB.channel.hw + 0.4, yaw, col("choc")); // the gate, raised
      for (let k = -2; k <= 2; k++) stick(g, [g0.x + side.x * k * 1.4, top - 1.6, g0.z + side.z * k * 1.4], [g0.x + side.x * k * 1.4, top - 0.6, g0.z + side.z * k * 1.4], 0.08, col("crust"));
      // caramel pouring through the open gate into the channel (a short sloped glaze sheet)
      const hw = RB.channel.hw - 0.3, b0 = [g0.x - across.x * 1.2, RB.reservoirY - 0.1, g0.z - across.z * 1.2], b1 = [g0.x + across.x * 2.2, RB.waterY + 0.02, g0.z + across.z * 2.2];
      const S = (b, f) => [b[0] + side.x * f, b[1], b[2] + side.z * f];
      gq(gl, S(b0, -hw), S(b0, hw), S(b1, hw), S(b1, -hw), [[1.2 * RB.flow.k.pour, -hw * RB.flow.across], [1.2 * RB.flow.k.pour, hw * RB.flow.across], [-2.2 * RB.flow.k.pour, hw * RB.flow.across], [-2.2 * RB.flow.k.pour, -hw * RB.flow.across]], "caramelL", [across.x, 1, across.z]);
    });
  }
  { // 2 pressure plates on the dam path (stand-in: shown pressed, the gate is open)
    const damR = ribbons.find((r) => r.list.some((q) => q.zone === "dam" && q.y > 0.9));
    if (damR) {
      const on = damR.list.filter((q) => q.zone === "dam" && q.y > 0.95);
      for (const f of [0.33, 0.7]) {
        const q = on[Math.floor(on.length * f)];
        add(q.x, q.z, "plate", (g) => {
          frustum(g, q.x, q.z, 0.85, 0.8, q.y - 0.02, q.y + 0.035, 12, col("frost"), { top: col("mint") });
          frustum(g, q.x, q.z, 0.5, 0.46, q.y + 0.035, q.y + 0.05, 12, col("mint"), { top: col("lime") });
          for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; flatBit(g, q.x + Math.cos(a) * 0.66, q.y + 0.04, q.z + Math.sin(a) * 0.66, a, 0.06, 0.06, "cherry"); }
        });
      }
    }
  }

  // -- biscuit logs: the debris lane (behind the curbs, some leaning on them), a few on the river banks; a pile in the side nook --
  for (const q of samples) { // the debris lane: logs washed up beside the lane, every other one leaning over a curb
    if (q.zone !== "debris" || Math.round(q.s) % 3 !== 1) continue;
    const side = rnd() < 0.5 ? 1 : -1, lean = rnd() < 0.5;
    if (lean && ribbonEdgeOpen(q.rb, q.s, side)) continue; // T136d: never across a side niche's mouth
    if (lean) { // its low end on the ground outside, its high end resting on the curb top (never over the walkway)
      const lo = q.hw + 2.6 + rnd(), hi = q.hw + C.out + 0.05, sh = (rnd() - 0.5) * 1.2, r = 0.28 + rnd() * 0.1;
      const a = [q.x - q.tz * side * lo + q.tx * sh, 0, q.z + q.tx * side * lo + q.tz * sh], b = [q.x - q.tz * side * hi, q.y + C.top + r, q.z + q.tx * side * hi];
      a[1] = ground(a[0], a[2]) + r * 0.85; // T142: its low end on the drawn ground
      if (busyNear(a[0], a[2], 0.6)) continue;
      const hollow = rnd() < 0.5;
      add(a[0], a[2], "log", (g) => log(g, a, b, r, 7, col(hollow ? "biscuit" : "toasted"), hollow ? { hollow: true } : { segs: 3, ends: "caramelL" }));
      continue;
    }
    const off = q.hw + 1.1 + rnd() * 1.6, x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
    if (busyNear(x, z, 0.9)) continue;
    const a = Math.atan2(q.tx, q.tz) + (rnd() - 0.5) * 1.2, L = 1.8 + rnd() * 1.2, r = 0.32 + rnd() * 0.16, hollow = rnd() < 0.5;
    logItem(x, z, a, L, r, hollow);
  }
  for (let s = 10; s < river.pts[river.pts.length - 1].s; s += 23) {
    const p = river.pts[nearestIdx(river.pts, s)], side = rnd() < 0.5 ? 1 : -1, off = p.hw + 2.6 + rnd() * 2;
    const x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
    if (busyNear(x, z, 1.5) || inAnyWater(plan, x, z, 1)) continue;
    logItem(x, z, Math.atan2(p.tx, p.tz) + (rnd() - 0.5) * 0.8, 2 + rnd(), 0.4 + rnd() * 0.12, rnd() < 0.5);
  }
  function logItem(x, z, a, L, r, hollow) {
    // T142: the log lies along the drawn ground (each end on the facet under it, both lowered when the ground bulges under its middle)
    const dx = Math.sin(a) * L / 2, dz = Math.cos(a) * L / 2;
    const ga = ground(x - dx, z - dz), gb = ground(x + dx, z + dz), gm = Math.max(ground(x, z), ground(x - dx / 2, z - dz / 2) - (gb - ga) * 0.25, ground(x + dx / 2, z + dz / 2) + (gb - ga) * 0.25);
    const bulge = Math.max(0, gm - (ga + gb) / 2), ya = ga + r * 0.8 + bulge * 0.5, yb = gb + r * 0.8 + bulge * 0.5;
    add(x, z, "log", (g) => log(g, [x - dx, ya, z - dz], [x + dx, yb, z + dz], r, hollow ? 8 : 7, col(hollow ? "biscuit" : "toasted"),
      hollow ? { hollow: true, ends: "biscuit" } : { segs: 3, ends: "caramelL" }));
  }
  { const nook = ribbons.find((r) => r.piece.side && !r.piece.niche); // (T136d: the side nook, not a lane niche)
    if (nook) {
      const a = nook.rb.pts[0], b = nook.rb.pts[nook.rb.pts.length - 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
      const y = nook.rb.segs[0].ya, end = { x: b.x + tx * 1.25, z: b.z + tz * 1.25 }, lat = { x: -tz, z: tx }; // (T142: 0.35 m further out: its ends reached into the lane)
      add(end.x, end.z, "log", (g) => {
        log(g, [end.x - lat.x * 2.2, y + 0.42, end.z - lat.z * 2.2], [end.x + lat.x * 2.2, y + 0.42, end.z + lat.z * 2.2], 0.42, 8, col("biscuit"), { hollow: true });
        log(g, [end.x - lat.x * 1.5 + tx * 0.2, y + 1.08, end.z - lat.z * 1.5 + tz * 0.2], [end.x + lat.x * 1.6 + tx * 0.2, y + 1.08, end.z + lat.z * 1.6 + tz * 0.2], 0.36, 7, col("toasted"), { segs: 3, ends: "caramelL" }); // (T142: sunk into the lower log: it rests on it)
      });
    } }

  // -- the grotto: rock-candy crystal walls along both sides (low over the overlook's outer side), clusters on top --
  const overlook = (q) => { const d = plan.mapOf(closestOnRail(plan.rail, q).t); return d >= 338 && d <= 354; };
  const wallCaps = [];
  const wallAt = (x, z, yPath, tall, seed) => {
    if (wallCaps.some((w) => Math.hypot(w.x - x, w.z - z) < 0.6)) return; // (T142: one wall per spot: the ledge rows met the path rows on the same spots)
    const r0 = rng(seed), cc = CRYSTAL_COLS[Math.floor(r0() * CRYSTAL_COLS.length)];
    // T142: never wider than its distance to the nearest walkable edge (the hexagon's corners reached 0.3 m into the path)
    const h = tall ? 0.7 + r0() * 1.1 : 0.4 + r0() * 0.3, rot = r0() * 60, r = Math.min(RB.crystal.r * (0.9 + r0() * 0.25), plan.edgeDist(x, z, 6) - 0.06);
    let capY = 0; // (neighbouring skirts' caps at different heights: no shared plane)
    while (wallCaps.some((w) => Math.hypot(w.x - x, w.z - z) < (w.r + r) * 1.1 && Math.abs(w.y - (Math.max(RB.plainY + 0.4, yPath - 0.7) + capY)) < 0.008)) capY += 0.009;
    wallCaps.push({ x, z, r, y: Math.max(RB.plainY + 0.4, yPath - 0.7) + capY });
    const tips = [];
    for (let k = 0; k < (tall ? 2 : 1); k++) tips.push([x + (r0() - 0.5) * r * 0.6, z + (r0() - 0.5) * r * 0.6, tall ? 0.28 + r0() * 0.34 : 0.2 + r0() * 0.15, tall ? 0.9 + r0() * (k ? 1.4 : 2.6) : 0.4 + r0() * 0.4, CRYSTAL_COLS[Math.floor(r0() * CRYSTAL_COLS.length)], r0() * 60, [(r0() - 0.5) * 0.5, (r0() - 0.5) * 0.5]]);
    const rock = ["lavB", "stone", "lavB", "meadow"][Math.floor(r0() * 4)];
    add(x, z, "crystalWall", (g) => {
      // the rock-candy ridge: a broad pale skirt from the plain up to just under the path, then the crystal body (so from outside it reads as
      // a rocky ridge with crystals on top, not a palisade)
      const skirtTop = Math.max(RB.plainY + 0.4, yPath - 0.7) + capY;
      // T142: the skirt is the body's own hexagon (it was turned 30 degrees: the body's corners hung out over it) and capped; its foot reaches
      // the drawn ground under its wide base
      const foot = Math.min(RB.plainY - 0.4, facetLow(ground, x, z, r * 1.75) - 0.15);
      frustum(g, x, z, r * 1.75, r * 1.06, foot, skirtTop, 6, col(rock), { rot, top: col(rock) });
      frustum(g, x, z, r, r * 0.94, skirtTop - 0.05, yPath + h, 6, col(cc[0]), { top: col(cc[1]), rot });
      for (const [tx, tz, tr, th, tc, trot, lean] of tips) crystal(g, tx, tz, tr, yPath + h - 0.1, yPath + h + th, tc[0], tc[1], trot, lean, 5);
    });
  };
  for (const { rb, list } of ribbons) {
    for (let s = 0.6; s < rb.length; s += RB.crystal.step) {
      const q = ribbonPointAt(rb, s), d = closestOnRail(plan.rail, q).t;
      if (plan.zoneAt(d) !== "grotto") continue;
      for (const side of [1, -1]) {
        if (ribbonEdgeOpen(rb, s, side)) continue;
        const off = rb.hw + RB.crystal.off, x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
        if (walk(x, z, q.y) || stairs.some((b) => inBlock(b, x, z, RB.crystal.r * 0.7))) continue;
        const outer = overlook(q) && side === -1; // the overlook turns left: its outer side is the right
        wallAt(x, z, q.y, !outer, Math.round(q.x * 31 + q.z * 17 + side * 5));
      }
    }
  }
  for (const b of stairs) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), top = b.y + b.h / 2;
    for (let lz = -b.d / 2 + 0.8; lz <= b.d / 2; lz += RB.crystal.step) {
      for (const side of [1, -1]) {
        const lx = side * (b.w / 2 + RB.crystal.off + 0.3), x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
        if (stairs.some((o) => o !== b && inBlock(o, x, z, 0.4)) || walk(x, z, top)) continue;
        wallAt(x, z, top, true, Math.round(x * 13 + z * 29));
      }
    }
  }
  { // the grotto mouth: an arch of rock candy over the start of the first flight
    const b = stairs[0];
    if (b) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lz = -b.d / 2 - 0.6, y = b.y + b.h / 2;
      const at = (lx) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
      add(...at(0), "arch", (g) => {
        for (const f of [-1, 1]) { const [x, z] = at(f * (b.w / 2 + 1.4)); crystal(g, x, z, 1.1, RB.plainY, y + 6.2, "lav", "lavB", 15); crystal(g, x + 0.6, z + 0.4, 0.6, y - 0.5, y + 3.2, "cyan", "marsh", 40, [0.3, 0.2]); }
        const [x0, z0] = at(-(b.w / 2 + 1.4)), [x1, z1] = at(b.w / 2 + 1.4);
        stick(g, [x0, y + 5.6, z0], [x1, y + 5.6, z1], 1.0, col("meadow"), 6);
        for (let k = 1; k < 6; k++) { const f = k / 6, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; crystal(g, x, z, 0.32, y + 5.2, y + 6.6 + (k % 2) * 0.6, k % 2 ? "cyan" : "lavB", "marsh", k * 20); }
      });
    }
  }
  { // the waterfall: a toasted caramel cliff, the falling sheet (glaze, flowing down), the pool and its foam ring
    const F = fall, fx = Math.sin(F.yaw), fz = Math.cos(F.yaw), sx = Math.cos(F.yaw), sz = -Math.sin(F.yaw); // f = toward the overlook, s = across
    add(F.x, F.z, "waterfall", (g, gl) => {
      // the cliff behind the falls: a stepped ridge of layered caramel-cake blocks (crust / toasted, light-caramel seams), caramel drips over
      // each block's front edge, rock-candy crystals along the top; the middle block (the falls' lip) is the tallest. Every front face stays
      // 0.25 m or more behind the sheet.
      const BLOCKS = [[-2, 3.6, 4.2, 0.2], [-1, 1.2, 3.6, -0.1], [0, 0, 4.6, 0], [1, 1.6, 3.6, 0.12], [2, 4.2, 4.0, -0.15]]; // [slot, height below the lip, width, turn]
      for (const [f, drop, w, turn] of BLOCKS) {
        const top = F.top - drop, cx = F.x - fx * 2.6 + sx * f * 3.9, cz = F.z - fz * 2.6 + sz * f * 3.9;
        const bands = [[RB.plainY - 0.5, top * 0.32, "crust"], [top * 0.32, top * 0.32 + 0.6, "caramelL"], [top * 0.32 + 0.6, top * 0.68, "toasted"], [top * 0.68, top * 0.68 + 0.6, "caramelL"], [top * 0.68 + 0.6, top, "crust"]];
        for (const [y0, y1, cc] of bands) box(g, cx, (y0 + y1) / 2, cz, w, y1 - y0, 4, F.yaw + turn, col(cc), { top: col("biscuit"), noBottom: true });
        const c = Math.cos(F.yaw + turn), sn = Math.sin(F.yaw + turn), fr = [Math.sin(F.yaw + turn), 0, Math.cos(F.yaw + turn)];
        const e0 = [cx - c * (w / 2) + fr[0] * 1.98, cz + sn * (w / 2) + fr[2] * 1.98], e1 = [cx + c * (w / 2) + fr[0] * 1.98, cz - sn * (w / 2) + fr[2] * 1.98]; // (T142: the drips on the face, not 4 cm in front of it)
        if (f) drips(g, e0, e1, top, 4, 0.9, col("caramel"), fr);
        for (let k = 0; k < 2; k++) crystal(g, cx + c * (k - 0.5) * w * 0.5, cz - sn * (k - 0.5) * w * 0.5, 0.45, top - 0.2, top + 1.1 + k * 0.6, CRYSTAL_COLS[(f + k + 9) % 6][0], "marsh", f * 25 + k * 40);
      }
      // the sheet: from the cliff lip down to the pool, u runs down the fall
      const N = 6, top = F.top - 0.3, bot = F.pool + 0.02, hw = F.w / 2;
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N, y0 = top + (bot - top) * t0, y1 = top + (bot - top) * t1, o0 = -0.3 + 1.0 * t0 * t0, o1 = -0.3 + 1.0 * t1 * t1;
        const P = (f, o, y) => [F.x + sx * f + fx * o, y, F.z + sz * f + fz * o];
        const u0 = -(top - y0) * RB.flow.k.fall, u1 = -(top - y1) * RB.flow.k.fall, va = -hw * 0.25, vb = hw * 0.25;
        gq(gl, P(-hw, o0, y0), P(hw, o0, y0), P(hw, o1, y1), P(-hw, o1, y1), [[u0, va], [u0, vb], [u1, vb], [u1, va]], k % 2 ? "caramel" : "caramelL", [fx, 0.2, fz]);
      }
      // the pool
      const ctr = [F.x + fx * 2, F.pool, F.z + fz * 2], n = 18;
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, P = (a, r) => [ctr[0] + Math.cos(a) * r, F.pool, ctr[2] + Math.sin(a) * r];
        gl.uvAt = (q) => [-Math.hypot(q[0] - ctr[0], q[2] - ctr[2]) * RB.flow.k.pool, Math.atan2(q[2] - ctr[2], q[0] - ctr[0]) * 0.8]; tri(gl, ctr, P(a0, F.poolR), P(a1, F.poolR), col("caramel"), UP); gl.uvAt = null;
        const fA = P(a0, 1.2), fB = P(a1, 1.2), fC = P(a1, 1.9), fD = P(a0, 1.9);
        if (k % 2 === 0) quad(g, [fA[0] - fx * 2 + fx * 0.6, F.pool + 0.03, fA[2] - fz * 2 + fz * 0.6], [fB[0] - fx * 2 + fx * 0.6, F.pool + 0.03, fB[2] - fz * 2 + fz * 0.6], [fC[0] - fx * 2 + fx * 0.6, F.pool + 0.03, fC[2] - fz * 2 + fz * 0.6], [fD[0] - fx * 2 + fx * 0.6, F.pool + 0.03, fD[2] - fz * 2 + fz * 0.6], col("frost"), UP);
        const a2 = P(a0, F.poolR + 0.3), b2 = P(a1, F.poolR + 0.3);
        box(g, (a2[0] + b2[0]) / 2, F.pool - 0.1, (a2[2] + b2[2]) / 2, 0.6, 0.8, Math.hypot(b2[0] - a2[0], b2[2] - a2[2]) + 0.1, Math.atan2(b2[0] - a2[0], b2[2] - a2[2]), col("toasted"), { top: col("biscuit"), noBottom: true });
      }
    });
  }

  // -- the start arch (the gate back to the hub) and the key's pedestal --
  { const q = ribbonPointAt(ribbons[0].rb, 0), lx = -q.tz, lz = q.tx, bx = q.x - q.tx * 1.6, bz = q.z - q.tz * 1.6, yaw = Math.atan2(q.tx, q.tz);
    add(bx, bz, "arch", (g) => {
      for (const f of [-1, 1]) {
        const x = bx + lx * f * 4.1, z = bz + lz * f * 4.1;
        box(g, x, q.y + 1.5, z, 1.0, 3.8, 1.0, yaw, col("waferTan"), { top: col("wafer") });
        ball(g, x, q.y + 3.75, z, 0.42, 8, col("straw"));
      }
      box(g, bx, q.y + 3.35, bz, 9.4, 0.5, 0.9, yaw, col("straw"), { top: col("meadow") });
      for (let k = -4; k <= 4; k++) ball(g, bx + lx * k * 1.0, q.y + 3.05, bz + lz * k * 1.0, 0.16, 6, col(["cherry", "mint", "lemon"][(k + 9) % 3]));
    }); }
  if (stage.goal && stage.key) {
    const sp = keySpot(stage.goal, stage.key);
    add(sp.x, sp.z, "pedestal", (g) => {
      frustum(g, sp.x, sp.z, 0.95, 0.85, sp.floor - 0.02, sp.floor + 0.07, 12, col("toasted"), { top: col("caramelL") });
      frustum(g, sp.x, sp.z, 0.6, 0.55, sp.floor + 0.07, sp.floor + 0.11, 12, col("frost"), { top: col("caramel") });
    });
  }
  return items;
}

const nearestIdx = (pts, s) => { let lo = 0, hi = pts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].s < s) lo = m + 1; else hi = m; } return lo; };
function inBlock(b, x, z, pad) { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return Math.abs(dx * c - dz * s) <= b.w / 2 + pad && Math.abs(dx * s + dz * c) <= b.d / 2 + pad; }
function inAnyWater(plan, x, z, pad) { return plan.waters.some((w) => { const n = nearestOnLine(w, x, z); return n.d < n.hw + pad; }); }
function otherWaterCovers(plan, w, x, z) { return plan.waters.some((o) => o !== w && (() => { const n = nearestOnLine(o, x, z); return n.d < n.hw + 0.4; })()); }

// ---- T142: the drawn ground (the cell's facets: what the player sees; props stand on it, not on the smooth groundAt) ----
// facet size by how near the cell comes to the path or the water: ~4 m near (banks, curbs), 7.5 m in the middle distance, 15 m far out
function groundGrid(plan, key) {
  if (!plan.grids) plan.grids = new Map();
  let gr = plan.grids.get(key);
  if (gr) return gr;
  const [ci, cj] = key.split(",").map(Number), x0 = ci * RB.cell, z0 = cj * RB.cell;
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const h = groundAt(plan, x0 + (a * RB.cell) / 4, z0 + (b * RB.cell) / 4); near = Math.min(near, h.e, h.u); }
  const n = near < 12 ? RB.grid[0] : near < 45 ? RB.grid[1] : RB.grid[2], G = RB.cell / n;
  const H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(groundAt(plan, x0 + i * G, z0 + j * G)); }
  gr = { x0, z0, n, G, H, h: (i, j) => H[i][j].y };
  plan.grids.set(key, gr);
  return gr;
}
/** T142: the height of the drawn ground facet at (x, z). */
export function drawnGroundAt(plan, x, z) { return facetY(groundGrid(plan, cellKey(x, z)), x, z); }

// ---- one cell: its ground facets and its items ----
export function buildRiverbankCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts); // T136c: recv = opaque tiles that receive Mikoy's shadow; sugar = the glossy island / stones
  if (!cell) return { opaque, glaze, recv, sugar, tris: 0 };
  // the ground (heights shared along cell borders: the same function on the same grid). A cell far from the path and the water gets
  // 2x coarser facets (its corners and centre are > 24 m from both).
  opaque.part = "ground";
  const { x0, z0, n, G, H } = groundGrid(plan, key); // T142: shared with drawnGroundAt (props stand on these facets)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const P = (a, b) => [x0 + (i + a) * G, H[i + a][j + b].y, z0 + (j + b) * G];
    const hs = [H[i][j], H[i + 1][j], H[i][j + 1], H[i + 1][j + 1]];
    if (hs.every((h) => h.e < -1.2)) continue; // under a path: never seen
    const cx = x0 + (i + 0.5) * G, cz = z0 + (j + 0.5) * G, nz = noise2(cx / 16, cz / 16, 11), u = Math.min(...hs.map((h) => h.u)), y = Math.max(...hs.map((h) => h.y));
    const e = Math.min(...hs.map((h) => h.e));
    const pick = (salt) => {
      if (y < RB.waterY + 0.04) return "crust";     // the river bed (under the caramel)
      if (u < 1.6) return "toasted";                 // the wet bank
      const r = hash2(Math.floor(cx * 3) + salt, Math.floor(cz * 3), 5);
      if (y > RB.plainY + 2.6) return nz > 0.6 ? (r < 0.5 ? "caramelL" : "biscuit") : r < 0.2 ? "waferL" : "biscuit"; // the dunes
      const base = nz > 0.62 && u > 14 ? "caramelL" : nz < 0.34 || u < 9 ? "waferL" : "biscuit"; // pale beside the water: the amber caramel reads
      return r < 0.12 ? (e < 8 || u < 14 ? "waferL" : "caramelL") : base;
    };
    tri(opaque, P(0, 0), P(1, 0), P(1, 1), col(pick(0)), UP);
    tri(opaque, P(0, 0), P(1, 1), P(0, 1), col(pick(1)), UP);
  }
  if (n < RB.grid[0]) { // a coarser cell: a 1 m skirt down its borders hides the slits where a finer neighbour's border bends
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([i, 0, i + 1, 0, [0, 0, -1]], [i, n, i + 1, n, [0, 0, 1]], [0, i, 0, i + 1, [-1, 0, 0]], [n, i, n, i + 1, [1, 0, 0]]);
    for (const [i0, j0, i1, j1, out] of ring) {
      const a = [x0 + i0 * G, H[i0][j0].y, z0 + j0 * G], b = [x0 + i1 * G, H[i1][j1].y, z0 + j1 * G];
      quad(opaque, a, b, [b[0], b[1] - 1, b[2]], [a[0], a[1] - 1, a[2]], col("biscuit"), out);
    }
  }
  opaque.part = "items";
  for (const it of cell.items) { opaque.part = it.kind; glaze.part = it.kind; recv.part = it.kind; sugar.part = it.kind; it.build(opaque, glaze, it.kind === "wafer" || it.kind === "waferLip" || it.kind === "pillar" ? recv : it.kind === "macaron" ? sugar : null); }
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length) / 3;
  return { opaque, glaze, recv, sugar, tris, counts };
}
