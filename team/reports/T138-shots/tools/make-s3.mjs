// T138: writes public/stages/candy-s3.json (Spoke 3 Cupcake Cliffs) from the approved spoke map (team/plans/dessert-spoke-maps.html,
// SPOKES[2]: 19 stations, 430 m, Y 12 -> 31.9, S-bends on the runs >= 20 m, the wrapper cave, 4 switchbacks with hairpins, CP3 on the valve
// ledge, the stepped-ledge summit, key 6 m before the end by the cherry, 12 sugar drops). Every section carries its map `station` (1..19).
// Built on the Spoke 1 / 2 pattern (team/reports/T137e-shots/tools/make-s2.mjs) with every owner lesson of T136b-T137g built in:
//   beat A  stations 3-5   the cave mouth in a giant cupcake's pleated wrapper, then the wrapper cave (a pleated tunnel through a chain of
//                          giant cupcakes, rising gently): pit 1 = 6 sprinkle-light stepping ledges over a cream pit (tight discs on a winding
//                          line), pit 2 = two cupcake-liner pads turning slowly round a candle (orbit movers: hop on, ride half a turn, hop off);
//                          the tunnel rises to the portal on the frosting face;
//   beat B  stations 6-12  4 switchback legs with 3 hairpins (bend `hairpin`: 180 degrees in 10 m) up the frosting tiers: leg 1 two cracks
//                          in the frosting (gapRun, 1.5 m), leg 2 three frosting drips sliding across the ledge (rollers, look "drip",
//                          `noHold`: they keep their rhythm), leg 3 the valve ledge with CP3 (static open valve stand-in), leg 4 a moving wafer
//                          platform over a crevasse (hop on, ride, hop off);
//   beat C  stations 13-19 the frosting rim walk to the summit cupcake's frosting top (a walkable plaza: a missed ledge lands there, never out of
//                          the level), 9 stepped wafer ledges round the cream swirl (tight, rises <= 0.8 m) and the rising-and-falling cream
//                          lift (an elevator mover between the landing and the upper ledges: the timing element), the summit cream top, key 3
//                          by the cherry, the stone end gate (T135 flow back to the hub at gate S3).
// The beat pieces are raw: stepping ledges / ledges / plaza = barrier discs / oboxes (collision only; src/world/dessert/cliffs.js draws them),
// liner pads / wafer / lift = movers (actors/hazards.js looks "liner" / "wafer" / "creamLift"), drips = rollers (look "drip"). The pits, the
// liner crossing, the crevasse and the climb are `air` sections (rail only). json.cliffs lists what the look needs (tunnel, cupcakes, pits,
// slots, plaza, swirl, valve, drips) and the fall floors (the cream in the pits and cracks: stage.groundAt, a fall into it costs a heart).
// T147: station 18 = a 5 m checkpoint pad (CP3b, after the summit climb) + a 7 m ramp.
// Run from the repo root: node team/reports/T138-shots/tools/make-s3.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { frame2 } from "../../../../src/world/setpieces/path.js";
import { createRibbon, ribbonPointAt } from "../../../../src/world/ribbon.js";
import { placeSigns, railDist } from "./signSpots.mjs";
import { addWalkers, sectionSpans, stationWindow } from "../../T149-shots/tools/walkers.mjs"; // T149
import { CB } from "../../../../src/world/dessert/cliffs.js"; // T138b: the drawn frosting rim width (the summit ridge's collision follows it)

const DEG = Math.PI / 180;
const P_RADIUS = JSON.parse(readFileSync("src/config.json", "utf8")).player.radius;
const r3 = (v) => Math.round(v * 1000) / 1000;
const arcR = (len, deg) => +(len / (deg * DEG)).toFixed(4);
const Y0 = 12; // Tier 2 of the hub
const YAW0 = r3(Math.atan2(Math.cos(149 * DEG), Math.sin(149 * DEG))); // the map's bearing 149 deg: the game's x / z then match the map's east / north
const RC = arcR(90, 120); // the wrapper cave's arc (station 4: 90 m turning 120 deg right)
const WT = 8, WL = 6, WC = 6, WS = 4.5, WR = 5, WG = 6; // terrace, wafer ledge, cave, switchback legs, rim walk, summit top

// ---- beat numbers ----
export const PIT1 = { n: 6, r: 1.15, gap: 1.45, swing: 1.35, rise: 0.5, cream: 1.8 }; // stepping ledges (tight discs): drawn gap 1.45 (real 1.21-1.33)
export const PIT2 = { pad: 2.5, r: 2.8, dock: 1.2, period: 16, cream: 1.8 };          // liner turntable: 2 pads, 1.1 m/s, docks 1.2 m (real 1.08)
export const LEG = { gaps: 2, gap: 1.5, slab: 3.3, crack: 3.0 };                       // leg 1 cracks (ribbon ends: real gap 1.5)
export const DRIP = { lanes: [5.5, 10.0, 14.5], length: 1.2, radius: 0.38, speed: 1.6, rest: 1.85, delays: [0, 2.3, 4.7], up: 2.7, down: 2.55 };
export const WAFER = { gap: 7.0, along: 2.6, across: 3.2, dock: 1.2, period: 6, pause: 1.0 }; // leg 4: travel 2.0 m at 1.0 m/s
export const CLIMB = { ledge: 3.0, across: 3.2, landing: 4.0, landingAcross: 4.4, lift: 2.8, liftAcross: 3.0, dock: 1.3, liftPeriod: 8, liftPause: 1.4, thick: 0.6, swing: 1.0 };
export const PLAZA_Y = Y0 + 9.3; // the summit cupcake's frosting top = the rim walk's height (21.3)

