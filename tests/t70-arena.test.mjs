// T70 checks: the boss arena at the end of the Magical Forest (no browser).
//   1. keepBack (src/logic/boss.js): Mikoy is pushed back to the line 0.8 m in front of the fence; nothing else changes;
//      no push once the bear is defeated.
//   2. resetBoss (src/logic/boss.js): idle, round 1, full hp, no rocks, targets not alive; defeated is unchanged.
//   3. arenaLayout (src/actors/boss/arena.js): pure maths, but the file imports Babylon, so it is loaded through
//      tests/babylon-node.mjs (the NullEngine helper). Checked against the forest's real rail.
//   4. public/stages/forest.json arena entry: the checkpoint at the arena entrance is the last checkpoint, the fight
//      trigger lies after it, the fence before the goal, the goal behind the bear.
//   5. public/story/forest-boss.txt is a template with no dialog (parseScript gives no steps).
// Run: node --test tests/t70-arena.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BOSS, createBoss, startBoss, updateBoss, damageBoss, keepBack, resetBoss,
} from "../src/logic/boss.js";
import { assembleStage } from "../src/world/assemble.js";
import { closestOnRail } from "../src/logic/rail.js";
import { parseScript } from "../src/logic/story.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const raw = read("../public/stages/forest.json");
const stage = assembleStage(raw);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const FEET = { x: 0, y: 0, z: 0 };
const R = 0.4;

// A fence at z = 24 facing +z (the bear side), the bear at z = 29, the rock circle at z = 14.
const DEF = {
  bear: { x: 0, z: 29 }, fence: { x: 0, z: 24 }, groundY: 0, arena: { x: 0, z: 14, r: 8 },
  line: { x: 0, z: 24, dx: 0, dz: 1 },
};
const SPEC = raw.arena;

// Fight helpers: a full win (3 rounds) with the real rules, time advanced in steps.
function hitUntil(b, target, n) { for (let i = 0; i < n; i++) damageBoss(b, target); }
function win(b) {
  startBoss(b);
  for (let round = 1; round <= BOSS.rounds; round++) {
    hitUntil(b, b.fenceTarget, BOSS.fenceHp);
    hitUntil(b, b.bearTarget, BOSS.bearHp);
    if (round < BOSS.rounds) updateBoss(b, BOSS.rebuild + 0.01, FEET, R);
  }
}

// ---- 1. keepBack ----

test("T70 keepBack: Mikoy far on her side is not moved and gets no push", () => {
  const b = createBoss(DEF);
  const pos = { x: 1, z: 10 };
  assert.equal(keepBack(b, pos, 0.5), false);
  assert.deepEqual(pos, { x: 1, z: 10 });
});

test("T70 keepBack: exactly 0.8 m in front of the fence (on her side) is allowed", () => {
  const b = createBoss(DEF);
  const pos = { x: 0, z: 23.2 };
  assert.equal(keepBack(b, pos, R), false);
  assert.deepEqual(pos, { x: 0, z: 23.2 });
});

test("T70 keepBack: 1 m on her side is not moved", () => {
  const b = createBoss(DEF);
  const pos = { x: 0, z: 23 };
  assert.equal(keepBack(b, pos, R), false);
  assert.equal(pos.z, 23);
});

test("T70 keepBack: 0.5 m from the fence is pushed back to 0.8 m in front of it", () => {
  const b = createBoss(DEF);
  const pos = { x: 0, z: 23.5 };
  assert.equal(keepBack(b, pos, R), true);
  assert.ok(Math.abs(pos.z - 23.2) < 1e-9, `z ${pos.z}`);
});

test("T70 keepBack: standing on the fence line or past it is pushed back to the 0.8 m line", () => {
  for (const z of [24, 24.6, 26, 40]) {
    const b = createBoss(DEF);
    const pos = { x: 0, z };
    assert.equal(keepBack(b, pos, R), true, `z=${z} pushed`);
    assert.ok(Math.abs(pos.z - 23.2) < 1e-9, `z=${z} -> ${pos.z}`);
  }
});

