// T23 stage assembler checks (src/world/assemble.js). Pure: no Babylon, no DOM.
// Covers: raw stages pass through unchanged, sections become pieces/rail/checkpoints/goal/spawn/killY,
// unknown section types throw, chaining (each section starts where the last one exits), seam boxes over
// joins between touching floors (note 6 / T21 safe ground), and the optional stage fields.
// Run: node --test tests/assemble.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage, SEAM_REACH } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { SETPIECES } from "../src/world/setpieces/index.js";
import { createRibbon, sampleCentreline, ribbonPointAt } from "../src/world/ribbon.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const forest = read("../public/stages/forest-greybox.json");
const proto = read("../public/stages/proto.json");
const demo = read("../public/stages/sections-demo.json");
const TOL = 1e-4;
const Q = Math.PI / 2;
const MIN_EDGE = 0.6; // src/logic/safeGround.js
const seamsOf = (s) => s.pieces.filter((p) => p.seam);
const floorsOf = (s) => s.pieces.filter((p) => p.type === "box" && !p.wall && !p.barrier && !p.seam);
const flat = (sections, extra = {}) => ({ id: "t", name: "t", theme: "forest", sections, ...extra });
// T34 (v2): walkable surfaces are ribbons (centre-line elevations), discs and oboxes as well as boxes. These helpers
// read every kind, so the demo checks do not depend on which kind a surface is.
const ribbonSamples = (p) => { const rb = createRibbon(p); return rb ? sampleCentreline(rb, 0.5) : []; };
const walkTopsOf = (s) => s.pieces.flatMap((p) => {
  if (p.wall || p.barrier || p.seam) return [];
  if (p.type === "ribbon") return ribbonSamples(p).map((q) => q.y);
  if (p.type === "box" || p.type === "obox" || p.type === "disc") return [p.y + p.h / 2];
  return [];
});
const bottomsOf = (s) => s.pieces.flatMap((p) => {
  if (p.type === "ribbon") return ribbonSamples(p).map((q) => q.y); // a ribbon has no thickness: its lowest point is its surface
  if (p.type === "ramp") return [Math.min(p.from.y, p.to.y)];
  return [p.y - p.h / 2];
});

// ---- raw stages pass through unchanged ----

test("raw stages: forest-greybox.json comes back as the same object, deep-equal to the file", () => {
  const out = assembleStage(forest);
  assert.equal(out, forest, "same object");
  assert.deepEqual(out, read("../public/stages/forest-greybox.json"));
});

test("raw stages: proto.json comes back as the same object, deep-equal to the file", () => {
  const out = assembleStage(proto);
  assert.equal(out, proto, "same object");
  assert.deepEqual(out, read("../public/stages/proto.json"));
});

test("raw stages: a stage object with no sections array is returned unchanged", () => {
  const raw = { id: "r", pieces: [{ type: "box", x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 }], rail: [], checkpoints: [] };
  assert.equal(assembleStage(raw), raw);
  assert.equal(assembleStage(null), null);
  assert.equal(assembleStage(undefined), undefined);
});

// ---- unknown types and bad input ----

test("unknown section type throws and names the section and the type", () => {
  assert.throws(() => assembleStage(flat([{ type: "straight", length: 4 }, { type: "loopDeLoop" }])), (e) => {
    assert.match(e.message, /unknown type "loopDeLoop"/);
    assert.match(e.message, /section 1/);
    return true;
  });
});

test("a section with no type throws", () => {
  assert.throws(() => assembleStage(flat([{ length: 4 }])), /unknown type/);
});

test("an empty sections list is valid: only the start wall and the goal pad are built", () => {
  const out = assembleStage(flat([]));
  assert.ok(out.pieces.length > 0, "pieces");
  assert.ok(Math.abs(out.goal.z - (8 - 3)) < TOL, `goal z ${out.goal.z}`);
  assert.deepEqual(out.checkpoints, []);
});

// ---- the demo: shape of the assembled stage ----