let PIT1_DEG = 31.9; // iterated so the stepping-ledge chain fits its pit exactly
const pit1 = { station: 4, type: "bend", air: true, dir: "right", angle: PIT1_DEG, radius: RC, rise: PIT1.rise, width: WC, beat: "pit1", tunnel: true };
// ribbon end -> [dock] pad A ... pad B [dock] -> ribbon (centres 2 r apart). The pads keep the pit's middle yaw while the two path ends are turned
// by half the pit's arc: the dock spacing grows by the pad corner's offset so the true (corner) gap is PIT2.dock at both ends
let PIT2_DOCK = PIT2.dock;
for (let it = 0; it < 4; it++) PIT2_DOCK = PIT2.dock + (PIT2.pad / 2) * Math.tan((2 * PIT2_DOCK + PIT2.pad + 2 * PIT2.r) / RC / 2);
const PIT2_LEN = 2 * PIT2_DOCK + PIT2.pad + 2 * PIT2.r;
const cave4e = { station: 4, type: "bend", dir: "right", angle: 0, radius: RC, rise: 0.6, width: WC, tunnel: true };
const setPit1 = (deg) => { PIT1_DEG = deg; pit1.angle = deg; cave4e.angle = r3(120 - 24 - deg - 22 - PIT2_LEN / RC / DEG); };
setPit1(PIT1_DEG);
const sections = [
  // 1 frosting terrace outside the hub gate (24 m, S-bend swinging right first)
  { station: 1, type: "curve", length: 24, dir: "right", amplitude: 38, waves: 1, width: WT },
  // 2 wafer ledge walk toward the giant cupcake (70 m, turns 20 deg left; S-bend left first, 2 waves)
  { station: 2, type: "curve", length: 58, dir: "left", amplitude: 38, waves: 2, width: WL },
  { station: 2, type: "bend", dir: "left", angle: 20, radius: arcR(12, 20), width: WL },
  // 3 the cave mouth in the paper wrapper (10 m)
  { station: 3, type: "straight", length: 10, width: WC, beat: "mouth" },
  // 4 the wrapper cave (90 m turning 120 deg right on one arc, +1.5): entrance hall, pit 1 (stepping ledges), rest ledge, pit 2 (liners), last hall
  { station: 4, type: "bend", dir: "right", angle: 24, radius: RC, rise: 0.2, width: WC, tunnel: true, beat: "hall1" },
  pit1,
  { station: 4, type: "bend", dir: "right", angle: 22, radius: RC, rise: 0.2, width: WC, tunnel: true, beat: "hall2" },
  { station: 4, type: "bend", air: true, dir: "right", angle: r3(PIT2_LEN / RC / DEG), radius: RC, width: WC, beat: "pit2", tunnel: true },
  cave4e,
  // 5 the tunnel rises to the frosting face (20 m turning 60 deg left, +1.5): the turn first (it keeps the summit off the tunnel's line), then
  // the climb out (the portal on the way), up to leg 1
  { station: 5, type: "bend", dir: "left", angle: 60, radius: 8, width: WC, cut: true, beat: "turn5" },
  { station: 5, type: "rampUp", length: r3(20 - 8 * 60 * DEG), rise: 1.5, width: WC, cut: true, beat: "rise" },
  // 6 switchback 1 (18 m map, +1.3): a ramp, then two cracks in the frosting
  { station: 6, type: "rampUp", length: 6.5, rise: 1.3, width: WS, beat: "leg1" },
  { station: 6, type: "gapRun", gaps: LEG.gaps, gap: LEG.gap, platform: LEG.slab, width: WS, beat: "cracks" },
  // 7 hairpin (10 m, 180 deg left)
  { station: 7, type: "bend", hairpin: true, dir: "left", angle: 180, radius: arcR(10, 180), width: WS, beat: "pin1" },
  // 8 switchback 2 (18 m, +1.3): the sliding frosting drips
  { station: 8, type: "rampUp", length: 18, rise: 1.3, width: WS, beat: "drips" },
  // 9 hairpin (180 deg right)
  { station: 9, type: "bend", hairpin: true, dir: "right", angle: 180, radius: arcR(10, 180), width: WS, beat: "pin2" },
  // 10 the valve ledge (18 m, +1.3) with CP3 (static open valve stand-in)
  { station: 10, type: "rampUp", length: 7.5, rise: 1.3, width: WS, beat: "leg3" },
  { station: 10, type: "checkpointPad", length: 10.5, width: WS, beat: "valve" },
  // 11 hairpin (180 deg left)
  { station: 11, type: "bend", hairpin: true, dir: "left", angle: 180, radius: arcR(10, 180), width: WS, beat: "pin3" },
  // 12 switchback 4 (18 m, +1.4): a ramp, the crevasse with the moving wafer platform, the far ledge
  { station: 12, type: "rampUp", length: 7, rise: 1.4, width: WS, beat: "leg4" },
  { station: 12, type: "straight", air: true, length: WAFER.gap, width: WS, beat: "crevasse" },
  { station: 12, type: "straight", length: 18 - 7 - WAFER.gap, width: WS, beat: "leg4b" },
  // 13 the frosting rim walk (40 m, turns 90 deg right, +1.0; S-bend right first): up first, so it meets the plaza level early
  { station: 13, type: "bend", dir: "right", angle: 90, radius: arcR(12, 90), rise: 1.0, width: WR, beat: "rim0" },
  { station: 13, type: "curve", length: 22, dir: "right", amplitude: 38, waves: 1, width: WR, beat: "rim" },
  { station: 13, type: "straight", length: 6, width: WR, beat: "rim2" },
  // 14-17 the stepped ledges round the cream swirl (rail only; the ledges and the cream lift are raw)
  { station: 14, type: "straight", air: true, length: 14, rise: 2.4, width: 4, beat: "climb" },
  { station: 15, type: "bend", air: true, dir: "left", angle: 90, radius: arcR(10, 90), rise: 2.2, width: 4, beat: "climb" },
  { station: 16, type: "straight", air: true, length: 14, rise: 2.4, width: 4, beat: "climb" },
  { station: 17, type: "bend", air: true, dir: "left", angle: 90, radius: arcR(10, 90), rise: 2.4, width: 4, beat: "climb" },
  // 18 the summit cream top (12 m, +1.2). T147: an extra checkpoint (CP3b) right after the summit climb (the wafer ledges round the cream
  // swirl + the cream lift): a 5 m pad where the last hop lands, then the ramp (7 m, +1.2); the same straight line, so the rail and the
  // look's map metres are unchanged (the summit ridge follows the ribbons)
  { station: 18, type: "checkpointPad", length: 5, width: WG, beat: "summit" },
  { station: 18, type: "rampUp", length: 7, rise: 1.2, width: WG, beat: "summit" },
  // 19 key 3 by the cherry, the end gate (14 m = 4 m + the 10 m goal pad; the key 3 m before the gate = 6 m before the end)
  { station: 19, type: "straight", length: 4, width: WG, beat: "top" },
];