test("T70 keepBack: sideways position (x) is kept when pushed back", () => {
  const b = createBoss(DEF);
  const pos = { x: 5, z: 30 };
  assert.equal(keepBack(b, pos, R), true);
  assert.equal(pos.x, 5);
  assert.ok(Math.abs(pos.z - 23.2) < 1e-9);
});

test("T70 keepBack: works on a slanted line, moves only along the line direction", () => {
  const b = createBoss({ ...DEF, line: { x: 0, z: 0, dx: 0.6, dz: 0.8 } });
  // on her side: no change
  const far = { x: -3, z: -4 };
  assert.equal(keepBack(b, far, R), false);
  assert.deepEqual(far, { x: -3, z: -4 });
  // 1.4 m past the line: pushed to d = -0.8 along (0.6, 0.8); the sideways part (-0.8, 0.6) is kept
  const pos = { x: 1, z: 1 };
  const side0 = pos.x * -0.8 + pos.z * 0.6;
  assert.equal(keepBack(b, pos, R), true);
  const d = pos.x * 0.6 + pos.z * 0.8;
  const side1 = pos.x * -0.8 + pos.z * 0.6;
  assert.ok(Math.abs(d + 0.8) < 1e-9, `along the line ${d}`);
  assert.ok(Math.abs(side1 - side0) < 1e-9, `sideways kept ${side0} -> ${side1}`);
});

test("T70 keepBack: the optional radius argument does not change the limit", () => {
  const b = createBoss(DEF);
  const a = { x: 0, z: 25 }, c = { x: 0, z: 25 };
  keepBack(b, a, 0);
  keepBack(b, c, 5);
  assert.deepEqual(a, c);
  assert.ok(Math.abs(a.z - 23.2) < 1e-9);
});

test("T70 keepBack: no push once the bear is defeated (Mikoy may walk through)", () => {
  const b = createBoss(DEF);
  win(b);
  assert.equal(b.phase, "defeated");
  const pos = { x: 0, z: 31 };
  assert.equal(keepBack(b, pos, R), false);
  assert.deepEqual(pos, { x: 0, z: 31 });
});

test("T70 keepBack: a boss without a line (T69 style def) never moves Mikoy", () => {
  const b = createBoss({ bear: DEF.bear, fence: DEF.fence, groundY: 0, arena: DEF.arena });
  const pos = { x: 0, z: 40 };
  assert.equal(keepBack(b, pos, R), false);
  assert.deepEqual(pos, { x: 0, z: 40 });
});

test("T70 keepBack: during the fight (fence phase) Mikoy is still held back", () => {
  const b = createBoss(DEF);
  startBoss(b);
  assert.equal(b.phase, "fence");
  const pos = { x: 2, z: 26 };
  assert.equal(keepBack(b, pos, R), true);
  assert.ok(Math.abs(pos.z - 23.2) < 1e-9);
});

// ---- 2. resetBoss ----

test("T70 resetBoss from the fence phase: idle, round 1, full hp, targets not alive", () => {
  const b = createBoss(DEF);
  startBoss(b);
  hitUntil(b, b.fenceTarget, 3);
  updateBoss(b, 2.5, FEET, R); // a rock in the air
  assert.ok(b.rocks.length > 0 || b.fenceHp < BOSS.fenceHp, "some fight state before the reset");
  resetBoss(b);
  assert.equal(b.phase, "idle");
  assert.equal(b.round, 1);
  assert.equal(b.fenceHp, BOSS.fenceHp);
  assert.equal(b.bearHp, BOSS.bearHp);
  assert.equal(b.rocks.length, 0);
  assert.equal(b.time, 0);
  assert.equal(b.throwTimer, BOSS.startDelay);
  assert.equal(b.fenceTarget.alive, false);
  assert.equal(b.bearTarget.alive, false);
});

