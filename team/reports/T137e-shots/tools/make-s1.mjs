// T136: writes public/stages/candy-s1.json (Spoke 1 Caramel Riverbank) from the approved spoke map (team/plans/dessert-spoke-maps.html, SPOKES[0]).
// Every section carries `station` (1..16, the map's numbered stations in walking order). The 12 sugar drops sit at the map's spots (drops():
// evenly from the start of beat A to 12 m before the end, alternating sides 2.2 m off the centre line); a spot over water moves to the nearest
// ground along the path, and the debris-lane spot goes into the side nook.
// T136b: the river beat (stations 3-6) is a three-leg raft relay over a wider river (about 50 m of caramel along the path):
//   leg 1 (teach)  jetty -> a biscuit raft on a slow loop (movingPlatform, noTail) -> a macaron island (a one-stone steppingStones, `after` =
//                  the open water of legs 2 + 3; 1 sugar drop on it);
//   leg 2 (test)   two rafts in side-by-side lanes (raft A upstream / left, raft B downstream / right) sliding along the path in opposite
//                  senses with different periods (6 s, 4 s): every 6 s they pass alongside each other (0.8 m apart, at least 1.5 m side by side), A docks at the island, B at
//                  the soggy raft; candy logs drift down the river across both lanes (2 lanes x 2 logs: one crosses the path every 4 s, 2 m/s), rolling up
//                  onto a raft deck as they cross it;
//   leg 3          one soggy biscuit raft (fixed; logic/soggy.js), then the macaron stepping stones and the far bank (CP1 as before).
// The leg 2 rafts, the soggy raft and the logs are raw `movers` (positions from the island section's frame).
// T136d (copy of the T136b generator): harder beats B and C:
//   station 7   the canal path is a gap run: 3 breaks of 1.6 m where small caramel side streams cut it (gapRun brook: the streams are drawn by
//               riverbank.js, flowing from the left into the floodgate channel);
//   station 9   the debris lane is a rolling lane: 3 biscuit logs taking turns (5 s apart, 2 m/s) roll down it toward her, 2 side niches;
//               the side nook with its drop stays after it;
//   station 13  the second ledge flight is 5 rock-candy pillars (6 hops of 1/3 m, gaps 1.7 m) over a catch floor 0.6 m under the shelf;
//   station 14  a crystal lift (3.4 m: a 0.4 m step on, 3.0 m of travel, 9 s loop) up to the waterfall overlook, which turns on the top;
//   station 15  the last ledges are 3 low steps (0.2 m) to the grotto top (still 10.6).
// T147: + a checkpoint pad at the start of station 15 (after the crystal lift and the overlook).
// Run from the repo root: node team/reports/T137e-shots/tools/make-s1.mjs
import { writeFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { readFileSync } from "node:fs";
import { placeSigns, railDist } from "./signSpots.mjs"; // T137e
import { addWalkers, sectionSpans, stationWindow } from "../../T149-shots/tools/walkers.mjs"; // T149

const W = 6, G = 5; // the main path width; the grotto (ledges, shelf, overlook, top)
const sections = [
  // 1 wafer landing outside the hub gate (30 m, S-bend swinging right first)
  { station: 1, type: "curve", length: 30, dir: "right", amplitude: 38, waves: 1, width: W },
  // 2 caramel bank path, the river on the left (50 m, turns 25 deg left; S-bend left first)
  { station: 2, type: "curve", length: 40, dir: "left", amplitude: 38, waves: 1, width: W },
  { station: 2, type: "bend", dir: "left", angle: 25, radius: 22, width: W },
  // 3 down to the biscuit jetty (12 m, -0.6)
  { station: 3, type: "rampDown", length: 12, rise: 0.6, width: W },
  // 4 the raft relay (35 m): jetty tip, leg 1 raft, the macaron island, then open water for leg 2 (2 rafts + drifting logs) and leg 3
  // (the soggy raft): raw movers below
  { station: 4, type: "movingPlatform", lead: 3, platform: 6, platformWidth: 4, travel: 3.3, period: 6, phase: 0, width: W, raftColor: "#F4D6A4", noTail: true },
  { station: 4, type: "steppingStones", count: 1, stone: 6, gap: 0.8, sway: 0, after: 15.6, color: "#F8C9DA", island: true },
  // 5 four macaron stepping stones, T137b: gaps 2.0 m (a soggy-raft catch 0.6 + a stone catch 0.35 + 1.1 m real gap: a walk cannot cross; 1.5 m to the far bank: 0.35 + 1.1), still in the river, then the 20 deg right turn onto the far bank (18 m)
  { station: 5, type: "steppingStones", count: 4, stone: 2.2, gap: 1.5, after: 1.5, sway: 0.5, color: "#F8C9DA" },
  { station: 5, type: "bend", dir: "right", angle: 20, radius: 6, width: W },
  // 6 up the far bank (12 m, +0.6), CP1
  { station: 6, type: "rampUp", length: 6, rise: 0.6, width: W },
  { station: 6, type: "checkpointPad", length: 6, width: W },
  // 7 canal path beside the floodgate channel (40 m, turns 30 deg right): T136d 3 breaks of 1.6 m where side streams cut through
  { station: 7, type: "gapRun", gaps: 3, gap: 1.6, platform: 6.3, angle: 12, brook: true, width: W },
  { station: 7, type: "bend", dir: "right", angle: 30, radius: 19, width: W },
  // 8 over the floodgate dam (30 m, +1.0; 2 pressure plates, gate open stand-in; S-bend left first)
  { station: 8, type: "rampUp", length: 6, rise: 1.0, width: W },
  { station: 8, type: "curve", length: 24, dir: "left", amplitude: 38, waves: 1, width: W },
  // 9 debris lane (40 m, turns 40 deg left): T136d biscuit logs roll down the lane toward her (3 taking turns, 5 s apart), 2 side niches;
  // then the side nook with a drop
  { station: 9, type: "rollingLane", length: 24, count: 3, spacing: 5, speed: 2, radius: 0.42, niches: 2, look: "biscuit", width: W },
  { station: 9, type: "sideNook", side: "right", length: 8, nookWidth: 4, nookDepth: 4, gems: 0, width: W },
  { station: 9, type: "bend", dir: "left", angle: 40, radius: 11.5, width: W },
  // 10 sharp 90 deg turn north into the grotto mouth (10 m)
  { station: 10, type: "bend", dir: "left", angle: 90, radius: 6.4, width: G },
  // 11 rock-candy ledges, first flight (24 m, +2.4: 6 steps of 0.4 m; sways right first)
  { station: 11, type: "stepsUp", stairs: true, steps: 6, rise: 0.4, run: 4, sway: 30, waves: 1, dir: "right", width: G, color: "#EBDDF7" },
  // 12 crystal shelf bend (16 m, turns 60 deg right, +1.2)
  { station: 12, type: "bend", dir: "right", angle: 60, radius: 15.3, rise: 1.2, width: G },
  // 13 T136d pillar hops (24.2 m, +2.0): 5 rock-candy pillars r 1.4 m, 6 hops of 1/3 m over gaps of 1.7 m, a catch floor 0.6 m under the shelf
  { station: 13, type: "stepsUp", stairs: true, steps: 6, rise: 2 / 6, pillars: 1.7, pillarRadius: 1.4, catchDrop: 0.6, sway: 25, waves: 1, dir: "right", width: G, color: "#F8D3E4" },
  // 14 T136d the crystal lift (7.6 m, +3.4: a 0.4 m step on, 3.0 m up, 9 s loop), then the waterfall overlook on the top (8.4 m, turns 70 deg left)
  { station: 14, type: "movingPlatform", lift: 3.4, lead: 2.5, platform: 3, platformWidth: 3.2, liftGap: 0.6, tail: 1.5, period: 9, pause: 1.5, phase: 0, look: "crystalLift", width: G },
  { station: 14, type: "bend", dir: "left", angle: 70, radius: 6.9, width: G },
  // 15 the last ledges to the grotto top (20 m, +0.6: 3 low steps of 0.2 m)
  // T147: an extra checkpoint (CP1b) right after beat C (the pillar hops + the crystal lift): a 6.5 m pad on the overlook ledge, then the
  // 3 steps over the remaining 13.5 m (the station stays 20 m, so the rail length and the look's map metres are unchanged)
  { station: 15, type: "checkpointPad", length: 6.5, width: G },
  { station: 15, type: "stepsUp", stairs: true, steps: 3, rise: 0.2, run: 13.5 / 3, sway: 20, waves: 1, dir: "right", width: G, color: "#DDF0F6" },
  // 16 key 1 on its pedestal, then the stone end gate (18 m = 8 m + the 10 m goal pad; the key floats 5 m before the gate = 8 m before the end)
  { station: 16, type: "straight", length: 8, width: G },
];

const json = {
  id: "candy-s1",
  name: "Caramel Riverbank",
  version: 2,
  theme: "dessert",
  spokeLook: "riverbank",
  note: "T136: Spoke 1 from the approved spoke map (team/plans/dessert-spoke-maps.html S1). Sections carry their map station (1..16). T136b: the river is a three-leg raft relay (leg 2 rafts, the soggy raft and the drifting candy logs are the raw movers). T136d: harder beats B and C (canal breaks with side streams, rolling biscuit logs in the debris lane, rock-candy pillar hops, a crystal lift to the overlook). T137b: wider stone gaps (2.0 m: a walk or a sprint cannot cross them). Generated by team/reports/T137c-shots/tools/make-s1.mjs.",
  start: { x: 0, y: 0, z: 0, yaw: 0 },
  enemyDensity: 0,
  decor: false,
  dapple: false,
  // no "fallCostsHeart": false: the T131 owner rule (2026-12-13, tests/t131-hazards.test.mjs) says every fall costs a heart on every stage
  killY: -2.4,
  returnTo: { stage: "candy", spawn: "gate1" },
  key: { n: 1, color: "caramel" },
  fog: { color: "#F6D2C8", density: 0.0085 },
  light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
  sky: ["#F3A6C6", "#FFDCC0"],
  // biome row 2: a biscuit trail with light-caramel banks (the trail texture's palette; pieces.js keys its texture on it)
  trail: {
    earth: "#E9C690", earthLight: "#F3D9A8", earthDark: "#E0B57A", pebble: "#FFF6E8", pebbleDark: "#C47A2C",
    grass: "#F3C36B", grassLight: "#F7D58E", grassDark: "#E7A042", moss: "#F3C36B", root: "#8A5530", bankEarth: "#C47A2C",
    stone: "#E4D3F2", stoneLight: "#F3E8FF", stoneDark: "#C9B6F0", stoneMoss: "#A6E3CC",
  },
  goalPad: { length: 10 },
  sections,
};

// ---- the raft relay (legs 2 and 3): raw movers in the island section's frame ----
// f = metres along the path from the island's far edge (the open water starts there), r = metres to the right (downstream; the river
// flows from left to right across the path). Raft tops at the path height (-0.6), the caramel at -0.95.
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { frame2 } from "../../../../src/world/setpieces/path.js";
export const RELAY = {
  A: { r: -1.9, w: 3.0, d: 4.0, f0: 2.5, f1: 5.8, period: 6, phase: 0 },      // upstream lane: docks at the island (f0), out to f1 (1.5 m/s)
  B: { r: 1.9, w: 3.0, d: 4.0, f0: 9.1, f1: 7.3, period: 4, phase: 2 }  ,     // downstream lane: docks at the soggy raft (f0), back to f1
  soggy: { r: 0.9, w: 4.0, d: 4.0, f: 13.6 },                                  // fixed; its far edge = the island section's `after` (15.6)
  log: { R: 0.36, centre: -0.75, top: -0.25, d: 2.4, w: 0.72, span: 16, speed: 2, lanes: [3.2, 8.2], perLane: 2, sink: 1.4, edge: 0.12, color: "#FF9EC7" },
};
const round3 = (v) => Math.round(v * 1000) / 1000;
const pt = (F, f, r, y) => { const p = F.point(f, r); return { x: round3(p.x), y, z: round3(p.z) }; };
const tightDiscs = [], leg1 = [], starts = []; // T137e: starts = each section's start cursor (the sign spots)
{
  let cur = { ...json.start }, F = null;
  for (const sec of sections) {
    const out = SETPIECES_V2[sec.type](sec, cur);
    starts.push({ sec, cur });
    if (sec.type === "steppingStones") { // T137c: the stones / the island are raw `tight` discs (collision.js: her centre must be over the drawn disc); the section is the same run of rail
      tightDiscs.push(...out.pieces.map((d) => ({ ...d, tight: true })));
      sec.__air = [{ station: sec.station, type: "straight", air: true, length: round3(Math.hypot(out.exit.x - cur.x, out.exit.z - cur.z)), width: W, ...(sec.island ? { island: true, gap: sec.gap, after: sec.after, stones: out.pieces.length } : { stones: out.pieces.length }) }]; // the island / the stone count stay on the section for the tests
    }
    if (sec.type === "movingPlatform" && sec.station === 4) { // T137c: the leg 1 raft is a raw `tight` mover; the jetty's lead ribbon stays a straight; the rest is the same run of rail
      leg1.push(...out.movers.map((m) => ({ ...m, tight: true })));
      const total = Math.hypot(out.exit.x - cur.x, out.exit.z - cur.z), lead = sec.lead;
      sec.__air = [{ station: sec.station, type: "straight", length: lead, width: W }, { station: sec.station, type: "straight", air: true, length: round3(total - lead), width: W }];
    }
    if (sec.island) { const d = out.pieces[0]; F = frame2(frame2(cur).cursor(sec.gap + 2 * d.r)); json.island = { x: d.x, z: d.z, r: d.r }; }
    cur = out.exit;
  }
  for (let i = sections.length - 1; i >= 0; i--) if (sections[i].__air) sections.splice(i, 1, ...sections[i].__air);
  json.pieces = tightDiscs;
  const y = -0.6, yaw = round3(F.yaw);
  const raft = (k, R) => ({ from: pt(F, R.f0, R.r, y), to: pt(F, R.f1, R.r, y), w: R.w, h: 0.4, d: R.d, period: R.period, pause: 0.8, phase: R.phase, yaw, color: "#F4D6A4", tight: true, relay: k });
  const A = raft("A", RELAY.A), B = raft("B", RELAY.B);
  const S = RELAY.soggy, soggy = { from: pt(F, S.f, S.r, y), to: pt(F, S.f, S.r, y), w: S.w, h: 0.4, d: S.d, period: 6, pause: 0.8, phase: 0, yaw, color: "#F4D6A4", tight: true, soggy: true, relay: "soggy" };
  const L = RELAY.log, logs = [], period = round3((2 * L.span) / L.speed);
  L.lanes.forEach((f, li) => {
    for (let n = 0; n < L.perLane; n++) {
      logs.push({
        from: pt(F, f, -L.span, L.top), to: pt(F, f, L.span, L.top), w: L.w, h: round3(L.top - (L.centre - L.R)), d: L.d, yaw,
        period, pause: 0, phase: round3((period * n) / L.perLane + (period * li) / (L.perLane * L.lanes.length)),
        drift: { sink: L.sink, edge: L.edge }, lift: round3(y - (L.centre - L.R)), over: [A, B].map(({ relay, color, ...o }) => o),
        look: "candyLog", radius: L.R, logDrop: round3(L.top - L.centre), color: L.color, relay: "log",
      });
    }
  });
  json.movers = [...leg1, A, B, soggy, ...logs];
}

// ---- the 12 sugar drops at the map's spots ----
export const MAP_LENS = [30, 50, 12, 35, 18, 12, 40, 30, 40, 10, 24, 16, 24, 16, 20, 18];
const MAP_LEN = MAP_LENS.reduce((a, b) => a + b, 0); // 392 m
const A0 = 80, B1 = MAP_LEN - 12; // beat A starts after stations 1-2 (80 m); the last spot 12 m before the end
const st = assembleStage({ ...json });
const rail = st.rail;
const cum = [0];
for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z));
const total = cum[cum.length - 1];
const scale = total / MAP_LEN; // map metres -> rail metres (the built run is within a few % of the map)
function at(d) {
  d = Math.max(0, Math.min(total, d));
  let i = 1; while (i < rail.length - 1 && cum[i] < d) i++;
  const a = rail[i - 1], b = rail[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
  const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx, tz };
}
const world = createWorld({ player: JSON.parse(readFileSync("src/config.json", "utf8")).player, pieces: st.pieces.filter((p) => !p.catch), movers: [] }); // T136d: never in the pit under the pillars
const groundAt = (x, z, y) => world.groundHeight(x, z, y + 1.5);
const nook = st.pieces.find((p) => p.type === "ribbon" && p.side && !p.niche); // T136d: the side nook (not a lane niche)
const gems = [];
for (let k = 0; k < 12; k++) {
  const dMap = A0 + ((k + 0.5) / 12) * (B1 - A0), side = k % 2 ? 1 : -1; // map: + = left of the walk
  let placed = null;
  if (dMap > 227 && dMap < 267 && nook) { // the debris-lane spot: in the side nook
    const p = nook.points, e = nook.elev;
    placed = { x: (p[0].x + p[1].x) / 2, y: (e[0] + e[1]) / 2 + 0.0, z: (p[0].z + p[1].z) / 2, nook: true };
  }
  for (let off = 0; !placed && off <= 10; off += 0.5) {
    for (const sg of off ? [1, -1] : [1]) {
      const q = at(dMap * scale + sg * off), lx = -q.tz * side * 2.2, lz = q.tx * side * 2.2; // left normal of (tx, tz) in game axes is (-tz, tx)
      // game yaw + = right; the left of heading (tx, tz) is (-tz, tx)? x = sin(yaw), z = cos(yaw): right = (cos, -sin) = (tz, -tx); left = (-tz, tx)
      for (const lat of [1, 0.5, 0]) {
        const x = q.x + lx * lat, z = q.z + lz * lat, g = groundAt(x, z, q.y);
        if (g > -Infinity && Math.abs(g - q.y) < 0.7) { placed = { x, y: g, z }; break; }
      }
      if (placed) break;
    }
  }
  if (!placed) throw new Error(`drop ${k} has no ground near d=${dMap}`);
  if (Math.hypot(placed.x - json.island.x, placed.z - json.island.z) < json.island.r + 0.5) placed = null; // the island's drop is placed below
  if (!placed) { gems.push(null); continue; }
  gems.push({ x: +placed.x.toFixed(3), y: +placed.y.toFixed(3), z: +placed.z.toFixed(3) });
}
// leg 1's sugar drop: on the macaron island (it takes the river spot nearest to the island; any spot that slid onto the island too)
{
  const I = json.island;
  let k = gems.findIndex((g) => g === null);
  if (k < 0) {
    let best = Infinity;
    gems.forEach((g, i) => { const d = Math.hypot(g.x - I.x, g.z - I.z); if (d < best) { best = d; k = i; } });
  }
  const y = groundAt(I.x, I.z, -0.6);
  gems[k] = { x: +I.x.toFixed(3), y: +y.toFixed(3), z: +I.z.toFixed(3) };
  if (gems.some((g) => g === null)) throw new Error("two drops fell on the island");
}
json.gems = gems;