const json = {
  id: "candy-s3",
  name: "Cupcake Cliffs",
  version: 2,
  theme: "dessert",
  spokeLook: "cliffs",
  note: "T138: Spoke 3 from the approved spoke map (team/plans/dessert-spoke-maps.html S3). Sections carry their map station (1..19). Beat A: the wrapper cave through a chain of giant cupcakes (sprinkle-light stepping ledges over a cream pit, two cupcake-liner pads turning round a candle); beat B: 4 switchback legs with 3 hairpins up the frosting tiers (cracks, sliding frosting drips, CP3 on the valve ledge, a moving wafer platform over a crevasse); beat C: the rim walk to the summit cupcake's frosting top, stepped wafer ledges round the cream swirl with a rising cream lift, key 3 by the cherry. Small platforms over the cream are `tight` (T137c); every jump hop leaves >= 1.0 m of real gap after the landing catch (T137b). Generated by team/reports/T138-shots/tools/make-s3.mjs.",
  start: { x: 0, y: Y0, z: 0, yaw: YAW0 },
  enemyDensity: 0,
  decor: false,
  dapple: false,
  // no "fallCostsHeart": false (T131 owner rule: every fall costs a heart); killY under the cave's cream pits, the cracks / crevasse / pits
  // also have their own fall floor (json.cliffs.floors -> stage.groundAt: she sinks 1.5 m into the cream, then the fall rule)
  killY: 9,
  returnTo: { stage: "candy", spawn: "gate3" },
  key: { n: 3, color: "straw", before: 3 },
  fog: { color: "#F6D2C8", density: 0.0085 },
  light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
  sky: ["#F3A6C6", "#FFDCC0"],
  // biome row 4: a wafer-biscuit path with vanilla cream and pink frosting banks (palette colours; pieces.js keys the trail texture on it)
  trail: {
    earth: "#F6E3B4", earthLight: "#FFF4E0", earthDark: "#E2B370", pebble: "#F8C9DA", pebbleDark: "#E2B370",
    grass: "#F8C9DA", grassLight: "#FFF4E0", grassDark: "#F49AB9", moss: "#FFF6E6", root: "#6B3E2A", bankEarth: "#6B3E2A",
    stone: "#E2B370", stoneLight: "#FFF4E0", stoneDark: "#6B3E2A", stoneMoss: "#A6E3CC",
  },
  goalPad: { length: 10 },
  sections,
};

// ---- run the sections ----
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
const secOf = (beat, k = 0) => secs.filter((s) => s.sec.beat === beat)[k];
// a polyline walker over rail points: the point s m along, its tangent; lat m to its right (game axes: right of (tx, tz) is (tz, -tx))
function chain(rails) {
  const P = [];
  for (const r of rails) for (const p of r) { const l = P[P.length - 1]; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 1e-6) P.push(p); }
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const at = (s, lat = 0) => {
    const c = Math.max(0, Math.min(cum[cum.length - 1], s)), e = s - c;
    let i = 1; while (i < P.length - 1 && cum[i] < c) i++;
    const a = P[i - 1], b = P[i], L = cum[i] - cum[i - 1] || 1, f = (c - cum[i - 1]) / L, tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
    return { x: a.x + (b.x - a.x) * f + tx * e + tz * lat, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f + tz * e - tx * lat, tx, tz, yaw: Math.atan2(tx, tz) };
  };
  return { at, len: cum[cum.length - 1], P };
}
const pieces = [], movers = [], rollers = [];
let hop = 0; // walking order of the beats' stepping surfaces (the tests' bot and the hop checks follow it)

// ---- beat A, pit 1: the sprinkle-light stepping ledges (6 tight discs on a winding line; edge gaps exactly PIT1.gap) ----
function layoutPit1() {
  const s = secOf("pit1"), C = chain([s.out.rail]), y0 = s.cur.y, L = C.len;
  const latf = (sg) => PIT1.swing * Math.sin((2 * Math.PI * sg) / L) * Math.sin((Math.PI * sg) / L) * 1.6; // an S across the pit, soft at both ends
  const discs = [];
  let sg = PIT1.gap + PIT1.r, prev = null;
  for (let k = 0; k < PIT1.n; k++) {
    if (prev) { // the next centre: exactly r + gap + r from the previous one
      let lo = sg, hi = sg + 6;
      for (let it = 0; it < 50; it++) { const m = (lo + hi) / 2, q = C.at(m, latf(m)); if (Math.hypot(q.x - prev.x, q.z - prev.z) < 2 * PIT1.r + PIT1.gap) lo = m; else hi = m; }
      sg = (lo + hi) / 2;
    }
    const q = C.at(sg, latf(sg));
    prev = { x: q.x, z: q.z, sg };
    discs.push({ x: q.x, z: q.z, sg, top: y0 + (PIT1.rise * (k + 1)) / (PIT1.n + 1) });
  }
  const end = C.at(L), last = discs[discs.length - 1];
  const along = (last.x - end.x) * end.tx + (last.z - end.z) * end.tz; // < 0: before the far ribbon's start line
  return { discs, err: -along - PIT1.r - PIT1.gap, C };
}
let P1;
for (let it = 0; it < 40; it++) {
  P1 = layoutPit1();
  if (Math.abs(P1.err) < 0.002) break;
  setPit1(PIT1_DEG - (P1.err / RC) / DEG); runSecs();
}
if (Math.abs(P1.err) >= 0.002) throw new Error(`pit 1 does not converge (${P1.err})`);
json.cliffs = { pits: [], slots: [], floors: [] };
{
  const s = secOf("pit1");
  for (const d of P1.discs) pieces.push({ type: "disc", x: r3(d.x), y: r3(d.top - 0.6), z: r3(d.z), r: PIT1.r, h: 1.2, barrier: true, tight: true, cliff: "stepLight", beat: "A", group: "pit1", hop: hop++ });
  json.cliffs.pits.push({ n: 1, kind: "ledges", s0: 0, from: { x: r3(s.cur.x), y: r3(s.cur.y), z: r3(s.cur.z), yaw: r3(s.cur.yaw) }, to: { x: r3(s.out.exit.x), y: r3(s.out.exit.y), z: r3(s.out.exit.z), yaw: r3(s.out.exit.yaw) }, cream: r3(s.cur.y - PIT1.cream) });
}
// ---- beat A, pit 2: the cupcake-liner turntable (two tight liner pads riding round a candle, half a turn apart) ----
{
  const s = secOf("pit2"), C = chain([s.out.rail]), y0 = s.cur.y;
  const a = C.at(PIT2_DOCK + PIT2.pad / 2), b = C.at(C.len - PIT2_DOCK - PIT2.pad / 2), O = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, r = Math.hypot(a.x - O.x, a.z - O.z);
  const a0 = Math.atan2(a.x - O.x, a.z - O.z), mid = C.at(C.len / 2), yaw = r3(mid.yaw);
  // ride round the side away from the hall's sign (the left of the walk): +1 = clockwise from above
  const dir = 1;
  for (const [k, ph] of [[0, 0], [1, PIT2.period / 2]]) {
    movers.push({ from: { x: r3(a.x), y: r3(y0), z: r3(a.z) }, to: { x: r3(a.x), y: r3(y0), z: r3(a.z) }, w: PIT2.pad, h: 0.5, d: PIT2.pad, yaw, period: PIT2.period, pause: 0, phase: ph,
      orbit: { x: r3(O.x), z: r3(O.z), r: r3(r), a0: r3(a0), dir }, look: "liner", tight: true, liner: k, beat: "A", group: "pit2", hop });
  }
  hop++;
  json.cliffs.pits.push({ n: 2, kind: "liners", from: { x: r3(s.cur.x), y: r3(s.cur.y), z: r3(s.cur.z), yaw: r3(s.cur.yaw) }, to: { x: r3(s.out.exit.x), y: r3(s.out.exit.y), z: r3(s.out.exit.z), yaw: r3(s.out.exit.yaw) }, cream: r3(y0 - PIT2.cream), pivot: { x: r3(O.x), z: r3(O.z), r: r3(r) } });
}