test("T70 resetBoss from round 2 (rebuild) and from the open phase also goes to idle round 1", () => {
  const b = createBoss(DEF);
  startBoss(b);
  hitUntil(b, b.fenceTarget, BOSS.fenceHp);
  hitUntil(b, b.bearTarget, BOSS.bearHp); // round 1 done, rebuild
  updateBoss(b, BOSS.rebuild + 0.01, FEET, R); // round 2 fence
  assert.equal(b.round, 2);
  resetBoss(b);
  assert.equal(b.phase, "idle");
  assert.equal(b.round, 1);
  assert.equal(b.fenceHp, BOSS.fenceHp);

  const c = createBoss(DEF);
  startBoss(c);
  hitUntil(c, c.fenceTarget, BOSS.fenceHp); // open
  hitUntil(c, c.bearTarget, 5);
  resetBoss(c);
  assert.equal(c.phase, "idle");
  assert.equal(c.bearHp, BOSS.bearHp);
  assert.equal(c.bearTarget.alive, false);
  assert.equal(c.fenceTarget.alive, false);
});

test("T70 resetBoss: in idle, updateBoss makes no rocks, shots are ignored, startBoss starts round 1 again", () => {
  const b = createBoss(DEF);
  startBoss(b);
  hitUntil(b, b.fenceTarget, BOSS.fenceHp);
  resetBoss(b);
  assert.deepEqual(updateBoss(b, 10, FEET, R), []);
  assert.equal(b.rocks.length, 0);
  assert.equal(damageBoss(b, b.fenceTarget), "ignored");
  assert.equal(damageBoss(b, b.bearTarget), "ignored");
  startBoss(b);
  assert.equal(b.phase, "fence");
  assert.equal(b.round, 1);
  assert.equal(b.fenceTarget.alive, true);
  assert.equal(b.fenceHp, BOSS.fenceHp);
});

test("T70 resetBoss twice is the same as once", () => {
  const b = createBoss(DEF);
  startBoss(b);
  hitUntil(b, b.fenceTarget, 4);
  resetBoss(b);
  const once = { phase: b.phase, round: b.round, f: b.fenceHp, h: b.bearHp, r: b.rocks.length };
  resetBoss(b);
  assert.deepEqual({ phase: b.phase, round: b.round, f: b.fenceHp, h: b.bearHp, r: b.rocks.length }, once);
});

test("T70 resetBoss on a defeated fight leaves everything as it was", () => {
  const b = createBoss(DEF);
  win(b);
  const before = {
    phase: b.phase, round: b.round, f: b.fenceHp, h: b.bearHp, rocks: b.rocks.length,
    fa: b.fenceTarget.alive, ba: b.bearTarget.alive,
  };
  assert.equal(before.phase, "defeated");
  resetBoss(b);
  assert.deepEqual({
    phase: b.phase, round: b.round, f: b.fenceHp, h: b.bearHp, rocks: b.rocks.length,
    fa: b.fenceTarget.alive, ba: b.bearTarget.alive,
  }, before);
});

test("T70 resetBoss on an idle fight does nothing harmful", () => {
  const b = createBoss(DEF);
  resetBoss(b);
  assert.equal(b.phase, "idle");
  assert.equal(b.round, 1);
  assert.equal(b.fenceTarget.alive, false);
});

// ---- 3. arenaLayout (Babylon module, loaded through the NullEngine helper) ----

async function arenaModule() {
  await loadMikoyEnv(); // installs the Node resolve hook for Babylon's deep imports
  return import("../src/actors/boss/arena.js");
}
const near2 = (p, q, e = 1e-9) => Math.abs(p.x - q.x) < e && Math.abs(p.z - q.z) < e;

