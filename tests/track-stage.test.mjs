// public/stages/proto.json: loads into src/world/collision.js createWorld, the player can be stepped from spawn
// without falling through, and the converted track matches the proto track it came from (T05 criterion 5).
// Physics driver below copies the order of physicsStep() in src/main.js (controller step, then world.move),
// minus the camera. buildStage() in src/world/stage.js needs Babylon, so its rail conversion is repeated in
// the test (see the "stage rail" test). Run: node --test tests/track-stage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
// Parity only: the proto code is the reference this stage was converted from. Remove with proto/.
import { createWorld as createProtoWorld } from "../proto/babylon/src/collision.js";
import { createController as createProtoController, step as protoStep } from "../proto/babylon/src/logic/controller.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const stage = read("../public/stages/proto.json");
const protoSpec = read("../proto/spec.json");

const FIXED = 1 / 120;
const EPS = 1e-6;
const SPAWN_LIFT = 0.05; // main.js puts the feet 0.05 above the checkpoint, then gravity settles them

// Stepping driver: one fixed step per call. `i` = { x, z, jump, hold, sprint } (x = world x, z = world z).
function srcSim(s = stage) {
  const world = createWorld({ player: cfg.player, pieces: s.pieces });
  const ctrl = createController(cfg);
  const pos = { x: s.spawn.x, y: s.spawn.y + SPAWN_LIFT, z: s.spawn.z };
  return {
    pos,
    tick(i = {}, dt = FIXED) {
      const grounded = world.groundedAt(pos);
      const out = step(ctrl, { moveX: i.x ?? 0, moveY: i.z ?? 0, jumpPressed: !!i.jump, jumpHeld: !!i.hold, sprint: !!i.sprint }, dt, grounded);
      const m = world.move(pos, out.vx, out.vy, out.vz, dt);
      return { x: pos.x, y: pos.y, z: pos.z, grounded: m.grounded, jumped: out.jumped };
    },
  };
}

function protoSim() {
  const world = createProtoWorld(protoSpec);
  const ctrl = createProtoController(protoSpec);
  const pos = { x: stage.spawn.x, y: stage.spawn.y + SPAWN_LIFT, z: stage.spawn.z };
  return {
    pos,
    tick(i = {}, dt = FIXED) {
      const grounded = world.groundedAt(pos);
      const out = protoStep(ctrl, { moveX: i.x ?? 0, moveY: i.z ?? 0, jumpPressed: !!i.jump, jumpHeld: !!i.hold, sprint: !!i.sprint }, dt, grounded);
      world.move(pos, out.vx, out.vy, out.vz, dt);
      return { x: pos.x, y: pos.y, z: pos.z, jumped: out.jumped };
    },
  };
}

// Seeded PRNG so the parity run is the same every time.
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// ---- stage JSON shape ----

test("stage: proto.json parses with the schema fields the loader needs", () => {
  assert.equal(stage.id, "proto");
  assert.equal(typeof stage.name, "string");
  for (const k of ["sky", "ground", "wall"]) assert.ok(stage.theme[k], `theme.${k}`);
  assert.equal(stage.theme.sky.length, 2);
  for (const k of ["x", "y", "z"]) assert.equal(typeof stage.spawn[k], "number", `spawn.${k}`);
  assert.equal(typeof stage.killY, "number");
  assert.ok(Array.isArray(stage.rail) && stage.rail.length >= 2, "rail has at least 2 points");
  assert.ok(Array.isArray(stage.pieces) && stage.pieces.length > 0, "pieces");
  assert.ok(Array.isArray(stage.checkpoints) && stage.checkpoints.length === 3, "3 checkpoints");
  assert.equal(stage.goal.x, -58);
});

test("stage: every piece is a box or a ramp with numeric geometry", () => {
  for (const [i, p] of stage.pieces.entries()) {
    if (p.type === "box") {
      for (const k of ["x", "y", "z", "w", "h", "d"]) assert.equal(typeof p[k], "number", `piece ${i} box.${k}`);
    } else if (p.type === "ramp") {
      for (const q of [p.from, p.to]) for (const k of ["x", "y", "z"]) assert.equal(typeof q[k], "number", `piece ${i} ramp point ${k}`);
      assert.equal(typeof p.w, "number", `piece ${i} ramp w`);
      assert.equal(typeof p.h, "number", `piece ${i} ramp h`);
    } else {
      assert.fail(`piece ${i} has unknown type ${p.type}`);
    }
  }
});

test("stage: the spawn is the first checkpoint, and the kill plane is below every walkable piece", () => {
  assert.deepEqual([stage.spawn.x, stage.spawn.y, stage.spawn.z], [stage.checkpoints[0].x, stage.checkpoints[0].y, stage.checkpoints[0].z]);
  for (const p of stage.pieces) {
    const bottom = p.type === "box" ? p.y - p.h / 2 : Math.min(p.from.y, p.to.y);
    assert.ok(bottom > stage.killY, `piece bottom ${bottom} is not above killY ${stage.killY}`);
  }
});

test("stage: rail converted to [x, y, z] arrays matches the proto rail (y defaults to 0)", () => {
  const converted = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  assert.deepEqual(converted, protoSpec.rail.points);
});

