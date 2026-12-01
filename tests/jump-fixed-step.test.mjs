// Jump apex vs frame rate, using the fixed-step accumulator from proto/babylon/src/main.js (T02, criterion 7).
// main.js imports Babylon and cannot run in Node, so the frame loop below is a copy of main.js.
// The last test reads main.js and checks the constants and lines this copy relies on.
// Run: node --test tests/jump-fixed-step.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createController, step } from "../proto/babylon/src/logic/controller.js";
import { createWorld } from "../proto/babylon/src/collision.js";

const spec = JSON.parse(readFileSync(new URL("../proto/spec.json", import.meta.url), "utf8"));
const mainSrc = readFileSync(new URL("../proto/babylon/src/main.js", import.meta.url), "utf8");

// Same values as main.js.
const FIXED_DT = 1 / 120;
const MAX_STEPS = 24;
const FPS_LIST = [30, 60, 120, 144, 240];

function freshSim() {
  const [x, y, z] = spec.checkpoints[0].position; // start pad: flat, nothing overhead
  return { world: createWorld(spec), ctrl: createController(spec), pos: { x, y, z }, subSteps: 0, jumps: 0 };
}

// One physics sub-step, as physicsStep() in main.js does it (no camera-relative movement, no stick).
function physicsStep(sim, inp, dt) {
  const grounded = sim.world.groundedAt(sim.pos);
  const out = step(sim.ctrl, { moveX: 0, moveY: 0, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, grounded);
  sim.world.move(sim.pos, out.vx, out.vy, out.vz, dt);
  sim.subSteps++;
  if (out.jumped) sim.jumps++;
  return sim.pos.y;
}

// One rendered frame, as the render callback in main.js does it. Returns the highest feet y reached in
// any sub-step. `state` holds the accumulator and the pendingJump flag, kept across frames like main.js.
// fixed=false runs one step with the raw frame dt (the behaviour before T02), for comparison only.
function frameLoop(sim, state, inp, frameDt, fixed) {
  let peak = -Infinity;
  if (fixed) {
    // A press is stored in pendingJump and copied into this frame's input, so it survives zero-step frames.
    if (inp.jumpPressed) state.pendingJump = true;
    inp.jumpPressed = state.pendingJump;
    state.acc += frameDt;
    let n = 0;
    while (state.acc >= FIXED_DT && n < MAX_STEPS) {
      peak = Math.max(peak, physicsStep(sim, inp, FIXED_DT));
      state.pendingJump = false; // a jump press fires on the first sub-step only
      inp.jumpPressed = false;
      state.acc -= FIXED_DT;
      n++;
    }
    if (n === MAX_STEPS) state.acc = 0;
    state.lastSteps = n;
  } else {
    peak = physicsStep(sim, inp, frameDt);
    inp.jumpPressed = false;
    state.lastSteps = 1;
  }
  return peak;
}

// Settle on the pad, then press jump (held the whole time, so no variable-height cut) and measure.
function jump({ fps, seconds = 1.5, fixed = true }) {
  const frameDt = 1 / fps;
  const sim = freshSim();
  const state = { acc: 0, lastSteps: 0, pendingJump: false };
  for (let i = 0; i < 240; i++) frameLoop(sim, { acc: 0, lastSteps: 0, pendingJump: false }, { jumpPressed: false, jumpHeld: false }, FIXED_DT, true);
  const baseY = sim.pos.y;
  sim.subSteps = 0;
  sim.jumps = 0;
  let subPeak = baseY, framePeak = baseY;
  const frames = Math.round(seconds * fps);
  for (let f = 0; f < frames; f++) {
    const inp = { jumpPressed: f === 0, jumpHeld: true };
    subPeak = Math.max(subPeak, frameLoop(sim, state, inp, frameDt, fixed));
    framePeak = Math.max(framePeak, sim.pos.y);
  }
  return { apex: subPeak - baseY, frameApex: framePeak - baseY, jumps: sim.jumps };
}

test("main.js still has the fixed-step constants and loop lines this test copies", () => {
  assert.ok(mainSrc.includes("const FIXED_DT = 1 / 120;"), "FIXED_DT");
  assert.ok(mainSrc.includes("const MAX_STEPS = 24;"), "MAX_STEPS");
  assert.ok(mainSrc.includes("accumulator -= FIXED_DT;"), "accumulator subtract");
  assert.ok(mainSrc.includes("if (steps === MAX_STEPS) accumulator = 0;"), "stall reset");
  assert.ok(mainSrc.includes("inp.jumpPressed = false;"), "jump press first sub-step only");
  assert.ok(mainSrc.includes("let pendingJump = false;"), "pendingJump declared");
  assert.ok(mainSrc.includes("if (inp.jumpPressed) pendingJump = true;"), "press stored in pendingJump");
  assert.ok(mainSrc.includes("inp.jumpPressed = pendingJump;"), "pendingJump copied into the frame input");
  assert.ok(mainSrc.includes("pendingJump = false;"), "pendingJump cleared after a sub-step");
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

// FAILS on the current code, see the report (jump press lost on frames with zero sub-steps).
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
  const state = { acc: 0, lastSteps: 0, pendingJump: false };
  frameLoop(sim, state, { jumpPressed: false, jumpHeld: false }, 0.25, true);
  assert.equal(state.lastSteps, MAX_STEPS);
  assert.equal(state.acc, 0);
  // Next normal frame (1/120 s) gives exactly one sub-step, so no backlog is carried.
  frameLoop(sim, state, { jumpPressed: false, jumpHeld: false }, FIXED_DT, true);
  assert.equal(state.lastSteps, 1);
});
