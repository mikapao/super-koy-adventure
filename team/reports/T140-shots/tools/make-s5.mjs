// T140: writes public/stages/candy-s5.json (Spoke 5 Candy Cane Sky-Bridge) from the approved spoke map (team/plans/dessert-spoke-maps.html,
// SPOKES[4]: 9 stations, ~310 m, Y 28 (the Tier 3 gate) -> 36 (the arena deck), high over a cloud floor 18 m below the decks, CP5-A, CP5-B,
// CP BOSS, no key, 12 sugar drops). Every section carries its map `station` (1..9). Built on the Spoke 4 pattern
// (team/reports/T139-shots/tools/make-s4.mjs) with every owner lesson of T136b-T139b built in:
//   beat A  stations 2-3   deck A through the wafer gate and two candy-cane arches, then 4 marshmallow clouds on a winding line (a hop chain
//                          over the open sky); the patrol deck with CP5-A and 3 gumball lanes (gumballs roll out of gumball machines across
//                          the deck: rollers `noHold`, they keep their rhythm; a touch = -1 heart like every roller);
//   beat B  stations 4-6   crosswind bridge 1 (setpieces/wind.js windBridge: calm landings, an open plank deck, gusts with a streak warning),
//                          the crumble island rest stop (a crumbling biscuit plank, the safe round cookie island, a second crumbling plank),
//                          CP5-B, crosswind bridge 2 (the wind blows the other way, a little stronger);
//   beat C  stations 7-9   deck C with the peppermint pinwheel carousel (2 pads riding round a candy-cane post: hop on, ride half a turn, hop
//                          off) and a moving marshmallow cloud ferry; the frosting stairs (39 steps of 0.125 m: she walks up them); the round
//                          arena deck with its 3 phase pads marked, CP BOSS and the stone end gate (T135 flow back to hub gate S5).
// The decks are the stage's ribbons (collision); the look (src/world/dessert/skybridge.js) draws every ribbon itself (stage.js does not build
// chunk meshes for a look with `ownDecks`). The clouds, the island, the steps, the arena and the posts are raw barrier pieces (collision only;
// the look draws them); the crumble planks, the pinwheel pads and the cloud ferry are movers (actors/hazards.js looks "graham", "pinwheel",
// "mallow"); the gumballs are rollers (look "gumball"). json.skybridge lists what the look needs.
// T147: station 7 starts with a 4 m checkpoint pad (CP5-C, after crosswind bridge 2), then a 10 m S-bend.
// Run from the repo root: node team/reports/T140-shots/tools/make-s5.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { onWindDeck } from "../../../../src/logic/wind.js";
import { placeSigns, railDist } from "./signSpots.mjs";
import { addWalkers, sectionSpans, stationWindow } from "../../T149-shots/tools/walkers.mjs"; // T149

const DEG = Math.PI / 180;
const PLAYER = JSON.parse(readFileSync("src/config.json", "utf8")).player;
const r3 = (v) => Math.round(v * 1000) / 1000;
const arcR = (len, deg) => +(len / (deg * DEG)).toFixed(4);
const Y0 = 28;   // Tier 3 of the hub
const YAW0 = r3(Math.atan2(Math.cos(90 * DEG), Math.sin(90 * DEG))); // the map's bearing 90 deg (north): the game's x / z then match the map's east / north
export const CLOUD_Y = 10; // the cloud floor (the fall floor: stage.groundAt), 18 m under the first deck

// ---- beat numbers ----
export const GAP = 1.35;                                   // every designed hop: drawn 1.35 m (tight both sides: real 1.11 m)
export const CLOUDS = [1.35, 1.2, 1.3, 1.25];             // the marshmallow cloud hop chain (radii; tight discs, level)
export const GUM = { lanes: [11, 15.5, 20], from: -1.75, to: 2.4, machine: -2.45, r: 0.45, speed: 1.5, rest: 1.6, offset: 2.1 }; // the patrol deck's gumball lanes (station 3 metres; lateral m, + = right)
export const PLANK = { along: 2.4, across: 3.0, h: 0.6 };  // a crumbling biscuit plank (beat B)
export const ISLAND = { r: 3.0, h: 1.4 };                  // the round cookie island (the rest stop's safe middle)
// a plank drops all the way into the clouds (a rider ends 1.5 m under the cloud floor = the fall rule) and comes back up out of them
export const PLANK_CRUMBLE = { depth: 22.5, sink: 1.6, under: 2.4, rise: 2.6 };
export const WHEEL = { pad: 2.4, r: 2.6, dock: 1.3, period: 14 }; // the pinwheel carousel (as Spoke 4): 1.17 m/s, docks 1.3 m (real 1.06)
export const FERRY = { along: 2.6, across: 3.0, dock: 1.3, pit: 8.0, period: 7, pause: 1.2 }; // the marshmallow cloud ferry (deck C)
export const STAIRS = { n: 40, rise: 0.125, len: 24, t: 0.5 };   // the frosting stairs: 39 steps + the arena (each 0.125 m: walked up, no jump)
export const ARENA = { r: 14, h: 1.0, wallT: 0.3, wallUp: 4, padR: 1.6, padAt: 4.6 }; // (the pads in a triangle 4.6 m round the middle: the rail camera keeps her within ~26 degrees on each) // the round arena deck (its rim walls reach 4 m up)
const W1 = 7, WA = 6, WP = 6, WL = 6, WC = 5.5, WS = 5, WE = 6; // widths: landing, deck A, patrol deck, wind landings, deck C, stairs, arena / goal pad

