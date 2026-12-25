// T133: the Dessert Town hub (`"kind": "hub"`, public/stages/candy.json). Pure: no Babylon, no DOM, testable in Node.
// assembleHub(json) turns the `hub` block of the stage file (defaults below) into the stage shape the game already uses
// ({ pieces, rail, spawn, killY, checkpoints: [], goal: null, ... }) plus `spawns`, `bounds` (the clamp) and `hub` (the ride defs
// and the landmarks that hubGeo.js draws and logic/hubRides.js moves).
//
// World axes: x = east, z = north, y = up; metres. Bearings (degrees) are measured from +x toward +z: polar(r, b) = (r cos b, r sin b).
// A yaw (radians, like Babylon rotation.y) faces along (sin yaw, cos yaw).
//
// Collision uses the usual pieces (collision.js): a regular n-gon tier is n / 2 oboxes through the centre (each spans two opposite faces:
// 2 x inradius long, one side length wide); their union is exactly the polygon. Tops are walkable, sides are solid. Height links:
//   Tier 1 (y 0)  -> Tier 2 (y 12): the Jelly Bounce Drum (scripted arc) onto the Chocolate-Bar Drawbridge (a ramp up to the rim);
//   Tier 2 -> Tier 3 (y 28): the Sundae Lift (a moving platform in its shaft, driven by logic/hubRides.js);
//   Tier 2 -> Tier 1: the Syrup Spiral Slide (scripted ride; its low end is a trough no one walks up, and a short walkable run-out).
// The edge of the hub is a clamp (clampToHub): Tier 1's circle, the bridge corridor and the portal pad. Tier edges are physics: a fall from
// Tier 2 or 3 lands on the tier below; a fall off Tier 1 or the bridge goes below killY and comes back on safe ground (no heart lost).
import { gatePieces } from "../../logic/gate.js";

const DEG = Math.PI / 180;
export const polar = (r, deg) => ({ x: r * Math.cos(deg * DEG), z: r * Math.sin(deg * DEG) });
export const bearingOf = (x, z) => Math.atan2(z, x) / DEG;
// T142b: the drum's macaron step: two stacked macarons out along the step's bearing (`at` m from the drum's centre to the macaron's centre,
// radius r, bottom y0, top): the upper one tucked against the drum, the lower one under it and out on the floor
export const MACARON_STACK = [{ at: 2.75, r: 0.75, y0: 0, top: 0.12 }, { at: 2.3, r: 0.55, y0: 0.12, top: 0.24 }];
export const GATE_SINK = 0.72; // the hub gates stand sunk into the floor: both base slabs are hidden, the pillars and the arch stand on the tier floor

// Defaults (candy.json "hub" may override any top-level key with a whole object).
export const HUB_DEFAULTS = {
  tier1: { r: 32, n: 8, rot: 22.5, top: 0, bottom: -2.5 },
  tier2: { r: 20, n: 12, rot: 15, top: 12, bottom: 0 },
  tier3: { r: 12, n: 12, rot: 15, top: 28, bottom: 12 },
  cherry: { x: 0, y: 28, z: 1.0, r: 2.2, h: 3.4 },
  portal: { x: 0, z: -54.0, r: 4.4, top: 0, bottom: -2.5, archZ: -54.4, spawnZ: -51.6 },
  bridge: { z0: -50.0, z1: -30.6, segs: 10, crest: 3.4, w: 4.4, guard: 0.3 },
  // T134e: the chocolate river: from a waterfall in the west (falls.s m along the path: the cliff face) under the bridge, out east past the
  // land's edge; w = mean width (the old stream's), wVar = its sway, rapids = narrows (m of arc from the bridge); hubLand.js riverOf
  stream: { y: -2.5, w: 10.2, wVar: 1.1, rapids: [-64, 92], falls: { s: 24, lip: 14, w: 9, pool: 10, cliff: { w: 50, d: 28, h: 20 } },
    path: [[-112, 8], [-96, -6], [-82, -22], [-66, -40], [-46, -50], [-24, -45], [0, -40.5], [22, -44], [42, -55], [64, -64], [88, -63], [110, -51], [134, -40], [160, -38], [186, -45], [214, -54]] },
  arch: { z: -31.8, postX: 2.9 },
  drum: { x: -11.35, z: -22.28, r: 2.0, top: 0.35, step: { bearing: 0, depth: 1.0, w: 1.6 }},
  deck: { y0: 10, y1: 12, w: 2.8, lowS: -0.5, landIn: 0.6 },
  bounce: { apex: 11, back: 3.5, time: 1.1 },
  lift: { x: 13.72, z: -4.38, w: 2.4, y0: 12, y1: 29, cupR: 0.95, floorStep: 0.12, wall: 0.15, openH: 2.6 },
  slide: { b0: -60, b1: 85, r: 20.8, w: 1.3, y0: 12, y1: 0.3, runout: 10, startR: 18.0, time: 5 },
  gates: [
    { id: "S1", tier: 1, bearing: 191, r: 27.5 },
    { id: "S2", tier: 1, bearing: -11, r: 27.5 },
    { id: "S3", tier: 2, bearing: 149, r: 17.5 },
    { id: "S4", tier: 2, bearing: 31, r: 17.5 },
    { id: "S5", tier: 3, x: 0, z: 11.0, bearing: 90 },
  ],
  // T137f: a dessert sign post at every gate: `in` m in front of the gate's centre (toward the hub, along the spoke), `side` m to the side
  // (sides: +1 = the right as she walks up / -1 per gate). T146: right beside the gate's right-hand pillar (the name plate beside a door):
  // 2.7 m out (the pillar's outer face is at 1.55 m, the T137e glow band ends at 2.3 m, its motes at 1.95 m), 0.05 m in front of the
  // gate's centre line (the board stands just ahead of the pillar's front face, 0.225 m, clear of the glow's front plane at 0.11 m)
  signs: { in: 0.05, side: 2.7, sides: [1, 1, 1, 1, 1], h: 2.2 },
  pedestals: [
    { id: "T1", x: -25.2, y: 0, z: -12.4, r: 1.4, h: 1.6, label: "2" },
    { id: "T2", x: 10.8, y: 12, z: -12.8, r: 1.1, h: 1.4, label: "4" },
    { id: "T3", x: -6.4, y: 28, z: 5.2, r: 0.9, h: 1.2, label: "" },
  ],
  // T134: the plaza props on Tier 1 (bearing / r as the gates; the Grand Sundae Fountain, the swirl lollipop trees, the rim's scoop border
  // blocks with candy-cane posts at the octagon corners, and two plaza step blocks down from the rim at the S1 / S2 spokes)
  // T146: the key art's fountain (team/art/dessert-fountain-ref.jpg): basinR = the biscuit ring's outer reach (the whole fountain is drawn
  // to that size: FOUNTAIN / hubDecor.js FOUNT hold it at basinR 3.0); face = the bearing (from the fountain) of the key art's camera: the
  // strawberry and vanilla scoops sit side by side across it (strawberry on the left as seen from there). r 26.1 (T134: 25.8): the bigger
  // ring keeps 1 m off the slide chute's outer edge and stays inside the courtyard's rim
  fountain: { bearing: 38, r: 26.1, basinR: 3.4, face: -61 },
  trees: [
    { bearing: -72, r: 27.2 }, { bearing: -38, r: 27.4 }, { bearing: 12, r: 27.2 }, { bearing: 68, r: 27.2 },
    { bearing: 118, r: 26.6 }, { bearing: 158, r: 27.2 }, { bearing: 172, r: 22.9 },
  ],
  tree: { r: 0.4, h: 3.2, discY: 4.6, discR: 1.25, spin: 7 },
  border: { inset: 0.15, w: 1.8, d: 0.7, h: 0.6, cupR: 0.6, spacing: 4.9, margin: 2.2, gapBridge: 4.4, gapGate: 3.8, caneR: 0.2, caneH: 2.6, caneIn: 0.9 },
  steps: { gates: ["S1", "S2"], w: 4.4, depth: 0.85, drops: [0.34, 0.67] },
  // T154: the giant cotton-candy hot air balloon on Tier 3 (shown from story step 5): the basket's centre, its door's bearing (degrees, from
  // +x toward +z: the opening faces the elder and the Sundae Lift's gangplank). West-south-west of the cherry, clear of the elder, the lift,
  // the S5 gate and the key pedestal; seen to the left of the cherry from the portal / bridge and straight ahead from the gangplank.
  balloon: { x: -6.2, z: -4.2, door: 16 },
  killY: -2,
  clampR: 35,
};