test("demo: assembled stage has the existing stage shape and drops the authoring fields", () => {
  const s = assembleStage(demo);
  assert.equal(s.id, "sections-demo");
  assert.equal(s.name, demo.name);
  assert.equal(s.theme, "forest");
  assert.equal("sections" in s, false, "sections removed");
  assert.equal("start" in s, false, "start removed");
  assert.equal("goalPad" in s, false, "goalPad removed");
  for (const k of ["pieces", "rail", "checkpoints", "enemies", "gems"]) assert.ok(Array.isArray(s[k]), k);
  for (const k of ["x", "y", "z"]) assert.equal(typeof s.spawn[k], "number", `spawn.${k}`);
  assert.equal(typeof s.killY, "number");
  assert.equal(typeof s.goal.x, "number");
});

test("demo: the demo is 256.8 m of rail, 3 checkpoints, 2 enemies, 3 gems", () => {
  const s = assembleStage(demo);
  assert.equal(s.checkpoints.length, 3);
  assert.equal(s.enemies.length, 2);
  assert.equal(s.gems.length, 3);
  let len = 0;
  for (let i = 1; i < s.rail.length; i++) {
    const a = s.rail[i - 1], b = s.rail[i];
    len += Math.hypot(b.x - a.x, b.z - a.z, (b.y || 0) - (a.y || 0));
  }
  // T34: was 224.9 m with the v1 boxes and corners. The v2 bends are arcs and the curve is longer, so 256.8 m now.
  assert.ok(Math.abs(len - 256.81) < 0.5, `rail length ${len.toFixed(2)} m, expected 256.8 m (v2 demo)`);
});

test("demo: spawn is 2 m into the first section, facing +z, on the start floor", () => {
  const s = assembleStage(demo);
  assert.ok(Math.abs(s.spawn.x) < TOL && Math.abs(s.spawn.y) < TOL && Math.abs(s.spawn.z - 2) < TOL, JSON.stringify(s.spawn));
});

test("demo: the goal is 3 m before the end of the closing 8 m pad, at the pad's height", () => {
  // T34: was z 182.5 for the v1 pad. The goal is now checked against the rail end (the pad end) along the last
  // straight of the rail, so it holds for any v2 geometry.
  const s = assembleStage(demo);
  const n = s.rail.length, end = s.rail[n - 1], prev = s.rail[n - 2];
  const dx = end.x - prev.x, dz = end.z - prev.z, len = Math.hypot(dx, dz);
  const back = { x: end.x - (3 * dx) / len, z: end.z - (3 * dz) / len };
  assert.ok(Math.abs(s.goal.x - back.x) < 0.01 && Math.abs(s.goal.z - back.z) < 0.01, `goal (${s.goal.x}, ${s.goal.z}) vs 3 m before the pad end (${back.x}, ${back.z})`);
  assert.ok(Math.abs(s.goal.z - 202.747) < 0.01, `goal z ${s.goal.z} (v2 demo)`);
  assert.ok(Math.abs(s.goal.y - (-0.5)) < TOL && Math.abs(end.y - s.goal.y) < TOL, `goal y ${s.goal.y}, pad end y ${end.y}`);
  assert.ok(Math.abs(s.goal.x) < TOL, `goal x ${s.goal.x}`);
});

test("demo: killY is 8 m below the lowest floor top (the lowest floor is at -0.5 m)", () => {
  const s = assembleStage(demo);
  assert.ok(Math.abs(s.killY - (-8.5)) < TOL, `killY ${s.killY}`);
  const lowest = Math.min(...walkTopsOf(s));
  assert.ok(Math.abs(lowest - (-0.5)) < TOL, `lowest walkable top ${lowest}`);
  for (const b of bottomsOf(s)) assert.ok(b > s.killY, `piece bottom ${b} is below killY`);
});

test("demo: the rail runs from the spawn to the goal (first point at spawn, last near the goal)", () => {
  const s = assembleStage(demo);
  const a = s.rail[0], b = s.rail[s.rail.length - 1];
  assert.ok(Math.abs(a.x - s.spawn.x) < TOL && Math.abs(a.z - (s.spawn.z - 2)) < TOL, `rail start ${JSON.stringify(a)}`);
  assert.ok(Math.abs(b.z - (s.goal.z + 3)) < TOL, `rail end z ${b.z}`);
});

