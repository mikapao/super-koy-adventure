// T137: writes public/stages/candy-s2.json (Spoke 2 Marshmallow Meadow) from the approved spoke map (team/plans/dessert-spoke-maps.html,
// SPOKES[1]: 14 stations, 378 m, Y 0 -> 14, S-bends on the runs >= 20 m, CP2 after the bounce drums, key 7 m before the end, 12 sugar drops).
// Every section carries its map `station` (1..14). Built on the Spoke 1 pattern (team/reports/T136d-shots/tools/make-s1.mjs) with the owner's
// Spoke 1 lessons (more challenge from the start, closed solid meshes, her shadow on every walkable surface, a glossy sugar look):
//   beat A  station 3   a jelly bounce drum in front of a low marshmallow wall (2.0 m: too high to jump, the drum throws her onto it);
//           station 4   the drum court: drum 2 on the path throws her up onto a marshmallow plinth (2.0 m); mid-air she picks drum 3 (right,
//                       onto the big wall, 3.9 m) or the berry super drum 4 (left, onto a small high ledge, 5.2 m, with a sugar drop); off the
//                       wall's far side, then CP2. The court has tall invisible side barriers above its marshmallow walls (a bounce never
//                       carries her off the path);
//   beat B  stations 5-8  the pink syrup pond: down to the shore, then 21 hops: 5 bobbing marshmallow islands, lantern island 1, 5 bobbing,
//                       lantern island 2, 5 islands drifting slowly sideways (time the hop), lantern island 3, 3 bobbing, the far shore;
//   beat C  stations 9-14 the spire meadow, then the climb round the ice-cream spire over its melted-cream puddle: 4 gumdrop steps up to
//                       pillar 1, a bounce pad on pillar 1 that throws her up onto pillar 2, the cone-cap turntable (two pads riding round a
//                       pivot: she rides one from pillar 2 round to the next gumdrop), 2 gumdrops up to pillar 3, 2 more up to the wafer-cone
//                       top (Y 14): key 2 on it, the end gate beside it.
// The beat pieces are raw: drums are `drum` discs (logic/hubRides.js padBounce), the marshmallow walls / plinth / ledge / islands / gumdrops /
// pillars are barrier oboxes / discs (collision only; src/world/dessert/meadow.js draws them), the bobbing / drifting islands and the turntable
// pads are movers (logic/movers.js bob / orbit; actors/hazards.js draws them). The pond and the climb are `air` sections (rail only).
// T147: station 8 = a 6 m checkpoint pad (CP2b, after the pond) + an 8 m ramp.
// Run from the repo root: node team/reports/T137e-shots/tools/make-s2.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { frame2 } from "../../../../src/world/setpieces/path.js";
import { placeSigns, railDist } from "./signSpots.mjs"; // T137e
import { addWalkers, sectionSpans, stationWindow } from "../../T149-shots/tools/walkers.mjs"; // T149

const W = 7, WC = 8, G = 6; // the meadow path; the drum court (stations 3-4); the wafer-cone top
const DEG = Math.PI / 180;
const arcR = (len, deg) => +(len / (deg * DEG)).toFixed(3);
// T137d: the pond's length follows its winding layout (the generator iterates PL until the last hop reaches the far shore): 64 : 43 split as before
let PL = 107;
const setPond = (L) => { pondA.radius = arcR(L * 64 / 107, 40); pondB.radius = arcR(L * 43 / 107, 50); };
const pondA = { station: 6, type: "bend", air: true, dir: "right", angle: 40, radius: 0, width: W, beat: "pond" };
const pondB = { station: 7, type: "bend", air: true, dir: "left", angle: 50, radius: 0, width: W, beat: "pond" };
setPond(PL);
const sections = [
  // 1 mallow lawn outside the hub gate (30 m, S-bend swinging right first)
  { station: 1, type: "curve", length: 30, dir: "right", amplitude: 38, waves: 1, width: W },
  // 2 meadow path between tall candy canes (60 m, turns 20 deg right; S-bend left first, 2 waves)
  { station: 2, type: "curve", length: 46, dir: "left", amplitude: 38, waves: 2, width: W },
  { station: 2, type: "bend", dir: "right", angle: 20, radius: arcR(12, 20), width: W },
  // 3 bounce drum 1 over a low marshmallow wall (20 m, straight: the drum line)
  { station: 3, type: "straight", length: 20, width: WC, beat: "drum1" },
  // 4 the drum court (drum 2 -> plinth -> drum 3 / super drum 4 -> the big wall / the small ledge), then a 15 deg left bend and CP2 (24 m)
  { station: 4, type: "straight", length: 14, width: WC, beat: "court" },
  { station: 4, type: "bend", dir: "left", angle: 15, radius: arcR(4, 15), width: WC },
  { station: 4, type: "checkpointPad", length: 6, width: WC },
  // 5 down to the pink syrup pond (16 m, -0.4)
  { station: 5, type: "rampDown", length: 16, rise: 0.4, width: W },
  // 6 islands 1 and 2 (60 m over the syrup, turning 40 deg right) and 7 island 3 (40 m, turning 50 deg left): rail only, the islands are raw
  pondA, pondB,
  // 8 the far shore (14 m, +0.4). T147: an extra checkpoint (CP2b) right after the pond island chains: a 6 m pad where the last hop lands,
  // then the ramp up (8 m); the same straight line, so the rail, the look's map metres and everything after it are unchanged (a pad on the
  // ramp's top made the ramp too steep at the pier end for the shore bank under it)
  { station: 8, type: "checkpointPad", length: 6, width: W },
  { station: 8, type: "rampUp", length: 8, rise: 0.4, width: W },
  // 9 the spire meadow (50 m, turns 30 deg right; S-bend right first)
  { station: 9, type: "curve", length: 35.5, dir: "right", amplitude: 38, waves: 1, width: W },
  { station: 9, type: "bend", dir: "right", angle: 30, radius: arcR(10, 30), width: W },
  // 10-13 the climb round the ice-cream spire (rail only; gumdrops, pillars, the bounce pad and the turntable are raw)
  { station: 10, type: "straight", air: true, length: 16, rise: 4.5, width: G, beat: "climb" },
  { station: 11, type: "bend", air: true, dir: "left", angle: 60, radius: arcR(12, 60), rise: 3.0, width: G, beat: "climb" },
  { station: 12, type: "bend", air: true, dir: "left", angle: 60, radius: arcR(12, 60), rise: 3.5, width: G, beat: "climb" },
  { station: 13, type: "bend", air: true, dir: "left", angle: 60, radius: arcR(10, 60), rise: 3.0, width: G, beat: "climb" },
  // 14 key 2 on the wafer-cone top, the end gate beside it (14 m = 4 m + the 10 m goal pad; the key 4 m before the gate = 7 m before the end)
  { station: 14, type: "straight", length: 4, width: G },
];