// ---- beat B: the cracks in leg 1, the drips on leg 2, the valve on leg 3, the moving wafer over the crevasse on leg 4 ----
const ribbonsOf = (beat) => secOf(beat).out.path;
{ // leg 1: the two cracks (gapRun breaks): a slot each, cream LEG.crack m under the ledge
  const rbs = ribbonsOf("cracks");
  for (let i = 0; i < rbs.length - 1; i++) {
    const A = rbs[i], B = rbs[i + 1], ea = A.points[A.points.length - 1], eb = B.points[0], y = A.elev[A.elev.length - 1], yaw = Math.atan2(eb.x - ea.x, eb.z - ea.z);
    json.cliffs.slots.push({ kind: "crack", a: { x: r3(ea.x), z: r3(ea.z) }, b: { x: r3(eb.x), z: r3(eb.z) }, y: r3(y), yaw: r3(yaw), hw: WS / 2, cream: r3(y - LEG.crack) });
  }
}
{ // leg 2: the frosting drips sliding across the ledge from the uphill side (the right: leg 3 lies to the right of leg 2)
  const rb = createRibbon(ribbonsOf("drips")[0]);
  DRIP.lanes.forEach((s, k) => {
    const q = ribbonPointAt(rb, s), rx = q.tz, rz = -q.tx; // right of the walk
    const from = { x: r3(q.x + rx * DRIP.up), y: r3(q.y), z: r3(q.z + rz * DRIP.up) }, to = { x: r3(q.x - rx * DRIP.down), y: r3(q.y), z: r3(q.z - rz * DRIP.down) };
    rollers.push({ from, to, length: DRIP.length, radius: DRIP.radius, speed: DRIP.speed, rest: DRIP.rest, delay: DRIP.delays[k], noHold: true, look: "drip", drip: k, beat: "B" });
  });
  json.cliffs.drips = rollers.map((d) => ({ from: d.from, to: d.to }));
}
{ // leg 3: the valve (static, open: stand-in) beside the checkpoint pad on the uphill side (the left: leg 4 lies to the left of leg 3)
  const s = secOf("valve"), F = frame2(s.cur), p = F.point(6.6, 0); // (cliffs.js draws it on the uphill rim, against the next tier's wall)
  json.cliffs.valve = { x: r3(p.x), y: r3(s.cur.y), z: r3(p.z), yaw: r3(s.cur.yaw), side: -1, open: true };
}
{ // leg 4: the crevasse and its moving wafer platform (docks WAFER.dock m from both ledges: hop on, ride, hop off)
  const s = secOf("crevasse"), F = frame2(s.cur), y = s.cur.y;
  const near = F.point(WAFER.dock + WAFER.along / 2), far = F.point(WAFER.gap - WAFER.dock - WAFER.along / 2);
  movers.push({ from: { x: near.x, y: r3(y), z: near.z }, to: { x: far.x, y: r3(y), z: far.z }, w: WAFER.across, h: 0.55, d: WAFER.along, yaw: r3(F.yaw), period: WAFER.period, pause: WAFER.pause, phase: 0, look: "wafer", tight: true, wafer: true, beat: "B", group: "crevasse", hop: hop++ });
  const a = F.point(0), b = F.point(WAFER.gap);
  json.cliffs.slots.push({ kind: "crevasse", a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, y: r3(y), yaw: r3(F.yaw), hw: WS / 2, cream: r3(y - LEG.crack - 1.0) });
}

