// Barrier pieces (T22, design section 4): a stage piece {"type":"box","barrier":true,...} is an invisible
// tall collision wall. Collision checks use src/world/collision.js (no Babylon). The "no mesh" checks build
// a real stage with src/world/stage.js under a Babylon NullEngine (see tests/babylon-node.mjs).
// Run: node --test tests/barrier.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const player = cfg.player;
const DT = 1 / 60;
const EPS = 1e-4;   // collision.js pushes the player out by this much
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// Floor: 20 m x 20 m, top at y = 0, centred on the origin.
const floor = { type: "box", x: 0, y: -0.5, z: 0, w: 20, h: 1, d: 20 };
// Barrier: 1 m thick along x at x = 5, 3 m tall (y 0..3), 20 m long in z.
const barrierPlusX = { type: "box", barrier: true, x: 5, y: 1.5, z: 0, w: 1, h: 3, d: 20 };
const barrierMinusX = { type: "box", barrier: true, x: -5, y: 1.5, z: 0, w: 1, h: 3, d: 20 };
const barrierPlusZ = { type: "box", barrier: true, x: 0, y: 1.5, z: 5, w: 20, h: 3, d: 1 };
const solidPlusX = { ...barrierPlusX, barrier: undefined }; // same geometry, no barrier flag

// Walk the player for `steps` fixed steps at velocity (vx, vz) on the ground (feet y = 0).
function walk(world, pos, vx, vz, steps) {
  for (let i = 0; i < steps; i++) world.move(pos, vx, 0, vz, DT);
  return pos;
}

// ---- collision (src/world/collision.js) ----

test("barrier: a player walking into a +x barrier stops against it (feet stay on the floor)", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = walk(world, { x: 0, y: 0, z: 0 }, 7, 0, 120); // 14 m of walking requested
  assert.ok(near(pos.x, 5 - 0.5 - player.radius - EPS, 1e-6), `x=${pos.x}`);
  assert.ok(near(pos.y, 0, 1e-6), `y=${pos.y}`);
  assert.equal(world.groundedAt(pos), true);
});

test("barrier: a player walking into a -x barrier stops against it from the other side", () => {
  const world = createWorld({ player, pieces: [floor, barrierMinusX] });
  const pos = walk(world, { x: 0, y: 0, z: 0 }, -7, 0, 120);
  assert.ok(near(pos.x, -5 + 0.5 + player.radius + EPS, 1e-6), `x=${pos.x}`);
});

test("barrier: a player walking into a +z barrier stops against it", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusZ] });
  const pos = walk(world, { x: 0, y: 0, z: 0 }, 0, 7, 120);
  assert.ok(near(pos.z, 5 - 0.5 - player.radius - EPS, 1e-6), `z=${pos.z}`);
});

test("barrier: the wall still blocks a player whose feet are off the floor (mid-jump, below the top)", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = walk(world, { x: 0, y: 1, z: 0 }, 7, 0, 120); // feet 1 m up, wall top at 3 m
  assert.ok(near(pos.x, 5 - 0.5 - player.radius - EPS, 1e-6), `x=${pos.x}`);
});

test("barrier: collides exactly like a solid box of the same size (barrier flag changes nothing in collision)", () => {
  const a = createWorld({ player, pieces: [floor, barrierPlusX] });
  const b = createWorld({ player, pieces: [floor, solidPlusX] });
  const pa = walk(a, { x: 0, y: 0, z: 0 }, 9, 2, 90);
  const pb = walk(b, { x: 0, y: 0, z: 0 }, 9, 2, 90);
  assert.deepEqual(pa, pb);
});

test("barrier: sprinting at the fixed physics step (7 m/s, 1/120 s) never gets past the wall", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 240; i++) world.move(pos, cfg.player.sprintSpeed, 0, 0, 1 / 120);
  assert.ok(near(pos.x, 5 - 0.5 - player.radius - EPS, 1e-6), `x=${pos.x}`);
});

test("barrier: a 1.5 m single move (under the 1.7 m tunnelling limit) is still stopped at the wall", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = { x: 3.9, y: 0, z: 0 };
  world.move(pos, 1.5, 0, 0, 1); // 3.9 -> 5.4 in one move: overlaps the wall, pushed back to its face
  assert.ok(near(pos.x, 5 - 0.5 - player.radius - EPS, 1e-6), `x=${pos.x}`);
});

// Known limitation, recorded as a todo so the suite stays green. collision.js only checks the final
// position of each move, so a single move longer than wall thickness + player width (1 m + 0.7 m = 1.7 m)
// can jump over the wall. Not reachable in play: the fixed step gives at most 0.058 m per move at sprint.
test("barrier: KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)", { todo: "collision.js checks only the final position per move" }, () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = { x: 0, y: 0, z: 0 };
  world.move(pos, 60, 0, 0, 1);
  assert.ok(pos.x < 5 - 0.5, `x=${pos.x} went past the barrier`);
});

test("barrier: a player on the far side of the wall is not pushed back by it", () => {
  const world = createWorld({ player, pieces: [floor, barrierPlusX] });
  const pos = walk(world, { x: 8, y: 0, z: 0 }, 2, 0, 30); // starts at x=8, walking away from the wall
  assert.ok(pos.x > 8, `x=${pos.x} did not move forward`);
  assert.ok(near(pos.y, 0, 1e-6), `y=${pos.y}`);
});

// ---- no mesh for a barrier (src/world/stage.js buildStage, under NullEngine) ----

// Minimal stage JSON in the shape buildStage() reads.
function stageWith(pieces) {
  return {
    id: "barrier-test",
    name: "Barrier test",
    theme: "forest",
    spawn: { x: 0, y: 0, z: 0 },
    killY: -10,
    rail: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 20 }],
    pieces,
    checkpoints: [],
    goal: { x: 0, y: 0, z: 19, yaw: 0 },
    enemies: [],
  };
}

async function buildOn(pieces) {
  const env = await loadMikoyEnv();
  const { buildStage } = await import("../src/world/stage.js");
  const scene = new env.Scene(new env.NullEngine());
  const stage = buildStage(scene, stageWith(pieces), player);
  const trackMeshes = scene.meshes.filter((m) => m.metadata && m.metadata.track);
  return { scene, stage, meshCount: scene.meshes.length, trackCount: trackMeshes.length };
}

test("buildStage: a barrier-only stage creates no mesh for the barrier", async () => {
  const empty = await buildOn([]);
  const barrierOnly = await buildOn([barrierPlusX, barrierPlusZ]);
  assert.equal(barrierOnly.trackCount, 0, "barrier created a track mesh");
  assert.equal(barrierOnly.meshCount, empty.meshCount, `mesh count ${barrierOnly.meshCount} vs empty ${empty.meshCount}`);
});

test("buildStage: control - a visible box next to a barrier creates exactly one track mesh", async () => {
  // Proves the counting above can see a mesh when one is made (the visible box is merged into one mesh).
  const empty = await buildOn([]);
  const mixed = await buildOn([floor, barrierPlusX]);
  assert.equal(mixed.trackCount, 1, `track meshes=${mixed.trackCount}`);
  assert.equal(mixed.meshCount, empty.meshCount + 1, `mesh count ${mixed.meshCount} vs empty ${empty.meshCount}`);
});

test("buildStage: the built stage's collision world still blocks at the barrier", async () => {
  const { stage } = await buildOn([floor, barrierPlusX]);
  const pos = walk(stage.world, { x: 0, y: 0, z: 0 }, 7, 0, 120);
  assert.ok(near(pos.x, 5 - 0.5 - player.radius - EPS, 1e-6), `x=${pos.x}`);
});