const num = (v, d) => (Number.isFinite(v) ? v : d);
// T146: the Grand Sundae Fountain's solid shape (hubDecor.js draws it from the same numbers): a ring of chunky biscuit blocks round a low
// chocolate pool, the waffle cup with its scoops and drizzle cage in the middle. Every length here is for basinR 3.0 and scales with
// fountainScale(F) = basinR / 3.0 (the block tops, the gap and the pool's height do not: standing heights, her size).
//   ring: n blocks (their angular spans jittered by up to +-jit degrees, summing to 360), the inner face rIn m from the axis (+-rJit), each
//     d m deep (radially), its top at one of `tops` (neighbours differ by at most 0.1 m: she walks round the rim on them), gap m between
//     two blocks (the same at the inner and the outer face: the blocks are trapezoids); each block's collider is three oboxes, top = the drawn
//     top (the T138b standing rule): the core (the inner face's width, the block's depth) and one thin box along each slanted side (covering
//     the sliver between the core and that side; its ends reach at most ~2 cm past the block's inner / outer face);
//   column: the solid round the cup, its scoops and the four drizzle streams (r covers the streams' landing crowns), its top out of her jump
//     from a rim block (0.44 + 1.6 m) so she never stands up there among the scoops;
//   pool: the chocolate's surface (0.015 m over the courtyard floor: she wades in it, her feet on the floor) out to under the blocks.
export const fountainScale = (F) => (F && Number.isFinite(F.basinR) ? F.basinR / 3.0 : 1);
export const FOUNTAIN = {
  ring: { n: 16, rIn: 2.32, rJit: 0.03, d: [0.56, 0.63], tops: [0.36, 0.44, 0.39, 0.43, 0.35, 0.42, 0.38, 0.44], gap: 0.08, jit: 3.5, seed: 146 },
  column: { r: 1.22, top: 2.65 },
  pool: { y: 0.015 },
};
/** T146: the biscuit blocks of the fountain's ring (pure): [{ i, x, z, yaw, w, d, top, rIn, rOut, a (axis bearing, deg), corners: [[x, z] x 4]
 *  (inner, outer, outer, inner: counter-clockwise in the (x, z) plane), boxes: [{ x, z, w, d, yaw }] (the colliders' footprints: the core,
 *  the two side slivers), tone (0 light, 1 toasted) }]. F = { x, z, face, basinR }. */
export function fountainRing(F) {
  const R = FOUNTAIN.ring, n = R.n, k = fountainScale(F);
  let seed = R.seed;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const spans = Array.from({ length: n }, () => 360 / n + (rnd() * 2 - 1) * R.jit), sum = spans.reduce((a, b) => a + b, 0);
  const out = [];
  let a0 = F.face !== undefined ? F.face + 360 / n / 2 : 0;
  for (let i = 0; i < n; i++) {
    const span = (spans[i] * 360) / sum, a = a0 + span / 2, hs = (span / 2) * DEG; a0 += span;
    const rIn = (R.rIn + (rnd() * 2 - 1) * R.rJit) * k, top = R.tops[i % R.tops.length];
    let rOut = rIn + (R.d[0] + rnd() * (R.d[1] - R.d[0])) * k;
    for (let it = 0; it < 3; it++) rOut = Math.min(rOut, (F.basinR || 3) * 0.997 * Math.cos(hs - R.gap / 2 / rOut)); // (its outer corners stay inside basinR)
    const d = rOut - rIn;
    const u = polar(1, a), t = { x: -u.z, z: u.x }; // the axis (outward) and the tangent (counter-clockwise)
    const li = rIn * Math.tan(hs - R.gap / 2 / rIn), lo = rOut * Math.tan(hs - R.gap / 2 / rOut); // half widths at the inner / outer face
    const P = (r, l) => [F.x + u.x * r + t.x * l, F.z + u.z * r + t.z * l];
    const corners = [P(rIn, -li), P(rOut, -lo), P(rOut, lo), P(rIn, li)];
    const c = P((rIn + rOut) / 2, 0), yaw = Math.atan2(u.x, u.z);
    const boxes = [{ x: c[0], z: c[1], w: 2 * li, d, yaw }];
    for (const sd of [-1, 1]) { // the slanted side: a box along it, (lo - li) + 1 cm thick, reaching inward over the core's edge
      const A = P(rIn, sd * li), Bq = P(rOut, sd * lo), ex = Bq[0] - A[0], ez = Bq[1] - A[1], L = Math.hypot(ex, ez), th = lo - li + 0.01;
      const nIn = { x: -t.x * sd, z: -t.z * sd }; // toward the block's axis (about: the side is a few degrees off the axis)
      boxes.push({ x: (A[0] + Bq[0]) / 2 + nIn.x * th / 2, z: (A[1] + Bq[1]) / 2 + nIn.z * th / 2, w: th, d: L, yaw: Math.atan2(ex / L, ez / L) });
    }
    out.push({ i, x: c[0], z: c[1], yaw, w: li + lo, d, top, rIn, rOut, a, corners, boxes, tone: i % 3 === 1 ? 1 : 0 });
  }
  return out;
}
// T144: the slide's joins to the cake (the canopy deck and the bank against the drum): degrees of deck behind the chute's top (it runs down
// the chute until the bank's top comes down to the Tier 2 top: the bank starts there, flush), the bank's top over the chute, its boxes'
// length (degrees) and their tops under the drawn top, the walk-on ramps' edge in from the chute's inner edge (her centre over the chute's
// edge is on the chute: the T134d surface rule), the narrowest top that gets a walk-on ramp, the deck's slab, the canopy posts
export const SLIDE_JOIN = { deckBack: 4, bankTop: 0.45, boxStep: 0.5, boxUnder: 0.05, rampIn: 0.25, minW: 0.12, deckIn: 0.3, deckSink: 0.009, deckH: 0.6, postOff: 0.9, postR: 0.14, plinth: 1.55, postH: 2.4 }; // (the posts' collider covers their plinth: kit.js canePost, t x 1.55)

// T154: the giant hot air balloon (balloonGeo.js draws it from these numbers; balloon.js makes the meshes). Lengths in metres, bearings in
// degrees RELATIVE TO THE DOOR (0 = the middle of the opening), heights over the Tier 3 top.
//   basket: a strawberry cheesecake ring of n flat segments (20 degrees each); `gap` of them are left out round the door (3 = 60 degrees: a
//     1.2 m opening, she is 0.7 m wide). ro / ri = the cheesecake wall's outer / inner apothem, h = the rim's top (glaze included), crust = the
//     graham-cracker band at the foot (crustOut m proud of the wall), glazeH = the glaze cap (over = its overhang past both faces), floor = the
//     crumb floor inside (0.025 m proud: she walks on the tier top under it, the T142 standing rule), sink = the foot under the tier top;
//   berries: one whole strawberry on the rim over the middle of every wall segment (r, centre `lift` over the rim top: sunk in the glaze);
//   ropes: the 4 candy-cane load ropes from the rim (at segment corners, between berries; their feet `sink` m into the rim) up to the mouth ring;
//   envelope: the mouth `mouthY` over the tier top, `h` tall, R = the widest radius (7-9 m wide with its tufts), mouthR = the mouth ring;
//   moor: 3 mooring ropes from the wall's outer face (attachY) to candy pegs `out` m from the basket's centre (peg stick + gumdrop knob);
//     colliders: the peg (a disc round its knob) and 2 low boxes under each rope (she cannot walk through a rope);
//   sway: the envelope's calm sway about the rim's centre (deg, two slow periods) and breath (y scale); the basket never moves;
//   use: the interact reach round the basket's centre (inside it or next to it).
export const BALLOON = {
  basket: { n: 18, gap: 3, ro: 1.5, ri: 1.22, h: 1.1, crust: 0.3, crustOut: 0.035, glazeH: 0.1, over: 0.018, floor: 0.025, sink: 0.02 },
  berries: { r: 0.13, lift: 0.055 },
  ropes: { at: [70, 150, -150, -70], r: 0.045, sink: 0.06 },
  envelope: { mouthY: 3.4, h: 10, R: 4.0, mouthR: 1.0, ringT: 0.09 },
  moor: { at: [100, 180, -100], out: 2.4, attachY: 0.86, pegH: 0.3, pegT: 0.1, knobR: 0.11, ropeR: 0.04, boxW: 0.16 },
  sway: { deg: 1.2, tx: 9.5, tz: 12.5, breathe: 0.006, tb: 6.5 },
  use: { r: 2.6, dy: 1.3 },
};
const segBox = (bx, bz, y0, y1, beta, rIn, rOut, w, tag) => { // an obox whose local z runs outward along bearing beta (local x = the tangent)
  const u = polar((rIn + rOut) / 2, beta);
  return { type: "obox", x: bx + u.x, z: bz + u.z, y: (y0 + y1) / 2, h: y1 - y0, w, d: rOut - rIn, yaw: Math.atan2(Math.cos(beta * DEG), Math.sin(beta * DEG)), tag };
};
/** T154: the balloon's plan (pure) from hub.balloon { x, z, door } on the Tier 3 top: { x, z, y (the tier top), door, segs (the wall segments:
 *  { k, bearing (world, its middle), b0, b1 }), wallAt (relative bearings of the wall segments' middles), pieces (the colliders, only in the world
 *  from story step 5: main.js), keepOff (pieces + the basket's floor: the Tier 3 floor bits keep off it, hubDecor.js), pegs, moors ({ a, b }:
 *  the mooring ropes' ends, world), ropeFeet (the load ropes' feet, world), pivot (the envelope's sway pivot: the rim's centre), use }, or null. */