const json = {
  id: "candy-s2",
  name: "Marshmallow Meadow",
  version: 2,
  theme: "dessert",
  spokeLook: "meadow",
  note: "T137: Spoke 2 from the approved spoke map (team/plans/dessert-spoke-maps.html S2). Sections carry their map station (1..14). Beat A: bounce drums (drum discs) over marshmallow walls, the drum court with a mid-air choice; beat B: the syrup pond with bobbing and drifting marshmallow islands (movers) and 3 lantern islands; beat C: gumdrop steps, pillars, a bounce pad and the cone-cap turntable (orbit movers) up the ice-cream spire. T137b: every level hop in the pond leaves a real gap of >= 1.0 m after the landing catch of both pieces (a mover 0.6 m, a disc 0.35 m, a path end 0), so walking or sprinting straight across drops her into the syrup. T137d: the non-drifting pond runs wind in S-curves across the pond (the drifting run stays on the rail). Generated by team/reports/T137d-shots/tools/make-s2.mjs.",
  start: { x: 0, y: 0, z: 0, yaw: 0 },
  enemyDensity: 0,
  decor: false,
  dapple: false,
  // no "fallCostsHeart": false (T131 owner rule: every fall costs a heart); killY just under the syrup / the melted cream
  killY: -2.2,
  returnTo: { stage: "candy", spawn: "gate2" },
  key: { n: 2, color: "magB", before: 4 },
  fog: { color: "#F6D2C8", density: 0.0085 },
  light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
  sky: ["#F3A6C6", "#FFDCC0"],
  // biome row 3: a cream sugar path with meadow-pink banks (palette colours; pieces.js keys the trail texture on it)
  trail: {
    earth: "#FFF4E0", earthLight: "#FFFDF8", earthDark: "#F6E3B4", pebble: "#F8C9DA", pebbleDark: "#E4D3F2",
    grass: "#F8C9DA", grassLight: "#FFFDF8", grassDark: "#F08ACB", moss: "#E4D3F2", root: "#C9B6F0", bankEarth: "#E4D3F2",
    stone: "#E4D3F2", stoneLight: "#FFFDF8", stoneDark: "#C9B6F0", stoneMoss: "#A6DB52",
  },
  goalPad: { length: 10 },
  sections,
};

// ---- run the sections: each section's start cursor and rail ----
const r3 = (v) => Math.round(v * 1000) / 1000;
let secs = [];
const runSecs = () => {
  secs = [];
  let cur = { ...json.start };
  for (const sec of sections) {
    const out = SETPIECES_V2[sec.type](sec, cur);
    secs.push({ sec, cur, out });
    cur = out.exit;
  }
};
runSecs();
const pieces = [], movers = [];
// a polyline (rail points) walker: the point s m along it, its tangent and its right normal (game axes: right of (tx, tz) is (tz, -tx))
function chain(rails) {
  const P = [];
  for (const r of rails) for (const p of r) { const l = P[P.length - 1]; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 1e-6) P.push(p); }
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const at = (s, lat = 0) => {
    s = Math.max(0, Math.min(cum[cum.length - 1], s));
    let i = 1; while (i < P.length - 1 && cum[i] < s) i++;
    const a = P[i - 1], b = P[i], L = cum[i] - cum[i - 1] || 1, f = (s - cum[i - 1]) / L, tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
    return { x: a.x + (b.x - a.x) * f + tz * lat, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f - tx * lat, tx, tz, yaw: Math.atan2(tx, tz) };
  };
  return { at, len: cum[cum.length - 1] };
}
const secOf = (beat, k = 0) => secs.filter((s) => s.sec.beat === beat)[k];
let hop = 0; // walking order of the beat's stepping surfaces (the tests' bot and the gap checks follow it)