test("T70 arenaLayout (synthetic): forward +z, checkpoint 2 m in, all spots at the spec distances", async () => {
  const { arenaLayout } = await arenaModule();
  const L = arenaLayout({ x: 10, y: 2, z: -5 }, { x: 0, z: 3 }, SPEC);
  assert.ok(near2(L.at(0), { x: 10, z: -7 }), "arena start 2 m before the checkpoint");
  assert.ok(near2(L.trigger, { x: 10, z: -1 }), "trigger at s = 6");
  assert.equal(L.trigger.dx, 0);
  assert.equal(L.trigger.dz, 1);
  assert.ok(near2(L.boss.fence, { x: 10, z: 17 }), "fence at s = 24");
  assert.ok(near2(L.boss.bear, { x: 10, z: 22 }), "bear at s = 29");
  assert.ok(near2(L.boss.arena, { x: 10, z: 7 }) && L.boss.arena.r === 8, "rock circle centre s = 14, r = 8");
  assert.equal(L.boss.groundY, 2);
  assert.equal(L.groundY, 2);
  assert.equal(L.width, 18);
});

test("T70 arenaLayout: right-hand side and lateral offsets", async () => {
  const { arenaLayout } = await arenaModule();
  const L = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, SPEC);
  assert.ok(near2(L.right, { x: 1, z: 0 }), "right of +z is +x");
  const p = L.at(24, 2);
  assert.ok(Math.abs(p.x - 2) < 1e-9 && Math.abs(p.z - 22) < 1e-9, `at(24, 2) = ${p.x}, ${p.z}`);
});

test("T70 arenaLayout: turning the forward direction turns the whole arena, lengths do not matter", async () => {
  const { arenaLayout } = await arenaModule();
  const a = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, SPEC);
  const b = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 50 }, SPEC);
  assert.ok(near2(a.boss.fence, b.boss.fence) && near2(a.boss.bear, b.boss.bear), "tangent length ignored");
  const c = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 1, z: 0 }, SPEC);
  assert.ok(near2(c.at(24), { x: 22, z: 0 }), "forward +x: fence at x = 22");
  assert.ok(near2(c.boss.bear, { x: 27, z: 0 }), "forward +x: bear at x = 27");
  assert.ok(near2(c.boss.line, { x: 22, z: 0 }) && c.boss.line.dx === 1 && c.boss.line.dz === 0, "line along +x");
});

test("T70 arenaLayout feeds createBoss: fence and bear targets sit at the layout points", async () => {
  const { arenaLayout } = await arenaModule();
  const L = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, SPEC);
  const b = createBoss(L.boss);
  assert.ok(near2(b.fenceTarget, L.boss.fence), "fence target at the fence point");
  assert.ok(near2(b.bearTarget, L.boss.bear), "bear target at the bear point");
  const pos = { x: 0, z: 30 };
  keepBack(b, pos, R);
  assert.ok(Math.abs(pos.z - (L.boss.fence.z - 0.8)) < 1e-9, "keepBack uses the layout line");
});

test("T70 arenaLayout on the real forest: every arena spot lies on the rail (within 0.5 m)", async () => {
  const { arenaLayout } = await arenaModule();
  const cp = stage.checkpoints[stage.checkpoints.length - 1];
  const tangent = closestOnRail(RAIL, { x: cp.x, y: 0, z: cp.z }).tangent;
  const L = arenaLayout(cp, tangent, SPEC);
  const spots = { checkpoint: L.at(SPEC.checkpointS), trigger: L.trigger, fence: L.boss.fence, bear: L.boss.bear, rockCentre: L.boss.arena };
  for (const [name, p] of Object.entries(spots)) {
    const on = closestOnRail(RAIL, { x: p.x, y: 0, z: p.z });
    const off = Math.hypot(on.point.x - p.x, on.point.z - p.z);
    assert.ok(off < 0.5, `${name} is ${off.toFixed(2)} m off the rail`);
  }
  assert.ok(Math.abs(L.at(SPEC.checkpointS).x - cp.x) < 1e-6 && Math.abs(L.at(SPEC.checkpointS).z - cp.z) < 1e-6, "s = 2 is the checkpoint");
});

