// T139: writes public/stages/candy-s4.json (Spoke 4 Crumbly Biscuit Ruins) from the approved spoke map (team/plans/dessert-spoke-maps.html,
// SPOKES[3]: 12 stations, ~412 m, Y 12 -> 8 (the sunken courtyard) -> 12, S-bends on the runs >= 20 m, crumble tiles + the pinwheel, the
// biscuit block bridge with CP4, the courtyard with 3 seal plinths, the arch gate, a 90 degree right turn, the 80 m collapse run, the
// chocolate-bar bridge, key 4 on the ruin platform 8 m before the end, 12 sugar drops). Every section carries its map `station` (1..12).
// Built on the Spoke 3 pattern (team/reports/T138-shots/tools/make-s3.mjs) with every owner lesson of T136b-T138b built in:
//   beat A  stations 3-4   3 graham crumble tiles on a winding line over a crumb pit (movers `crumble`: they shake, drop away, come back), a
//                          static broken-column top, the peppermint pinwheel carousel (2 pads riding round a spinning pinwheel post, orbit
//                          movers: hop on, ride half a turn, hop off), a landing column, 2 more crumble tiles, then the biscuit block bridge
//                          with CP4;
//   beat B  stations 5-8   graham block steps down 4 m into the sunken cookie courtyard; seal 1 (the centre) behind pillar-top hops on a curve,
//                          seal 2 behind a crumble-tile chain, seal 3 behind a moving biscuit slab; graham block steps up 4 m to the arch gate
//                          (its two door slabs are movers with `gate`: closed until all 3 seals are lit, logic/seals.js);
//   beat C  stations 9-12  the 90 degree right turn, the collapse run (crumbling broken spans on a winding line with two static column tops to
//                          rest on), the chocolate-bar bridge, key 4 on the ruin platform and the stone end gate (T135 flow back to gate S4).
// The beat pieces are raw: columns / pillars / plinths / steps = barrier discs / oboxes (collision only; src/world/dessert/ruins.js draws
// them), crumble tiles / spans / pinwheel pads / the biscuit slab / the doors = movers (actors/hazards.js looks "graham", "span",
// "pinwheel", "biscuitSlab", "archDoor"). The pits, the steps and the bridges are `air` sections (rail only). json.ruins lists what the look
// needs and the fall floors (the crumbs: stage.groundAt, a fall into them costs a heart).
// Run from the repo root: node team/reports/T139-shots/tools/make-s4.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { createRibbon, ribbonPointAt } from "../../../../src/world/ribbon.js";
import { placeSigns, railDist } from "./signSpots.mjs";
import { RU } from "../../../../src/world/dessert/ruins.js"; // the drawn icing rim beyond a path edge (the ruin piers start just outside it)

const DEG = Math.PI / 180;
const PLAYER = JSON.parse(readFileSync("src/config.json", "utf8")).player;
const r3 = (v) => Math.round(v * 1000) / 1000;
const arcR = (len, deg) => +(len / (deg * DEG)).toFixed(4);
const Y0 = 12; // Tier 2 of the hub
const YC = 8;  // the sunken courtyard's floor (4 m down)
const YAW0 = r3(Math.atan2(Math.cos(31 * DEG), Math.sin(31 * DEG))); // the map's bearing 31 deg: the game's x / z then match the map's east / north
const WT = 8, WR = 6, WB = 5, WCY = 9, WK = 5, WP = 8; // terrace, road, block bridge, courtyard, the turn, the key platform

// ---- beat numbers ----
export const GAP = 1.35;                                  // every designed hop: drawn 1.35 m (tight both sides: real 1.11 m)
export const TILE = { along: 2.4, across: 3.0, h: 0.6 };  // a graham crumble tile (beat A, courtyard challenge 2)
export const REST = { r: 1.8, land: 1.5 };                // the static broken-column tops of beat A (before the pinwheel: room to wait and a sign; after it)
export const WHEEL = { pad: 2.4, r: 2.6, dock: 1.3, period: 14 }; // the pinwheel carousel: 2 pads, 1.17 m/s, docks 1.3 m (real 1.06)
export const PILLAR = { r: 1.1, tops: [0.25, 0.5, 0.5, 0.25] }; // courtyard challenge 1: 4 pillar tops up and down a low arc (m over the floor), then the seal 1 plinth
// A seal plinth's top is level with the courtyard floor and its far edge touches the floor that goes on (she walks off it: no hop down, so a
// walk or a sprint off a pillar or a tile never reaches the floor without a jump, T137b).
export const PLINTH = { r: 2.2 };                         // a seal plinth (its whole top is the seal)
export const SLAB = { along: 2.6, across: 3.2, dock: 1.3, pit: 7.0, period: 6, pause: 1.0 }; // courtyard challenge 3: the moving biscuit slab
export const SPAN = { along: 3.6, across: 3.4, h: 0.7, n: 14, rests: [5, 10], restR: 1.7 }; // the collapse run: 14 crumbling spans, 2 column tops
export const CRUMBS = 2.6;                                // the crumbs lie this far under the surfaces over a pit
export const PIT = { hwA: 6.0, hwC: 5.5, wall: 2.0, t: 0.6 }; // pit half widths (beat A, collapse run), ruin walls 2 m over the path, 0.6 m thick
export const COURT = { top: Y0 + 0.4, t: 1.6, block: Y0 + 4 }; // the courtyard's walls rise to 12.4, 1.6 m thick; their invisible colliders to 16 (no top she can land on)
export const STEP = { n: 4, rise: 0.8 };                  // 4 graham blocks of 0.8 m down (and up) + the floor / the gate landing
export const GATE = { w: 3.2, open: 3.1, h: 4.2, t: 0.7, slide: 3.1 }; // the arch gate: an opening 6.2 m wide (piers from 3.1 m out), two door slabs 3.2 m wide meeting in the middle
const walkT = (len) => len / PLAYER.walkSpeed;
// the crumble timings (logic/soggy.js CRUMBLE): the collapse spans give her the walk across + 0.6 s before they drop
const spanCrumble = () => ({ wobble: Math.max(1.1, +(walkT(SPAN.along) + 0.6 - 0.2).toFixed(2)) });