// ---- beat C: the summit cupcake's plaza, the ledges round the cream swirl, the cream lift ----
const climb = secs.filter((s) => s.sec.beat === "climb");
const CC = chain(climb.map((s) => s.out.rail));
{
  const K = CLIMB, yR = climb[0].cur.y; // the rim walk's end (= the plaza)
  // the chain: kind, span along the rail, top above the plaza; free gaps share what is left, the lift's two docks are fixed
  const items = [
    { k: "ledge", top: 0.8 }, { k: "ledge", top: 1.6 }, { k: "ledge", top: 2.4 }, { k: "ledge", top: 3.2 }, { k: "ledge", top: 4.0 },
    { k: "landing", top: 4.6 }, { k: "lift", top: 4.6, rise: 2.4, before: K.dock }, { k: "ledge", top: 7.0, before: K.dock }, { k: "ledge", top: 7.8 }, { k: "ledge", top: 8.6 },
  ];
  const span = (it) => (it.k === "lift" ? K.lift : it.k === "landing" ? K.landing : K.ledge);
  const fixed = items.reduce((s, it) => s + span(it) + (it.before || 0), 0), nFree = items.filter((it) => it.before === undefined).length + 1;
  const g = (CC.len - fixed) / nFree;
  if (g < 1.2 || g > 1.8) throw new Error(`climb gap ${g.toFixed(2)} m`);
  // a gentle sideways S on the two straight stations (T137d: hop chains on curves, not straight rows); 0 on the bends and at the lift
  const L14 = 14, L15 = arcR(10, 90) * 90 * DEG;
  const latAt = (s) => { const u = s / L14; return u >= 0 && u <= 1 ? K.swing * Math.sin(Math.PI * u) : 0; }; // out to the right (away from the swirl) and back
  let s = 0;
  json.cliffs.climb = { gap: r3(g), ledges: [] };
  for (const it of items) {
    s += it.before !== undefined ? it.before : g;
    const len = span(it), c = CC.at(s + len / 2, latAt(s + len / 2)), a = CC.at(s + len / 2 - 0.5), b = CC.at(s + len / 2 + 0.5), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const top = yR + it.top;
    if (it.k === "lift") {
      movers.push({ from: { x: r3(c.x), y: r3(top), z: r3(c.z) }, to: { x: r3(c.x), y: r3(top + it.rise), z: r3(c.z) }, w: K.liftAcross, h: 0.6, d: K.lift, yaw: r3(yaw), period: K.liftPeriod, pause: K.liftPause, phase: 0,
        elevator: true, look: "creamLift", tight: true, beat: "C", group: "climb", hop: hop++ });
      json.cliffs.lift = { x: r3(c.x), z: r3(c.z), low: r3(top), high: r3(top + it.rise), yaw: r3(yaw) };
    } else {
      const w = it.k === "landing" ? K.landingAcross : K.across, lat = it.k === "landing" ? 0.4 : 0; // the landing reaches out a little further (room for the lift's sign)
      const q = CC.at(s + len / 2, latAt(s + len / 2) + lat);
      // a ledge column from the plaza up (a missed hop lands on the plaza, never under a ledge)
      pieces.push({ type: "obox", x: r3(q.x), y: r3((top + PLAZA_Y - 0.2) / 2), z: r3(q.z), w, h: r3(top - PLAZA_Y + 0.2), d: len, yaw: r3(yaw), barrier: true, tight: true, cliff: it.k, beat: "C", group: "climb", hop: hop++ });
      json.cliffs.climb.ledges.push({ x: r3(q.x), z: r3(q.z), top: r3(top), yaw: r3(yaw), w, d: len, k: it.k });
    }
    s += len;
  }
  s += g;
  if (Math.abs(s - CC.len) > 0.01) throw new Error(`climb chain ${s.toFixed(2)} vs rail ${CC.len.toFixed(2)}`);
}
// the plaza (the summit cupcake's frosting top, a walkable catch floor) round the climb, the cream swirl inside the loop, the summit ridge under
// the summit top: barrier colliders (cliffs.js draws them). The plaza's centre / radius cover the climb, the summit top and the goal pad.
const st0 = assembleStage({ ...json, pieces, movers, rollers });
{
  const climbPts = CC.P, sum = st0.rail.filter((p) => p.y > PLAZA_Y + 7);
  const pts = [...climbPts, ...sum];
  let cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
  // a smallest-ish enclosing circle (a few passes toward the farthest point)
  for (let it = 0; it < 200; it++) { let far = pts[0], fd = 0; for (const p of pts) { const d = Math.hypot(p.x - cx, p.z - cz); if (d > fd) { fd = d; far = p; } } cx += (far.x - cx) * 0.02; cz += (far.z - cz) * 0.02; }
  let R = 0; for (const p of pts) R = Math.max(R, Math.hypot(p.x - cx, p.z - cz));
  R += 4.2;
  json.cliffs.plaza = { x: r3(cx), z: r3(cz), r: r3(R), y: PLAZA_Y };
  pieces.push({ type: "disc", x: r3(cx), y: r3(PLAZA_Y - 0.5), z: r3(cz), r: r3(R), h: 1.0, barrier: true, cliff: "plaza" });
  // the cream swirl: a round tower inside the loop (its centre the middle of the loop's rail), as wide as the ledges allow (>= 1.0 m of plaza
  // between it and every ledge's inner side); a solid disc (the plaza walker never walks into it), drawn by cliffs.js
  {
    const ls = pieces.filter((p) => p.beat === "C" && p.cliff);
    let sx = 0, sz = 0; for (const p of CC.P) { sx += p.x; sz += p.z; } sx /= CC.P.length; sz /= CC.P.length;
    // move the centre to the spot farthest from every ledge (a few steps uphill on the clearance)
    const clearAt = (x, z) => Math.min(...ls.map((p) => Math.hypot(p.x - x, p.z - z) - Math.hypot(p.w, p.d) / 2));
    { let best = [sx, sz, clearAt(sx, sz)]; const cx0 = sx, cz0 = sz; // a grid search within 8 m of the loop's middle
      for (let dx = -8; dx <= 8; dx += 0.25) for (let dz = -8; dz <= 8; dz += 0.25) { if (Math.hypot(dx, dz) > 8) continue; const c = clearAt(cx0 + dx, cz0 + dz); if (c > best[2]) best = [cx0 + dx, cz0 + dz, c]; }
      sx = best[0]; sz = best[1]; }
    const R = Math.min(6.5, clearAt(sx, sz) - 1.0);
    if (R < 2.5) throw new Error(`the swirl has no room (${R.toFixed(2)} m)`);
    json.cliffs.swirl = { x: r3(sx), z: r3(sz), r: r3(R), y0: PLAZA_Y, top: r3(PLAZA_Y + 12.5) };
    // T138b: as tall as the drawn swirl with its tip (12.5 + 2.2 m; was 12 m): a top she could reach from the summit's rim would hold her over
    // the thin drawn tip
    pieces.push({ type: "disc", x: r3(sx), y: r3(PLAZA_Y + 14.7 / 2), z: r3(sz), r: r3(R), h: 14.7, barrier: true, wall: true, swirlWall: true });
  }
  // the barrier ring round the plaza's rim, left open where the rim walk comes in. T138b: 13 m tall (was 3 m): its top is out of reach from
  // every ledge, the lift and the summit (a top she could land on would hold her high over the drawn rim roll)
  const RIM_H = 13;
  const rimWalk = secs.filter((q) => q.sec.station === 13).flatMap((q) => q.out.rail);
  const n = Math.ceil((2 * Math.PI * R) / 2.2);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI, b = ((k + 1) / n) * 2 * Math.PI, A = { x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R }, B = { x: cx + Math.sin(b) * R, z: cz + Math.cos(b) * R }, M = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
    if (rimWalk.some((p) => Math.hypot(p.x - M.x, p.z - M.z) < WR / 2 + 2.4)) continue;
    pieces.push({ type: "obox", x: r3(M.x), y: r3(PLAZA_Y + RIM_H / 2), z: r3(M.z), w: 0.5, h: RIM_H, d: r3(Math.hypot(B.x - A.x, B.z - A.z) + 0.3), yaw: r3(Math.atan2(B.x - A.x, B.z - A.z)), barrier: true, wall: true, plazaRim: true });
  }
  // under the summit top (stations 18-19 + the goal pad): a solid cream ridge from the plaza up (so she never walks through it from the plaza).
  // T138b: it is exactly the drawn cliff body (cliffs.js: the path, a frosting rim of CB.rim on both sides drawn 0.08 m under the path, the
  // end walls' tops at the same height) and nowhere lower than what is drawn over it: 0.5 m slabs whose tops sit at the rim height of their
  // low end, `tight` and inset by the tight pad (they hold her only with her centre over the drawn shape, where the path or a rim is always
  // higher and takes her up), plus `ramp` strips along the two rims at the rim's own height. So a short jump onto the summit lands on the path
  // or on a rim, else she slides down its face (T138: the old ridge stood 0.6 m under the path and 0.5 m wider than it; landing on it she
  // walked the whole summit sunk into the cream, owner shot 4).
  // T142b: each slab split in two: the upper one (as above, inset by the tight pad) from RIDGE_FOOT over the plaza to the rim height, and a
  // full-width foot (exactly the drawn ridge, flush with its end walls, also `tight`) from the plaza up to RIDGE_FOOT. From the plaza her
  // side now stops at the drawn face (the inset slab let her body 0.12 m into the drawn ridge); the foot's top is taller than her (1.2 m), so
  // the inset slab still pushes her out over it (0.23 m past the face) and its tight top never holds her beside the ridge.
  const top = st0.pieces.filter((p) => p.type === "ribbon" && !p.side && Math.min(...p.elev) > PLAZA_Y + 7), TIGHT = 0.12, RIDGE_FOOT = 1.25; // (collision.js TIGHT_PAD; her height 1.2 m)
  for (const rb of top) {
    const g = createRibbon(rb), half = rb.width / 2 + CB.rim, rimY = (s) => ribbonPointAt(g, s).y - 0.08, yF = PLAZA_Y + RIDGE_FOOT;
    const n2 = Math.max(1, Math.ceil(g.length / 0.5));
    for (let i = 0; i < n2; i++) {
      const s0 = (g.length * i) / n2, s1 = (g.length * (i + 1)) / n2, a = ribbonPointAt(g, s0), b = ribbonPointAt(g, s1), y = Math.min(rimY(s0), rimY(s1));
      const tx = (b.x - a.x) / (s1 - s0), tz = (b.z - a.z) / (s1 - s0);
      const slab = (e0, e1, y0, y1, w, extra) => { // (inner joins overlap 1 cm)
        const A = { x: a.x - tx * e0, z: a.z - tz * e0 }, B = { x: b.x + tx * e1, z: b.z + tz * e1 };
        pieces.push({ type: "obox", x: r3((A.x + B.x) / 2), y: r3((y0 + y1) / 2), z: r3((A.z + B.z) / 2), w: r3(w), h: r3(y1 - y0), d: r3(Math.hypot(B.x - A.x, B.z - A.z)), yaw: r3(Math.atan2(B.x - A.x, B.z - A.z)), barrier: true, wall: true, tight: true, ...extra });
      };
      slab(i === 0 ? -TIGHT : 0.01, i === n2 - 1 ? -TIGHT : 0.01, yF, y, 2 * (half - TIGHT), { ridgeWall: true });
      slab(i === 0 ? 0 : 0.01, i === n2 - 1 ? 0 : 0.01, PLAZA_Y, yF, 2 * half, { ridgeFoot: true });
    }
    // the rims (drawn from the path edge out to CB.rim, 0.08 m under the path): walk-on ramps, 1 m long, at the rim's height; a ramp holds her
    // `radius` past its half width, so its centre line is the rim's and her centre stays over the drawn strip
    const R = P_RADIUS, hwR = CB.rim / 2 - R, n3 = Math.max(1, Math.ceil(g.length));
    for (const side of [1, -1]) for (let i = 0; i < n3; i++) {
      const s0 = Math.max(0, (g.length * i) / n3 - 0.01), s1 = Math.min(g.length, (g.length * (i + 1)) / n3 + 0.01), a = ribbonPointAt(g, s0), b = ribbonPointAt(g, s1), off = rb.width / 2 + CB.rim / 2;
      const P0 = { x: a.x - a.tz * side * off, z: a.z + a.tx * side * off }, P1 = { x: b.x - b.tz * side * off, z: b.z + b.tx * side * off };
      pieces.push({ type: "ramp", from: { x: r3(P0.x), y: r3(rimY(s0)), z: r3(P0.z) }, to: { x: r3(P1.x), y: r3(rimY(s1)), z: r3(P1.z) }, w: r3(2 * hwR), barrier: true, ridgeRim: true });
    }
  }
  // T138b: the giant cherry on its cream dollop beside the end gate (cliffs.js draws it 3 m before the goal, 6.2 m to its right; dollop r 2.2 ->
  // 1.6 from 4 m under the goal to 0.3 m over it, the cherry r 2.0 on top): a solid column, so walking along the summit's right rim she stops at
  // the dollop instead of walking under the cherry
  { const g0 = st0.goal, fx = Math.sin(g0.yaw), fz = Math.cos(g0.yaw), x = g0.x - fx * 3 + fz * 6.2, z = g0.z - fz * 3 - fx * 6.2;
    pieces.push({ type: "disc", x: r3(x), y: r3(g0.y + 0.15), z: r3(z), r: 1.7, h: 8.3, barrier: true, wall: true, cherryWall: true }); }
}
json.pieces = pieces;
json.movers = movers;
json.rollers = rollers;