export function balloonPlan(H) {
  const B = H.balloon;
  if (!B || !Number.isFinite(B.x) || !Number.isFinite(B.z)) return null;
  const K = BALLOON.basket, M = BALLOON.moor, door = num(B.door, 0), y = H.tier3.top;
  const step = 360 / K.n, half = (K.gap - 1) / 2; // segment k's middle at door + k * step (k = 0 is the door's middle)
  const segs = [];
  for (let k = 0; k < K.n; k++) {
    const rel = ((k + K.n / 2) % K.n) - K.n / 2; // -9 .. 8
    if (Math.abs(rel) <= half) continue; // the door
    const mid = door + rel * step;
    segs.push({ k, rel: rel * step, bearing: mid, b0: mid - step / 2, b1: mid + step / 2 });
  }
  const roC = K.ro + K.crustOut, tan = Math.tan((step / 2) * DEG);
  const pieces = segs.map((s) => segBox(B.x, B.z, y, y + K.h, s.bearing, K.ri, roC, 2 * roC * tan + 0.01, "balloon-wall"));
  const pegs = [], moors = [];
  for (const rel of M.at) {
    const b = door + rel, u = polar(1, b);
    const peg = { x: B.x + u.x * M.out, z: B.z + u.z * M.out, y, top: y + M.pegH, knob: { x: B.x + u.x * M.out, y: y + M.pegH + M.knobR * 0.55, z: B.z + u.z * M.out, r: M.knobR }, bearing: b };
    pegs.push(peg);
    const rA = K.ro - 0.06; // the rope's end inside the wall (under the glaze drips' reach), its other end in the knob
    const a = [B.x + u.x * rA, y + M.attachY, B.z + u.z * rA], e = [peg.knob.x, peg.knob.y, peg.knob.z];
    moors.push({ a, b: e, bearing: b });
    pieces.push({ type: "disc", x: peg.x, z: peg.z, r: M.knobR + 0.01, y: y + (M.pegH + M.knobR * 1.55) / 2, h: M.pegH + M.knobR * 1.55, tag: "balloon-peg" });
    const ropeY = (r) => a[1] + ((e[1] - a[1]) * (r - rA)) / (M.out - rA); // the rope's height at r m from the basket's centre
    const rMid = (roC + M.out - M.knobR) / 2;
    pieces.push(segBox(B.x, B.z, y, ropeY(roC) + M.ropeR, b, roC - 0.01, rMid, M.boxW, "balloon-rope"));
    pieces.push(segBox(B.x, B.z, y, ropeY(rMid) + M.ropeR, b, rMid, M.out - M.knobR + 0.02, M.boxW, "balloon-rope"));
  }
  const RS = BALLOON.ropes, rimR = (K.ri + K.ro) / 2;
  const ropeFeet = RS.at.map((rel) => { const u = polar(rimR, door + rel); return [B.x + u.x, y + K.h - RS.sink, B.z + u.z]; });
  const keepOff = [{ type: "disc", x: B.x, z: B.z, r: roC + 0.15, y: y + K.h / 2, h: K.h, tag: "balloon-floor" }, ...pieces];
  return {
    x: B.x, z: B.z, y, door, segs, pieces, keepOff, pegs, moors, ropeFeet, rimR, roC,
    pivot: { x: B.x, y: y + K.h, z: B.z }, use: { ...BALLOON.use },
  };
}
/** T154: is she at the balloon (inside the basket or next to it, on its level)? b = hub.balloon. */
export function atBalloon(b, feet) {
  return !!b && Math.hypot(feet.x - b.x, feet.z - b.z) < b.use.r && Math.abs(feet.y - b.y) < b.use.dy;
}

/** Vertices [[x, z], ...] of a regular n-gon of circumradius r, the first vertex at bearing rot (degrees), counter-clockwise. */
export function regularPoly(r, n, rot) {
  const out = [];
  for (let k = 0; k < n; k++) { const p = polar(r, rot + (k * 360) / n); out.push([p.x, p.z]); }
  return out;
}
export const inradius = (t) => t.r * Math.cos(Math.PI / t.n);

/** The n / 2 oboxes whose union is the regular polygon (vertices at rot + k * 360 / n), from y0 to y1. */
export function polyBoxes(t, y0, y1, tag) {
  const a = inradius(t), side = 2 * t.r * Math.sin(Math.PI / t.n), step = 360 / t.n;
  const out = [];
  for (let k = 0; k < t.n / 2; k++) {
    const b = (t.rot + step / 2 + k * step) * DEG; // a face normal
    out.push({ type: "obox", x: 0, z: 0, y: (y0 + y1) / 2, h: y1 - y0, w: 2 * a, d: side, yaw: -b, tag });
  }
  return out;
}

/** T144: the radius of the regular polygon's edge along bearing b (degrees): its inradius over the cosine of the angle to the nearest face normal. */
export function tierEdgeR(t, b) {
  const step = 360 / t.n, off = t.rot + step / 2;
  const d = (((b - off) % step) + step + step / 2) % step - step / 2;
  return inradius(t) / Math.cos(d * DEG);
}

/** Signed distance from (x, z) to the regular polygon's edge (negative inside). */
export function polyEdgeDist(t, x, z) {
  const a = inradius(t), step = 360 / t.n;
  let best = -Infinity;
  for (let k = 0; k < t.n; k++) {
    const b = (t.rot + step / 2 + k * step) * DEG;
    best = Math.max(best, x * Math.cos(b) + z * Math.sin(b) - a);
  }
  return best;
}

const TOE = { run: 0.6, rise: 0.2 };
// Point at distance s along the deck axis (from the drum centre toward the Tier 2 wall) and its deck height.
function deckFrame(drum, deck, tier2) {
  const bC = bearingOf(drum.x, drum.z), step = 360 / tier2.n, off = tier2.rot + step / 2;
  const nb = Math.round((bC - off) / step) * step + off; // the drum faces this Tier 2 face (outward normal bearing)
  const o = polar(1, nb), n = { x: -o.x, z: -o.z }, lat = { x: n.z, z: -n.x };
  const sTop = drum.x * o.x + drum.z * o.z - inradius(tier2); // the Tier 2 rim along the axis
  // The deck is two ramps: the long bar, then a gentler "toe" (TOE.run m rising TOE.rise) onto the rim, so that her footprint reaching the
  // Tier 2 top is never more than collision.js's LEDGE (0.15 m) below it (a steeper ramp end would leave a step she cannot walk).
  const sKnee = sTop - TOE.run, yKnee = deck.y1 - TOE.rise, run = sTop - deck.lowS;
  const kA = (yKnee - deck.y0) / (sKnee - deck.lowS), kB = TOE.rise / TOE.run;
  const at = (s, t = 0) => ({ x: drum.x + n.x * s + lat.x * t, z: drum.z + n.z * s + lat.z * t });
  const yAt = (s) => (s <= sKnee ? deck.y0 + (s - deck.lowS) * kA : Math.min(deck.y1, yKnee + (s - sKnee) * kB));
  return { n, lat, sTop, sKnee, yKnee, run, at, yAt, slopeDeg: Math.atan(kA) / DEG, faceBearing: nb };
}

// Slide centreline height at bearing b (degrees, b0..b1 then the run-out).
function slideY(sl, b) {
  if (b <= sl.b1) return sl.y0 + ((b - sl.b0) / (sl.b1 - sl.b0)) * (sl.y1 - sl.y0);
  return Math.max(0, sl.y1 * (1 - (b - sl.b1) / sl.runout));
}

