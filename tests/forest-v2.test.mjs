// T32b checks on public/stages/forest.json (the v2 magical forest, >= 10 minutes, 6 themed segments).
// Static checks on the stage file (after assembleStage), fast suite:
//   1. version 2, 6 checkpoints (5 checkpointPad sections + the T70 arena checkpoint), goal after the last segment;
//   2. 20-30 gems in total, every gem sitting on walkable ground (world.groundHeight under the gem within 0.05 m);
//   3. at least 24 enemies in every segment (T61), spread out, and all 3 enemy kinds in every segment
//      (T70: the arena segment, from the arena checkpoint to the goal, is exempt: no enemies there on purpose);
//   (was: 10-15 enemies in every segment (spawn -> cp1, ..., cp5 -> goal), and all 3 enemy kinds in every segment;
//   4. all 5 animal kinds are in the stage, and placeAnimals keeps every animal def, none on the walkable path.
// The walk and sprint bot checks (the 5th check of T32b) are in tests/stages/forest-v2-bots.mjs (T46: npm run test:stages).
// Run: node --test tests/forest-v2.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { closestOnRail } from "../src/logic/rail.js";
import { assembleStage } from "../src/world/assemble.js";
import { placeAnimals, isOnPath, KINDS } from "../src/logic/animals.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const FILE = "public/stages/forest.json";
const raw = read(`../${FILE}`);
const stage = assembleStage(raw);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);

// Checkpoint rail positions split the rail into segments: [spawn, cp1, ..., cp6, goal] (T70: 7 segments).
// The last segment is the boss arena (T70): no enemies on purpose.
const segT = [0, ...stage.checkpoints.map((c) => closestOnRail(RAIL, { x: c.x, y: 0, z: c.z }).t), Infinity];
function segmentOf(x, z) {
  const t = closestOnRail(RAIL, { x, y: 0, z }).t;
  let i = 0;
  while (i < segT.length - 2 && t >= segT[i + 1]) i++;
  return i;
}
const SEGMENTS = segT.length - 1;

test("forest.json is a version 2 stage with 6 checkpoints (5 pads + the arena checkpoint) and a goal", () => {
  assert.equal(raw.version, 2, "version 2");
  const pads = raw.sections.filter((s) => s.type === "checkpointPad");
  assert.equal(pads.length, 5, "5 checkpointPad sections");
  assert.equal(stage.checkpoints.length, 6, "6 checkpoints after assembly (T70: 5 pads + arena checkpoint)");
  assert.ok(stage.goal && Number.isFinite(stage.goal.x), "goal present");
  assert.equal(SEGMENTS, 7, "7 segments (spawn to cp1 ... cp6 to goal; T70 arena = cp6 to goal)");
});

test("forest.json: 20-30 gems, every gem on walkable ground", () => {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: stage.movers || [] });
  // T56: gems with arc: true are the mid-air jump arcs over gaps (3 per gapRun gap) and float on purpose.
  const ground = stage.gems.filter((g) => !g.arc), arcGems = stage.gems.filter((g) => g.arc);
  assert.ok(ground.length >= 20 && ground.length <= 30, `ground gem count ${ground.length} (20-30)`);
  const gapTotal = raw.sections.filter((s) => s.type === "gapRun" && s.arc === 3).reduce((n, s) => n + s.gaps, 0);
  assert.equal(arcGems.length, 3 * gapTotal, `arc gems ${arcGems.length}, want 3 per gap (${gapTotal} gaps)`);
  assert.equal(stage.brooks.length, gapTotal, "one brook (gap centre) per arc gap");
  const far = arcGems.filter((g) => !stage.brooks.some((b) => Math.hypot(g.x - b.x, g.z - b.z) <= 1.5));
  assert.equal(far.length, 0, `arc gems more than 1.5 m from a gap centre: ${far.map((g) => `(${g.x.toFixed(1)}, ${g.z.toFixed(1)})`).join(" ")}`);
  for (const b of stage.brooks) {
    const n = arcGems.filter((g) => Math.hypot(g.x - b.x, g.z - b.z) <= 1.5).length;
    assert.equal(n, 3, `gap at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) has ${n} arc gems`);
  }
  const off = ground.filter((g) => {
    const gh = world.groundHeight(g.x, g.z, g.y + 1);
    return !Number.isFinite(gh) || Math.abs(g.y - gh) > 0.05;
  });
  assert.equal(off.length, 0, `gems not on walkable ground: ${off.map((g) => `(${g.x.toFixed(1)}, ${g.z.toFixed(1)})`).join(" ")}`);
});

test("forest.json: >= 24 enemies in every segment except the arena (T70), and all 3 kinds in every segment", () => {
  const ARENA_SEG = SEGMENTS - 1; // T70: the arena segment (cp6 -> goal) has no enemies on purpose
  const perSeg = Array.from({ length: SEGMENTS }, () => []);
  for (const e of stage.enemies) perSeg[segmentOf(e.x, e.z)].push(e.kind);
  perSeg.forEach((kinds, i) => console.log(`# forest segment ${i + 1}${i === ARENA_SEG ? " (arena, exempt)" : ""}: ${kinds.length} enemies (${[...new Set(kinds)].sort().join(", ")})`));
  perSeg.forEach((kinds, i) => {
    if (i === ARENA_SEG) return; // T70: exempt
    assert.ok(kinds.length >= 24, `segment ${i + 1} has ${kinds.length} enemies (>= 24)`);
    for (const k of ["mushroom", "sprout", "stump"]) assert.ok(kinds.includes(k), `segment ${i + 1} has no ${k}`);
  });
});

test("forest.json: enemies are spread out (T61): at most 3 within 15 m, none within 8 m of the start or a checkpoint", () => {
  const E = stage.enemies;
  for (const e of E) {
    const n = E.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) <= 15).length; // counts itself
    assert.ok(n <= 3, `${n} enemies within 15 m of (${e.x.toFixed(1)}, ${e.z.toFixed(1)})`);
  }
  for (const p of [{ x: raw.start.x, z: raw.start.z }, ...stage.checkpoints]) {
    for (const e of E) assert.ok(Math.hypot(e.x - p.x, e.z - p.z) >= 8, `enemy (${e.x.toFixed(1)}, ${e.z.toFixed(1)}) within 8 m of (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  }
});

test("forest.json: all 5 animal kinds are present, placeAnimals keeps every animal, none on the path", () => {
  const kinds = new Set(stage.animals.map((a) => a.kind));
  for (const k of KINDS) assert.ok(kinds.has(k), `animal kind ${k} present`);
  const placed = placeAnimals(stage.animals, { rail: RAIL, pieces: stage.pieces });
  assert.equal(placed.length, stage.animals.length, `placeAnimals kept ${placed.length} of ${stage.animals.length}`);
  const onPath = placed.filter((a) => isOnPath(a.x, a.z, RAIL, stage.pieces));
  assert.equal(onPath.length, 0, `animals on the path: ${onPath.length}`);
});