test("demo: every checkpoint sits on the rail's walking line, at its floor height", () => {
  const s = assembleStage(demo);
  const ys = s.checkpoints.map((c) => c.y);
  assert.deepEqual(ys, [0, 2, -0.5]);
  assert.ok(Math.abs(s.checkpoints[0].z - 16) < TOL, `first checkpoint z ${s.checkpoints[0].z}`);
});

// ---- chaining: each section starts where the previous one exits ----

test("chain: straight 10 then rampUp 10 starts the ramp at the first section's exit", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "rampUp", length: 10, rise: 2 }]));
  const ramp = s.pieces.find((p) => p.type === "ramp");
  assert.ok(ramp, "ramp piece");
  assert.ok(Math.abs(ramp.from.z - 10) < TOL && Math.abs(ramp.from.y) < TOL, JSON.stringify(ramp.from));
  assert.ok(Math.abs(ramp.to.z - 20) < TOL && Math.abs(ramp.to.y - 2) < TOL, JSON.stringify(ramp.to));
});

test("chain: a bend then a straight continues along +x (quarter turn)", () => {
  const s = assembleStage(flat([{ type: "bend", dir: "right", width: 6 }, { type: "straight", length: 10 }]));
  const spawn = s.spawn;
  assert.ok(Math.abs(spawn.z - 2) < TOL, JSON.stringify(spawn));
  // The goal pad after the straight: the rail's last point is at x = 3 + 10 + 8 - 3 ... check the goal's x.
  assert.ok(Math.abs(s.goal.x - (3 + 10 + 8 - 3)) < TOL, `goal x ${s.goal.x}`);
  assert.ok(Math.abs(s.goal.z - 3) < TOL, `goal z ${s.goal.z}`);
});

test("start: a start yaw of PI/2 faces +x, so the spawn is 2 m along +x", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }], { start: { x: 5, y: 1, z: -2, yaw: Q } }));
  assert.ok(Math.abs(s.spawn.x - 7) < TOL && Math.abs(s.spawn.z + 2) < TOL && Math.abs(s.spawn.y - 1) < TOL, JSON.stringify(s.spawn));
});

test("start: a yaw given as a non-quarter value snaps to the nearest quarter turn", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }], { start: { yaw: Q + 0.3 } }));
  assert.ok(Math.abs(s.spawn.x - 2) < TOL && Math.abs(s.spawn.z) < TOL, JSON.stringify(s.spawn));
});

test("goal: the pad after a 10 m straight puts the goal 3 m before the pad's end", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "straight", length: 5 }]));
  assert.ok(Math.abs(s.goal.z - (15 + 8 - 3)) < TOL, `goal z ${s.goal.z}`);
});

test("goal: goalPad.length sets the pad length (not below 6 m)", () => {
  const long = assembleStage(flat([{ type: "straight", length: 10 }], { goalPad: { length: 20 } }));
  assert.ok(Math.abs(long.goal.z - (10 + 20 - 3)) < TOL, `goal z ${long.goal.z}`);
  const short = assembleStage(flat([{ type: "straight", length: 10 }], { goalPad: { length: 1 } }));
  assert.ok(Math.abs(short.goal.z - (10 + 6 - 3)) < TOL, `goal z with length 1 ${short.goal.z}`);
});

test("overrides: spawn, goal and killY given in the stage file are kept", () => {
  const spawn = { x: 1, y: 0, z: 1 }, goal = { x: 0, y: 2, z: 30, yaw: 0 };
  const s = assembleStage(flat([{ type: "straight", length: 10 }], { spawn, goal, killY: -20 }));
  assert.deepEqual(s.spawn, spawn);
  assert.deepEqual(s.goal, goal);
  assert.equal(s.killY, -20);
});