// ---- beat A ----
{ // station 3: drum 1 and the low wall
  const { cur } = secOf("drum1"), F = frame2(cur), y0 = cur.y;
  const d = F.point(8.0);
  pieces.push({ type: "disc", x: d.x, y: r3(y0 + 0.2), z: d.z, r: 1.2, h: 0.4, barrier: true, drum: true, bounce: 2.4, beat: "A", hop: hop++ });
  pieces.push(F.obox(9.5, 12.0, -4.4, 4.4, y0 + 2.0, y0 - 0.6, { barrier: true, mallow: "wall", beat: "A", hop: hop++ }));
}
{ // station 4: the drum court
  const { cur } = secOf("court"), F = frame2(cur), y0 = cur.y;
  const disc = (s, lat, r, top, h, extra) => { const p = F.point(s, lat); return { type: "disc", x: p.x, y: r3(top - h / 2), z: p.z, r, h, barrier: true, ...extra }; };
  pieces.push(disc(2.2, 0, 1.1, y0 + 0.4, 0.4, { drum: true, bounce: 2.6, beat: "A", hop: hop++ }));
  pieces.push(F.obox(4.6, 8.4, -4.4, 4.4, y0 + 2.0, y0 - 0.6, { barrier: true, mallow: "plinth", beat: "A", hop: hop++ }));
  pieces.push(disc(6.5, 1.2, 1.1, y0 + 2.4, 0.4, { drum: true, bounce: 2.6, beat: "A", hop: hop++, choice: "wall" }));
  pieces.push(disc(6.5, -2.4, 1.0, y0 + 2.4, 0.4, { drum: true, bounce: 3.4, super: true, beat: "A", hop: hop - 1, choice: "ledge" }));
  pieces.push(F.obox(8.4, 11.4, -4.4, 4.4, y0 + 3.9, y0 - 0.6, { barrier: true, mallow: "bigWall", beat: "A", hop: hop++, choice: "wall" }));
  pieces.push(F.obox(8.4, 10.4, -4.4, -1.8, y0 + 5.2, y0 + 3.9, { barrier: true, mallow: "ledge", beat: "A", hop: hop - 1, choice: "ledge" }));
  // invisible rails along the wall top's sides and the ledge's outer side, and the court's tall side barriers above its marshmallow walls
  for (const sgn of [-1, 1]) {
    pieces.push(F.obox(8.4, 11.4, sgn * 4.0, sgn * 4.45, y0 + 3.9 + 1.2, y0 + 3.9, { barrier: true, wall: true, rail: true }));
    pieces.push(F.obox(-1.0, 8.4, sgn * 4.0, sgn * 4.45, y0 + 7.0, y0, { barrier: true, wall: true, courtSide: true }));
  }
  pieces.push(F.obox(8.4, 10.4, -4.45, -4.0, y0 + 6.3, y0 + 5.2, { barrier: true, wall: true, rail: true }));
  json.court = { x: cur.x, y: y0, z: cur.z, yaw: r3(cur.yaw) };
}