export function assembleHub(json) {
  const H = { ...HUB_DEFAULTS, ...((json && json.hub) || {}) };
  const pieces = [];
  const push = (p) => { pieces.push(p); return p; };
  const obox = (x, z, y0, y1, w, d, yaw, tag) => push({ type: "obox", x, z, y: (y0 + y1) / 2, h: y1 - y0, w, d, yaw, tag });

  // -- tiers --
  pieces.push(...polyBoxes(H.tier1, H.tier1.bottom, H.tier1.top, "tier1"));
  pieces.push(...polyBoxes(H.tier2, H.tier2.bottom, H.tier2.top, "tier2"));
  pieces.push(...polyBoxes(H.tier3, H.tier3.bottom, H.tier3.top, "tier3"));
  const ch = H.cherry;
  push({ type: "disc", x: ch.x, z: ch.z, r: ch.r, y: ch.y + ch.h / 2, h: ch.h, tag: "cherry" });

  // -- the south portal pad, the humped bridge, the threshold onto Tier 1, the welcome arch --
  const P = H.portal;
  push({ type: "disc", x: P.x, z: P.z, r: P.r, y: (P.top + P.bottom) / 2, h: P.top - P.bottom, tag: "portal-pad" });
  [-1, 1].forEach((sd) => obox(sd * 3, P.archZ, P.top, P.top + 3.6, 1.2, 1.2, 0, "portal-post"));
  const B = H.bridge;
  const bridgeY = (z) => { const t = (z - B.z0) / (B.z1 - B.z0); return t <= 0 || t >= 1 ? 0 : B.crest * Math.sin(Math.PI * t); };
  const bridgeSegs = [];
  for (let i = 0; i < B.segs; i++) {
    const za = B.z0 + ((B.z1 - B.z0) * i) / B.segs, zb = B.z0 + ((B.z1 - B.z0) * (i + 1)) / B.segs;
    const ya = bridgeY(za), yb = bridgeY(zb);
    // each ramp reaches 3 cm into its neighbours (no zero-width seam between two ramps)
    const ext = 0.03, k = (yb - ya) / (zb - za);
    push({ type: "ramp", from: { x: 0, y: ya - k * ext, z: za - ext }, to: { x: 0, y: yb + k * ext, z: zb + ext }, w: B.w, tag: "bridge" });
    bridgeSegs.push({ za, zb, ya, yb });
    for (const sd of [-1, 1]) { // low invisible edge guards (0.3 m over the deck)
      const lo = Math.min(ya, yb), hi = Math.max(ya, yb);
      obox(sd * (B.w / 2 + 0.1), (za + zb) / 2, lo - 0.6, hi + B.guard, 0.2, zb - za + 0.02, 0, "bridge-guard");
    }
  }
  const tier1In = inradius(H.tier1);
  // T134d: two flat landings close the joins: the portal pad's 12-gon edge to the first plank, and the last plank to the courtyard's edge
  // (the bridge ends 1 m short of the octagon: that strip was walkable but undrawn). hubGeo.js draws both as deck.
  const landings = [{ za: B.z0 - 0.7, zb: B.z0 }, { za: B.z1, zb: -tier1In + 0.05 }];
  landings.forEach((l) => push({ type: "ramp", from: { x: 0, y: 0, z: l.za - 0.03 }, to: { x: 0, y: 0, z: l.zb + 0.03 }, w: B.w, tag: "bridge-landing" }));
  obox(0, (B.z1 - 0.25 + -tier1In + 0.3) / 2, H.tier1.bottom, 0, B.w, Math.abs(-tier1In + 0.3 - (B.z1 - 0.25)), 0, "threshold");
  const A = H.arch;
  [-1, 1].forEach((sd) => obox(sd * A.postX, A.z, H.stream.y, 4.4, 1, 1, 0, "arch-post"));

  // -- the Jelly Bounce Drum, its macaron step, the Chocolate-Bar Drawbridge --
  const D = H.drum, DK = H.deck, T2 = H.tier2;
  push({ type: "disc", x: D.x, z: D.z, r: D.r, y: (D.top - 0.1) / 2, h: D.top + 0.1, tag: "drum" });
  const stepDir = polar(1, D.step.bearing);
  const stepA = { x: D.x + stepDir.x * (D.r + D.step.depth + 0.1), z: D.z + stepDir.z * (D.r + D.step.depth + 0.1) };
  const stepB = { x: D.x + stepDir.x * (D.r - 0.1), z: D.z + stepDir.z * (D.r - 0.1) };
  // T142b: the step is a stack of two flat macarons (drawn as they are: hubGeo.js), each a flat disc collider: 0.12 m, 0.24 m, then the drum
  // at 0.35 m: every rise under the collision's 0.15 m walk-on ledge, so she still walks up onto the drum (it was a ramp drawn as one flat
  // 0.175 m macaron: her feet sank 0.14 m into it at its outer edge and stood 0.14 m over it at the drum)
  const macarons = MACARON_STACK.map((m) => ({ x: D.x + stepDir.x * m.at, z: D.z + stepDir.z * m.at, r: m.r, y0: m.y0, top: m.top }));
  for (const m of macarons) push({ type: "disc", x: m.x, z: m.z, r: m.r, y: (m.top - 0.1) / 2, h: m.top + 0.1, tag: "macaron-step" });
  const F = deckFrame(D, DK, T2);
  const deckLow = F.at(DK.lowS), deckTop = F.at(F.sTop);
  const deckKnee = F.at(F.sKnee), ext = 0.03;
  const kneeA = F.at(F.sKnee + ext), kneeB = F.at(F.sKnee - ext);
  push({ type: "ramp", from: { x: deckLow.x, y: DK.y0, z: deckLow.z }, to: { x: kneeA.x, y: F.yAt(F.sKnee) + ext * Math.tan(F.slopeDeg * DEG), z: kneeA.z }, w: DK.w, tag: "deck" });
  push({ type: "ramp", from: { x: kneeB.x, y: F.yKnee - ext * (TOE.rise / TOE.run), z: kneeB.z }, to: { x: deckTop.x, y: DK.y1, z: deckTop.z }, w: DK.w, tag: "deck" });
  const deckYaw = Math.atan2(F.n.x, F.n.z); // obox yaw whose local z runs along the deck (local x = across)
  { // lip at the lower end, side guards (wafer-stick rails, 0.3 m over the deck)
    const lip = F.at(DK.lowS - 0.08);
    obox(lip.x, lip.z, DK.y0 - 0.6, DK.y0 + 0.3, DK.w + 0.4, 0.16, deckYaw, "deck-lip");
    const n = 3;
    for (let i = 0; i < n; i++) {
      const s0 = DK.lowS + (F.run * i) / n, s1 = DK.lowS + (F.run * (i + 1)) / n;
      for (const sd of [-1, 1]) {
        const c = F.at((s0 + s1) / 2, sd * (DK.w / 2 + 0.1));
        obox(c.x, c.z, F.yAt(s0) - 0.6, F.yAt(s1) + 0.3, 0.2, s1 - s0 + 0.02, deckYaw, "deck-guard");
      }
    }
  }
  const towers = [-1, 1].map((sd) => { const p = F.at(F.sTop + 0.7, sd * (DK.w / 2 + 0.75)); return { x: p.x, z: p.z, y: T2.top, r: 0.6, h: 2.4 }; });
  towers.forEach((t) => push({ type: "disc", x: t.x, z: t.z, r: t.r, y: t.y + t.h / 2, h: t.h, tag: "gumdrop-tower" }));
  const landS = DK.lowS + DK.landIn;
  const landP = F.at(landS);
  const ctrlP = F.at(-H.bounce.back);
  const bounce = {
    launch: { x: D.x, y: D.top, z: D.z }, land: { x: landP.x, y: F.yAt(landS), z: landP.z }, ctrl: { x: ctrlP.x, z: ctrlP.z },
    apex: H.bounce.apex, time: H.bounce.time, drumR: D.r,
  };

  // -- the Sundae Lift --
  const L = H.lift, hw = L.w / 2, wt = L.wall;
  const x0 = L.x - hw, x1 = L.x + hw, z0 = L.z - hw, z1 = L.z + hw, wallTop = L.y1 + 0.5;
  obox(L.x, z1 - wt / 2, L.y0, wallTop, L.w, wt, 0, "lift-wall");             // north (back)
  obox(x1 - wt / 2, L.z, L.y0, wallTop, wt, L.w, 0, "lift-wall");             // east
  obox(x0 + wt / 2, L.z, L.y0, H.tier3.top, wt, L.w, 0, "lift-wall");         // west: up to the gangplank (open above, toward Tier 3)
  obox(L.x, z0 + wt / 2, L.y0 + L.openH, wallTop, L.w, wt, 0, "lift-wall");   // south: the opening toward the Tier 2 walkway below it
  const cup = L.cupR * 2;
  const bottomTop = L.y0 + L.floorStep, topTop = H.tier3.top;
  const mover = { from: { x: L.x, y: bottomTop, z: L.z }, to: { x: L.x, y: topTop, z: L.z }, w: cup, d: cup, h: 0.3, period: 10, pause: 1, tag: "lift-cabin" };
  let plankX0 = x0; // the gangplank starts 0.3 m inside the Tier 3 column's edge (both of its sides) and ends at the shaft's west wall
  while (plankX0 > 0 && (polyEdgeDist(H.tier3, plankX0, L.z - 0.6) > -0.3 || polyEdgeDist(H.tier3, plankX0, L.z + 0.6) > -0.3)) plankX0 -= 0.05;
  const plankX1 = x0 + 0.26;
  obox((plankX0 + plankX1) / 2, L.z, topTop - 0.3, topTop, plankX1 - plankX0, 1.2, 0, "gangplank");
  const lift = {
    x: L.x, z: L.z, w: L.w, y0: L.y0, y1: L.y1, wallTop, cupR: L.cupR, bottomTop, topTop, openH: L.openH, wall: wt,
    mover, gangplank: { x0: plankX0, x1: plankX1, z: L.z, w: 1.2, y: topTop }, split: (bottomTop + topTop) / 2,
    shaft: { x0, x1, z0, z1 },
  };

  // -- the Syrup Spiral Slide: ride path, the trough (no one walks up it) and the walkable run-out --
  const S = H.slide;
  const pts = [];
  const sp = polar(S.startR, S.b0);
  pts.push([sp.x, S.y0, sp.z]);
  const nPts = Math.ceil((S.b1 + S.runout - S.b0) / 2);
  for (let i = 0; i <= nPts; i++) { const b = S.b0 + ((S.b1 + S.runout - S.b0) * i) / nPts, p = polar(S.r, b); pts.push([p.x, slideY(S, b), p.z]); }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  // T134d: the whole chute is a walk-on surface (2-degree ramps, each 5 cm into the next), so she can never fall through it; below 2.9 m the
  // chute is also solid underneath (the trough: its top stays 5 cm under the chute surface), and low invisible rails run along both sides.
  // It is down-only: logic/hubRides.js slideSlip() carries her back down whenever she stands on it.
  const troughTo = S.b1 - 3, troughFrom = S.b0 + ((S.y0 - 2.9) / (S.y0 - S.y1)) * (S.b1 - S.b0), tStep = 1.1 / S.r / DEG; // the chute is a low trough from where it is under 2.9 m high; ~1.1 m chords
  for (let b = troughFrom; b < troughTo - 1e-9; b += tStep) {
    const bb = Math.min(troughTo, b + tStep), m = (b + bb) / 2, c = polar(S.r - 0.05, m);
    const chord = 2 * (S.r + S.w / 2) * Math.sin(((bb - b) / 2) * DEG) + 0.08;
    obox(c.x, c.z, 0, slideY(S, bb) - 0.05, S.w + 0.15, chord, -m * DEG, "slide-trough"); // local x = radial (yaw -m), local z = along the chute
  }
  const cStep = 2, bEnd = S.b1 + S.runout;
  for (let b = S.b0; b < bEnd - 1e-9; b += cStep) {
    const bb = Math.min(bEnd, b + cStep), a = polar(S.r, b), c = polar(S.r, bb), ya = slideY(S, b), yb = slideY(S, bb);
    const dx = c.x - a.x, dz = c.z - a.z, len = Math.hypot(dx, dz), ex = 0.05, k = (yb - ya) / len;
    push({ type: "ramp", from: { x: a.x - (dx / len) * ex, y: ya - k * ex, z: a.z - (dz / len) * ex }, to: { x: c.x + (dx / len) * ex, y: yb + k * ex, z: c.z + (dz / len) * ex }, w: S.w, tag: bb > troughTo ? "slide-runout" : "slide-chute" });
  }
  for (let b = S.b0 + 2; b < troughTo - 1e-9; b += 4) { // the rails (from 2 degrees down the chute: the ride enters through the open top): 0.45 m over the chute, 15 cm thick
    const bb = Math.min(troughTo, b + 4), m = (b + bb) / 2, lo = slideY(S, bb), hi = slideY(S, b);
    const chord = 2 * S.r * Math.sin(((bb - b) / 2) * DEG) + 0.1;
    const c = polar(S.r + S.w / 2 + 0.075, m); obox(c.x, c.z, lo - 0.6, hi + 0.45, 0.15, chord, -m * DEG, "slide-rail"); // (T144: the outer edge; the inner edge is the bank)
  }
  // T144: the chute was 0.15 - 0.83 m off the drum wall (a 12-gon round a round chute: widest at the faces' middles) and its top began 0.83 m
  // past the Tier 2 rim: a slot she could see the sky / the floor through and fall into at the canopy. Two pieces close it (hubGeo.js draws
  // them, SLIDE_JOIN has the numbers):
  //   the canopy deck: a flat frosting deck from the rim (under its edge) out to the chute's inner edge, SLIDE_JOIN.deckBack degrees behind
  //     the chute's top down to where the bank's top meets the Tier 2 top (about 5.6 degrees: the ride drops in at the top), flat walk-on
  //     ramps at the Tier 2 top;
  //   the bank: a strawberry bank against the drum along the rest of the chute (to the run-out's end), its top SLIDE_JOIN.bankTop over the
  //     chute (flush with the deck where they meet): solid half-degree boxes from the wall to the chute's inner edge (they replace the inner
  //     rail: the chute-side face is the old rail's; their tops 0.27 - 0.4 m over the chute (a wall from it, also as far as her radius
  //     reaches past a box's end) and 0.05 - 0.09 m under the drawn top (the downhill box) or at most 0.04 m over it (the uphill one, within
  //     her radius past its end)), and walk-on ramps on the drawn top where it is wider than SLIDE_JOIN.minW (her centre can stand there);
  //     where the drum's corners come close she can only stand at the chute's edge (it slips).
  const SJ = SLIDE_JOIN, rIn = S.r - S.w / 2, wallR = (b) => tierEdgeR(T2, b), bEnd2 = S.b1 + S.runout;
  const wallMax = (b, bb) => { let w = Math.max(wallR(b), wallR(bb)); for (let k = Math.ceil((b - T2.rot) / (360 / T2.n)); T2.rot + k * (360 / T2.n) < bb; k++) w = Math.max(w, T2.r); return w; };
  const bankFrom = Math.max(S.b0 + 2, S.b0 + ((S.y0 + SJ.bankTop - T2.top) * (S.b1 - S.b0)) / (S.y0 - S.y1)); // (the bank's top at the Tier 2 top)
  const deck = { b0: S.b0 - SJ.deckBack, b1: bankFrom, y: T2.top, rIn, colR: rIn - SJ.rampIn };
  for (let b = deck.b0; b < deck.b1 - 1e-9; b += 2) {
    const bb = Math.min(deck.b1, b + 2), r0 = wallMax(b, bb) - 0.05, r1 = deck.colR, a = polar((r0 + r1) / 2, b), c = polar((r0 + r1) / 2, bb);
    const dx = c.x - a.x, dz = c.z - a.z, len = Math.hypot(dx, dz), ex = 0.03;
    push({ type: "ramp", from: { x: a.x - (dx / len) * ex, y: T2.top, z: a.z - (dz / len) * ex }, to: { x: c.x + (dx / len) * ex, y: T2.top, z: c.z + (dz / len) * ex }, w: r1 - r0, tag: "slide-deck" });
  }
  const bank = { b0: deck.b1, b1: bEnd2, top: SJ.bankTop, rIn };
  for (let b = bank.b0; b < bank.b1 - 1e-9; b += SJ.boxStep) { // the solid bank: the top SJ.boxUnder under the drawn top at the box's lower end
    const bb = Math.min(bank.b1, b + SJ.boxStep), m = (b + bb) / 2, r0 = wallMax(b, bb) - 0.02, lo = Math.min(slideY(S, b), slideY(S, bb));
    const c = polar((r0 + rIn) / 2, m), chord = 2 * rIn * Math.sin(((bb - b) / 2) * DEG) + 0.04;
    obox(c.x, c.z, lo - 0.6, Math.min(lo + SJ.bankTop - SJ.boxUnder, T2.top), rIn - r0, chord, -m * DEG, "slide-bank"); // (never over the Tier 2 top)
  }
  const topAt = [];
  for (let b = bank.b0; b < bank.b1 - 1e-9; b += 2) topAt.push(b);
  if (!topAt.some((b) => Math.abs(b - S.b1) < 1e-9) && S.b1 > bank.b0 && S.b1 < bank.b1) topAt.push(S.b1); // (a break at the run-out's knee: the top follows it)
  topAt.sort((p, q) => p - q).push(bank.b1);
  for (let j = 0; j < topAt.length - 1; j++) { // the walk-on top (about 2-degree ramps on the drawn top, each 3 cm into the next)
    const b = topAt[j], bb = topAt[j + 1], r0 = wallMax(b, bb) - 0.02, r1 = rIn - SJ.rampIn;
    if (r1 - r0 < SJ.minW) continue;
    const a = polar((r0 + r1) / 2, b), c = polar((r0 + r1) / 2, bb), ya = slideY(S, b) + SJ.bankTop, yb = slideY(S, bb) + SJ.bankTop;
    const dx = c.x - a.x, dz = c.z - a.z, len = Math.hypot(dx, dz), ex = 0.03, k = (yb - ya) / len;
    push({ type: "ramp", from: { x: a.x - (dx / len) * ex, y: ya - k * ex, z: a.z - (dz / len) * ex }, to: { x: c.x + (dx / len) * ex, y: yb + k * ex, z: c.z + (dz / len) * ex }, w: r1 - r0, tag: "slide-bank-top" });
  }
  // T144: the canopy's two candy-cane posts stand on the deck (they stood in the slot), solid: she walks round them
  const postC = polar((wallR(S.b0) + rIn) / 2, S.b0), postSide = polar(1, S.b0 + 90);
  const canopyPosts = [-1, 1].map((sd) => ({ x: postC.x + postSide.x * sd * SJ.postOff, z: postC.z + postSide.z * sd * SJ.postOff, r: SJ.postR * SJ.plinth, t: SJ.postR }));
  canopyPosts.forEach((q) => push({ type: "disc", x: q.x, z: q.z, r: q.r, y: T2.top + SJ.postH / 2, h: SJ.postH, tag: "canopy-post" }));
  const endP = polar(S.r, S.b1 + S.runout);
  const slide = {
    ...S, pts, cum, length: cum[cum.length - 1], start: { x: sp.x, y: S.y0, z: sp.z },
    end: { x: endP.x, y: 0, z: endP.z }, canopy: { ...polar((inradius(T2) + S.r) / 2, S.b0), y: S.y0 },
    trough: { from: troughFrom, to: troughTo }, yAt: (b) => slideY(S, b),
    deck, bank, wallR, canopyPosts, // T144: the canopy deck and the bank against the drum (hubGeo.js draws them; wallR(b) = the drum wall's radius at bearing b)
  };

  // -- the 5 spoke gates (stone-gate arches, sunk; no trigger yet) and their spawn spots --
  const tierTop = { 1: H.tier1.top, 2: H.tier2.top, 3: H.tier3.top };
  const gates = H.gates.map((g) => {
    const p = Number.isFinite(g.x) ? { x: g.x, z: g.z } : polar(g.r, g.bearing);
    const u = polar(1, g.bearing), y = tierTop[g.tier];
    const goal = { x: p.x, y: y - GATE_SINK, z: p.z, yaw: Math.atan2(u.x, u.z) }; // local +z = outward, along the spoke
    gatePieces(goal).forEach((q, i) => { if (i > 1) push({ ...q, tag: "gate-pillar" }); }); // both slabs are buried: the two pillars are solid
    const sp2 = { x: p.x - 2 * u.x, y, z: p.z - 2 * u.z, yaw: Math.atan2(-u.x, -u.z) };
    return { id: g.id, tier: g.tier, x: p.x, y, z: p.z, bearing: g.bearing, goal, spawn: sp2 };
  });

  // -- T137f: the 5 name signs (one solid obox each, beside the approach to the gate: off the trigger, the spawn and the route to the arch) --
  const signs = hubSigns(H, gates);
  signs.forEach((sg) => obox(sg.x, sg.z, sg.y, sg.y + H.signs.h, 0.76, 0.76, -sg.yaw, "sign"));

  // -- key pedestals (static) --
  const pedestals = H.pedestals.map((q) => ({ ...q }));
  pedestals.forEach((q) => push({ type: "disc", x: q.x, z: q.z, r: q.r, y: q.y + q.h / 2, h: q.h, tag: "pedestal" }));

  // -- T134: plaza props on Tier 1 (solid: the fountain, the lollipop trunks, the border blocks and corner canes, the plaza steps). The
  // spots go to hub.props for hubGeo.js / hubDecor.js. T146: the fountain is a column round the cup (tag "fountain") and its ring of biscuit
  // blocks (tag "fountain-rim", one obox each, standable); the pool between them is the courtyard floor (she can hop in and wade round)
  const props = plazaProps(H, gates);
  const FO = props.fountain, FC = FO.column;
  push({ type: "disc", x: FO.x, z: FO.z, r: FC.r, y: H.tier1.top + FC.top / 2, h: FC.top, tag: "fountain" });
  FO.ring.forEach((b) => b.boxes.forEach((q) => obox(q.x, q.z, H.tier1.top, H.tier1.top + b.top, q.w, q.d, q.yaw, "fountain-rim")));
  props.trees.forEach((t) => push({ type: "disc", x: t.x, z: t.z, r: t.r, y: H.tier1.top + t.h / 2, h: t.h, tag: "lollipop" }));
  props.borders.forEach((b) => push({ type: "disc", x: b.x, z: b.z, r: b.r, y: H.tier1.top + b.h / 2, h: b.h, tag: "border" })); // T134b: round cupcakes
  props.canes.forEach((c) => push({ type: "disc", x: c.x, z: c.z, r: c.r, y: H.tier1.top + c.h / 2, h: c.h, tag: "border-cane" }));
  props.steps.forEach((s) => obox(s.x, s.z, H.tier1.bottom, s.top, s.w, s.d, s.yaw, "plaza-step"));

  // -- spawns --
  const spawns = {
    portal: { x: P.x, y: P.top, z: P.spawnZ, yaw: 0 },
    t2: { x: F.at(F.sTop + 0.9).x, y: T2.top, z: F.at(F.sTop + 0.9).z, yaw: Math.atan2(F.n.x, F.n.z) },
    t3: { x: (plankX0 + plankX1) / 2 - 0.1, y: topTop, z: L.z, yaw: -Math.PI / 2 },
  };
  gates.forEach((g, i) => { spawns[`gate${i + 1}`] = g.spawn; });

  const bounds = {
    circles: [{ x: 0, z: 0, r: num(H.clampR, 35) }, { x: P.x, z: P.z, r: P.r + 0.2 }],
    rects: [{ x0: -(B.w / 2 + 0.25), x1: B.w / 2 + 0.25, z0: P.z, z1: -tier1In + 1 }],
  };

  return {
    ...json,
    kind: "hub",
    decor: false,
    pieces,
    rail: [{ x: P.x, y: 0, z: P.spawnZ }, { x: 0, y: 0, z: -tier1In + 1 }],
    spawn: spawns.portal, spawns,
    killY: num(json && json.killY, H.killY),
    checkpoints: [], goal: null, enemies: [], gems: [], movers: [], rollers: [],
    bounds,
    camera: (json && json.camera) || null,
    hub: {
      H, tiers: { 1: H.tier1, 2: H.tier2, 3: H.tier3 }, cherry: ch, portal: P, bridge: { ...B, segs: bridgeSegs, y: bridgeY, landings }, stream: H.stream, arch: A,
      drum: { ...D, stepA, stepB, stepDir, macarons }, deck: { ...DK, frame: F, low: deckLow, top: deckTop, towers, landS }, bounce, lift, slide, gates, pedestals, signs,
      props, pieces, // T134: hubDecor.js keeps the floor bits off every collider footprint
      residents: hubResidentDefs(H), // T151: the 14 residents (hubResidents.js moves them; data: candy.json hub.residents)
      balloon: balloonPlan(H), // T154: the giant balloon on Tier 3 (its colliders join the world only from story step 5: main.js applyBalloon)
    },
  };
}