// The air sections whose length the fitter sets (a bend's radius follows its length).
const sections = [];
const S = (o) => { sections.push(o); return o; };
// 1 the summit gate landing (30 m, S-bend)
S({ station: 1, type: "curve", length: 30, dir: "right", amplitude: 30, waves: 1, width: W1, beat: "landing" });
// 2 deck A: the wafer gate and two candy-cane arches, then the marshmallow cloud hop chain (two air bends: an S over the open sky)
const DA = S({ station: 2, type: "curve", length: 12, dir: "right", amplitude: 16, waves: 1, width: WA, beat: "deckA" });
const A1 = S({ station: 2, type: "bend", air: true, dir: "left", angle: 18, radius: 28, width: WA, beat: "clouds" });
const A2 = S({ station: 2, type: "bend", air: true, dir: "right", angle: 18, radius: 28, width: WA, beat: "clouds" });
// 3 the patrol deck with CP5-A (30 m, 25 deg left; an S-bend, then the bend) and the gumball lanes
S({ station: 3, type: "checkpointPad", length: 6, width: WP, beat: "cpA" });
S({ station: 3, type: "curve", length: 12, dir: "left", amplitude: 22, waves: 1, width: WP, beat: "patrol" });
S({ station: 3, type: "bend", dir: "left", angle: 25, radius: arcR(11, 25), width: WP, beat: "patrol" });
// 4 crosswind bridge 1 (40 m, 20 deg right, +1.5 m): the rising bend, then the wind bridge (landing 9, deck 10, landing 7)
S({ station: 4, type: "bend", dir: "right", angle: 20, radius: arcR(12, 20), rise: 1.5, width: WL, beat: "up1" });
S({ station: 4, type: "windBridge", length: 10, width: 4.0, blow: "right", strength: 1.8, phase: 0, gems: false, beat: "wind1" });
// 5 the crumble island rest stop (16 m, +0.6): a crumbling plank, the island, a crumbling plank (rail only; the pieces are raw)
const IS = S({ station: 5, type: "straight", air: true, length: 16, rise: 0.6, width: WL, beat: "island" });
// 6 crosswind bridge 2 with CP5-B (40 m, 30 deg left, +0.9 m)
S({ station: 6, type: "checkpointPad", length: 6, width: WL, beat: "cpB" });
S({ station: 6, type: "bend", dir: "left", angle: 30, radius: arcR(9, 30), rise: 0.9, width: WL, beat: "up2" });
S({ station: 6, type: "windBridge", length: 12, width: 4.0, blow: "left", strength: 2.0, phase: 0, gems: false, beat: "wind2" });
// 7 deck C (60 m, 15 deg right): S-bend, the pinwheel carousel, the bend, the cloud ferry, S-bend
// T147: an extra checkpoint (CP5-C) right after crosswind bridge 2 (S5's hardest: the strongest gust on the longest open deck): a 4 m pad
// past the bridge's far landing, then the S-bend over the remaining 10 m (station 7 and the rail keep their length). CP BOSS already sits
// right after the pinwheel and the ferry (only the walked frosting stairs between).
S({ station: 7, type: "checkpointPad", length: 4, width: WC, beat: "cpC" });
S({ station: 7, type: "curve", length: 10, dir: "right", amplitude: 25, waves: 1, width: WC, beat: "deckC" });
const PW = S({ station: 7, type: "straight", air: true, length: 2 * WHEEL.dock + WHEEL.pad + 2 * WHEEL.r, width: WC, beat: "wheel" });
S({ station: 7, type: "bend", dir: "right", angle: 15, radius: arcR(13, 15), width: WC, beat: "deckC" });
const FY = S({ station: 7, type: "straight", air: true, length: FERRY.pit, width: WC, beat: "ferry" });
S({ station: 7, type: "curve", length: 14, dir: "left", amplitude: 22, waves: 1, width: WC, beat: "deckC" });
// 8 the frosting stairs up 5 m (24 m; rail only, the steps are raw)
const ST = S({ station: 8, type: "straight", air: true, length: STAIRS.len, rise: STAIRS.n * STAIRS.rise, width: WS, beat: "stairs" });
// 9 the arena deck (rail only across it; the goal pad starts 1 m inside its far rim)
const AR = S({ station: 9, type: "straight", air: true, length: 2 * ARENA.r - 1, width: WE, beat: "arena" });

