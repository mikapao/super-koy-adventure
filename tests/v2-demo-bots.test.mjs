// T34 walk and sprint bots on the three v2 demo stages (public/stages/sections-demo.json, m2b-demo.json,
// m2a-test.json, all `"version": 2`). Each bot takes the stage from spawn to goal with the real controller
// (src/logic/controller.js), fixed-step loop (src/core/loop.js) and collision (src/world/collision.js), in the same
// order as physicsStep() in src/main.js. Surfaces come from world.groundHeight(x, z, feet) (ribbons, discs, stair
// blocks, boxes and moving platforms), so a fall is a real fall.
//
// Bot rules (the same for every stage):
//   - steer 1.2 m ahead along the assembled rail (no detours, gems and enemies are not simulated);
//   - jump when the ground ahead drops, or rises by more than 0.12 m, and hold jump for each jump;
//   - waiting for a moving platform: on static ground, when the ground 0.4 m ahead is a gap and a platform is within
//     6 m of the point 1.5 m ahead, stand still until it docks, then walk on. Without this a walking bot jumps too early.
//   - never jump while standing on a moving platform with a gap 0.4 m ahead (she may step off, but the bot does not
//     jump off the platform's open side). Mikoy may step or jump off a platform (no guard, owner decision T32a).
//   - (T50) no sprint in the game: both the "walk" and the "sprint" bot walk at 4 m/s (sprint: false), so they give the
//     same run. The "sprint" names are kept so the checks and their history stay readable.
//   - (T32a rework) while riding a platform, hold still until it is parked at its far end (progress 1) and static
//     ground at her height is within 3 m ahead; then walk on. She stands at the platform centre, so the far edge is
//     reached only by the platform itself (a 0.3 m probe from the centre would never see the tail floor).
// Checks, per stage and per bot (walk, sprint). The m2a-test runs (the long ones) are in tests/stages/ (T46, npm run test:stages).
//   1. no falls, and the goal is reached;
//   2. every checkpoint is lit (sections-demo, m2a-test), in order;
//   3. m2a-test: every checkpoint segment takes at least 120 s at the fastest (the sprint bot).
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, runOnce } from "./v2-demo-run.mjs";

// Every stage is a v2 stage (the opt-in flag from the Commander's decision, T34).
for (const file of ["sections-demo.json", "m2b-demo.json", "m2a-test.json"]) {
  test(`v2 demo ${file} is a version 2 stage`, () => {
    assert.equal(read(`../public/stages/${file}`).version, 2, "version 2");
  });
}

// T46: m2a-test (the long runs) is registered from tests/stages/v2-demo-m2a.mjs.
for (const sprint of [false, true]) {
  const mode = sprint ? "sprint" : "walk";
  for (const file of ["sections-demo.json", "m2b-demo.json"]) {
    test(`v2 demo ${file}: the ${mode} bot reaches the goal with no falls`, () => {
      const run = runOnce(file, sprint);
      console.log(`# ${file} ${mode}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rail=${run.railLen.toFixed(1)} m movers=${run.movers} ${run.note}`);
      assert.equal(run.falls, 0, `falls: ${run.note}`);
      assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
    });
  }

  test(`v2 demo sections-demo.json: the ${mode} bot lights every checkpoint, in order`, () => {
    const run = runOnce("sections-demo.json", sprint);
    const lit = run.cpTime.map((t) => t !== null);
    assert.ok(lit.every(Boolean), `checkpoints lit: ${lit.map((b) => (b ? 1 : 0)).join(",")}`);
    for (let i = 1; i < run.cpTime.length; i++) assert.ok(run.cpTime[i] > run.cpTime[i - 1], `checkpoint ${i + 1} lit after ${i}`);
  });
}