// T137f: the name sign posts of the hub gates (pure). [{ id, script, n, name, x, y, z, yaw, gate }]: 3.6 m inside each arch, 2.4 m to one side,
// the board faces back along the spoke (the way she walks up to the gate). Scripts public/story/candy-hub-sign-<n>.txt.
export function hubSigns(H, gates) {
  const S = H.signs || {};
  return gates.map((g, i) => {
    const u = polar(1, g.bearing), side = (S.sides && S.sides[i]) || 1, d = num(S.in, 3.6), w = num(S.side, 2.4);
    const lx = u.z, lz = -u.x; // the sideways direction
    const sp = spokeNames[i] || "";
    return { id: `hub-${g.id.toLowerCase()}`, script: `candy-hub-sign-${i + 1}`, n: i + 1, name: sp, gate: g.id, x: g.x - u.x * d + lx * side * w, y: g.y, z: g.z - u.z * d + lz * side * w, yaw: Math.atan2(-u.x, -u.z) };
  });
}
const spokeNames = ["Caramel Riverbank", "Marshmallow Meadow", "Cupcake Cliffs", "Crumbly Biscuit Ruins", "Candy Cane Sky-Bridge"];

// T134: where the plaza props stand (pure). Returns { fountain, trees, borders, canes, steps }:
//   fountain { x, z, basinR, face, bearing, r, ring (T146: fountainRing), column (FOUNTAIN.column x scale), pool (FOUNTAIN.pool), scale (fountainScale) }; trees [{ x, z, r, h, discY, discR, spin, yaw (the disc faces along the
//   ring, (sin yaw, cos yaw)), phase (0..1 of a turn: staggered starts) }]; borders [{ x, z, r, w, d, h, yaw }] (T134b: round rim cupcakes);
//   canes [{ x, z, r, h }] at the octagon corners; steps [{ x, z, w, d, top, yaw, gate }] just outside the rim on the S1 / S2 spokes.
export function plazaProps(H, gates) {
  const T1 = H.tier1, F = H.fountain, TR = H.tree, BD = H.border, ST = H.steps;
  const fp = polar(F.r, F.bearing);
  const fountain = { ...F, x: fp.x, z: fp.z, face: num(F.face, -61) };
  const fk = fountainScale(fountain);
  fountain.ring = fountainRing(fountain); fountain.column = { r: FOUNTAIN.column.r * fk, top: FOUNTAIN.column.top * fk }; fountain.pool = FOUNTAIN.pool; fountain.scale = fk;
  const trees = H.trees.map((t, i) => {
    const p = polar(t.r, t.bearing), tan = polar(1, t.bearing + 90);
    return { x: p.x, z: p.z, r: TR.r, h: TR.h, discY: T1.top + TR.discY, discR: TR.discR, spin: TR.spin, yaw: Math.atan2(tan.x, tan.z), phase: ((i * 0.37) % 1), bearing: t.bearing };
  });
  const poly = regularPoly(T1.r, T1.n, T1.rot);
  const borders = [], canes = [], steps = [];
  const spokes = gates.filter((g) => g.tier === 1).map((g) => ({ id: g.id, u: polar(1, g.bearing) }));
  for (let k = 0; k < poly.length; k++) {
    const A = poly[k], B = poly[(k + 1) % poly.length];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), t = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], ml = Math.hypot(mid[0], mid[1]), n = [mid[0] / ml, mid[1] / ml];
    const yaw = Math.atan2(-t[1], t[0]); // obox local x along the rim
    // where a Tier 1 spoke crosses this face (s along the face), for the gaps and the plaza steps
    const cuts = [];
    for (const sp of spokes) {
      const den = sp.u.x * n[0] + sp.u.z * n[1];
      if (den < 0.5) continue;
      const d = ml / den, c = [sp.u.x * d, sp.u.z * d], s = (c[0] - A[0]) * t[0] + (c[1] - A[1]) * t[1];
      if (s > 0 && s < L) cuts.push({ s, c, id: sp.id });
    }
    const m = Math.max(1, Math.floor((L - 2 * BD.margin) / BD.spacing) + 1), step = m > 1 ? (L - 2 * BD.margin) / (m - 1) : 0;
    for (let i = 0; i < m; i++) {
      const s = BD.margin + i * step, px = A[0] + t[0] * s, pz = A[1] + t[1] * s;
      if (n[1] < -0.99 && Math.abs(px) < BD.gapBridge) continue; // the bridge mouth (the south face)
      if (cuts.some((q) => Math.abs(q.s - s) < BD.gapGate)) continue; // the S1 / S2 spokes
      if (Math.hypot(px - n[0] * (BD.inset + BD.cupR) - fountain.x, pz - n[1] * (BD.inset + BD.cupR) - fountain.z) < fountain.basinR + BD.cupR + 0.6) continue; // T146: none crowding the fountain's biscuit ring
      const inward = BD.inset + BD.cupR; // T134b: a round rim cupcake (radius cupR at its top)
      borders.push({ x: px - n[0] * inward, z: pz - n[1] * inward, r: BD.cupR, w: 2 * BD.cupR, d: 2 * BD.cupR, h: BD.h, yaw, face: k });
    }
    { const ca = Math.hypot(A[0], A[1]), k2 = (ca - BD.caneIn) / ca; canes.push({ x: A[0] * k2, z: A[1] * k2, r: BD.caneR, h: BD.caneH }); }
    for (const q of cuts) {
      if (!ST.gates.includes(q.id)) continue;
      ST.drops.forEach((drop, j) => {
        const off = ST.depth * (j + 0.5);
        steps.push({ x: q.c[0] + n[0] * off, z: q.c[1] + n[1] * off, w: ST.w, d: ST.depth + 0.02, top: T1.top - drop, yaw, gate: q.id, nx: n[0], nz: n[1] });
      });
    }
  }
  return { fountain, trees, borders, canes, steps };
}