const json = {
  id: "candy-s5",
  name: "Candy Cane Sky-Bridge",
  version: 2,
  theme: "dessert",
  spokeLook: "sky",
  note: "T140: Spoke 5 from the approved spoke map (team/plans/dessert-spoke-maps.html S5). Sections carry their map station (1..9). Beat A: deck A through the wafer gate and candy-cane arches, the marshmallow cloud hops, the patrol deck with CP5-A and 3 gumball lanes; beat B: crosswind bridge 1, the crumble island rest stop, CP5-B, crosswind bridge 2; beat C: deck C with the peppermint pinwheel and the marshmallow cloud ferry, the frosting stairs, the round arena deck (3 phase pads marked, CP BOSS, no boss yet) and the end gate. No key in this spoke. Small platforms over the open sky are `tight` (T137c); every jump hop leaves >= 1.0 m of real gap after the landing catch (T137b). Falls into the cloud floor cost a heart (T131). Generated by team/reports/T140-shots/tools/make-s5.mjs.",
  start: { x: 0, y: Y0, z: 0, yaw: YAW0 },
  enemyDensity: 0,
  decor: false,
  dapple: false,
  // no "fallCostsHeart": false (T131 owner rule: every fall costs a heart); the fall floor is the cloud floor (json.skybridge.cloudY ->
  // stage.groundAt: she sinks 1.5 m into the clouds, then the fall rule); killY just under it
  killY: CLOUD_Y - 2,
  returnTo: { stage: "candy", spawn: "gate5", banner: "Sky-Bridge done!" },
  fog: { color: "#F6D2C8", density: 0.0085 },
  light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
  sky: ["#F3A6C6", "#FFDCC0"],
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
const secOf = (sec) => secs.find((s) => s.sec === sec);
const setLen = (sec, L) => { if (sec.type === "bend") sec.radius = +(L / (sec.angle * DEG)).toFixed(5); else sec.length = +L.toFixed(5); };
const lenOf = (sec) => (sec.type === "bend" ? sec.radius * sec.angle * DEG : sec.length);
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

// ---- shapes and their edge gap (the same sampling as the tests) ----
const SAMPLES = 24;
function outline(o) {
  if (o.type === "disc") return Array.from({ length: SAMPLES }, (_, k) => [o.x + Math.sin((k / SAMPLES) * 2 * Math.PI) * o.r, o.z + Math.cos((k / SAMPLES) * 2 * Math.PI) * o.r]);
  const yaw = o.yaw || 0, hw = o.w / 2, hd = o.d / 2, co = Math.cos(yaw), si = Math.sin(yaw), pts = [];
  for (let k = 0; k <= 6; k++) for (const [lx, lz] of [[-hw + (2 * hw * k) / 6, -hd], [-hw + (2 * hw * k) / 6, hd], [-hw, -hd + (2 * hd * k) / 6], [hw, -hd + (2 * hd * k) / 6]]) pts.push([o.x + lx * co + lz * si, o.z - lx * si + lz * co]);
  return pts;
}
function inside(o, x, z) {
  if (o.type === "disc") return Math.hypot(x - o.x, z - o.z) <= o.r + 1e-6;
  const yaw = o.yaw || 0, dx = x - o.x, dz = z - o.z;
  return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) <= o.w / 2 + 1e-6 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) <= o.d / 2 + 1e-6;
}
function edgeGap(a, b) {
  const pa = outline(a), pb = outline(b);
  if (pa.some(([x, z]) => inside(b, x, z)) || pb.some(([x, z]) => inside(a, x, z))) return 0;
  let best = Infinity;
  for (const [x, z] of pa) for (const [u, v] of pb) best = Math.min(best, Math.hypot(x - u, z - v));
  return best;
}
// the 1 m of path before a chain's start / after its end, as a box (a hop from / onto a path)
const endBox = (C, atStart, W) => { const q = C.at(atStart ? -0.5 : C.len + 0.5); return { type: "obox", x: q.x, z: q.z, w: W, d: 1, yaw: q.yaw }; };