// The air sections whose length the fitter sets (a bend's radius follows its length).
const sections = [];
const S = (o) => { sections.push(o); return o; };
// 1 terrace outside the hub gate (24 m, S-bend)
S({ station: 1, type: "curve", length: 24, dir: "right", amplitude: 38, waves: 1, width: WT, beat: "terrace" });
// 2 biscuit road past broken columns (70 m, 15 deg right; S-bend left first, 2 waves)
S({ station: 2, type: "curve", length: 58, dir: "left", amplitude: 38, waves: 2, width: WR, beat: "road" });
S({ station: 2, type: "bend", dir: "right", angle: 15, radius: arcR(12, 15), width: WR, beat: "road2" });
// 3 beat A (40 m map): approach, tiles 1-3 + the rest column (air bend left), the pinwheel (air straight), the landing column + tiles 4-5 (air bend right)
S({ station: 3, type: "straight", length: 1.5, width: WR, beat: "a0" });
const A1 = S({ station: 3, type: "bend", air: true, dir: "left", angle: 22, radius: 40, width: WR, beat: "tilesA" });
const A2 = S({ station: 3, type: "straight", air: true, length: 2 * WHEEL.dock + WHEEL.pad + 2 * WHEEL.r, width: WR, beat: "wheel" });
const A3 = S({ station: 3, type: "bend", air: true, dir: "right", angle: 22, radius: 30, width: WR, beat: "tilesB" });
// 4 the biscuit block bridge with CP4 (16 m)
S({ station: 4, type: "checkpointPad", length: 16, width: WB, beat: "bridge4" });
// 5 graham block steps down 4 m into the courtyard (14 m; rail only, the blocks are raw)
const DOWN = S({ station: 5, type: "straight", air: true, length: 14, rise: -4, width: WCY, beat: "down" });
// 6 the courtyard (80 m, 30 deg left): the floor, seal 1 behind the pillar hops (air bend left 30), the floor, seal 2 behind crumble tiles, the floor
S({ station: 6, type: "curve", length: 14, dir: "right", amplitude: 30, waves: 1, width: WCY, beat: "court1" });
const B1 = S({ station: 6, type: "bend", air: true, dir: "left", angle: 30, radius: 40, width: WCY, beat: "pillars" });
S({ station: 6, type: "curve", length: 15, dir: "left", amplitude: 30, waves: 1, width: WCY, beat: "court2" });
const B2 = S({ station: 6, type: "straight", air: true, length: 18, width: WCY, beat: "tilesC" });
S({ station: 6, type: "straight", length: 12, width: WCY, beat: "court3" });
// 7 (30 m, 60 deg right): the floor bend, the moving biscuit slab's pit, seal 3, the floor
S({ station: 7, type: "bend", dir: "right", angle: 60, radius: arcR(10, 60), width: WCY, beat: "court4" });
const B3 = S({ station: 7, type: "straight", air: true, length: SLAB.pit, width: WCY, beat: "slab" });
const B4 = S({ station: 7, type: "straight", air: true, length: 2 * PLINTH.r, width: WCY, beat: "seal3" });
S({ station: 7, type: "straight", length: 7, width: WCY, beat: "court5" });
// 8 graham block steps up 4 m through the arch gate (12 m)
const UP = S({ station: 8, type: "straight", air: true, length: 12, rise: 4, width: WCY, beat: "up" });
// 9 the 90 degree right turn (8 m: a hairpin-radius bend)
S({ station: 9, type: "bend", hairpin: true, dir: "right", angle: 90, radius: arcR(8, 90), width: WK, beat: "turn" });
// 10 the collapse escape run (80 m): a run-up, then the spans on a winding line (two air bends each way)
S({ station: 10, type: "straight", length: 2, width: WK, beat: "runup" });
const C1 = S({ station: 10, type: "bend", air: true, dir: "left", angle: 18, radius: 60, width: WK, beat: "collapse" });
const C2 = S({ station: 10, type: "bend", air: true, dir: "right", angle: 36, radius: 60, width: WK, beat: "collapse" });
const C3 = S({ station: 10, type: "bend", air: true, dir: "left", angle: 18, radius: 60, width: WK, beat: "collapse" });
// 11 the chocolate-bar bridge (20 m, 20 deg left; rail only, the bar is a raw barrier ribbon drawn by ruins.js)
const CH = S({ station: 11, type: "bend", air: true, dir: "left", angle: 20, radius: arcR(20, 20), width: 4.4, beat: "choc" });
// 12 key 4 on the ruin platform, the end gate (18 m = 8 m + the 10 m goal pad; the key 5 m before the gate = 8 m before the end)
S({ station: 12, type: "straight", length: 8, width: WP, beat: "top" });