// ---- the boundary clamp ----
// Keeps the feet centre inside the union of the circles and rects of `bounds` (each shrunk by r). Inside any region: untouched; else moved to
// the nearest point of the nearest region. Returns true when it moved her.
export function clampToHub(pos, bounds, r = 0) {
  let best = null;
  for (const c of bounds.circles) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), R = c.r - r;
    if (d <= R + 1e-9) return false;
    const k = R / d, e = d - R;
    if (!best || e < best.d) best = { d: e, x: c.x + dx * k, z: c.z + dz * k };
  }
  for (const q of bounds.rects) {
    const cx = Math.max(q.x0 + r, Math.min(q.x1 - r, pos.x)), cz = Math.max(q.z0, Math.min(q.z1, pos.z));
    const e = Math.hypot(pos.x - cx, pos.z - cz);
    if (e <= 1e-9) return false;
    if (!best || e < best.d) best = { d: e, x: cx, z: cz };
  }
  if (!best) return false;
  pos.x = best.x; pos.z = best.z;
  return true;
}

// Where Mikoy stands for the rides (main.js): on the drum top, in the lift cup, at the slide canopy.
export function onDrum(hub, feet, radius = 0) {
  const d = hub.drum;
  return Math.hypot(feet.x - d.x, feet.z - d.z) <= d.r + radius && Math.abs(feet.y - d.top) < 0.08;
}
export function atSlideTop(hub, feet) {
  const s = hub.slide.start, c = hub.slide.canopy;
  if (Math.abs(feet.y - s.y) >= 0.3) return false;
  // T134d: the button shows at the start spot AND anywhere under / in front of the sugar-cone canopy on the rim
  return Math.hypot(feet.x - s.x, feet.z - s.z) < 1.4 || Math.hypot(feet.x - c.x, feet.z - c.z) < 2.2;
}
// Inside the shaft's walls (x/z only), widened by r.
export function inShaft(hub, feet, r = 0) {
  const s = hub.lift.shaft, w = hub.lift.wall;
  return feet.x > s.x0 + w - r && feet.x < s.x1 - w + r && feet.z > s.z0 + w - r && feet.z < s.z1 - w + r;
}