// Lays items along a chain: each item's near edge exactly `gap` from the one before (the first: from the path end before the chain), returns
// the shapes and the error of the trailing gap to the path after the chain. item: { kind, disc: r } | { kind, along, across }; latf(s) =
// sideways offset (m, + = right).
function lay(C, items, latf, W) {
  const shapeAt = (it, s) => {
    const q = C.at(s, latf(s)), a = C.at(s - 0.3, latf(s - 0.3)), b = C.at(s + 0.3, latf(s + 0.3)), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return it.disc ? { type: "disc", x: q.x, z: q.z, r: it.disc, s, yaw } : { type: "obox", x: q.x, z: q.z, w: it.across, d: it.along, yaw, s };
  };
  const out = [];
  let prev = endBox(C, true, W), sPrev = 0;
  for (const it of items) {
    const g = it.gap ?? GAP;
    let lo = sPrev, hi = sPrev + 12;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (edgeGap(prev, shapeAt(it, m)) < g) lo = m; else hi = m; }
    const sh = shapeAt(it, (lo + hi) / 2);
    out.push({ ...sh, it });
    prev = sh; sPrev = sh.s;
  }
  const lastBox = endBox(C, false, W), half = prev.type === "disc" ? prev.r : prev.d / 2, sEnd = C.len, sgn = prev.s + half <= sEnd + 1e-6 ? 1 : -1;
  const eg = edgeGap(prev, lastBox);
  return { shapes: out, err: eg > 1e-6 ? sgn * eg - GAP : Math.min(-1e-3, sEnd - (prev.s + half)) - GAP };
}
// Fits the length of `sec` (re-running the sections) until the trailing gap of its chain is exact.
function fit(sec, build) {
  let r = null, prev = null;
  for (let it = 0; it < 60; it++) {
    runSecs();
    r = build();
    if (process.env.FIT_DEBUG) console.log(sec.beat, it, lenOf(sec).toFixed(3), r.err.toFixed(4));
    if (Math.abs(r.err) < 0.002) return r;
    const L = lenOf(sec);
    let k = 1;
    if (prev && Math.abs(L - prev.L) > 1e-6) k = Math.max(0.2, Math.min(4, (r.err - prev.err) / (L - prev.L)));
    prev = { L, err: r.err };
    setLen(sec, Math.max(1, L - r.err / k));
  }
  throw new Error(`${sec.beat}: the chain does not fit (${r.err})`);
}
const railOf = (sec) => secOf(sec).out.rail;
const chainOf = (...ss) => chain(ss.map(railOf));
const swing = (amp, L) => (s) => amp * Math.sin((2 * Math.PI * s) / L) * Math.sin((Math.PI * Math.max(0, Math.min(L, s))) / L) * 1.6; // an S across, soft at both ends
const stationChain = (n) => chain(secs.filter((q) => q.sec.station === n).map((q) => q.out.rail));

const pieces = [], movers = [], rollers = [];
let hop = 0; // walking order of the stepping surfaces (the tests' bot and the hop checks follow it)
const SK = { cloudY: CLOUD_Y, clouds: [], gumballs: [], islands: [], steps: [], wind: [] }; // json.skybridge: what the look needs
json.skybridge = SK;
const discPiece = (sh, top, h, extra) => ({ type: "disc", x: r3(sh.x), y: r3(top - h / 2), z: r3(sh.z), r: sh.r, h: r3(h), barrier: true, tight: true, ...extra });
const plankMover = (sh, top, extra) => ({ from: { x: r3(sh.x), y: r3(top), z: r3(sh.z) }, to: { x: r3(sh.x), y: r3(top), z: r3(sh.z) }, w: sh.w, h: PLANK.h, d: sh.d, yaw: r3(sh.yaw), period: 6, pause: 0.8, phase: 0, tight: true, crumble: { ...PLANK_CRUMBLE }, look: "graham", ...extra });