// ---- 4. forest.json arena entry (real layout from the forest's last checkpoint) ----

async function forestLayout() {
  const { arenaLayout } = await arenaModule();
  const cp = stage.checkpoints[stage.checkpoints.length - 1];
  const tangent = closestOnRail(RAIL, { x: cp.x, y: 0, z: cp.z }).tangent;
  return { cp, L: arenaLayout(cp, tangent, SPEC) };
}
const railT = (p) => closestOnRail(RAIL, { x: p.x, y: 0, z: p.z }).t;

test("T70 forest.json: arena entry has the agreed spots and the arena is 36 m x 18 m", () => {
  assert.deepEqual(raw.arena, { checkpointS: 2, triggerS: 6, fenceS: 24, bearS: 29, rockS: 14, rockR: 8, width: 18 });
  const last = raw.sections[raw.sections.length - 1];
  assert.equal(last.type, "straight", "the arena is a straight");
  assert.equal(last.length, 36, "36 m long");
  assert.equal(last.width, 18, "18 m wide");
  assert.equal(last.noPatrols, true, "no roadside patrols in the arena");
});

test("T70 forest.json: the arena checkpoint is the last checkpoint (6 in all) and is the raw entry", () => {
  assert.equal(stage.checkpoints.length, 6, "5 pad checkpoints + the arena checkpoint");
  const cp = stage.checkpoints[5];
  const rawLast = raw.checkpoints[raw.checkpoints.length - 1];
  assert.equal(cp.x, rawLast.x);
  assert.equal(cp.z, rawLast.z);
  const tCp = railT(cp);
  for (const c of stage.checkpoints.slice(0, 5)) assert.ok(railT(c) < tCp, "the other five are before it along the rail");
});

test("T70 forest.json: checkpoint in the same format as the others (x, y, z, radius)", () => {
  const cp = stage.checkpoints[5], other = stage.checkpoints[0];
  for (const k of ["x", "y", "z"]) assert.equal(typeof cp[k], "number", `${k} is a number`);
  assert.equal(typeof cp.radius, typeof other.radius, "same radius type");
  assert.equal(cp.radius ?? 3, other.radius ?? 3, "same radius");
  assert.equal(Object.keys(cp).sort().join(","), Object.keys(other).sort().join(","), "same keys");
});

test("T70 forest.json: the fight trigger lies after the checkpoint, outside its radius", async () => {
  const { cp, L } = await forestLayout();
  const tCp = railT(cp), tTrig = railT(L.trigger);
  assert.ok(tTrig > tCp, `trigger at ${tTrig.toFixed(2)} m is after the checkpoint at ${tCp.toFixed(2)} m`);
  const d = Math.hypot(L.trigger.x - cp.x, L.trigger.z - cp.z);
  assert.ok(Math.abs(d - 4) < 0.01, `trigger 4 m past the checkpoint (${d.toFixed(2)} m)`);
  assert.ok(d > (cp.radius ?? 3), "the trigger line is outside the checkpoint's 3 m radius");
});

test("T70 forest.json: along the rail the order is checkpoint < trigger < fence < bear < goal", async () => {
  const { cp, L } = await forestLayout();
  const tCp = railT(cp), tTrig = railT(L.trigger), tFence = railT(L.boss.fence), tBear = railT(L.boss.bear), tGoal = railT(stage.goal);
  assert.ok(tCp < tTrig && tTrig < tFence && tFence < tBear, `cp ${tCp.toFixed(1)} < trigger ${tTrig.toFixed(1)} < fence ${tFence.toFixed(1)} < bear ${tBear.toFixed(1)}`);
  assert.ok(tBear < tGoal, `goal ${tGoal.toFixed(1)} is behind the bear ${tBear.toFixed(1)}`);
  assert.ok(Math.abs((tGoal - tFence) - 17) < 1.5, `goal about 17 m behind the fence (${(tGoal - tFence).toFixed(1)} m)`);
  const gap = tGoal - tCp;
  assert.ok(gap > 38 && gap < 40.5, `goal ${gap.toFixed(1)} m past the checkpoint (about 39 m)`);
});