test("raw additions: pieces, checkpoints, enemies and gems in the file are appended after the assembled ones", () => {
  const extraPiece = { type: "box", x: 50, y: 0, z: 50, w: 4, h: 1, d: 4 };
  const extraCp = { x: 50, y: 1, z: 50 };
  const s = assembleStage(flat([{ type: "straight", length: 10 }], {
    pieces: [extraPiece], checkpoints: [extraCp], enemies: [{ type: "blob", x: 1, y: 1, z: 1 }], gems: [{ x: 2, y: 1, z: 2 }],
  }));
  assert.ok(s.pieces.some((p) => JSON.stringify(p) === JSON.stringify(extraPiece)), "raw piece kept");
  assert.equal(s.checkpoints.length, 1);
  assert.deepEqual(s.checkpoints[0], extraCp);
  assert.equal(s.enemies.length, 1);
  assert.equal(s.gems.length, 1);
});

// ---- seams (note 6 / T21 safe ground) ----

// The goal pad is a floor too, so every stage also has one seam at its own join with the pad (z = 20 here).
test("seams: two touching straights (along +z) get one seam box over the join at z = 10", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "straight", length: 10 }]));
  const seams = seamsOf(s);
  assert.equal(seams.length, 2, `seams ${seams.length} (section join + goal pad join)`);
  assert.ok(seams.some((p) => Math.abs(p.z - 20) < TOL), "goal pad join at z = 20");
  const sm = seams.find((p) => Math.abs(p.z - 10) < TOL);
  assert.ok(sm, "seam at the section join z = 10");
  assert.ok(Math.abs(sm.z - 10) < TOL, `seam z ${sm.z}`);
  assert.ok(Math.abs(sm.d - 2 * SEAM_REACH) < TOL, `seam length ${sm.d}, expected ${2 * SEAM_REACH}`);
  assert.ok(Math.abs(sm.w - 6) < TOL, `seam width ${sm.w}`);
  assert.ok(Math.abs(sm.h - 0.1) < TOL, `seam thickness ${sm.h}`);
  assert.ok(Math.abs(sm.y + 0.05) < TOL, `seam y ${sm.y} (top at the floor top, 0)`);
});

test("seams: the same join turned to face +x gets its seam across x", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "straight", length: 10 }], { start: { yaw: Q } }));
  const seams = seamsOf(s);
  assert.equal(seams.length, 2, `seams ${seams.length} (section join + goal pad join)`);
  const sm = seams.find((p) => Math.abs(p.x - 10) < TOL);
  assert.ok(sm, "seam at the section join x = 10");
  assert.ok(Math.abs(sm.w - 2 * SEAM_REACH) < TOL, `seam x-length ${sm.w}`);
});

test("seams: no seam across a gap (the platforms do not touch); only the goal pad join", () => {
  // Platforms at z 0..5, 7..12, 14..19; the goal pad runs 19..27. Gaps are at z 5..7 and 12..14.
  const s = assembleStage(flat([{ type: "gapRun", gaps: 2, gap: 2, platform: 5 }]));
  const seams = seamsOf(s);
  assert.equal(seams.length, 1, `seams ${seams.length}`);
  assert.ok(Math.abs(seams[0].z - 19) < TOL, `only seam is the pad join at z 19, got ${seams[0].z}`);
  for (const sm of seams) assert.ok(!(sm.z > 5 && sm.z < 14), `seam inside a gap at z ${sm.z}`);
});

test("seams: no seam between floors at different heights (the step is not a join)", () => {
  // A rise of 1 m at the join: a 1 m step is not walkable as a flat seam, so no seam box.
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "stepsUp", steps: 1, rise: 1, run: 4 }]));
  const joinAtZ10 = seamsOf(s).filter((p) => Math.abs(p.z - 10) < 2);
  assert.equal(joinAtZ10.length, 0, "no seam at the 1 m step");
});