// ---- beat A: deck A's wafer gate and arches, the marshmallow cloud hops, the patrol deck's gumball lanes ----
const LA = fit(A2, () => { const C = chainOf(A1, A2); return lay(C, CLOUDS.map((r) => ({ kind: "cloud", disc: r })), swing(0.7, C.len), WA); });
{
  const y = secOf(A1).cur.y;
  for (const sh of LA.shapes) { pieces.push(discPiece(sh, y, 1.2, { sky: "cloud", beat: "A", group: "clouds", hop: hop++ })); SK.clouds.push({ x: r3(sh.x), y: r3(y), z: r3(sh.z), r: sh.r }); }
  // the wafer gate (two wafer pillars on the deck's edges, a lintel over the deck) and two candy-cane arches: solid posts at the edges
  const C = chainOf(DA), hw = WA / 2;
  const at = (s) => { const q = C.at(s); return { x: r3(q.x), y: r3(q.y), z: r3(q.z), yaw: r3(q.yaw), hw }; };
  SK.gate = { ...at(1.8), pillar: 0.7, h: 4.2 };
  SK.arches = [at(6.2), at(10.0)];
  for (const sd of [-1, 1]) {
    const q = C.at(1.8, sd * (hw - 0.15));
    pieces.push({ type: "obox", x: r3(q.x), y: r3(y + 2.5), z: r3(q.z), w: 0.7, h: 5, d: 0.7, yaw: r3(q.yaw), barrier: true, wall: true, sky: "gatePillar" });
    for (const a of [6.2, 10.0]) { const p = C.at(a, sd * (hw - 0.12)); pieces.push({ type: "disc", x: r3(p.x), y: r3(y + 2.5), z: r3(p.z), r: 0.16, h: 5, barrier: true, wall: true, sky: "archPost" }); }
  }
}
{ // the gumball lanes on the patrol deck: a gumball machine at the left edge, its gumball rolls across to the right rail and pops
  const C = stationChain(3);
  GUM.lanes.forEach((s, i) => {
    const m = C.at(s, GUM.machine), a = C.at(s, GUM.from), b = C.at(s, GUM.to);
    rollers.push({ from: { x: r3(a.x), y: r3(a.y), z: r3(a.z) }, to: { x: r3(b.x), y: r3(b.y), z: r3(b.z) }, length: 2 * GUM.r, radius: GUM.r, speed: GUM.speed, rest: GUM.rest, delay: r3(i * GUM.offset), noHold: true, look: "gumball", lane: i, beat: "A" });
    pieces.push({ type: "disc", x: r3(m.x), y: r3(m.y + 1.25), z: r3(m.z), r: 0.55, h: 2.5, barrier: true, wall: true, sky: "gumMachine", lane: i });
    SK.gumballs.push({ x: r3(m.x), y: r3(m.y), z: r3(m.z), yaw: r3(m.yaw), lane: i });
  });
}

// ---- beat B: the crumble island rest stop (a plank, the island, a plank) ----
const LI = fit(IS, () => { const C = chainOf(IS); return lay(C, [{ kind: "plank", along: PLANK.along, across: PLANK.across }, { kind: "island", disc: ISLAND.r }, { kind: "plank", along: PLANK.along, across: PLANK.across }], swing(0.8, C.len), WL); });
{
  const y = secOf(IS).cur.y, tops = [y + 0.3, y + 0.6, y + 0.6]; // (each hop level or rising: never a hop down a sprint could cross)
  LI.shapes.forEach((sh, k) => {
    if (sh.it.kind === "plank") movers.push(plankMover(sh, tops[k], { beat: "B", group: "island", plank: k, hop: hop++ }));
    else { pieces.push(discPiece(sh, tops[k], ISLAND.h, { sky: "island", beat: "B", group: "island", hop: hop++ })); SK.islands.push({ x: r3(sh.x), y: r3(tops[k]), z: r3(sh.z), r: sh.r }); }
  });
  const isl = SK.islands[0], q = chainOf(IS).at(LI.shapes[1].s, 0); // a lollipop lamp on the island's edge (solid; the middle stays free)
  SK.islands[0].lamp = { x: r3(isl.x + q.tz * -2.55), z: r3(isl.z - q.tx * -2.55) };
  pieces.push({ type: "disc", x: SK.islands[0].lamp.x, y: r3(isl.y + 2), z: SK.islands[0].lamp.z, r: 0.2, h: 4, barrier: true, wall: true, sky: "lamp" });
}