// ---- T151: the Dessert Town residents (spots, routes, keep-offs; pure) ----
// candy.json hub.residents: [{ id, type, tier, variant?, script?, mood?, spot: [x, z] + (face: [x, z] | yaw: deg) + watch?  (a resident who
// stands) | speed, turn?, route: [[x, z, pause?], ...] (a closed loop) , table?: [x, z, yawDeg] (the baker's baking table) }].
// hubResidentDefs(H) -> [{ id, type, tier, y, variant, script, mood, stand, route: { id, speed, closed, points: [{ x, z, pause }], yaw?, watch?,
// turnRate? } (logic/npcPatrol.js: one point = standing), table: { x, z, yaw, w, d, h } | null }]. Yaw convention as everywhere: 0 faces +z.
export const RESIDENT_TABLE = { w: 1.5, d: 0.7, h: 0.78 };
// clearances (m): a walking loop keeps `walk` from every solid collider and the tier's edge, a standing spot `stand`; both stay out of every
// keep-off zone (ride entries, gate triggers / spawns, the slide's canopy and end, the fountain, sign posts) and walk lane by `zone`
export const RESIDENT_CLEAR = { walk: 1.0, stand: 0.6, zone: 0.4 };
const DEF_TURN = 2.5; // rad/s: the residents turn slower than the village default (calm)
export function hubResidentDefs(H) {
  const tops = { 1: H.tier1.top, 2: H.tier2.top, 3: H.tier3.top };
  return (Array.isArray(H.residents) ? H.residents : []).map((r, i) => {
    const id = r.id || `${r.type}-${i + 1}`, tier = r.tier || 1, y = tops[tier] ?? 0;
    let route;
    if (Array.isArray(r.spot)) {
      const p = { x: r.spot[0], z: r.spot[1] };
      const yaw = Array.isArray(r.face) ? Math.atan2(r.face[0] - p.x, r.face[1] - p.z) : num(r.yaw, 0) * DEG;
      route = { id, speed: 0, closed: true, points: [p], yaw, watch: num(r.watch, 0), turnRate: num(r.turn, DEF_TURN) };
    } else {
      const pts = (r.route || []).map((q) => ({ x: q[0], z: q[1], ...(q[2] > 0 ? { pause: q[2] } : {}) }));
      route = { id, speed: num(r.speed, 0.7), closed: true, points: pts, turnRate: num(r.turn, DEF_TURN) };
    }
    const table = Array.isArray(r.table) ? { x: r.table[0], z: r.table[1], yaw: num(r.table[2], 0) * DEG, ...RESIDENT_TABLE } : null;
    return { id, type: r.type, tier, y, variant: num(r.variant, 0), script: r.script || `candy-${id}`, mood: r.mood || null, stand: route.points.length === 1, route, table };
  });
}