// T34 (v2): joins between ribbons of the same width are merged into one ribbon, so the v2 demo has no seam boxes.
// Joins where the width changes overlap by 1 m (the narrower ribbon reaches into the wider one), so the walking
// surface is continuous across them. This check replaces the v1 seam check: every join is walkable on both sides.
test("seams: the v2 demo has no seam boxes (merged joins); every join is walkable on both sides at its own height", () => {
  const s = assembleStage(demo);
  assert.equal(seamsOf(s).length, 0, `seam boxes in the v2 demo: ${seamsOf(s).length}`);
  const world = createWorld({ player: cfg.player, pieces: s.pieces });
  const rbs = s.pieces.filter((p) => p.type === "ribbon");
  const joins = [];
  for (const a of rbs) for (const b of rbs) {
    if (a === b || !a.elev || !b.elev) continue;
    const al = a.points[a.points.length - 1], bf = b.points[0];
    if (Math.hypot(al.x - bf.x, al.z - bf.z) < 1.05) joins.push({ a, b });
  }
  assert.ok(joins.length >= 4, `demo has ${joins.length} width-change joins`);
  const bad = [];
  for (const { a, b } of joins) {
    const rbA = createRibbon(a), rbB = createRibbon(b);
    const ea = rbA.segs[rbA.segs.length - 1], eb = rbB.segs[0];
    assert.ok(Math.abs(ea.yb - eb.ya) < 0.02, `same height at the join: ${ea.yb} vs ${eb.ya}`);
    assert.ok(Math.abs(ea.dx * eb.dx + ea.dz * eb.dz - 1) < 1e-3, "same tangent at the join");
    const mid = ribbonPointAt(rbA, rbA.length - 0.5); // the overlap centre: on both ribbons
    for (const side of [-0.6, 0.6]) {
      const x = mid.x + ea.dx * side, z = mid.z + ea.dz * side; // either side of the join, along the travel direction
      const g = world.groundHeight(x, z, mid.y + 0.05);
      if (!(Math.abs(g - mid.y) < 0.02)) bad.push(`join at (${mid.x.toFixed(2)}, ${mid.z.toFixed(2)}) side ${side}: ground ${g} vs ${mid.y}`);
    }
  }
  assert.deepEqual(bad, [], bad.join("; "));
});

test("safe ground: standing on a seam at a join is at least MIN_EDGE from an edge", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "straight", length: 10 }]));
  const world = createWorld({ player: cfg.player, pieces: s.pieces });
  const d = world.distanceToEdge({ x: 0, y: 0, z: 10 });
  assert.ok(d >= MIN_EDGE, `distance to edge at the join ${d}`);
});

test("safe ground: without the seam the same join reads as an edge (distance 0)", () => {
  const s = assembleStage(flat([{ type: "straight", length: 10 }, { type: "straight", length: 10 }]));
  const noSeams = s.pieces.filter((p) => !p.seam);
  const world = createWorld({ player: cfg.player, pieces: noSeams });
  assert.ok(world.distanceToEdge({ x: 0, y: 0, z: 10 }) < 1e-6, "join is an edge without seams");
});

// ---- every set piece assembles on its own ----

const DEFAULTS = {
  straight: { length: 7 }, gapRun: {}, steppingStones: {}, stepsUp: {}, stepsDown: {}, bend: {}, rampUp: {},
  rampDown: {}, bridge: {}, enemyClearing: {}, sideNook: {}, checkpointPad: {},
};
for (const type of Object.keys(SETPIECES)) {
  test(`every type: a stage made of only "${type}" assembles, and the goal lies ahead of its exit`, () => {
    const sec = { type, ...DEFAULTS[type] };
    const exit = SETPIECES[type](sec, { x: 0, y: 0, z: 0, yaw: 0 }).exit;
    const s = assembleStage(flat([sec]));
    assert.ok(s.pieces.length > 0 && s.rail.length >= 2, "pieces and rail");
    // Distance from the start (works for bends too, where the goal can share z with the exit).
    const dist = (p) => Math.hypot(p.x, p.z);
    assert.ok(dist(s.goal) > dist(exit), `goal at ${dist(s.goal)} m is not past the exit at ${dist(exit)} m`);
    assert.ok(Math.abs(s.spawn.z - 2) < TOL, "spawn 2 m in");
  });
}