// ---- beat C: deck C's pinwheel carousel and cloud ferry ----
{
  const C = chainOf(PW), y = secOf(PW).cur.y, a = C.at(WHEEL.dock + WHEEL.pad / 2), b = C.at(C.len - WHEEL.dock - WHEEL.pad / 2), O = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, r = Math.hypot(a.x - O.x, a.z - O.z);
  const a0 = Math.atan2(a.x - O.x, a.z - O.z), yaw = r3(C.at(C.len / 2).yaw);
  for (const [k, ph] of [[0, 0], [1, WHEEL.period / 2]]) movers.push({ from: { x: r3(a.x), y: r3(y), z: r3(a.z) }, to: { x: r3(a.x), y: r3(y), z: r3(a.z) }, w: WHEEL.pad, h: 0.5, d: WHEEL.pad, yaw, period: WHEEL.period, pause: 0, phase: ph, orbit: { x: r3(O.x), z: r3(O.z), r: r3(r), a0: r3(a0), dir: 1 }, look: "pinwheel", tight: true, wheel: k, beat: "C", group: "wheel", hop });
  hop++;
  SK.pinwheel = { x: r3(O.x), y: r3(y), z: r3(O.z), r: r3(r), top: r3(y + 3.0) };
  pieces.push({ type: "disc", x: r3(O.x), y: r3((y + 3.0 + CLOUD_Y - 2) / 2), z: r3(O.z), r: 0.35, h: r3(y + 3.0 - CLOUD_Y + 2), barrier: true, wall: true, pinwheelPost: true, sky: "pinPost" });
}
{
  const C = chainOf(FY), y = secOf(FY).cur.y, near = C.at(FERRY.dock + FERRY.along / 2), far = C.at(C.len - FERRY.dock - FERRY.along / 2), yaw = r3(C.at(C.len / 2).yaw);
  movers.push({ from: { x: r3(near.x), y: r3(y), z: r3(near.z) }, to: { x: r3(far.x), y: r3(y), z: r3(far.z) }, w: FERRY.across, h: 0.6, d: FERRY.along, yaw, period: FERRY.period, pause: FERRY.pause, phase: 0, look: "mallow", tight: true, ferry: true, beat: "C", group: "ferry", hop: hop++ });
}

// ---- the frosting stairs (39 steps of 0.125 m, she walks up them) and the arena deck ----
const Y8 = r3(secOf(ST).cur.y + STAIRS.n * STAIRS.rise);
{
  const C = chainOf(ST), y0 = secOf(ST).cur.y, n = STAIRS.n - 1, run = C.len / STAIRS.n;
  for (let k = 1; k <= n; k++) {
    const s0 = (k - 1) * run, s1 = k === n ? C.len + 0.6 : k * run, m = C.at((s0 + s1) / 2), top = r3(y0 + STAIRS.rise * k); // (the last step reaches 0.6 m under the arena's rim: no slit)
    pieces.push({ type: "obox", x: r3(m.x), y: r3(top - STAIRS.t / 2), z: r3(m.z), w: WS, h: STAIRS.t, d: r3(s1 - s0 + 0.02), yaw: r3(m.yaw), barrier: true, sky: "step", step: k });
    SK.steps.push({ x: r3(m.x), z: r3(m.z), top, yaw: r3(m.yaw), w: WS, d: r3(s1 - s0 + 0.02), t: STAIRS.t, k });
  }
  // the stair rails: invisible walls along both sides (up past any jump; the drawn peppermint rail is lower), 4 pieces a side
  for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
    const a = C.at((C.len * k) / 4 - 0.05, sd * (WS / 2 + 0.15)), b = C.at((C.len * (k + 1)) / 4 + 0.05, sd * (WS / 2 + 0.15)), lo = y0 - 1, hi = y0 + (STAIRS.rise * STAIRS.n * (k + 1)) / 4 + ARENA.wallUp;
    pieces.push({ type: "obox", x: r3((a.x + b.x) / 2), y: r3((lo + hi) / 2), z: r3((a.z + b.z) / 2), w: 0.3, h: r3(hi - lo), d: r3(Math.hypot(b.x - a.x, b.z - a.z)), yaw: r3(Math.atan2(b.x - a.x, b.z - a.z)), barrier: true, wall: true, sky: "stairWall" });
  }
  SK.stairs = { x0: r3(C.at(0).x), z0: r3(C.at(0).z), x1: r3(C.at(C.len).x), z1: r3(C.at(C.len).z), y0: r3(y0), y1: Y8, w: WS, yaw: r3(C.at(0).yaw) };
}
{
  const C = chainOf(AR), O = C.at(ARENA.r), yaw = O.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
  pieces.push({ type: "disc", x: r3(O.x), y: r3(Y8 - ARENA.h / 2), z: r3(O.z), r: ARENA.r, h: ARENA.h, barrier: true, sky: "arena" });
  // the rim walls (invisible; the drawn candy-cane posts and peppermint rails stand on the rim), with the stairs' and the goal pad's openings
  const R = ARENA.r + ARENA.wallT / 2, entryHalf = Math.asin((WS / 2 + 0.15) / R), exitHalf = Math.asin((WE / 2 + 0.15) / R);
  const ang0 = Math.atan2(fx, fz); // the heading's angle (the exit), the entry is opposite
  const arcs = [[ang0 + exitHalf, ang0 + Math.PI - entryHalf], [ang0 + Math.PI + entryHalf, ang0 + 2 * Math.PI - exitHalf]];
  SK.arena = { x: r3(O.x), y: Y8, z: r3(O.z), r: ARENA.r, h: ARENA.h, yaw: r3(yaw), arcs: arcs.map((a) => a.map(r3)), pads: [] };
  for (const [a0, a1] of arcs) {
    const n = Math.ceil((a1 - a0) / (8 * DEG));
    for (let k = 0; k < n; k++) {
      const u0 = a0 + ((a1 - a0) * k) / n, u1 = a0 + ((a1 - a0) * (k + 1)) / n, p0 = [O.x + Math.sin(u0) * R, O.z + Math.cos(u0) * R], p1 = [O.x + Math.sin(u1) * R, O.z + Math.cos(u1) * R];
      const lo = Y8 - ARENA.h - 0.5, hi = Y8 + ARENA.wallUp, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 0.08;
      pieces.push({ type: "obox", x: r3((p0[0] + p1[0]) / 2), y: r3((lo + hi) / 2), z: r3((p0[1] + p1[1]) / 2), w: ARENA.wallT, h: r3(hi - lo), d: r3(L), yaw: r3(Math.atan2(p1[0] - p0[0], p1[1] - p0[1])), barrier: true, wall: true, sky: "arenaWall" });
    }
  }
  // the 3 boss phase pads (marked on the floor only: the boss fight is a later milestone): a triangle round the middle, one ahead toward the end gate
  [0, 120, 240].forEach((deg, i) => { const a = ang0 + deg * DEG; SK.arena.pads.push({ n: i + 1, x: r3(O.x + Math.sin(a) * ARENA.padAt), z: r3(O.z + Math.cos(a) * ARENA.padAt), r: ARENA.padR }); });
  // CP BOSS: on the arena floor 3 m in from the rim at the stairs
  const cpq = C.at(3);
  json.checkpoints = [{ x: r3(cpq.x), y: Y8, z: r3(cpq.z), boss: true }];
}
json.pieces = pieces;
json.movers = movers;
json.rollers = rollers;