// distance from point p [x, z] to segment a-b ([x, z] each)
const segDist2 = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
};
// an oriented rect { x, z, w, d, yaw } (obox convention: local x across, local z along) as a polygon (counter-clockwise or not: convex)
const rectOf = (o) => {
  const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const lx = (a * o.w) / 2, lz = (b * o.d) / 2; return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; });
};
// distance from p to a convex polygon (0 inside)
const polyDist0 = (p, P) => {
  let inside = true, sign = 0, best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(c) > 1e-12) { if (sign && Math.sign(c) !== sign) inside = false; sign = Math.sign(c); }
    best = Math.min(best, segDist2(p, a, b));
  }
  return inside ? 0 : best;
};
const rampRect = (p) => { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz) || 1e-6; return { x: (p.from.x + p.to.x) / 2, z: (p.from.z + p.to.z) / 2, w: p.w, d: len, yaw: Math.atan2(dx, dz) }; };

/** T151: what a resident of tier `tier` keeps off: [{ id, kind: "solid" | "edge" | "zone", dist(p [x, z]) }] (dist = from the thing's edge, 0 inside).
 *  solid = every obox / disc collider standing in the tier's body band (her height) and the next tier's wall; edge = the tier's own rim; zone =
 *  the walkable rides and ramps (bridge, drawbridge deck, slide chute / deck / run-out, gangplank), the ride entries (the drum's step, the deck
 *  top, the lift's door and gangplank end, the slide canopy and its end), the gate triggers and spawns, the sign posts' reading spots, the fountain,
 *  the bridge mouth lane and the walk from it to the drum, the baker's table. `stage` = assembleHub(json). */
export function hubResidentKeepOffs(stage, tier) {
  const hub = stage.hub, H = hub.H, T = hub.tiers[tier], top = T.top, band = [top + 0.05, top + 1.6];
  const out = [];
  for (const p of stage.pieces) {
    if (p.type === "obox" || p.type === "disc") {
      const y0 = p.y - p.h / 2, y1 = p.y + p.h / 2;
      if (!(y1 > band[0] && y0 < band[1])) continue;
      if (p.type === "disc") out.push({ id: p.tag || "disc", kind: "solid", dist: (q) => Math.max(0, Math.hypot(q[0] - p.x, q[1] - p.z) - p.r) });
      else { const P = rectOf(p); out.push({ id: p.tag || "obox", kind: "solid", dist: (q) => polyDist0(q, P) }); }
    } else if (p.type === "ramp" && Math.max(p.from.y, p.to.y) > top - 0.5 && Math.min(p.from.y, p.to.y) < top + 1.6) {
      const P = rectOf(rampRect(p)); out.push({ id: p.tag || "ramp", kind: "zone", dist: (q) => polyDist0(q, P) });
    }
  }
  out.push({ id: "edge", kind: "edge", dist: (q) => Math.max(0, -polyEdgeDist(T, q[0], q[1])) });
  const zone = (id, x, z, r) => out.push({ id, kind: "zone", dist: (q) => Math.max(0, Math.hypot(q[0] - x, q[1] - z) - r) });
  const lane = (id, a, b, hw) => out.push({ id, kind: "zone", dist: (q) => Math.max(0, segDist2(q, a, b) - hw) });
  for (const g of hub.gates) if (g.tier === tier) {
    const yaw = g.goal.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    zone(`gate ${g.id} trigger`, g.x - fx * 0.55, g.z - fz * 0.55, 1.2); // logic/dessertKeys.js HUB_GATE (frontIn 0.55, r 1.2)
    zone(`gate ${g.id} spawn`, g.spawn.x, g.spawn.z, 0.8);
    lane(`gate ${g.id} approach`, [g.spawn.x, g.spawn.z], [g.x - fx * 0.55, g.z - fz * 0.55], 0.6);
  }
  for (const s of hub.signs) if (Math.abs(s.y - top) < 0.5) zone(`sign ${s.id}`, s.x, s.z, 1.2);
  if (tier === 1) {
    const B = hub.bridge, mouthZ = -inradius(T);
    out.push({ id: "bridge corridor", kind: "zone", dist: (q) => polyDist0(q, [[-B.w / 2 - 0.25, hub.portal.z], [B.w / 2 + 0.25, hub.portal.z], [B.w / 2 + 0.25, mouthZ + 1], [-B.w / 2 - 0.25, mouthZ + 1]]) });
    lane("bridge mouth lane", [0, mouthZ], [0, mouthZ + 4.5], B.w / 2);
    lane("mouth to the drum step", [0, mouthZ + 2], [hub.drum.stepA.x, hub.drum.stepA.z], 0.8);
    zone("drum step", hub.drum.stepA.x, hub.drum.stepA.z, 1.2);
    zone("drum", hub.drum.x, hub.drum.z, hub.drum.r + 0.6);
    zone("slide end", hub.slide.end.x, hub.slide.end.z, 1.8);
    const F = hub.props.fountain; zone("fountain", F.x, F.z, F.basinR + 0.3);
  }
  if (tier === 2) {
    const L = hub.lift, d = hub.deck;
    zone("deck top", d.top.x, d.top.z, 1.4);
    zone("t2 landing", stage.spawns.t2.x, stage.spawns.t2.z, 1.2);
    out.push({ id: "lift shaft", kind: "solid", dist: (q) => polyDist0(q, [[L.shaft.x0, L.shaft.z0], [L.shaft.x1, L.shaft.z0], [L.shaft.x1, L.shaft.z1], [L.shaft.x0, L.shaft.z1]]) });
    zone("lift door", L.x, L.shaft.z0 - 1.0, 1.3);
    zone("slide start", hub.slide.start.x, hub.slide.start.z, 1.4);
    zone("slide canopy", hub.slide.canopy.x, hub.slide.canopy.z, 2.2);
  }
  if (tier === 3) {
    const gp = hub.lift.gangplank;
    out.push({ id: "gangplank", kind: "zone", dist: (q) => polyDist0(q, [[gp.x0, gp.z - gp.w / 2], [gp.x1, gp.z - gp.w / 2], [gp.x1, gp.z + gp.w / 2], [gp.x0, gp.z + gp.w / 2]]) });
    zone("gangplank end", gp.x0, gp.z, 1.3);
    zone("t3 landing", stage.spawns.t3.x, stage.spawns.t3.z, 1.0);
  }
  for (const r of hub.residents || []) if (r.table && r.tier === tier) { const P = rectOf({ x: r.table.x, z: r.table.z, w: r.table.w, d: r.table.d, yaw: r.table.yaw }); out.push({ id: `table ${r.id}`, kind: "solid", dist: (q) => polyDist0(q, P) }); }
  return out;
}
// the sample points of a resident's route (a closed loop every 0.25 m, or the standing spot)
export function residentRoutePoints(route, step = 0.25) {
  const p = route.points, out = [];
  if (p.length === 1) return [[p[0].x, p[0].z]];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step));
    for (let k = 0; k < n; k++) out.push([a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n]);
  }
  return out;
}
/** T151: the problems of one resident's route (an empty list = fine): every sample keeps RESIDENT_CLEAR.walk (a loop) / .stand (a spot) from the
 *  solids and the edge, and RESIDENT_CLEAR.zone from the keep-off zones. `def` = one hubResidentDefs item; `keep` = hubResidentKeepOffs(stage, def.tier). */
export function hubRouteProblems(def, keep, clear = RESIDENT_CLEAR) {
  const out = [], need = { solid: def.stand ? clear.stand : clear.walk, edge: def.stand ? clear.stand : clear.walk, zone: clear.zone };
  if (!def.stand && !(def.route.speed > 0)) out.push(`${def.id}: no speed`);
  if (!def.stand && def.route.points.length < 2) out.push(`${def.id}: a route needs 2+ points`);
  const worst = {};
  for (const q of residentRoutePoints(def.route)) for (const k of keep) {
    if (k.id === `table ${def.id}` && def.stand) continue; // the baker stands at his own table
    const d = k.dist(q);
    if (d < need[k.kind] && (!worst[k.id] || d < worst[k.id].d)) worst[k.id] = { d, q };
  }
  for (const [id, w] of Object.entries(worst)) out.push(`${def.id}: ${w.d.toFixed(2)} m from ${id} at (${w.q[0].toFixed(2)}, ${w.q[1].toFixed(2)})`);
  return out;
}