const json = {
  id: "candy-s4",
  name: "Crumbly Biscuit Ruins",
  version: 2,
  theme: "dessert",
  spokeLook: "ruins",
  note: "T139: Spoke 4 from the approved spoke map (team/plans/dessert-spoke-maps.html S4). Sections carry their map station (1..12). Beat A: graham crumble tiles over a crumb pit (they shake, drop away and come back), the peppermint pinwheel carousel, CP4 on the biscuit block bridge; beat B: block steps down into the sunken cookie courtyard, 3 seal plinths each behind its own challenge (pillar hops, crumble tiles, a moving biscuit slab), the arch gate opens when all 3 are lit; beat C: the 90 degree right turn, the collapse run over crumbling spans, the chocolate-bar bridge, key 4 on the ruin platform. Small platforms over the crumbs are `tight` (T137c); every jump hop leaves >= 1.0 m of real gap after the landing catch (T137b). Generated by team/reports/T139-shots/tools/make-s4.mjs.",
  start: { x: 0, y: Y0, z: 0, yaw: YAW0 },
  enemyDensity: 0,
  decor: false,
  dapple: false,
  // no "fallCostsHeart": false (T131 owner rule: every fall costs a heart); killY under the courtyard's pits; every pit also has its fall
  // floor (json.ruins.floors -> stage.groundAt: she sinks 1.5 m into the crumbs, then the fall rule)
  killY: 3,
  returnTo: { stage: "candy", spawn: "gate4" },
  key: { n: 4, color: "graham", before: 5 },
  fog: { color: "#F6D2C8", density: 0.0085 },
  light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
  sky: ["#F3A6C6", "#FFDCC0"],
  // biome row 5: a golden graham-biscuit path with cream icing banks (palette colours; pieces.js keys the trail texture on it)
  trail: {
    earth: "#E0B57A", earthLight: "#F6E3B4", earthDark: "#B07A45", pebble: "#CDBFA6", pebbleDark: "#B07A45",
    grass: "#FFF6E6", grassLight: "#FFFDF8", grassDark: "#F0CF8E", moss: "#FFF6E6", root: "#8A5530", bankEarth: "#8A5530",
    stone: "#D8A066", stoneLight: "#F6E3B4", stoneDark: "#8A5530", stoneMoss: "#FFFFFF",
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

// Lays items along a chain: each item's near edge exactly `gap` from the one before (the first: from the path end before the chain; `first`
// = a box or disc instead), returns the shapes and the error of the trailing gap to `last` (the path after the chain, or a box).
// item: { kind, disc: r } | { kind, along, across }; latf(s) = sideways offset (m, + = right).
function lay(C, items, latf, W, { first = null, last = null, tail = GAP, flushStart = false, flushEnd = false } = {}) {
  const shapeAt = (it, s) => {
    const q = C.at(s, latf(s)), a = C.at(s - 0.3, latf(s - 0.3)), b = C.at(s + 0.3, latf(s + 0.3)), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return it.disc ? { type: "disc", x: q.x, z: q.z, r: it.disc, s, yaw } : { type: "obox", x: q.x, z: q.z, w: it.across, d: it.along, yaw, s };
  };
  const out = [];
  let prev = first || endBox(C, true, W), sPrev = 0;
  for (const it of items) {
    const g = it.gap ?? GAP, half = it.disc ? it.disc : it.along / 2;
    let lo = sPrev, hi = sPrev + 12;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (edgeGap(prev, shapeAt(it, m)) < g) lo = m; else hi = m; }
    const sh = shapeAt(it, out.length === 0 && flushStart ? half : (lo + hi) / 2); // (flushStart: the first item's near edge on the chain's start line)
    out.push({ ...sh, it });
    prev = sh; sPrev = sh.s;
    void half;
  }
  const lastBox = last || endBox(C, false, W), half = prev.type === "disc" ? prev.r : prev.d / 2;
  const sEnd = last ? lastBox.s0 ?? C.len : C.len, sgn = prev.s + half <= sEnd + 1e-6 ? 1 : -1; // (past the end: a negative gap)
  if (flushEnd) return { shapes: out, err: C.len - (prev.s + half) }; // (flushEnd: the last item's far edge on the chain's end line)
  const eg = edgeGap(prev, lastBox); // (touching or overlapping: the overlap along the chain, so the fitter never stops on a false 0)
  return { shapes: out, err: eg > 1e-6 ? sgn * eg - tail : Math.min(-1e-3, sEnd - (prev.s + half)) - tail };
}
// Fits the length of `sec` (re-running the sections) until the trailing gap of its chain is exact.
function fit(sec, build) {
  let r = null, prev = null; // (secant steps: the chain's swing scales with its length, so the error is not 1:1 with the length)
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

const pieces = [], movers = [];
let hop = 0; // walking order of the stepping surfaces (the tests' bot and the hop checks follow it)
const R = { pits: [], floors: [], walls: [], steps: [], seals: [], spinners: [] }; // json.ruins: what the look needs
json.ruins = R;
const crumbleTile = (sh, top, extra) => ({ from: { x: r3(sh.x), y: r3(top), z: r3(sh.z) }, to: { x: r3(sh.x), y: r3(top), z: r3(sh.z) }, w: sh.w, h: TILE.h, d: sh.d, yaw: r3(sh.yaw), period: 6, pause: 0.8, phase: 0, tight: true, ...extra });
const discPiece = (sh, top, bottom, extra) => ({ type: "disc", x: r3(sh.x), y: r3((top + bottom) / 2), z: r3(sh.z), r: sh.r, h: r3(top - bottom), barrier: true, tight: true, ...extra });

// ---- beat A: tiles 1-4 + the rest column, the pinwheel, the landing column + tiles 5-6 ----
const thin = (C, s) => { const q = C.at(s); return { type: "obox", x: q.x, z: q.z, yaw: q.yaw, w: 0.01, d: 1, s0: s - 0.5 }; }; // a 1 m long sliver on the centre line (s - 0.5 .. s + 0.5)
// (the rest column's far edge ends exactly at A1's end, the landing column's near edge exactly at A3's start: the pinwheel docks from there)
const LA1 = fit(A1, () => { const C = chainOf(A1); return lay(C, [...Array(3)].map(() => ({ kind: "tile", ...TILE })).concat([{ kind: "rest", disc: REST.r }]), swing(0.55, C.len), WR, { flushEnd: true }); });
const LA3 = fit(A3, () => { const C = chainOf(A3); return lay(C, [{ kind: "landing", disc: REST.land, gap: 0 }, { kind: "tile", ...TILE }, { kind: "tile", ...TILE }], swing(-0.6, C.len), WR, { flushStart: true }); });
{
  const yA = secOf(A1).cur.y, crumbs = yA - CRUMBS;
  for (const sh of LA1.shapes) {
    if (sh.it.kind === "tile") movers.push(crumbleTile(sh, yA, { crumble: true, look: "graham", beat: "A", group: "beatA", part: "tilesA", hop: hop++ }));
    else pieces.push(discPiece(sh, yA, crumbs - 1, { ruin: "rest", beat: "A", group: "beatA", part: "tilesA", hop: hop++ }));
  }
  // the pinwheel: two pads half a turn apart riding round the pinwheel post between the rest and the landing column
  const s = secOf(A2), C = chainOf(A2), a = C.at(WHEEL.dock + WHEEL.pad / 2), b = C.at(C.len - WHEEL.dock - WHEEL.pad / 2), O = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, r = Math.hypot(a.x - O.x, a.z - O.z);
  const a0 = Math.atan2(a.x - O.x, a.z - O.z), yaw = r3(C.at(C.len / 2).yaw);
  for (const [k, ph] of [[0, 0], [1, WHEEL.period / 2]]) movers.push({ from: { x: r3(a.x), y: r3(yA), z: r3(a.z) }, to: { x: r3(a.x), y: r3(yA), z: r3(a.z) }, w: WHEEL.pad, h: 0.5, d: WHEEL.pad, yaw, period: WHEEL.period, pause: 0, phase: ph, orbit: { x: r3(O.x), z: r3(O.z), r: r3(r), a0: r3(a0), dir: 1 }, look: "pinwheel", tight: true, wheel: k, beat: "A", group: "beatA", part: "wheel", hop });
  hop++;
  R.pinwheel = { x: r3(O.x), y: r3(yA), z: r3(O.z), r: r3(r), crumbs: r3(crumbs) };
  pieces.push({ type: "disc", x: r3(O.x), y: r3((yA + 4 + crumbs - 1) / 2), z: r3(O.z), r: 0.35, h: r3(yA + 4 - crumbs + 1), barrier: true, wall: true, pinwheelPost: true });
  for (const sh of LA3.shapes) {
    if (sh.it.kind === "tile") movers.push(crumbleTile(sh, yA, { crumble: true, look: "graham", beat: "A", group: "beatA", part: "tilesB", hop: hop++ }));
    else pieces.push(discPiece(sh, yA, crumbs - 1, { ruin: "rest", landing: true, beat: "A", group: "beatA", part: "tilesB", hop: hop++ }));
  }
  void s;
  const pts = chain([railOf(A1), railOf(A2), railOf(A3)]).P.map((p) => [r3(p.x), r3(p.y), r3(p.z)]);
  R.pits.push({ kind: "pitA", pts, hw: PIT.hwA, crumbs: r3(crumbs), rim: r3(yA - 0.08), wallTop: r3(yA + PIT.wall) });
}

// ---- beat B: the steps down, the courtyard's three seals, the steps up and the arch gate ----
{ // the steps down: 4 graham blocks (tops 11.2 .. 8.8) along the air run, the courtyard floor after them
  const C = chainOf(DOWN), n = STEP.n, run = C.len / n, y0 = secOf(DOWN).cur.y;
  for (let k = 0; k < n; k++) { // (block 1 starts 0.1 m after the bridge's end: never under the bridge deck)
    const s0 = k === 0 ? 0.1 : k * run, a = C.at(s0), b = C.at((k + 1) * run), m = C.at((s0 + (k + 1) * run) / 2), top = y0 - STEP.rise * (k + 1);
    pieces.push({ type: "obox", x: r3(m.x), y: r3((top + YC - 3) / 2), z: r3(m.z), w: WCY, h: r3(top - YC + 3), d: r3(Math.hypot(b.x - a.x, b.z - a.z) + 0.02), yaw: r3(m.yaw), barrier: true, ruin: "step", beat: "B", down: k });
    R.steps.push({ x: r3(m.x), z: r3(m.z), top: r3(top), yaw: r3(m.yaw), w: WCY, d: r3(Math.hypot(b.x - a.x, b.z - a.z) + 0.02), base: YC - 3 });
  }
}
const B1L = fit(B1, () => { const C = chainOf(B1); return lay(C, [...Array(4)].map(() => ({ kind: "pillar", disc: PILLAR.r })).concat([{ kind: "plinth", disc: PLINTH.r }]), swing(0.7, C.len), WCY, { flushEnd: true }); });
const B2L = fit(B2, () => { const C = chainOf(B2); return lay(C, [...Array(3)].map(() => ({ kind: "tile", ...TILE })).concat([{ kind: "plinth", disc: PLINTH.r }]), swing(-0.9, C.len), WCY, { flushEnd: true }); });
{
  const crumbs = YC - CRUMBS;
  B1L.shapes.forEach((sh, k) => {
    if (sh.it.kind === "pillar") pieces.push(discPiece(sh, YC + PILLAR.tops[k], crumbs - 1, { ruin: "pillar", beat: "B", group: "pillars", hop: hop++ }));
    else { const top = YC; pieces.push(discPiece(sh, top, crumbs - 1, { ruin: "plinth", seal: 0, walkOff: true, beat: "B", group: "pillars", hop: hop++ })); R.seals.push({ i: 0, x: r3(sh.x), z: r3(sh.z), top: r3(top), r: PLINTH.r }); }
  });
  B2L.shapes.forEach((sh) => {
    if (sh.it.kind === "tile") movers.push(crumbleTile(sh, YC, { crumble: true, look: "graham", beat: "B", group: "tilesC", hop: hop++ }));
    else { const top = YC; pieces.push(discPiece(sh, top, crumbs - 1, { ruin: "plinth", seal: 1, walkOff: true, beat: "B", group: "tilesC", hop: hop++ })); R.seals.push({ i: 1, x: r3(sh.x), z: r3(sh.z), top: r3(top), r: PLINTH.r }); }
  });
  // the moving biscuit slab (docks SLAB.dock m from the path end and from seal 3's plinth: hop on, ride, hop off)
  const C = chainOf(B3), near = C.at(SLAB.dock + SLAB.along / 2), far = C.at(C.len - SLAB.dock - SLAB.along / 2);
  movers.push({ from: { x: r3(near.x), y: YC, z: r3(near.z) }, to: { x: r3(far.x), y: YC, z: r3(far.z) }, w: SLAB.across, h: 0.6, d: SLAB.along, yaw: r3(near.yaw), period: SLAB.period, pause: SLAB.pause, phase: 0, look: "biscuitSlab", tight: true, ferry: true, beat: "B", group: "slab", hop: hop++ });
  // seal 3's plinth: its near edge at the slab pit's end, its far edge touching the floor that goes on
  const C4 = chainOf(B4), q = C4.at(PLINTH.r), top3 = YC;
  pieces.push(discPiece({ x: q.x, z: q.z, r: PLINTH.r }, top3, crumbs - 1, { ruin: "plinth", seal: 2, walkOff: true, beat: "B", group: "slab", hop: hop++ }));
  R.seals.push({ i: 2, x: r3(q.x), z: r3(q.z), top: r3(top3), r: PLINTH.r });
  for (const [kind, ss] of [["pitB1", [B1]], ["pitB2", [B2]], ["pitB3", [B3, B4]]]) {
    const pts = chain(ss.map(railOf)).P.map((p) => [r3(p.x), r3(YC), r3(p.z)]);
    R.pits.push({ kind, pts, hw: WCY / 2, crumbs: r3(crumbs), rim: r3(YC - 0.08), wallTop: COURT.top, court: true });
  }
}
{ // the steps up: 4 graham blocks (tops 8.8 .. 11.2) and the gate landing (12.0), the arch gate on the landing
  const C = chainOf(UP), n = STEP.n + 1, run = C.len / n, y0 = YC;
  for (let k = 0; k < n; k++) {
    const a = C.at(k * run), b = C.at((k + 1) * run), m = C.at((k + 0.5) * run), top = y0 + STEP.rise * (k + 1);
    pieces.push({ type: "obox", x: r3(m.x), y: r3((top + YC - 3) / 2), z: r3(m.z), w: WCY, h: r3(top - YC + 3), d: r3(Math.hypot(b.x - a.x, b.z - a.z) + 0.02), yaw: r3(m.yaw), barrier: true, ruin: "step", beat: "B", up: k, ...(k === n - 1 ? { gateLanding: true } : {}) });
    R.steps.push({ x: r3(m.x), z: r3(m.z), top: r3(top), yaw: r3(m.yaw), w: WCY, d: r3(Math.hypot(b.x - a.x, b.z - a.z) + 0.02), base: YC - 3 });
  }
  // the gate: in the middle of the landing block, two door slabs meeting on the centre line; open = slid GATE.slide m out into the posts
  const g = C.at((n - 0.5) * run), lx = g.tz, lz = -g.tx, top = y0 + STEP.rise * n; // (lx, lz): to the right of the walk
  for (const sd of [-1, 1]) {
    const cx = g.x + lx * sd * (GATE.open / 2), cz = g.z + lz * sd * (GATE.open / 2);
    movers.push({ from: { x: r3(cx), y: r3(top + GATE.h), z: r3(cz) }, to: { x: r3(cx + lx * sd * GATE.slide), y: r3(top + GATE.h), z: r3(cz + lz * sd * GATE.slide) }, w: GATE.w, h: GATE.h, d: GATE.t, yaw: r3(g.yaw), period: 6, pause: 0, phase: 0, gate: true, look: "archDoor", door: sd, beat: "B" });
  }
  R.gate = { x: r3(g.x), y: r3(top), z: r3(g.z), yaw: r3(g.yaw), open: GATE.open, h: GATE.h, t: GATE.t, slide: GATE.slide, pier: 1.8 };
  // the arch's two piers (solid): from the opening's edge out to the courtyard wall, 1.8 m deep, up to the wall top (the doors slide into them)
  for (const sd of [-1, 1]) {
    const l0 = GATE.open, l1 = WCY / 2 + 0.6, lc = (l0 + l1) / 2; // (it reaches into the courtyard wall's collider)
    pieces.push({ type: "obox", x: r3(g.x + lx * sd * lc), y: r3((top + COURT.block) / 2), z: r3(g.z + lz * sd * lc), w: r3(l1 - l0), h: r3(COURT.block - top), d: 1.8, yaw: r3(g.yaw), barrier: true, wall: true, gatePier: sd });
  }
}
{ // the courtyard: walls along both sides from the top of the steps down to the top of the steps up (a closed run; the outer faces down to the plain)
  const pts = chain(secs.filter((q) => q.sec.station >= 5 && q.sec.station <= 8).map((q) => q.out.rail)).P.map((p) => [r3(p.x), r3(p.y), r3(p.z)]);
  R.court = { pts, hw: WCY / 2, top: COURT.top, t: COURT.t, floor: YC };
  // the invisible walls (colliders) where no closed ribbon edge holds her: the pits and the steps (2 m pieces, 0.6 m thick, up to the wall top)
  for (const q of secs.filter((s) => s.sec.station >= 5 && s.sec.station <= 8 && s.sec.air)) {
    const C = chain([q.out.rail]), n = Math.max(1, Math.ceil(C.len / 2));
    for (let k = 0; k < n; k++) for (const sd of [-1, 1]) {
      const a = C.at((C.len * k) / n - 0.05, sd * (WCY / 2 + 0.3)), b = C.at((C.len * (k + 1)) / n + 0.05, sd * (WCY / 2 + 0.3)), y0 = YC - CRUMBS - 1;
      pieces.push({ type: "obox", x: r3((a.x + b.x) / 2), y: r3((y0 + COURT.block) / 2), z: r3((a.z + b.z) / 2), w: 0.6, h: r3(COURT.block - y0), d: r3(Math.hypot(b.x - a.x, b.z - a.z)), yaw: r3(Math.atan2(b.x - a.x, b.z - a.z)), barrier: true, wall: true, courtWall: true });
    }
  }
}

// ---- beat C: the collapse run (crumbling spans + two column tops), the chocolate-bar bridge ----
{
  const items = [];
  for (let k = 0; k < SPAN.n + SPAN.rests.length; k++) items.push(SPAN.rests.includes(k) ? { kind: "rest", disc: SPAN.restR } : { kind: "span", along: SPAN.along, across: SPAN.across });
  const LL = fit(C3, () => { const C = chainOf(C1, C2, C3); return lay(C, items, swing(0.6, C.len), WK); });
  const C = chainOf(C1, C2, C3), y = secOf(C1).cur.y, crumbs = y - CRUMBS;
  LL.shapes.forEach((sh, k) => {
    const rise = 0.12 * Math.sin(k * 1.7); // the broken spans sit a little uneven (+-0.12 m)
    if (sh.it.kind === "rest") pieces.push(discPiece(sh, y, crumbs - 1, { ruin: "rest", beat: "C", group: "collapse", hop: hop++ }));
    else movers.push(crumbleTile({ ...sh }, r3(y + rise), { h: SPAN.h, crumble: spanCrumble(), look: "span", beat: "C", group: "collapse", hop: hop++ }));
  });
  R.pits.push({ kind: "pitC", pts: C.P.map((p) => [r3(p.x), r3(p.y), r3(p.z)]), hw: PIT.hwC, crumbs: r3(crumbs), rim: r3(y - 0.08), wallTop: r3(y + PIT.wall) });
  // the spinning peppermint pinwheels (decor, spokeDecor.js turns them) on broken columns beside the run, both sides
  for (const [s, sd] of [[0.22, 1], [0.5, -1], [0.78, 1]]) { const q = C.at(C.len * s, sd * (PIT.hwC + 2.6)); R.spinners.push({ x: r3(q.x), y: r3(y + 3.6), z: r3(q.z), yaw: r3(q.yaw), r: 1.6, base: 0 }); }
  { const q = R.pinwheel; R.spinners.push({ x: q.x, y: r3(q.y + 3.4), z: q.z, yaw: 0, r: 1.25, flat: true, base: q.crumbs }); } // the pinwheel post's own wheel (flat, over the pads)
  // the chocolate-bar bridge: a raw ribbon over the air bend (closed edges = the licorice ropes; open ends overlap the spans' landing and the platform)
  const CB = chainOf(CH), pts = [], elev = [];
  { const n = Math.ceil(CB.len + 0.4); for (let k = 0; k <= n; k++) { const q = CB.at(((CB.len + 0.4) * k) / n); pts.push({ x: r3(q.x), z: r3(q.z) }); elev.push(r3(y)); } } // (from the hop's landing line on, 0.4 m into the platform)
  pieces.push({ type: "ribbon", points: pts, elev, width: 4.4, openStart: true, openEnd: true, openEdges: [], barrier: true, choc: true });
  R.choc = { pts: pts.map((p, i) => [p.x, elev[i], p.z]), hw: 2.2 };
  // the ravine runs on under the chocolate bridge
  R.pits.push({ kind: "pitD", pts: CB.P.map((p) => [r3(p.x), r3(p.y), r3(p.z)]), hw: PIT.hwC, crumbs: r3(crumbs), rim: r3(y - 0.08), wallTop: r3(y - 0.08), bridge: true });
  // the ravine walls (colliders) along the pits of beats A and C: she never jumps out sideways (2 m pieces, up to the drawn wall top)
  for (const p of R.pits.filter((q) => !q.court && !q.bridge)) {
    const Cp = chain([p.pts.map(([x, yy, z]) => ({ x, y: yy, z }))]), n = Math.max(1, Math.ceil(Cp.len / 2));
    for (let k = 0; k < n; k++) for (const sd of [-1, 1]) {
      const a = Cp.at((Cp.len * k) / n - 0.05, sd * (p.hw + PIT.t / 2)), b = Cp.at((Cp.len * (k + 1)) / n + 0.05, sd * (p.hw + PIT.t / 2));
      pieces.push({ type: "obox", x: r3((a.x + b.x) / 2), y: r3((p.crumbs - 1 + p.wallTop) / 2), z: r3((a.z + b.z) / 2), w: PIT.t, h: r3(p.wallTop - p.crumbs + 1), d: r3(Math.hypot(b.x - a.x, b.z - a.z)), yaw: r3(Math.atan2(b.x - a.x, b.z - a.z)), barrier: true, wall: true, pitWall: true });
    }
  }
}
// the ruin piers at the pit ends beside the paths (beats A and C): from the path's icing rim out over the pit wall's end, 2.6 m along, from the
// plain up past the walls (ruins.js draws them; their solid colliders keep her from jumping into them)
{
  const ends = [[A1, true, WR], [A3, false, WB], [C1, true, WK], [CH, false, WP]];
  R.piers = [];
  for (const [sec, atStart, wPath] of ends) {
    const p = R.pits.find((q) => q.pts.some((v) => Math.hypot(v[0] - (atStart ? secOf(sec).cur.x : secOf(sec).out.exit.x), v[2] - (atStart ? secOf(sec).cur.z : secOf(sec).out.exit.z)) < 0.01));
    const C = chainOf(sec), s = atStart ? 0 : C.len, q = C.at(s), dir = atStart ? -1 : 1, tx = q.tx * dir, tz = q.tz * dir, lx = q.tz, lz = -q.tx;
    const l0 = wPath / 2 + RU.rim + RU.pier.out, l1 = Math.max(l0 + 0.8, p.hw + PIT.t + 0.2), top = r3(Y0 + PIT.wall + 0.6); // (out of a jump's reach from every path)
    for (const sd of [1, -1]) {
      const lc = (l0 + l1) / 2, ac = (0.6 - RU.pier.len) / 2, x = q.x + tx * ac + lx * sd * lc, z = q.z + tz * ac + lz * sd * lc;
      R.piers.push({ x: r3(x), z: r3(z), yaw: r3(Math.atan2(tx, tz)), w: r3(l1 - l0), d: r3(0.6 + RU.pier.len), top });
      pieces.push({ type: "obox", x: r3(x), y: r3((p.crumbs - 1 + top) / 2), z: r3(z), w: r3(l1 - l0), h: r3(top - p.crumbs + 1), d: r3(0.6 + RU.pier.len), yaw: r3(Math.atan2(tx, tz)), barrier: true, wall: true, ruinPier: true });
    }
  }
}
json.pieces = pieces;
json.movers = movers;

// the fall floors (stage.groundAt): the crumbs in every pit (she sinks 1.5 m into them, then the fall rule). A polyline (x, z) with a half width.
for (const p of R.pits) R.floors.push({ kind: p.kind, pts: p.pts.map((q) => [q[0], q[2]]), hw: p.hw + 0.4, y: p.crumbs });

// ---- the 12 sugar drops at the map's spots (drops(): evenly from the start of beat A to 12 m before the end, alternating sides 2.2 m off the
// centre line), each on the nearest static ground along the path (columns, pillars, plinths and steps count) ----
export const MAP_LENS = [24, 70, 40, 16, 14, 80, 30, 12, 8, 80, 20, 18];
const MAP_LEN = MAP_LENS.reduce((a, b) => a + b, 0); // 412 m
const A0 = 94, B1E = MAP_LEN - 12;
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
const gems = [], noDrop = pieces.filter((p) => p.ruin === "rest" && p.part === "tilesA");
for (let k = 0; k < 12; k++) {
  const dMap = A0 + ((k + 0.5) / 12) * (B1E - A0), side = k % 2 ? 1 : -1;
  let placed = null;
  for (let off = 0; !placed && off <= 16; off += 0.5) {
    for (const sg of off ? [1, -1] : [1]) {
      const q = at(dMap * scale + sg * off), lx = -q.tz * side * 2.2, lz = q.tx * side * 2.2;
      for (const lat of [1, 0.6, 0.3, 0]) {
        const x = q.x + lx * lat, z = q.z + lz * lat, gy = world.groundHeight(x, z, q.y + 3);
        if (noDrop.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.3)) continue; // (the column before the pinwheel keeps room for its sign)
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
if (process.env.GEM_DEBUG) { const rs = pieces.find((p) => p.ruin === "rest"); console.log("rest", rs.x, rs.z, gems.map((g) => Math.hypot(g.x - rs.x, g.z - rs.z).toFixed(1)).join(" ")); }

// ---- the sign posts: one on solid ground 3-10 m before each challenge (texts: public/story/candy-s4-sign-*.txt) ----
{
  const RD = railDist(rail);
  const firstOf = (group) => [...pieces, ...movers].filter((p) => p.group === group || p.part === group).sort((a, b) => a.hop - b.hop)[0];
  const cen = (o) => (o.from ? { x: o.from.x, z: o.from.z } : { x: o.x, z: o.z });
  const rest = pieces.find((p) => p.ruin === "rest" && p.part === "tilesA"), wheel = movers.find((m) => m.look === "pinwheel");
  const tilesA = firstOf("tilesA"), pil = firstOf("pillars"), tC = firstOf("tilesC"), slab = movers.find((m) => m.ferry), span = firstOf("collapse");
  const q = RD.at(RD.dist(rest));
  const specs = [
    { id: "s4-tiles", script: "candy-s4-sign-tiles", challenge: "the crumble tiles over the crumb pit", at: cen(tilesA), back: 5, side: 1, lat: 1.7 },
    { id: "s4-pinwheel", script: "candy-s4-sign-pinwheel", challenge: "the peppermint pinwheel (the sign stands on the column top before it)", at: cen(wheel), back: 3, side: 1, lat: 0.9, explicit: { x: rest.x + q.tz * 1.1 - q.tx * 0.1, z: rest.z - q.tx * 1.1 - q.tz * 0.1, y: rest.y + rest.h / 2 } },
    { id: "s4-seals", script: "candy-s4-sign-seals", challenge: "the three seal plinths of the courtyard (at its entrance)", at: cen(pil), back: 9.5, side: -1, lat: 2.6 },
    { id: "s4-pillars", script: "candy-s4-sign-pillars", challenge: "the pillar hops to seal 1", at: cen(pil), back: 5, side: 1, lat: 2.6 },
    { id: "s4-crumble", script: "candy-s4-sign-crumble", challenge: "the crumble tiles to seal 2", at: cen(tC), back: 5, side: 1, lat: 2.6 },
    { id: "s4-slab", script: "candy-s4-sign-slab", challenge: "the moving biscuit slab to seal 3", at: cen(slab), back: 4.5, side: -1, lat: 2.6 },
    { id: "s4-gate", script: "candy-s4-sign-gate", challenge: "the steps up to the arch gate (it opens when all three seals are lit)", at: { x: secOf(UP).cur.x, z: secOf(UP).cur.z }, back: 4.5, side: 1, lat: 2.6 },
    { id: "s4-collapse", script: "candy-s4-sign-collapse", challenge: "the collapse run over the crumbling spans", at: cen(span), back: 4.5, side: -1, lat: 1.5 },
  ];
  const keep = [...gems.map((g) => ({ x: g.x, z: g.z, r: 1.6 })), ...st.checkpoints.map((c) => ({ x: c.x, z: c.z, r: 2.2 }))];
  const sw = createWorld({ player: PLAYER, pieces: st.pieces.filter((p) => !p.wall), movers: [] });
  const res = placeSigns(specs, { rail, groundAt: (x, z, y) => sw.groundHeight(x, z, y + 1.5), keepOff: keep, edgeDist: (p) => sw.distanceToEdge(p) });
  json.signs = res.signs;
  json.pieces = [...json.pieces, ...res.pieces];
  for (const sg of res.signs) console.log(`sign ${sg.id}: (${sg.x}, ${sg.y}, ${sg.z}) ${(RD.dist(sg.at) - RD.dist(sg)).toFixed(1)} m before ${sg.challenge}`);
}
writeFileSync("public/stages/candy-s4.json", JSON.stringify(json, null, 1) + "\n");
const stLen = {}; for (const q of secs) stLen[q.sec.station] = (stLen[q.sec.station] || 0) + chain([q.out.rail]).len;
console.log("stations", Object.entries(stLen).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(" "));
console.log(`wrote candy-s4.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, ${pieces.length} raw pieces, ${movers.length} movers, y ${Math.min(...rail.map((p) => p.y)).toFixed(2)}..${Math.max(...rail.map((p) => p.y)).toFixed(2)}`);