// ---- the 12 sugar drops at the map's spots (drops(): evenly from the start of beat A to 12 m before the end, alternating sides 2.2 m off the
// centre line), each on the nearest static ground along the path (clouds, the island, steps and the arena count; never on a crumbling plank,
// a ride or a wind deck) ----
export const MAP_LENS = [30, 30, 30, 40, 16, 40, 60, 24, 40];
const MAP_LEN = MAP_LENS.reduce((a, b) => a + b, 0); // 310 m
const A0 = 30, B1E = MAP_LEN - 12;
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
const world = createWorld({ player: PLAYER, pieces: st.pieces.filter((p) => !p.wall), movers: [] });
const gems = [];
for (let k = 0; k < 12; k++) {
  const dMap = A0 + ((k + 0.5) / 12) * (B1E - A0), side = k % 2 ? 1 : -1;
  let placed = null;
  for (let off = 0; !placed && off <= 16; off += 0.5) {
    for (const sg of off ? [1, -1] : [1]) {
      const q = at(dMap * scale + sg * off), lx = -q.tz * side * 2.2, lz = q.tx * side * 2.2;
      for (const lat of [1, 0.6, 0.3, 0]) {
        const x = q.x + lx * lat, z = q.z + lz * lat, gy = world.groundHeight(x, z, q.y + 3);
        if (onWindDeck(st.wind, { x, y: gy, z })) continue;
        if (gy > -Infinity && gy > q.y - 2 && gy < q.y + 3 && world.distanceToEdge({ x, y: gy, z }) > 0.5) { placed = { x, y: gy, z }; break; }
      }
      if (placed) break;
    }
  }
  if (!placed) throw new Error(`drop ${k} has no ground near d=${dMap}`);
  gems.push({ x: +placed.x.toFixed(3), y: +placed.y.toFixed(3), z: +placed.z.toFixed(3) });
}
for (let i = 0; i < gems.length; i++) for (let j = i + 1; j < gems.length; j++) if (Math.hypot(gems[i].x - gems[j].x, gems[i].z - gems[j].z) < 1.5) throw new Error(`drops ${i} and ${j} on the same spot`);
json.gems = gems;