test("T70 forest.json: the goal portal stands on the goal pad (rail point within 0.5 m)", () => {
  const on = closestOnRail(RAIL, { x: stage.goal.x, y: 0, z: stage.goal.z });
  const off = Math.hypot(on.point.x - stage.goal.x, on.point.z - stage.goal.z);
  assert.ok(off < 0.5, `goal ${off.toFixed(2)} m off the rail`);
});

// ---- 4b. createArena in a NullEngine scene (no GPU): the fence row and the pools ----

test("T70 createArena (NullEngine): 2 rocks, 2 red discs, stakes in one shared wood material, row spans the 18 m width", async () => {
  const env = await loadMikoyEnv();
  const { arenaLayout, createArena } = await arenaModule();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  const fakeBear = { root: { parent: null, position: { set() {} }, rotation: { x: 0, y: 0, z: 0 } }, meshes: [] };
  const L = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, SPEC);
  const arena = createArena(scene, L, { bear: fakeBear, sparkles: { burst() {} } });
  const stakes = scene.meshes.filter((m) => m.name === "stake");
  const rocks = scene.meshes.filter((m) => m.name.startsWith("arena-rock-"));
  const discs = scene.meshes.filter((m) => m.name.startsWith("arena-zone-"));
  assert.equal(rocks.length, BOSS.maxRocks, "rock pool = maxRocks");
  assert.equal(discs.length, BOSS.maxRocks, "disc pool = maxRocks");
  assert.ok(stakes.length >= 20, `${stakes.length} stakes`);
  const mats = new Set(stakes.map((m) => m.material));
  assert.equal(mats.size, 1, "one wood material for all stakes");
  assert.ok(stakes.every((m) => m.material && m.material.name === "arena-wood"), "stakes use arena-wood");
  const xs = stakes.map((m) => m.parent.position.x);
  const span = Math.max(...xs) - Math.min(...xs);
  const wallGap = (SPEC.width - span) / 2; // from the outermost stake centre to each wall
  assert.ok(wallGap <= 0.3, `outermost stake centres are ${wallGap.toFixed(2)} m from each wall (want <= 0.3 m: the fence is across the full width)`);
  arena.dispose();
});

test("T70 createArena: the fence is at the layout's fence point (centre of the stake row)", async () => {
  const env = await loadMikoyEnv();
  const { arenaLayout, createArena } = await arenaModule();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  const fakeBear = { root: { parent: null, position: { set() {} }, rotation: { x: 0, y: 0, z: 0 } }, meshes: [] };
  const L = arenaLayout({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, SPEC);
  const arena = createArena(scene, L, { bear: fakeBear, sparkles: { burst() {} } });
  const fenceNode = scene.getTransformNodeByName("arena-fence");
  assert.ok(fenceNode, "fence node exists");
  assert.ok(Math.abs(fenceNode.position.x - L.boss.fence.x) < 1e-9 && Math.abs(fenceNode.position.z - L.boss.fence.z) < 1e-9, "fence node at the fence point");
  arena.dispose();
});

// ---- 5. story template ----

test("T75 forest-boss.txt shows the owner's three boss pictures (forest_boss01-03) and parses cleanly", () => {
  const text = readFileSync(new URL("../public/story/forest-boss.txt", import.meta.url), "utf8");
  const parsed = parseScript(text);
  assert.equal(parsed.errors ? parsed.errors.length : 0, 0, "parses with no errors");
  const scenes = (parsed.steps || []).filter((s) => s.type === "scene").map((s) => s.name);
  assert.deepEqual(scenes, ["forest_boss01", "forest_boss02", "forest_boss03"]);
  for (const n of scenes) assert.ok(readFileSync(new URL(`../public/keyarts/${n}-1920.jpg`, import.meta.url)).length > 10000, `${n}-1920.jpg exists`);
});