// ---- beat B: the syrup pond (stations 6 + 7; sigma = metres along their rail from the near shore) ----
// T137b: the real gap a walk or a sprint cannot cross (the player radius 0.35 + the landing pad 0.25 = a mover top catches 0.6 m past its edge, a box / disc 0.35, a path end 0)
// T137d: the non-drifting runs wind across the pond in S-curves; every hop is placed by its TRUE edge-to-edge gap (exact polygon / disc distances), pads turned along the curve.
const GAP = 1.5; // drawn gap between neighbouring islands (tight catch 0.12 each -> real 1.26; the T137c spacing was 1.54)
const WALK_GAP = 1.1, CATCH = { mover: 0.12, disc: 0.12, ribbon: 0 }; // T137c: the pond pieces are `tight` (collision.js: the centre must be over the drawn shape + 0.12 m)
export const POND = { top: -0.4, padTop: -0.46, bob: { amp: 0.12, period: 3.4 }, drift: { travel: 4.0, period: 7, pause: 0.8 }, water: -0.85 };
export const SWING = { run1: 3.8, run2: 3.8, run4: 3.2 }; // lateral swing (m off the rail line) of the winding runs
const ENV = 0.6; // the S swing is softer where a run meets an island / the shore
const DGAP = 1.62; // the drifting islands sit on the rail's curve: the chord between neighbours is ~0.1 m shorter
const ISL_R = 3.8, DRIFT_D = 2.8, DRIFT_W = 2.6, SIZES = [3.0, 2.6, 2.8];
const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const segsCross = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const inPoly = (p, P) => { let neg = false, pos = false; for (let i = 0; i < P.length; i++) { const c = cross(P[i], P[(i + 1) % P.length], p); if (c < 0) neg = true; if (c > 0) pos = true; } return !(neg && pos); };
const polyOf = (o) => { // a rectangle (x, z, yaw, w, d) -> 4 corners (same axes as the tests' outline: x = lx cos + lz sin, z = -lx sin + lz cos)
  const co = Math.cos(o.yaw), si = Math.sin(o.yaw);
  return [[-o.w / 2, -o.d / 2], [o.w / 2, -o.d / 2], [o.w / 2, o.d / 2], [-o.w / 2, o.d / 2]].map(([lx, lz]) => [o.x + lx * co + lz * si, o.z - lx * si + lz * co]);
};
const ptPoly = (p, P) => { if (inPoly(p, P)) return 0; let b = Infinity; for (let i = 0; i < P.length; i++) b = Math.min(b, segDist(p, P[i], P[(i + 1) % P.length])); return b; };
function shapeDist(a, b) { // edge-to-edge gap (0 when they touch); a shape is a disc { r } or a rectangle { w, d, yaw }
  if (a.r !== undefined && b.r !== undefined) return Math.max(0, Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r);
  if (a.r !== undefined) return Math.max(0, ptPoly([a.x, a.z], polyOf(b)) - a.r);
  if (b.r !== undefined) return Math.max(0, ptPoly([b.x, b.z], polyOf(a)) - b.r);
  const A = polyOf(a), B = polyOf(b);
  if (A.some((p) => inPoly(p, B)) || B.some((p) => inPoly(p, A))) return 0;
  let best = Infinity;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a0 = A[i], a1 = A[(i + 1) % 4], b0 = B[j], b1 = B[(j + 1) % 4];
    if (segsCross(a0, a1, b0, b1)) return 0;
    best = Math.min(best, segDist(a0, b0, b1), segDist(a1, b0, b1), segDist(b0, a0, a1), segDist(b1, a0, a1));
  }
  return best;
}
// the pond layout for the current rail; returns { items, end (the far shore's rail position), frame, runs }
function layoutPond() {
  const C = chain([secOf("pond", 0).out.rail, secOf("pond", 1).out.rail]);
  // a point sg m along the rail (extrapolated past the ends) and lat m to its right
  // (the tangent is smoothed over +-1.5 m: the rail is a polyline and a sideways offset along its raw tangent would jump at every vertex)
  const frame = (sg, lat = 0) => {
    const c = Math.max(0, Math.min(C.len, sg)), p = C.at(c), e = sg - c, a = C.at(Math.max(0, c - 1.5)), b = C.at(Math.min(C.len, c + 1.5)), L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
    return { x: p.x + tx * e + tz * lat, z: p.z + tz * e - tx * lat, tx, tz };
  };
  const curve = (sg, latf) => { const h = 0.05, a = frame(sg - h, latf(sg - h)), b = frame(sg + h, latf(sg + h)), m = frame(sg, latf(sg)), L = Math.hypot(b.x - a.x, b.z - a.z); return { x: m.x, z: m.z, yaw: Math.atan2((b.x - a.x) / L, (b.z - a.z) / L) }; };
  const shore = (sg, far) => { const f = frame(sg + (far ? 2 : -2)); return { x: f.x, z: f.z, yaw: Math.atan2(f.tx, f.tz), w: W, d: 4, shore: true }; }; // the 4 m of path at the shore
  const items = [];
  const island = (n, sg) => { const f = frame(sg), it = { k: "island", n, r: ISL_R, x: f.x, z: f.z, sg, lat: 0, yaw: Math.atan2(f.tx, f.tz) }; items.push(it); return it; };
  // a winding run of n pads from shape A (centre at sgA) to B (a lantern island centred at sgB, or the far shore at sgB); sgn = the side of the first swing
  function run(A, sgA, n, sgn, amp, twoLobes, bKind, sgB, sk) {
    const u = (sg) => (sg - sgA) / (sgB - sgA);
    const latf = (sg) => sgn * amp * (twoLobes ? Math.sin(2 * Math.PI * u(sg)) * (ENV + (1 - ENV) * Math.sin(Math.PI * u(sg))) : Math.sin(Math.PI * u(sg)));
    const B = bKind === "island" ? { x: frame(sgB).x, z: frame(sgB).z, r: ISL_R } : shore(sgB, true);
    let prev = A, sg = sgA; const pads = [];
    for (let i = 0; i < n; i++) {
      const size = SIZES[(sk + i) % 3], cand = (g) => ({ ...curve(g, latf), w: size, d: size });
      let lo = sg, hi = sg + 14;
      if (shapeDist(prev, cand(hi)) < GAP) return { err: 1e3 };
      for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (shapeDist(prev, cand(mid)) < GAP) lo = mid; else hi = mid; }
      const g = (lo + hi) / 2, c = cand(g); pads.push({ ...c, sg: g, lat: latf(g), size }); prev = c; sg = g;
    }
    return { pads, err: shapeDist(prev, B) - GAP };
  }
  const solve = (A, sgA, n, sgn, amp, twoLobes, bKind, sk) => { // bisect sgB so the last hop is GAP long
    let lo = sgA + 8, hi = sgA + 60;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2, r = run(A, sgA, n, sgn, amp, twoLobes, bKind, mid, sk); if (r.err < 0) lo = mid; else hi = mid; }
    const sgB = (lo + hi) / 2;
    return { sgB, pads: run(A, sgA, n, sgn, amp, twoLobes, bKind, sgB, sk).pads };
  };
  const putPads = (pads) => { for (const p of pads) items.push({ k: "bob", ...p }); };
  // run 1: the near shore -> lantern island 1 (first swing to the left)
  const r1 = solve(shore(0, false), 0, 5, -1, SWING.run1, true, "island", 0); putPads(r1.pads);
  const i1 = island(1, r1.sgB);
  // run 2: island 1 -> island 2 (first swing to the right)
  const r2 = solve({ x: i1.x, z: i1.z, r: ISL_R }, i1.sg, 5, +1, SWING.run2, true, "island", 5); putPads(r2.pads);
  const i2 = island(2, r2.sgB);
  // run 3: the drifting islands stay on the rail line
  let sg = i2.sg + ISL_R + DGAP;
  for (let i = 0; i < 5; i++) { const f = frame(sg + DRIFT_D / 2); items.push({ k: "drift", x: f.x, z: f.z, sg: sg + DRIFT_D / 2, lat: 0, yaw: Math.atan2(f.tx, f.tz), w: DRIFT_W, d: DRIFT_D, tx: f.tx, tz: f.tz }); sg += DRIFT_D + DGAP; }
  const i3 = island(3, sg + ISL_R);
  // run 4: island 3 -> the far shore (one swing to the left)
  const r4 = solve({ x: i3.x, z: i3.z, r: ISL_R }, i3.sg, 3, -1, SWING.run4, false, "shore", 10); putPads(r4.pads);
  return { items, end: r4.sgB, frame, runs: [r1.sgB, r2.sgB, i3.sg, r4.sgB] };
}
let LAY;
for (let it = 0; it < 30; it++) {
  LAY = layoutPond();
  if (Math.abs(LAY.end - PL) < 0.002) break;
  PL = LAY.end; setPond(PL); runSecs();
}
if (Math.abs(LAY.end - PL) >= 0.002) throw new Error(`pond length does not converge: ${LAY.end} vs ${PL}`);
{
  const { items, frame } = LAY;
  // the lantern post on each island: on the side the winding runs do not use (island 1 left, 2 and 3 right)
  const postLat = { 1: -(ISL_R - 1.0), 2: ISL_R - 1.0, 3: ISL_R - 1.0 };
  const gaps = [];
  const shapes = items.map((it) => (it.k === "island" ? { x: it.x, z: it.z, r: it.r } : { x: it.x, z: it.z, yaw: it.yaw, w: it.w, d: it.d }));
  for (let i = 1; i < shapes.length; i++) gaps.push(shapeDist(shapes[i - 1], shapes[i]));
  json.pond = { gaps: gaps.map(r3), length: r3(PL), walkGap: WALK_GAP, swing: SWING, islands: [] };
  let dk = 0, bk = 0;
  for (const it of items) {
    const p = { x: it.x, z: it.z }, yaw = r3(it.yaw);
    if (it.k === "island") {
      pieces.push({ type: "disc", x: r3(p.x), y: r3(POND.top - 0.9), z: r3(p.z), r: it.r, h: 1.8, barrier: true, tight: true, mallow: "island", lantern: it.n, beat: "B", hop: hop++ });
      // the jelly lantern on its post (solid post, the lantern is decor)
      const f = frame(it.sg), q = { x: f.x + f.tz * postLat[it.n], z: f.z - f.tx * postLat[it.n] };
      pieces.push({ type: "disc", x: r3(q.x), y: r3(POND.top + 1.5), z: r3(q.z), r: 0.28, h: 3.0, barrier: true, lanternPost: it.n }); // T142: up to the lantern's cherry (h 2.2 ended under the lantern: a jump onto the post stood inside it)
      json.pond.islands.push({ n: it.n, x: r3(p.x), z: r3(p.z), r: it.r, post: { x: r3(q.x), z: r3(q.z) } });
    } else if (it.k === "bob") {
      movers.push({ from: { x: r3(p.x), y: POND.padTop, z: r3(p.z) }, to: { x: r3(p.x), y: POND.padTop, z: r3(p.z) }, w: it.w, h: 0.5, d: it.d, period: 6, pause: 0.8, phase: r3((bk * 1.37) % POND.bob.period), yaw, bob: { ...POND.bob }, look: "mallow", tight: true, beat: "B", hop: hop++ });
      bk++;
    } else {
      // sideways along the rail's right normal (as before: +-travel/2)
      const T = POND.drift.travel / 2, a = { x: p.x - it.tz * T, z: p.z + it.tx * T }, b = { x: p.x + it.tz * T, z: p.z - it.tx * T }, flip = dk % 2;
      movers.push({ from: { x: r3((flip ? b : a).x), y: POND.top, z: r3((flip ? b : a).z) }, to: { x: r3((flip ? a : b).x), y: POND.top, z: r3((flip ? a : b).z) }, w: it.w, h: 0.5, d: it.d, period: POND.drift.period, pause: POND.drift.pause, phase: 0, yaw, look: "mallow", tight: true, drifting: true, beat: "B", hop: hop++ });
      dk++;
    }
  }
  // report: hop headings against the rail and the turn between hops
  const hd = []; for (let i = 1; i < items.length; i++) hd.push(Math.atan2(items[i].x - items[i - 1].x, items[i].z - items[i - 1].z));
  const rail0 = (i) => { const f = frame(items[i].sg); return Math.atan2(f.tx, f.tz); };
  const wrap = (a) => ((a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const dev = hd.map((h, i) => wrap(h - rail0(i + 1)) / DEG), turn = hd.slice(1).map((h, i) => wrap(h - hd[i]) / DEG);
  console.log("hop heading off the rail (deg):", dev.map((d) => d.toFixed(0)).join(" "));
  console.log("turn between hops (deg):", turn.map((d) => d.toFixed(0)).join(" "));
  console.log("drawn gaps:", gaps.map((g) => g.toFixed(2)).join(" "), "pond length", PL.toFixed(2), "runs at", LAY.runs.map((v) => v.toFixed(1)).join(" "));
}

// ---- beat C: the climb round the ice-cream spire (stations 10-13; S = metres along their rail from the meadow's end) ----
export const CLIMB = { gum: 0.95, gumTop: 0.9, pillar: 2.4, p3: 2.2, gumHi: 0.9, padR: 0.85, padH: 0.35, padBounce: 3.8, bounceGap: 1.0, dock: 0.7, ttR: 2.6, ttPad: 1.9, ttPeriod: 14, ttTop: 8.4 };
{
  const climb = secs.filter((s) => s.sec.beat === "climb");
  const C = chain(climb.map((s) => s.out.rail));
  const y0 = climb[0].cur.y;
  const K = CLIMB;
  // the chain: [radius / span, top, kind]; the "hop" gaps share what is left of the rail, the bounce gap and the dock are fixed
  const chainItems = [
    { k: "gum", r: K.gum, top: 0.9 }, { k: "gum", r: K.gum, top: 1.8 }, { k: "gum", r: K.gum, top: 2.7 }, { k: "gum", r: K.gum, top: 3.6 },
    { k: "pillar", r: K.pillar, top: 4.5, n: 1, pad: true }, { k: "pillar", r: K.pillar, top: 7.5, n: 2, before: K.bounceGap },
    { k: "tt", before: K.dock }, { k: "gum", r: K.gum, top: 9.3 }, { k: "gum", r: K.gum, top: 10.2 }, { k: "pillar", r: K.p3, top: 11.1, n: 3 },
    { k: "gum", r: K.gumHi, top: 12.05 }, { k: "gum", r: K.gumHi, top: 13.0 },
  ];
  const span = (it) => (it.k === "tt" ? K.ttPad + 2 * K.ttR : 2 * it.r);
  const fixedLen = chainItems.reduce((s, it) => s + span(it) + (it.before || 0), 0);
  const nFree = chainItems.filter((it) => it.before === undefined).length + 1; // + the last gap onto the cone top
  const g = (C.len - fixedLen) / nFree;
  if (g < 1.0 || g > 1.4) throw new Error(`climb gap ${g.toFixed(2)} m`);
  let s = 0;
  json.climb = { gap: r3(g), pillars: [] };
  for (const it of chainItems) {
    s += it.before !== undefined ? it.before : g;
    if (it.k === "tt") {
      const A = C.at(s + K.ttPad / 2), B = C.at(s + K.ttPad / 2 + 2 * K.ttR), O = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 }, r = Math.hypot(A.x - O.x, A.z - O.z);
      const a0 = Math.atan2(A.x - O.x, A.z - O.z);
      // ride round the outside (away from the spire, which stands on the inside of the left-hand spiral)
      const spire = C.at(s + K.ttPad / 2 + K.ttR, -C.len / Math.PI); // roughly the spiral's centre (radius ~ 50 m / PI on the left)
      const mid = (dir) => ({ x: O.x + Math.sin(a0 + dir * Math.PI / 2) * r, z: O.z + Math.cos(a0 + dir * Math.PI / 2) * r });
      const dir = Math.hypot(mid(1).x - spire.x, mid(1).z - spire.z) > Math.hypot(mid(-1).x - spire.x, mid(-1).z - spire.z) ? 1 : -1;
      for (const [k, ph] of [[0, 0], [1, K.ttPeriod / 2]]) {
        movers.push({ from: { x: r3(A.x), y: y0 + K.ttTop, z: r3(A.z) }, to: { x: r3(A.x), y: y0 + K.ttTop, z: r3(A.z) }, w: K.ttPad, h: 0.4, d: K.ttPad, period: K.ttPeriod, pause: 0, phase: ph,
          orbit: { x: r3(O.x), z: r3(O.z), r: r3(r), a0: r3(a0), dir }, look: "coneCap", turntable: k, beat: "C", hop });
      }
      json.climb.turntable = { x: r3(O.x), z: r3(O.z), r: r3(r), top: y0 + K.ttTop, A: { x: r3(A.x), z: r3(A.z) }, B: { x: r3(B.x), z: r3(B.z) }, dir };
      hop++;
      s += span(it);
      continue;
    }
    const c = C.at(s + it.r);
    pieces.push({ type: "disc", x: r3(c.x), y: r3(y0 + it.top - (it.top + 2.4) / 2), z: r3(c.z), r: it.r, h: r3(it.top + 2.4), barrier: true, mallow: it.k === "pillar" ? "pillar" : "gumdrop", pillar: it.n, beat: "C", hop: hop++ });
    if (it.n) json.climb.pillars.push({ n: it.n, x: r3(c.x), z: r3(c.z), r: it.r, top: y0 + it.top });
    if (it.pad) { // the bounce pad on pillar 1, at its far side (towards pillar 2)
      const q = C.at(s + 2 * it.r - K.padR - 0.1);
      pieces.push({ type: "disc", x: r3(q.x), y: r3(y0 + it.top + K.padH / 2), z: r3(q.z), r: K.padR, h: K.padH, barrier: true, drum: true, bounce: K.padBounce, pad: true, beat: "C", hop: hop++ });
    }
    s += 2 * it.r;
  }
  s += g;
  if (Math.abs(s - C.len) > 0.01) throw new Error(`climb chain ${s.toFixed(2)} vs rail ${C.len.toFixed(2)}`);
  // the spire: roughly the centre of the spiral (stations 11-13), on its inside
  { const a = C.at(16 + 6), b = C.at(28 + 6), c = C.at(40 + 5);
    // circumcentre of three points on the spiral
    const ax = a.x, az = a.z, bx = b.x, bz = b.z, cx = c.x, cz = c.z, dd = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
    const ux = ((ax * ax + az * az) * (bz - cz) + (bx * bx + bz * bz) * (cz - az) + (cx * cx + cz * cz) * (az - bz)) / dd;
    const uz = ((ax * ax + az * az) * (cx - bx) + (bx * bx + bz * bz) * (ax - cx) + (cx * cx + cz * cz) * (bx - ax)) / dd;
    json.spire = { x: r3(ux), z: r3(uz), y: y0 }; }
}
json.pieces = pieces;
json.movers = movers;

// ---- the 12 sugar drops at the map's spots (drops(): evenly from the start of beat A to 12 m before the end, alternating sides 2.2 m off
// the centre line); a spot over the syrup / in the air moves to the nearest static ground along the path; the drum court's spot goes on
// the small high ledge (the super drum's reward) ----
export const MAP_LENS = [30, 58, 20, 24, 16, PL * 64 / 107, PL * 43 / 107, 14, 45.5, 16, 12, 12, 10, 14];
const MAP_LEN = MAP_LENS.reduce((a, b) => a + b, 0); // 378 m
const A0 = 90, B1 = MAP_LEN - 12;
const st = assembleStage({ ...json });
const rail = st.rail;
const cum = [0];
for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
const total = cum[cum.length - 1];
const scale = total / MAP_LEN;
function at(d) {
  d = Math.max(0, Math.min(total, d));
  let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
  const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
}
const world = createWorld({ player: JSON.parse(readFileSync("src/config.json", "utf8")).player, pieces: st.pieces.filter((p) => !p.wall && !p.drum && !p.lanternPost), movers: [] });
const gems = [];
for (let k = 0; k < 12; k++) {
  const dMap = A0 + ((k + 0.5) / 12) * (B1 - A0), side = k % 2 ? 1 : -1; // map: + = left of the walk
  let placed = null;
  if (dMap > 110 && dMap < 134) { // the drum court: on the small high ledge
    const L = st.pieces.find((p) => p.mallow === "ledge");
    placed = { x: L.x, y: L.y + L.h / 2, z: L.z, ledge: true };
  }
  for (let off = 0; !placed && off <= 16; off += 0.5) {
    for (const sg of off ? [1, -1] : [1]) {
      const q = at(dMap * scale + sg * off), lx = -q.tz * side * 2.2, lz = q.tx * side * 2.2; // the left of heading (tx, tz) is (-tz, tx)
      for (const lat of [1, 0.5, 0]) {
        const x = q.x + lx * lat, z = q.z + lz * lat, gy = world.groundHeight(x, z, q.y + 6);
        if (gy > -Infinity && gy > q.y - 3 && gy < q.y + 6 && world.distanceToEdge({ x, y: gy, z }) > 0.5) { placed = { x, y: gy, z }; break; }
      }
      if (placed) break;
    }
  }
  if (!placed) throw new Error(`drop ${k} has no ground near d=${dMap}`);
  gems.push({ x: +placed.x.toFixed(3), y: +placed.y.toFixed(3), z: +placed.z.toFixed(3) });
}
for (let i = 0; i < gems.length; i++) for (let j = i + 1; j < gems.length; j++) if (Math.hypot(gems[i].x - gems[j].x, gems[i].z - gems[j].z) < 1.5) throw new Error(`drops ${i} and ${j} on the same spot`);
json.gems = gems;

// ---- T137e: the sign posts: one on solid ground 2.5-10 m before each challenge (texts: public/story/candy-s2-sign-*.txt) ----
{
  const R = railDist(rail), dirAt = (p) => R.at(R.dist(p)), side = (q, x, z, along, lat, s = 1) => ({ x: x - q.tx * along + q.tz * lat * s, z: z - q.tz * along - q.tx * lat * s }); // `along` m back from (x, z), `lat` m to the right (s = -1: left)
  const drum1 = pieces.find((p) => p.drum && p.hop === 0), court1 = pieces.find((p) => p.drum && p.beat === "A" && p.hop === 2 && !p.choice);
  const bob1 = movers.find((m) => m.bob), drift1 = movers.find((m) => m.drifting);
  const isl2 = json.pond.islands[1], pil1 = json.climb.pillars[0], pil2 = json.climb.pillars[1], tt = json.climb.turntable;
  const at = (o) => ({ x: o.x ?? o.from.x, z: o.z ?? o.from.z });
  const q2 = dirAt(isl2), p1 = dirAt(pil1), p2 = dirAt(pil2);
  const specs = [
    { id: "s2-drum", script: "candy-s2-sign-drum", challenge: "bounce drum over the marshmallow wall", at: at(drum1), back: 5, side: 1, lat: 2.6 },
    { id: "s2-court", script: "candy-s2-sign-court", challenge: "the drum court (choose a drum)", at: at(court1), back: 5, side: -1, lat: 2.6 },
    { id: "s2-pond", script: "candy-s2-sign-pond", challenge: "pond islands (bobbing pads)", at: at(bob1), back: 5.5, side: 1, lat: 2.0 },
    { id: "s2-drift", script: "candy-s2-sign-drift", challenge: "drifting islands (the sign stands on lantern island 2)", at: at(drift1), back: 7, side: -1, lat: 2.3, explicit: side(q2, isl2.x, isl2.z, 1.2, 2.3, -1) },
    { id: "s2-pad", script: "candy-s2-sign-pad", challenge: "spire bounce pad (the sign stands on pillar 1)", at: { x: pieces.find((p) => p.pad).x, z: pieces.find((p) => p.pad).z }, back: 3, side: 1, lat: 1.5, explicit: { ...side(p1, pil1.x, pil1.z, 1.2, 1.5, 1), y: pil1.top } },
    { id: "s2-turn", script: "candy-s2-sign-turntable", challenge: "turntable (the sign stands on pillar 2)", at: at(movers.find((m) => m.turntable === 0)), back: 4, side: -1, lat: 1.5, explicit: { ...side(p2, pil2.x, pil2.z, -0.3, 1.5, -1), y: pil2.top } },
  ];
  const keep = [...gems.map((g) => ({ x: g.x, z: g.z, r: 1.6 })), ...st.checkpoints.map((c) => ({ x: c.x, z: c.z, r: 2.2 }))];
  const r = placeSigns(specs, { rail, groundAt: (x, z, y) => world.groundHeight(x, z, y + 1.5), keepOff: keep, edgeDist: (p) => world.distanceToEdge(p) });
  json.signs = r.signs;
  json.pieces = [...json.pieces, ...r.pieces];
  for (const sg of r.signs) console.log(`sign ${sg.id}: (${sg.x}, ${sg.y}, ${sg.z}) ${(R.dist(sg.at) - R.dist(sg)).toFixed(1)} m before ${sg.challenge}`);
}
// ---- T149: dessert walkers on the plain stretches (rules: team/reports/T149-shots/tools/walkers.mjs): cupcakes on the meadow road (stations 1-2),
// gummies on the path from the far shore to the spire (stations 8-9); nothing on the drums, the court, the pond or the climb ----
{
  const spans = sectionSpans(json);
  addWalkers(json, { windows: [stationWindow(spans, 1, 2, "cupcake", { gap: 14 }), stationWindow(spans, 8, 9, "gummy", { gap: 14 })] });
}
writeFileSync("public/stages/candy-s2.json", JSON.stringify(json, null, 1) + "\n");
console.log(`wrote candy-s2.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, ${pieces.length} raw pieces, ${movers.length} movers, pond ${json.pond.length} m, climb gap ${json.climb.gap} m, top y ${Math.max(...rail.map((p) => p.y)).toFixed(2)}`);