// ---- the tunnel (the wrapper cave) and the chain of giant cupcakes round it ----
// The roofed tunnel runs from the mouth (the start of station 4) to the portal (the end of station 4): the rim walk passes over its last third
// (21.3 m, the tunnel's ceiling stays under it) and the switchback hairpins stand beside station 5, so station 5 is the open cut where the
// tunnel rises to the frosting face (its parapets taper away up to leg 1).
export const TUNNEL = { hw: 5.8, h: 6.0, wall: 0.7, cut: 4.2, frame: 3.4 }; // frame: the mouth / portal frames reach this far into the tunnel
{
  const tun = secs.filter((s) => s.sec.tunnel), cut = secs.filter((s) => s.sec.cut);
  const mouth = secOf("mouth"), T = chain([mouth.out.rail.slice(-1), ...tun.map((s) => s.out.rail)]), Tc = chain(cut.map((s) => s.out.rail));
  const pts = [], cpts = [];
  for (let s = 0; s <= T.len + 1e-6; s += 1) { const q = T.at(Math.min(s, T.len)); pts.push([r3(q.x), r3(q.y), r3(q.z)]); }
  if (Math.abs(pts[pts.length - 1][0] - T.at(T.len).x) > 1e-3) { const q = T.at(T.len); pts.push([r3(q.x), r3(q.y), r3(q.z)]); }
  for (let s = 0; s <= Tc.len + 1e-6; s += 1) { const q = Tc.at(Math.min(s, Tc.len)); cpts.push([r3(q.x), r3(q.y), r3(q.z)]); }
  const end = T.at(T.len);
  json.cliffs.tunnel = { pts, hw: TUNNEL.hw, h: TUNNEL.h, mouth: { x: pts[0][0], y: pts[0][1], z: pts[0][2], yaw: r3(mouth.out.exit.yaw) }, portal: { x: r3(end.x), y: r3(end.y), z: r3(end.z), yaw: r3(tun[tun.length - 1].out.exit.yaw) },
    cut: { pts: cpts, hw: TUNNEL.hw, h: TUNNEL.cut } };
  // the outside paths (every ribbon outside the tunnel and the mouth approach) as samples
  const outside = secs.filter((q) => !q.sec.tunnel && !q.sec.cut && q.sec.beat !== "mouth").flatMap((q) => q.out.path);
  const samples = outside.flatMap((p) => { const g = createRibbon(p); const out = []; for (let s = 0; s <= g.length; s += 0.5) { const q = ribbonPointAt(g, s); out.push({ x: q.x, y: q.y, z: q.z, hw: g.hw }); } return out; });
  // the cupcakes: centres on the tunnel's rail; the mouth on the first one's wrapper, the portal on the last one's; the summit cupcake (the
  // plaza) covers the middle. A wrapper's top clears the tunnel's ceiling over it by >= 0.5 m; a cupcake that a path passes over gets a flat
  // top 0.6 m under that path, the others a frosting dome (and a cherry).
  const P = json.cliffs.plaza, cakes = [];
  const ceilAt = (s) => T.at(Math.max(0, Math.min(T.len, s))).y + TUNNEL.h;
  const add = (s, r, kind) => {
    const c = T.at(s); let ceil = 0; for (let u = Math.max(0, s - r); u <= Math.min(T.len, s + r); u += 0.5) ceil = Math.max(ceil, ceilAt(u));
    let over = Infinity, beside = Infinity;
    for (const q of samples) { const d = Math.hypot(q.x - c.x, q.z - c.z) - q.hw - r * 1.08; if (d < 0) over = Math.min(over, q.y); else beside = Math.min(beside, d); }
    const inPlaza = Math.hypot(c.x - P.x, c.z - P.z) < P.r + r * 0.6;
    const top = over < Infinity ? Math.min(over - 0.6, ceil + 1.4) : ceil + 1.0;
    if (top < ceil + 0.5) throw new Error(`cupcake at s ${s}: no room between the ceiling ${ceil.toFixed(2)} and the path over it ${over.toFixed(2)}`);
    cakes.push({ x: r3(c.x), z: r3(c.z), r: r3(r), top: r3(top), kind, dome: over === Infinity && !inPlaza, s: r3(s) });
  };
  { const c = T.at(14); add(14, Math.hypot(c.x - pts[0][0], c.z - pts[0][2]), "mouth"); }
  const sP = T.len - 12;
  { const n = Math.ceil((sP - 14) / 13); for (let k = 1; k < n; k++) add(14 + ((sP - 14) * k) / n, 11.5, "chain"); } // evenly between the mouth and the portal cupcakes, <= 13 m apart
  { const c = T.at(sP); add(sP, Math.hypot(c.x - end.x, c.z - end.z), "portal"); }
  if (process.env.PROBE) for (let s = 0; s <= T.len + Tc.len; s += 2.5) { const q = s <= T.len ? T.at(s) : Tc.at(s - T.len); let near = Infinity, nearY = 0; for (const p of samples) { const d = Math.hypot(p.x - q.x, p.z - q.z) - p.hw; if (d < near) { near = d; nearY = p.y; } } console.log(`s ${s.toFixed(1)} (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) floor ${q.y.toFixed(2)} plaza ${(Math.hypot(q.x - P.x, q.z - P.z) - P.r).toFixed(1)} nearest outside path ${near.toFixed(1)} m at y ${nearY.toFixed(2)}`); }
  for (const c of cakes) console.log(`cupcake ${c.kind} s ${c.s}: (${c.x}, ${c.z}) r ${c.r} top ${c.top} ${c.dome ? "dome" : "flat"}`);
  json.cliffs.cupcakes = cakes;
  // check: the tunnel's outer band lies inside the cupcakes (+ the summit cupcake) everywhere (it is never seen from outside)
  let worst = Infinity, wAt = null;
  for (let s = TUNNEL.frame - 0.4; s < T.len - TUNNEL.frame + 0.4; s += 0.5) for (const lat of [-1, 1]) { // (the first and last metres are inside the mouth / portal frames)
    const q = T.at(s, lat * (TUNNEL.hw + TUNNEL.wall));
    const inside = Math.max(...cakes.map((c) => c.r - Math.hypot(q.x - c.x, q.z - c.z)), P.r - Math.hypot(q.x - P.x, q.z - P.z));
    if (inside < worst) { worst = inside; wAt = { s, lat }; }
  }
  console.log("tunnel cover: the outer band is at least", worst.toFixed(2), "m inside a cupcake", JSON.stringify(wAt), "tunnel", T.len.toFixed(1));
  if (worst < 0.3) throw new Error("the tunnel pokes out of the cupcakes");
  // and no cupcake wall stands on an outside path (beside it: >= 0.8 m off its edge, or the path runs over the flat top)
  for (const c of cakes) for (const q of samples) {
    const d = Math.hypot(q.x - c.x, q.z - c.z) - q.hw - c.r * 1.08;
    if (d < 0.8 && q.y < c.top + 0.5) throw new Error(`cupcake ${c.kind} (s ${c.s}) touches a path at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}, ${q.y.toFixed(1)})`);
  }
}
// the fall floors (stage.groundAt): the cream in the cave pits, the cracks and the crevasse (she sinks 1.5 m into it, then the fall rule).
// Each is a polyline (x, z) with a half width: the pits follow their curved rail.
{
  const C = json.cliffs;
  for (const p of C.pits) { const s = secOf(`pit${p.n}`); C.floors.push({ kind: `pit${p.n}`, pts: s.out.rail.map((q) => [r3(q.x), r3(q.z)]), hw: TUNNEL.hw + 0.5, y: p.cream }); }
  for (const s of C.slots) C.floors.push({ kind: s.kind, pts: [[s.a.x, s.a.z], [s.b.x, s.b.z]], hw: s.hw + 0.6, y: s.cream });
}

