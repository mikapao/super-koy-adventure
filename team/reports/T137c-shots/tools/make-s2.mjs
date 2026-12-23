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
// Run from the repo root: node team/reports/T137c-shots/tools/make-s2.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createWorld } from "../../../../src/world/collision.js";
import { SETPIECES_V2 } from "../../../../src/world/setpieces/index.js";
import { frame2 } from "../../../../src/world/setpieces/path.js";

const W = 7, WC = 8, G = 6; // the meadow path; the drum court (stations 3-4); the wafer-cone top
const DEG = Math.PI / 180;
const arcR = (len, deg) => +(len / (deg * DEG)).toFixed(3);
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
  { station: 6, type: "bend", air: true, dir: "right", angle: 40, radius: arcR(64, 40), width: W, beat: "pond" },
  { station: 7, type: "bend", air: true, dir: "left", angle: 50, radius: arcR(43, 50), width: W, beat: "pond" },
  // 8 the far shore (14 m, +0.4)
  { station: 8, type: "rampUp", length: 14, rise: 0.4, width: W },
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
  note: "T137: Spoke 2 from the approved spoke map (team/plans/dessert-spoke-maps.html S2). Sections carry their map station (1..14). Beat A: bounce drums (drum discs) over marshmallow walls, the drum court with a mid-air choice; beat B: the syrup pond with bobbing and drifting marshmallow islands (movers) and 3 lantern islands; beat C: gumdrop steps, pillars, a bounce pad and the cone-cap turntable (orbit movers) up the ice-cream spire. T137b: every level hop in the pond leaves a real gap of >= 1.0 m after the landing catch of both pieces (a mover 0.6 m, a disc 0.35 m, a path end 0), so walking or sprinting straight across drops her into the syrup. Generated by team/reports/T137c-shots/tools/make-s2.mjs.",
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
const secs = [];
{
  let cur = { ...json.start };
  for (const sec of sections) {
    const out = SETPIECES_V2[sec.type](sec, cur);
    secs.push({ sec, cur, out });
    cur = out.exit;
  }
}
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

// ---- beat B: the syrup pond (stations 6 + 7; S = metres along their rail from the near shore) ----
// T137b: the real gap a walk or a sprint cannot cross (the player radius 0.35 + the landing pad 0.25 = a mover top catches 0.6 m past its edge, a box / disc 0.35, a path end 0)
const WALK_GAP = 1.1, CATCH = { mover: 0.12, disc: 0.12, ribbon: 0 }; // T137c: the pond pieces are `tight` (collision.js: the centre must be over the drawn shape + 0.12 m)
export const POND = { top: -0.4, padTop: -0.46, bob: { amp: 0.12, period: 3.4 }, drift: { travel: 4.0, period: 7, pause: 0.8 }, water: -0.85 };
{
  const C = chain([secOf("pond", 0).out.rail, secOf("pond", 1).out.rail]);
  const P = (sz) => ({ k: "bob", d: sz, c: CATCH.mover }), D = () => ({ k: "drift", d: 2.8, w: 2.6, c: CATCH.mover }), I = (n) => ({ k: "island", r: 3.8, n, c: CATCH.disc });
  const sizes = [3.0, 2.6, 2.8];
  const items = [];
  let pk = 0;
  const pads = (n) => { for (let i = 0; i < n; i++) items.push(P(sizes[pk++ % 3])); };
  pads(5); items.push(I(1)); pads(5); items.push(I(2)); for (let i = 0; i < 5; i++) items.push(D()); items.push(I(3)); pads(3);
  const len = (it) => (it.k === "island" ? 2 * it.r : it.d);
  // T137b: the drawn gap before / after each item = WALK_GAP (the real gap that stops a walk or a sprint) + the landing catch of both neighbours
  // (a path end 0, a disc / box 0.35, a mover 0.6) + an even share of what is left of the rail
  const ends = [{ c: CATCH.ribbon }, ...items, { c: CATCH.ribbon }];
  const need = []; for (let i = 0; i < ends.length - 1; i++) need.push(WALK_GAP + ends[i].c + ends[i + 1].c);
  const fixed = items.reduce((s, it) => s + len(it), 0), slack = (C.len - fixed - need.reduce((a, b) => a + b, 0)) / need.length;
  if (slack < 0.0 || slack > 0.5) throw new Error(`pond slack ${slack.toFixed(2)} m`);
  const gaps = need.map((n) => n + slack);
  json.pond = { gaps: gaps.map(r3), slack: r3(slack), walkGap: WALK_GAP, islands: [] };
  let s = gaps[0], dk = 0, bk = 0, gi = 1;
  for (const it of items) {
    const c = s + len(it) / 2, p = C.at(c), yaw = r3(p.yaw);
    if (it.k === "island") {
      pieces.push({ type: "disc", x: r3(p.x), y: r3(POND.top - 0.9), z: r3(p.z), r: it.r, h: 1.8, barrier: true, tight: true, mallow: "island", lantern: it.n, beat: "B", hop: hop++ });
      // the jelly lantern on its post at the island's right side (solid post, the lantern is decor)
      const q = C.at(c, it.r - 1.0);
      pieces.push({ type: "disc", x: r3(q.x), y: r3(POND.top + 1.1), z: r3(q.z), r: 0.28, h: 2.2, barrier: true, lanternPost: it.n });
      json.pond.islands.push({ n: it.n, x: r3(p.x), z: r3(p.z), r: it.r, post: { x: r3(q.x), z: r3(q.z) } });
    } else if (it.k === "bob") {
      movers.push({ from: { x: r3(p.x), y: POND.padTop, z: r3(p.z) }, to: { x: r3(p.x), y: POND.padTop, z: r3(p.z) }, w: it.d, h: 0.5, d: it.d, period: 6, pause: 0.8, phase: r3((bk * 1.37) % POND.bob.period), yaw, bob: { ...POND.bob }, look: "mallow", tight: true, beat: "B", hop: hop++ });
      bk++;
    } else {
      const a = C.at(c, -POND.drift.travel / 2), b = C.at(c, POND.drift.travel / 2), flip = dk % 2;
      movers.push({ from: { x: r3((flip ? b : a).x), y: POND.top, z: r3((flip ? b : a).z) }, to: { x: r3((flip ? a : b).x), y: POND.top, z: r3((flip ? a : b).z) }, w: it.w, h: 0.5, d: it.d, period: POND.drift.period, pause: POND.drift.pause, phase: 0, yaw, look: "mallow", tight: true, drifting: true, beat: "B", hop: hop++ });
      dk++;
    }
    s += len(it) + gaps[gi++];
  }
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
export const MAP_LENS = [30, 58, 20, 24, 16, 64, 43, 14, 45.5, 16, 12, 12, 10, 14];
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
writeFileSync("public/stages/candy-s2.json", JSON.stringify(json, null, 1) + "\n");
console.log(`wrote candy-s2.json: rail ${total.toFixed(1)} m (map ${MAP_LEN} m), ${gems.length} drops, ${pieces.length} raw pieces, ${movers.length} movers, pond slack ${json.pond.slack} m, climb gap ${json.climb.gap} m, top y ${Math.max(...rail.map((p) => p.y)).toFixed(2)}`);