// ---- the sign posts: one on solid ground 4-6 m before each challenge (texts: public/story/candy-s5-sign-*.txt), off the wind decks ----
{
  const RD = railDist(rail);
  const firstOf = (group) => [...pieces, ...movers].filter((p) => p.group === group).sort((a, b) => a.hop - b.hop)[0];
  const cen = (o) => (o.from ? { x: o.from.x, z: o.from.z } : { x: o.x, z: o.z });
  const zoneStart = (z) => ({ x: z.x - Math.sin(z.yaw) * z.hl, z: z.z - Math.cos(z.yaw) * z.hl });
  const lane0 = rollers[0], laneMid = { x: (lane0.from.x + lane0.to.x) / 2, z: (lane0.from.z + lane0.to.z) / 2 };
  const specs = [
    { id: "s5-clouds", script: "candy-s5-sign-clouds", challenge: "the marshmallow cloud hops", at: cen(firstOf("clouds")), back: 5, side: 1, lat: 1.7 },
    { id: "s5-gumballs", script: "candy-s5-sign-gumballs", challenge: "the gumball lanes on the patrol deck", at: laneMid, back: 5, side: 1, lat: 1.7 },
    { id: "s5-wind1", script: "candy-s5-sign-wind1", challenge: "crosswind bridge 1 (the wind blows to the right)", at: zoneStart(st.wind[0]), back: 4.5, side: 1, lat: 1.9 },
    { id: "s5-island", script: "candy-s5-sign-island", challenge: "the crumbling planks and the cookie island", at: cen(firstOf("island")), back: 4.2, side: -1, lat: 1.7 },
    { id: "s5-wind2", script: "candy-s5-sign-wind2", challenge: "crosswind bridge 2 (the wind blows to the left)", at: zoneStart(st.wind[1]), back: 4.5, side: -1, lat: 1.9 },
    { id: "s5-pinwheel", script: "candy-s5-sign-pinwheel", challenge: "the peppermint pinwheel carousel", at: cen(firstOf("wheel")), back: 5, side: 1, lat: 1.5 },
    { id: "s5-ferry", script: "candy-s5-sign-ferry", challenge: "the marshmallow cloud ferry", at: cen(firstOf("ferry")), back: 5, side: -1, lat: 1.5 },
    { id: "s5-arena", script: "candy-s5-sign-arena", challenge: "the frosting stairs up to the arena deck", at: { x: SK.stairs.x0, z: SK.stairs.z0 }, back: 5, side: 1, lat: 1.5 },
  ];
  const keep = [...gems.map((g) => ({ x: g.x, z: g.z, r: 1.6 })), ...st.checkpoints.map((c) => ({ x: c.x, z: c.z, r: 2.2 }))];
  const sw = createWorld({ player: PLAYER, pieces: st.pieces.filter((p) => !p.wall), movers: [] });
  const res = placeSigns(specs, { rail, groundAt: (x, z, y) => { const g = sw.groundHeight(x, z, y + 1.5); return onWindDeck(st.wind, { x, y: g, z }) ? -Infinity : g; }, keepOff: keep, edgeDist: (p) => sw.distanceToEdge(p) });
  for (const sg of res.signs) console.log(`sign ${sg.id}: (${sg.x}, ${sg.y}, ${sg.z}) ${(RD.dist(sg.at) - RD.dist(sg)).toFixed(1)} m before ${sg.challenge}`);
  json.signs = res.signs;
  json.pieces = [...json.pieces, ...res.pieces];
}
// the look's zones in rail metres (skybridge.js zoneAt: the deck style of each station)
{ let d = 0; SK.zones = []; for (const q of secs) { const n = q.sec.station; if (!SK.zones.some((z) => z[1] === n)) SK.zones.push([r3(d), n]); d += chain([q.out.rail]).len; } }
// ---- T149: dessert walkers on the plain stretches (rules: team/reports/T149-shots/tools/walkers.mjs): gummies on the summit landing and deck A
// (stations 1-2), candy corns on deck C (station 7), a cupcake group on the arena deck (station 9, away from CP BOSS and the end gate);
// nothing on the clouds, the gumball lanes, the wind bridges, the island planks, the pinwheel, the ferry or the stairs ----
{
  const spans = sectionSpans(json), A = json.skybridge.arena;
  addWalkers(json, {
    windows: [stationWindow(spans, 1, 2, "gummy", { gap: 14 }), stationWindow(spans, 7, 7, "candycorn", { gap: 14 }), stationWindow(spans, 9, 9, "cupcake", { gap: 14 })],
    groups: [{ id: "arena", near: { x: A.x, z: A.z }, y: A.y, kind: "cupcake", n: 3, search: 10 }],
  });
}
writeFileSync("public/stages/candy-s5.json", JSON.stringify(json, null, 1) + "\n");
const stLen = {}; for (const q of secs) stLen[q.sec.station] = (stLen[q.sec.station] || 0) + chain([q.out.rail]).len;
stLen[9] += json.goalPad.length;
console.log("stations", Object.entries(stLen).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(" "));
console.log(`wrote candy-s5.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, ${pieces.length} raw pieces, ${movers.length} movers, ${rollers.length} rollers, y ${Math.min(...rail.map((p) => p.y)).toFixed(2)}..${Math.max(...rail.map((p) => p.y)).toFixed(2)}, arena Y ${Y8}`);