test("stage: converted pieces match the proto track parts in order (box centre/size, ramp from/to/width/thickness)", () => {
  const parts = protoSpec.track.flatMap((piece) => piece.parts);
  assert.equal(stage.pieces.length, parts.length, "same number of pieces");
  parts.forEach((part, i) => {
    const p = stage.pieces[i];
    if (part.type === "box") {
      assert.equal(p.type, "box", `piece ${i}`);
      assert.deepEqual([p.x, p.y, p.z, p.w, p.h, p.d], [...part.center, ...part.size], `piece ${i} ${part.id}`);
    } else {
      assert.equal(p.type, "ramp", `piece ${i}`);
      assert.deepEqual([p.from.x, p.from.y, p.from.z], part.from, `piece ${i} ${part.id} from`);
      assert.deepEqual([p.to.x, p.to.y, p.to.z], part.to, `piece ${i} ${part.id} to`);
      assert.equal(p.w, part.width, `piece ${i} width`);
      assert.equal(p.h, part.thickness, `piece ${i} thickness`);
    }
  });
});

// ---- parity with the proto physics ----

test("parity: the same random input gives the same positions in proto and src for 20 s of steps", () => {
  const a = srcSim();
  const b = protoSim();
  const rnd = lcg(12345);
  let jumps = 0, maxDiff = 0, holdLeft = 0;
  for (let n = 0; n < 2400; n++) {
    const i = { x: rnd() * 2 - 1, z: rnd() * 2 - 1, sprint: rnd() < 0.3 };
    if (n % 70 === 0) { i.jump = true; holdLeft = 12; }
    if (holdLeft > 0) { i.hold = true; holdLeft--; }
    const ra = a.tick(i);
    const rb = b.tick(i);
    if (ra.jumped) jumps++;
    assert.equal(ra.jumped, rb.jumped, `jump flag at step ${n}`);
    maxDiff = Math.max(maxDiff, Math.abs(ra.x - rb.x), Math.abs(ra.y - rb.y), Math.abs(ra.z - rb.z));
  }
  assert.ok(jumps > 10, `the run should include jumps (got ${jumps})`); // guard against a vacuous pass
  assert.ok(maxDiff < 1e-9, `max position difference ${maxDiff}`);
});

// ---- stepping from spawn, no falling through ----

test("spawn: standing still from spawn settles onto the start pad at y = 0 and stays there", () => {
  const sim = srcSim();
  let minY = Infinity, last;
  for (let n = 0; n < 120; n++) {
    last = sim.tick({});
    minY = Math.min(minY, last.y);
  }
  assert.ok(Math.abs(last.y) < EPS, `feet y ${last.y}`);
  assert.equal(last.grounded, true);
  assert.ok(minY > -EPS, `fell below the pad: min y ${minY}`);
});

test("spawn: walking forward along the start pad never goes below the pad and stays grounded", () => {
  const sim = srcSim();
  for (let n = 0; n < 120; n++) sim.tick({});
  let minY = Infinity, maxY = -Infinity, notGrounded = 0;
  for (let n = 0; n < 240; n++) { // 2 s forward: from z = 2 to about z = 10, short of the gap at z = 16
    const r = sim.tick({ z: 1 });
    minY = Math.min(minY, r.y);
    maxY = Math.max(maxY, r.y);
    if (!r.grounded) notGrounded++;
  }
  assert.ok(minY > -EPS && maxY < EPS, `feet y range [${minY}, ${maxY}]`);
  assert.equal(notGrounded, 0, "frames not grounded while walking on flat ground");
  assert.ok(sim.pos.z > 8, `walked to z ${sim.pos.z}`); // guard: the walk really happened
});

test("spawn: a jump from the pad lands back on the pad (never below it, not through the floor)", () => {
  const sim = srcSim();
  for (let n = 0; n < 120; n++) sim.tick({});
  let minY = Infinity, peak = -Infinity, jumps = 0;
  for (let n = 0; n < 240; n++) { // press once, hold for 0.25 s, then let it land for 1.75 s
    const r = sim.tick({ jump: n === 0, hold: n < 30 });
    minY = Math.min(minY, r.y);
    peak = Math.max(peak, r.y);
    if (r.jumped) jumps++;
  }
  assert.equal(jumps, 1, "one jump for one press");
  assert.ok(peak > 1.5, `jump apex ${peak}`);
  assert.ok(minY > -EPS, `fell below the pad: min y ${minY}`);
  assert.ok(Math.abs(sim.pos.y) < EPS, `final feet y ${sim.pos.y}`);
});

test("ramp: walking from the floor up the (-34,0)-(-42,2) ramp follows the slope and never drops through", () => {
  const sim = srcSim();
  // Start on the flat piece just before the ramp, at z = 51.5 (centre of the ramp width).
  sim.pos.x = -30; sim.pos.z = 51.5;
  for (let n = 0; n < 120; n++) sim.tick({});
  let onRamp = 0, worst = 0, minY = Infinity;
  for (let n = 0; n < 264; n++) { // 2.2 s walking in -x
    const r = sim.tick({ x: -1 });
    minY = Math.min(minY, r.y);
    if (r.x < -34 && r.x > -42 && r.grounded) {
      onRamp++;
      const expected = -(r.x + 34) / 4; // y = 2 * (-34 - x) / 8
      worst = Math.max(worst, Math.abs(r.y - expected));
    }
  }
  assert.ok(onRamp > 30, `grounded frames on the ramp: ${onRamp}`); // guard: it really climbed
  assert.ok(worst < 0.02, `worst distance from the ramp surface ${worst}`);
  assert.ok(minY > -EPS, `dropped below the floor: min y ${minY}`);
  assert.ok(sim.pos.y > 0.5, `climbed to y ${sim.pos.y}`);
});

test("collision: createWorld returns move, groundedAt and groundHeight from the stage pieces", () => {
  const w = createWorld({ player: cfg.player, pieces: stage.pieces });
  assert.equal(typeof w.move, "function");
  assert.equal(typeof w.groundedAt, "function");
  assert.equal(typeof w.groundHeight, "function");
  assert.ok(Math.abs(w.groundHeight(0, 2, 0) - 0) < EPS, "pad height at spawn is 0");
});