// ---- T137e: the sign posts: one on solid ground 3-10 m before each challenge (texts: public/story/candy-s1-sign-*.txt) ----
{
  const R = railDist(rail), startOf = (pred) => starts.find((s) => pred(s.sec));
  const at = (pred, f = 0) => { const s = startOf(pred); const p = f ? frame2(s.cur).point(f) : s.cur; return { x: p.x, z: p.z }; };
  const raftFrom = json.movers.find((m) => m.relay === "A").from; // leg 2 starts at the rafts A / B beside the island
  const isl = json.island, qi = R.at(R.dist(isl)), side = 1;
  const specs = [
    { id: "s1-raft", script: "candy-s1-sign-raft", challenge: "raft crossing (rafts + drifting logs)", at: { x: json.movers.find((m) => m.tight && !m.relay).from.x, z: json.movers.find((m) => m.tight && !m.relay).from.z }, back: 6, side: 1, lat: 2.0 },
    { id: "s1-island", script: "candy-s1-sign-soggy", challenge: "leg 2 rafts + the soggy raft (the sign stands on the macaron island)", at: { x: raftFrom.x, z: raftFrom.z }, back: 4, side: 1, lat: 2.0, explicit: { x: isl.x - qi.tx * 0.9 + qi.tz * 2.15 * side, z: isl.z - qi.tz * 0.9 - qi.tx * 2.15 * side } },
    { id: "s1-canal", script: "candy-s1-sign-canal", challenge: "broken canal path", at: at((s) => s.type === "gapRun", 6.3), back: 5, side: 1, lat: 2.0 },
    { id: "s1-logs", script: "candy-s1-sign-logs", challenge: "rolling biscuit logs", at: at((s) => s.type === "rollingLane"), back: 5, side: -1, lat: 2.0 },
    { id: "s1-pillars", script: "candy-s1-sign-pillars", challenge: "rock-candy pillar hops", at: at((s) => s.pillars), back: 5, side: -1, lat: 1.7 },
    { id: "s1-lift", script: "candy-s1-sign-lift", challenge: "crystal lift", at: (() => { const m = (st.movers || []).find((q) => q.look === "crystalLift"); return { x: m.from.x, z: m.from.z }; })(), back: 3.7, side: 1, lat: 1.7 },
  ];
  const keep = [...gems.map((g) => ({ x: g.x, z: g.z, r: 1.6 })), ...st.checkpoints.map((c) => ({ x: c.x, z: c.z, r: 2.2 }))];
  const r = placeSigns(specs, { rail, groundAt: (x, z, y) => groundAt(x, z, y), keepOff: keep, edgeDist: (p) => world.distanceToEdge(p) });
  json.signs = r.signs;
  json.pieces = [...json.pieces, ...r.pieces];
  for (const sg of r.signs) console.log(`sign ${sg.id}: (${sg.x}, ${sg.y}, ${sg.z}) ${(R.dist(sg.at) - R.dist(sg)).toFixed(1)} m before ${sg.challenge}`);
}
// ---- T149: dessert walkers on the plain stretches (rules: team/reports/T149-shots/tools/walkers.mjs): gummies on the bank path (stations 1-2),
// candy corns from the canal path to the grotto mouth (stations 7-10); nothing on the rafts, stones, rolling lane, ledges, pillars or the lift ----
{
  const spans = sectionSpans(json);
  addWalkers(json, { windows: [stationWindow(spans, 1, 2, "gummy", { gap: 14 }), stationWindow(spans, 7, 10, "candycorn", { gap: 14 })] });
}
writeFileSync("public/stages/candy-s1.json", JSON.stringify(json, null, 1) + "\n");
console.log(`wrote candy-s1.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, top y ${Math.max(...rail.map((p) => p.y)).toFixed(2)}`);
