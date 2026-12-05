// T32b generator: hand-authored forest sections -> public/stages/forest.json (+ computed animals).
// node gen.mjs [--write]
import { readFileSync, writeFileSync } from "node:fs";
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { assembleStage } = await import(P + "src/world/assemble.js");
const { closestOnRail } = await import(P + "src/logic/rail.js");

// ---- sections ------------------------------------------------------------------------------------------------
const S = (type, o = {}) => ({ type, ...o });
const st = (length, o = {}) => S("straight", { length, ...o });
const cv = (length, dir, o = {}) => S("curve", { length, dir, ...o });
const bd = (dir, angle, radius, o = {}) => S("bend", { dir, angle, radius, ...o });

export const SEGMENTS = [
  // 1. Mossy Gate: wide, easy start; first small gaps, first clearing, first side path, first platform
  [
    st(30), cv(70, "right", { amplitude: 14 }), S("rampUp", { length: 20, rise: 1.2 }), st(24),
    bd("right", 40, 16), cv(80, "left", { waves: 2, amplitude: 14 }),
    st(8), S("enemyClearing", { length: 20, enemies: 4 }), st(16),
    S("gemSidePath", { side: "left", gems: 3, length: 18 }), cv(60, "right", { amplitude: 12 }),
    st(6), S("gapRun", { gaps: 2, gap: 1.2, platform: 6, angle: 20, arc: 3, brook: true }), st(30),
    bd("left", 70, 14), st(10), S("bridge", { length: 14 }), st(30), S("rampDown", { length: 20, rise: 1.2 }),
    cv(80, "left", { waves: 2, amplitude: 16 }), S("sideNook", { side: "right", length: 14, gems: 2 }), st(24),
    S("movingPlatform", { travel: 2, period: 5, lead: 4, tail: 4 }), st(30), bd("right", 50, 18),
    cv(70, "left", { amplitude: 12 }), st(12), S("steppingStones", { count: 4, gap: 1 }), st(30),
    S("rollingLane", { length: 16, speed: 1.6 }), st(30), bd("left", 30, 20), cv(80, "right", { waves: 2, amplitude: 12 }), st(30),
  ],
  // 2. Bramble Hollow: a climb, a long bridge, the first rolling lane run, more stones
  [
    st(20), cv(70, "right", { amplitude: 16 }), S("stepsUp", { steps: 3, rise: 0.6, run: 6 }), st(30),
    S("enemyClearing", { length: 24, enemies: 3, width: 14 }), st(20),
    bd("right", 60, 14), S("gapRun", { gaps: 3, gap: 1.4, platform: 6, angle: -18, arc: 3, brook: true }), st(24), cv(80, "left", { waves: 2, amplitude: 14 }),
    S("gemSidePath", { side: "right", gems: 3, length: 24 }), st(20), S("bridge", { length: 22 }), st(16),
    S("rollingLane", { length: 22, speed: 2 }), st(24), bd("left", 80, 12), cv(70, "right", { amplitude: 14 }),
    st(10), S("steppingStones", { count: 5, gap: 1.1 }), st(30), S("rampDown", { length: 24, rise: 1.8 }),
    cv(90, "left", { waves: 2, amplitude: 14 }), st(10), S("enemyClearing", { length: 20, enemies: 2 }), st(20),
    S("movingPlatform", { travel: 2.5, period: 5, phase: 1, lead: 4, tail: 4 }), st(24), bd("right", 45, 18),
    cv(80, "right", { amplitude: 12 }), S("sideNook", { side: "left", length: 14, gems: 2 }), st(40),
  ],
  // 3. Glowcap Glade: wide meadow curves, two platforms, a long gap run, a clearing with all kinds
  [
    st(20), cv(90, "left", { waves: 2, amplitude: 14, width: 8 }), st(20), bd("left", 40, 16),
    S("movingPlatform", { travel: 2.5, period: 6, lead: 4, tail: 4 }), st(20), S("rampUp", { length: 24, rise: 1.8 }),
    cv(70, "right", { amplitude: 14 }), st(10), S("enemyClearing", { length: 24, enemies: 3 }), st(20),
    S("gemSidePath", { side: "left", gems: 3, length: 20 }), bd("right", 70, 12), st(20),
    S("gapRun", { gaps: 3, gap: 1.5, platform: 7, angle: 22, arc: 3, brook: true }), st(20), cv(90, "left", { waves: 2, amplitude: 12 }),
    S("bridge", { length: 16 }), st(24), S("rollingLane", { length: 18, speed: 1.8 }), st(30),
    bd("left", 50, 16), cv(80, "right", { waves: 2, amplitude: 14, width: 8 }), st(20),
    S("movingPlatform", { travel: 3, period: 6, phase: 2, lead: 4, tail: 4 }), st(20),
    S("rampDown", { length: 24, rise: 1.8 }), cv(80, "right", { amplitude: 12 }),
    S("sideNook", { side: "right", length: 14, gems: 2 }), st(40),
  ],
  // 4. Whispering Bridges: bridges and stones over the ravine, rolling lanes, a high ridge
  [
    st(20), S("rampUp", { length: 24, rise: 2 }), cv(80, "right", { waves: 2, amplitude: 14 }),
    st(10), S("bridge", { length: 20 }), st(20), S("steppingStones", { count: 5, gap: 1.1, stone: 2.2 }), st(30),
    S("enemyClearing", { length: 20, enemies: 3 }), st(20), bd("left", 60, 14), S("rampUp", { length: 22, rise: 1.5 }),
    S("gemSidePath", { side: "right", gems: 3, length: 22 }), cv(80, "left", { amplitude: 14 }), st(16),
    S("rollingLane", { length: 20, speed: 2 }), st(20), S("bridge", { length: 12 }), st(24),
    bd("right", 70, 12), cv(80, "right", { waves: 2, amplitude: 12 }), st(10),
    S("gapRun", { gaps: 2, gap: 1.6, platform: 6, angle: -20, arc: 3, brook: true }), st(30), S("rampDown", { length: 36, rise: 3.5 }),
    cv(70, "left", { amplitude: 14 }), st(10), S("enemyClearing", { length: 20, enemies: 2, width: 14 }), st(20),
    S("movingPlatform", { travel: 2.5, period: 5, lead: 4, tail: 4 }), st(24), bd("left", 40, 18),
    cv(80, "right", { amplitude: 12 }), S("sideNook", { side: "left", length: 14, gems: 1 }), st(40),
  ],
  // 5. Owl Woods: S-bends, a step climb, two platforms in a row, stones
  [
    st(20), cv(90, "right", { waves: 3, amplitude: 12 }), st(10),
    S("stepsUp", { steps: 2, rise: 0.6, run: 6 }), st(24), S("enemyClearing", { length: 24, enemies: 3 }), st(20),
    bd("right", 50, 16), S("gemSidePath", { side: "left", gems: 3, length: 20 }), cv(80, "left", { amplitude: 14 }),
    st(10), S("movingPlatform", { travel: 2, period: 5, lead: 4, tail: 6 }),
    S("movingPlatform", { travel: 2.5, period: 6, phase: 2.5, lead: 0, tail: 4 }), st(24),
    S("rollingLane", { length: 18, speed: 2 }), st(24), bd("left", 70, 12), cv(80, "right", { waves: 2, amplitude: 14 }),
    st(10), S("steppingStones", { count: 6, gap: 1 }), st(30), S("bridge", { length: 18 }), st(20),
    S("stepsDown", { steps: 2, rise: 0.6, run: 6 }), cv(90, "left", { waves: 2, amplitude: 12, width: 8 }), st(10),
    S("enemyClearing", { length: 20, enemies: 2 }), st(20), S("gapRun", { gaps: 2, gap: 1.4, platform: 6, angle: 16, arc: 3, brook: true }), st(24),
    bd("right", 40, 18), cv(70, "right", { amplitude: 12 }), S("sideNook", { side: "right", length: 14, gems: 2 }), st(40),
  ],
  // 6. Starlight Grove: a calm final stretch with a last of everything, wide approach to the goal
  [
    st(20), cv(80, "left", { waves: 2, amplitude: 14 }), S("rampUp", { length: 20, rise: 1.5 }), st(20),
    S("enemyClearing", { length: 24, enemies: 3 }), st(20), bd("left", 50, 16),
    S("gapRun", { gaps: 2, gap: 1.3, platform: 6, angle: -22, arc: 3, brook: true }), st(24), cv(80, "right", { amplitude: 14 }),
    S("gemSidePath", { side: "right", gems: 3, length: 22 }), st(20), S("movingPlatform", { travel: 2.5, period: 5, lead: 4, tail: 4 }),
    st(24), bd("right", 60, 14), S("rollingLane", { length: 16, speed: 1.6 }), st(24),
    cv(90, "left", { waves: 2, amplitude: 12 }), st(10), S("steppingStones", { count: 4, gap: 1 }), st(24),
    S("rampDown", { length: 20, rise: 1.5 }), S("bridge", { length: 16 }), st(20), cv(80, "right", { amplitude: 12 }),
    st(10), S("enemyClearing", { length: 20, enemies: 2 }), st(20), bd("left", 40, 18),
    S("sideNook", { side: "left", length: 14, gems: 1 }), cv(90, "right", { waves: 2, amplitude: 12, width: 8 }), st(40),
  ],
];