// ---- the 12 sugar drops at the map's spots (drops(): evenly from the start of beat A to 12 m before the end, alternating sides 2.2 m off the
// centre line), each on the nearest static ground along the path (the stepping ledges, the climb ledges count; the plaza does not) ----
export const MAP_LENS = [24, 70, 10, 90, 20, 18, 10, 18, 10, 18, 10, 18, 40, 14, 10, 14, 10, 12, 14];
const MAP_LEN = MAP_LENS.reduce((a, b) => a + b, 0); // 430 m
const A0 = 94, B1 = MAP_LEN - 12;
const st = assembleStage({ ...json });
const rail = st.rail;
const cum = [0];
for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
const total = cum[cum.length - 1], scale = total / MAP_LEN;
function at(d) {
  d = Math.max(0, Math.min(total, d));
  let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
  const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
}
const world = createWorld({ player: JSON.parse(readFileSync("src/config.json", "utf8")).player, pieces: st.pieces.filter((p) => !p.wall && p.cliff !== "plaza"), movers: [] });
const gems = [];
for (let k = 0; k < 12; k++) {
  const dMap = A0 + ((k + 0.5) / 12) * (B1 - A0), side = k % 2 ? 1 : -1;
  let placed = null;
  for (let off = 0; !placed && off <= 16; off += 0.5) {
    for (const sg of off ? [1, -1] : [1]) {
      const q = at(dMap * scale + sg * off), lx = -q.tz * side * 2.2, lz = q.tx * side * 2.2;
      for (const lat of [1, 0.6, 0.3, 0]) {
        const x = q.x + lx * lat, z = q.z + lz * lat, gy = world.groundHeight(x, z, q.y + 3);
        if (gy > -Infinity && gy > q.y - 2 && gy < q.y + 3 && world.distanceToEdge({ x, y: gy, z }) > 0.5 && !rollers.some((d) => Math.hypot(x - (d.from.x + d.to.x) / 2, z - (d.from.z + d.to.z) / 2) < 1.8)) { placed = { x, y: gy, z }; break; }
      }
      if (placed) break;
    }
  }
  if (!placed) throw new Error(`drop ${k} has no ground near d=${dMap}`);
  gems.push({ x: +placed.x.toFixed(3), y: +placed.y.toFixed(3), z: +placed.z.toFixed(3) });
}
for (let i = 0; i < gems.length; i++) for (let j = i + 1; j < gems.length; j++) if (Math.hypot(gems[i].x - gems[j].x, gems[i].z - gems[j].z) < 1.5) throw new Error(`drops ${i} and ${j} on the same spot`);
json.gems = gems;

