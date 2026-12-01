// Jump apex vs frame rate, using the real fixed-step loop in src/core/loop.js (T02 criterion 7, T05 criterion 3).
// The frame loop is no longer a copy: each frame goes through createLoop().frame(), exactly as main.js does.
// The physics is the real src/logic/controller.js and src/world/collision.js, fed the stage JSON pieces.
// Run: node --test tests/jump-fixed-step.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createLoop } from "../src/core/loop.js";
import { createController, step } from "../src/logic/controller.js";
import { createWorld } from "../src/world/collision.js";

const config = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const stage = JSON.parse(readFileSync(new URL("../public/stages/proto.json", import.meta.url), "utf8"));
const mainSrc = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");

const FIXED_DT = 1 / 120;
const MAX_STEPS = 24;
const FPS_LIST = [30, 60, 120, 144, 240];

function freshSim() {
  const { x, y, z } = stage.spawn; // start pad: flat, nothing overhead
  return {
    world: createWorld({ player: config.player, pieces: stage.pieces }),
    ctrl: createController(config),
    pos: { x, y, z },
    subSteps: 0,
    jumps: 0,
  };
}

// One physics sub-step, as the stepFn in main.js does it (no camera-relative movement, no stick).
// Returns the feet y after the step.
function physicsStep(sim, inp, dt) {
  const grounded = sim.world.groundedAt(sim.pos);
  const out = step(sim.ctrl, { moveX: 0, moveY: 0, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, grounded);
  sim.world.move(sim.pos, out.vx, out.vy, out.vz, dt);
  sim.subSteps++;
  if (out.jumped) sim.jumps++;
  return sim.pos.y;
}

// Settle on the pad, then press jump (held the whole time, so no variable-height cut) and measure.
// fixed=false is the control: one physics step per frame with the raw frame dt, no loop.
function jump({ fps, seconds = 1.5, fixed = true }) {
  const frameDt = 1 / fps;
  const sim = freshSim();
  const loop = createLoop({ fixedDt: FIXED_DT, maxSteps: MAX_STEPS });
  for (let i = 0; i < 240; i++) {
    loop.frame(FIXED_DT, { jumpPressed: false, jumpHeld: false }, (inp, dt) => physicsStep(sim, inp, dt));
  }
  const baseY = sim.pos.y;
  sim.subSteps = 0;
  sim.jumps = 0;
  let subPeak = baseY, framePeak = baseY;
  const frames = Math.round(seconds * fps);
  for (let f = 0; f < frames; f++) {
    const inp = { jumpPressed: f === 0, jumpHeld: true };
    if (fixed) {
      loop.frame(frameDt, inp, (i2, dt) => {
        subPeak = Math.max(subPeak, physicsStep(sim, i2, dt));
      });
    } else {
      subPeak = Math.max(subPeak, physicsStep(sim, inp, frameDt));
    }
    framePeak = Math.max(framePeak, sim.pos.y);
  }
  return { apex: subPeak - baseY, frameApex: framePeak - baseY, jumps: sim.jumps };
}

test("main.js uses the shared loop from src/core/loop.js and has no hand-rolled accumulator", () => {
  assert.ok(mainSrc.includes('import { createLoop } from "./core/loop.js";'), "main.js imports createLoop");
  assert.ok(mainSrc.includes("const loop = createLoop();"), "main.js creates the loop");
  assert.ok(mainSrc.includes("loop.frame(dt, readInput(), physicsStep);"), "main.js calls loop.frame with physicsStep");
  assert.ok(!mainSrc.includes("accumulator"), "no accumulator left in main.js");
  assert.ok(!mainSrc.includes("pendingJump"), "no pendingJump left in main.js");
});

test("fixed step: jump apex is identical at 30, 60 and 120 fps (the T02 criterion)", () => {
  const runs = [30, 60, 120].map((fps) => [fps, jump({ fps }).apex]);
  const ref = runs[0][1];
  const shown = runs.map(([fps, a]) => `${fps}fps=${a.toFixed(4)}`).join(" ");
  assert.ok(ref > 1.5, `jump did not happen at 30 fps: ${shown}`);
  for (const [fps, a] of runs) {
    assert.ok(Math.abs(a - ref) < 1e-9, `apex differs at ${fps} fps: ${shown}`);
  }
});

// High refresh rates: some frames run zero physics steps, and the press must survive them (loop.js pendingJump).
test("fixed step: jump apex is identical at 144 and 240 fps (high refresh rates)", () => {
  const runs = [144, 240].map((fps) => [fps, jump({ fps }).apex]);
  const shown = runs.map(([fps, a]) => `${fps}fps=${a.toFixed(4)}`).join(" ");
  for (const [fps, a] of runs) {
    assert.ok(a > 1.5, `jump did not happen at ${fps} fps (press lost?): ${shown}`);
    assert.ok(Math.abs(a - 1.6373) < 0.01, `apex at ${fps} fps differs from 30/60/120 fps value: ${shown}`);
  }
});

test("fixed step: apex is close to the 1.6 m design height (recorded value)", () => {
  const { apex } = jump({ fps: 60 });
  // Semi-Euler integration in collision.js gives about 1.637 m (T02 Coder notes). Allow 3 %.
  assert.ok(Math.abs(apex - 1.6) / 1.6 < 0.03, `apex ${apex.toFixed(4)} m`);
});

test("fixed step: the apex seen at frame ends is within 0.03 m of the physics apex", () => {
  for (const fps of FPS_LIST) {
    const { apex, frameApex } = jump({ fps });
    assert.ok(apex > 1.5, `${fps} fps: no jump to compare (apex ${apex.toFixed(4)})`); // guard against a vacuous pass
    assert.ok(apex - frameApex < 0.03 && frameApex <= apex + 1e-9, `${fps} fps: physics ${apex.toFixed(4)} frame ${frameApex.toFixed(4)}`);
  }
});

test("fixed step: a jump press produces exactly one jump at every frame rate", () => {
  for (const fps of FPS_LIST) {
    assert.equal(jump({ fps }).jumps, 1, `${fps} fps`);
  }
});

test("control: without the fixed step (one step per frame) the apex changes with frame rate", () => {
  const apexes = [30, 60, 120].map((fps) => jump({ fps, fixed: false }).apex);
  const spread = Math.max(...apexes) - Math.min(...apexes);
  assert.ok(spread > 0.02, `unfixed spread ${spread.toFixed(4)} m, apexes ${apexes.map((a) => a.toFixed(4))}`);
});

test("a 0.25 s frame stall runs at most 24 sub-steps, and the accumulator then resets", () => {
  const sim = freshSim();
  const loop = createLoop({ fixedDt: FIXED_DT, maxSteps: MAX_STEPS });
  const run = (dt) => loop.frame(dt, { jumpPressed: false, jumpHeld: false }, (inp, d) => physicsStep(sim, inp, d));
  assert.equal(run(0.25), MAX_STEPS);
  // Next normal frame (1/120 s) gives exactly one sub-step, so no backlog is carried.
  assert.equal(run(FIXED_DT), 1);
});