export function buildJson({ enemyDensity = 0.6, decor = { density: 1, seed: 4 }, animals = [] } = {}) {
  const sections = [];
  SEGMENTS.forEach((seg, i) => {
    if (i > 0) sections.push(S("checkpointPad"));
    sections.push(...seg);
  });
  return {
    id: "forest", name: "Magical Forest", version: 2, theme: "forest",
    start: { x: 0, y: 0, z: 0, yaw: 0 },
    enemyDensity, decor, sections, animals,
  };
}

// Per segment: rail metres, enemies (by kind), gems; plus a self-proximity check.
export function report(json) {
  const st = assembleStage(json);
  const RAIL = st.rail.map((p) => [p.x, p.y || 0, p.z]);
  const tOf = (p) => closestOnRail(RAIL, { x: p.x, y: p.y || 0, z: p.z }).t;
  const cpT = st.checkpoints.map(tOf);
  const bounds = [0, ...cpT, Infinity];
  const segOf = (t) => { for (let i = 0; i < bounds.length - 1; i++) if (t < bounds[i + 1]) return i; return bounds.length - 2; };
  const n = bounds.length - 1;
  const rows = Array.from({ length: n }, () => ({ enemies: 0, kinds: {}, gems: 0, movers: 0, rollers: 0 }));
  for (const e of st.enemies) { const r = rows[segOf(tOf(e))]; r.enemies++; r.kinds[e.kind] = (r.kinds[e.kind] || 0) + 1; }
  for (const g of st.gems) rows[segOf(tOf(g))].gems++;
  for (const m of st.movers) rows[segOf(tOf(m.from))].movers++;
  for (const m of st.rollers) rows[segOf(tOf(m.from))].rollers++;
  let total = 0; const cum = [0];
  for (let i = 1; i < RAIL.length; i++) { total += Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]); cum.push(total); }
  const ends = [...cpT, total];
  rows.forEach((r, i) => { r.rail = Math.round(ends[i] - (i ? cpT[i - 1] : 0)); });
  // proximity: rail points more than 80 m apart along the rail must be >= 40 m apart in space
  let minD = Infinity, at = null;
  const step = 5; const pts = [];
  for (let i = 0; i < RAIL.length; i++) if (!pts.length || cum[i] - pts[pts.length - 1].t >= step) pts.push({ x: RAIL[i][0], z: RAIL[i][2], y: RAIL[i][1], t: cum[i] });
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    if (pts[j].t - pts[i].t < 80) continue;
    const d = Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z);
    if (d < minD) { minD = d; at = [pts[i].t, pts[j].t]; }
  }
  const ys = RAIL.map((p) => p[1]);
  return { rows, total: Math.round(total), minD: Math.round(minD), at, enemies: st.enemies.length, gems: st.gems.length, yMin: Math.min(...ys), yMax: Math.max(...ys), killY: st.killY, stage: st };
}

if (process.argv[1].endsWith("gen.mjs")) {
  const dens = Number(process.argv[2] || 0.6);
  const r = report(buildJson({ enemyDensity: dens }));
  console.table(r.rows.map((x) => ({ ...x, kinds: JSON.stringify(x.kinds) })));
  console.log("total rail", r.total, "enemies", r.enemies, "gems", r.gems, "min self-distance", r.minD, "at", r.at, "y", r.yMin, r.yMax, "killY", r.killY);
}