// ---- the sign posts: one on solid ground 2.5-10 m before each challenge (texts: public/story/candy-s3-sign-*.txt) ----
{
  const R = railDist(rail);
  const first = (pred) => pieces.find(pred) || movers.find(pred);
  const p1 = first((p) => p.cliff === "stepLight"), liner = json.cliffs.pits[1].from, crack = json.cliffs.slots[0].a, drip0 = rollers[0], crev = json.cliffs.slots.find((s) => s.kind === "crevasse").a;
  const l1 = pieces.find((p) => p.cliff === "ledge" && p.beat === "C"), land = pieces.find((p) => p.cliff === "landing"), lift = movers.find((m) => m.elevator);
  const dmid = { x: (drip0.from.x + drip0.to.x) / 2, z: (drip0.from.z + drip0.to.z) / 2 };
  const q = R.at(R.dist(land)), along = -1.0, lat = 1.75; // on the landing, near its back edge, to the right of the walk (the lift's dock line stays clear)
  const specs = [
    { id: "s3-ledges", script: "candy-s3-sign-ledges", challenge: "the sprinkle-light stepping ledges over the cream pit", at: { x: json.cliffs.pits[0].from.x, z: json.cliffs.pits[0].from.z }, back: 6, side: 1, lat: 2.0 },
    { id: "s3-liners", script: "candy-s3-sign-liners", challenge: "the turning cupcake-liner pads", at: { x: liner.x, z: liner.z }, back: 6, side: 1, lat: 2.0 },
    { id: "s3-cracks", script: "candy-s3-sign-cracks", challenge: "the cracks in the frosting ledge", at: crack, back: 5, side: 1, lat: 1.5 },
    { id: "s3-drips", script: "candy-s3-sign-drips", challenge: "the sliding frosting drips", at: dmid, back: 4, side: 1, lat: 1.5 },
    { id: "s3-wafer", script: "candy-s3-sign-wafer", challenge: "the moving wafer platform over the crevasse", at: crev, back: 5, side: 1, lat: 1.5 },
    { id: "s3-climb", script: "candy-s3-sign-climb", challenge: "the stepped ledges round the cream swirl", at: { x: l1.x, z: l1.z }, back: 5.5, side: 1, lat: 1.5 },
    { id: "s3-lift", script: "candy-s3-sign-lift", challenge: "the rising cream lift (the sign stands on the landing)", at: { x: lift.from.x, z: lift.from.z }, back: 3, side: 1, lat: 1.5, explicit: { x: land.x + q.tx * along + q.tz * lat, z: land.z + q.tz * along - q.tx * lat, y: land.y + land.h / 2 } },
  ];
  void p1;
  const keep = [...gems.map((g) => ({ x: g.x, z: g.z, r: 1.6 })), ...st.checkpoints.map((c) => ({ x: c.x, z: c.z, r: 2.2 })), ...rollers.map((d) => ({ x: (d.from.x + d.to.x) / 2, z: (d.from.z + d.to.z) / 2, r: 2.2 }))];
  const sw = createWorld({ player: JSON.parse(readFileSync("src/config.json", "utf8")).player, pieces: st.pieces.filter((p) => !p.wall), movers: [] });
  const res = placeSigns(specs, { rail, groundAt: (x, z, y) => sw.groundHeight(x, z, y + 1.5), keepOff: keep, edgeDist: (p) => sw.distanceToEdge(p) });
  json.signs = res.signs;
  json.pieces = [...json.pieces, ...res.pieces];
  for (const sg of res.signs) console.log(`sign ${sg.id}: (${sg.x}, ${sg.y}, ${sg.z}) ${(R.dist(sg.at) - R.dist(sg)).toFixed(1)} m before ${sg.challenge}`);
}
// ---- T149: dessert walkers on the plain stretches (rules: team/reports/T149-shots/tools/walkers.mjs): cupcakes on the cliff road (stations 1-3) and
// the rim (stations 11-18), candy corns in the tunnel halls and on the switchback landings (stations 4-10), a cupcake pair on the plaza by the
// summit climb; nothing in the pits, on the cracks, drips, liners, ledges or the lift ----
{
  const spans = sectionSpans(json), climb = spans.find((q) => q.sec.station === 14);
  addWalkers(json, {
    windows: [stationWindow(spans, 1, 3, "cupcake", { gap: 14 }), stationWindow(spans, 4, 10, "candycorn", { gap: 14 }), stationWindow(spans, 11, 18, "cupcake", { gap: 14 })],
    groups: [{ id: "plaza", nearRail: climb.from, y: json.cliffs.plaza.y, kind: "cupcake", n: 2, search: 12 }],
  });
}
writeFileSync("public/stages/candy-s3.json", JSON.stringify(json, null, 1) + "\n");
console.log(`wrote candy-s3.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, ${pieces.length} raw pieces, ${movers.length} movers, ${rollers.length} rollers, pit 1 ${PIT1_DEG.toFixed(2)} deg, climb gap ${json.cliffs.climb.gap} m, plaza r ${json.cliffs.plaza.r}, ${json.cliffs.cupcakes.length} cupcakes, top y ${Math.max(...rail.map((p) => p.y)).toFixed(2)}`);
