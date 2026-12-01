// Contract tests for src/core/loop.js (design: team/02_design.md, "core/loop.js").
// Pure logic, no Babylon or DOM. Run: node --test tests/loop.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createLoop } from "../src/core/loop.js";

const FIXED = 1 / 120;

// Records every step call: the input.jumpPressed value and the dt passed in.
function recorder() {
  const calls = [];
  const fn = (input, dt) => calls.push({ jumpPressed: input.jumpPressed, dt });
  return { calls, fn };
}

test("defaults: fixedDt is 1/120 s and maxSteps is 24", () => {
  const loop = createLoop();
  assert.equal(loop.fixedDt, 1 / 120);
  assert.equal(loop.maxSteps, 24);
});

test("step count: one step per 1/120 s of frame time, stepFn gets (input, fixedDt)", () => {
  const loop = createLoop();
  const r = recorder();
  assert.equal(loop.frame(1 / 120, { jumpPressed: false }, r.fn), 1);
  assert.equal(loop.frame(1 / 60, { jumpPressed: false }, r.fn), 2);
  assert.equal(r.calls.length, 3);
  for (const c of r.calls) assert.equal(c.dt, FIXED);
});

test("step count: leftover time carries across frames (no time is lost)", () => {
  const loop = createLoop();
  let total = 0;
  for (let i = 0; i < 10; i++) total += loop.frame(0.0123, { jumpPressed: false }, () => {});
  // 10 x 0.0123 s = 0.123 s = 14.76 fixed steps, so 14 steps; the 0.76 step remainder is kept.
  assert.equal(total, 14);
});

test("step count: a frame shorter than one fixed step runs no steps", () => {
  const loop = createLoop();
  assert.equal(loop.frame(0.001, { jumpPressed: false }, () => assert.fail("no step expected")), 0);
});

test("cap: a long frame runs exactly maxSteps (24) steps", () => {
  const loop = createLoop();
  assert.equal(loop.frame(0.25, { jumpPressed: false }, () => {}), 24);
});

test("cap reset: after a capped frame the backlog is dropped, the next frame gives 0 then 1 step", () => {
  const loop = createLoop();
  assert.equal(loop.frame(0.25, { jumpPressed: false }, () => {}), 24);
  // Without the reset, 0.25 - 24/120 = 0.05 s of backlog would run about 6 more steps here.
  assert.equal(loop.frame(0, { jumpPressed: false }, () => {}), 0);
  assert.equal(loop.frame(FIXED, { jumpPressed: false }, () => {}), 1);
});

test("cap reset: a frame of exactly maxSteps steps also resets (accumulator is zero afterwards)", () => {
  const loop = createLoop();
  assert.equal(loop.frame(24 * FIXED, { jumpPressed: false }, () => {}), 24);
  assert.equal(loop.frame(0, { jumpPressed: false }, () => {}), 0);
});

test("custom fixedDt and maxSteps are honoured", () => {
  const loop = createLoop({ fixedDt: 0.1, maxSteps: 3 });
  assert.equal(loop.fixedDt, 0.1);
  assert.equal(loop.maxSteps, 3);
  assert.equal(loop.frame(1, { jumpPressed: false }, () => {}), 3);
  assert.equal(loop.frame(0.1, { jumpPressed: false }, () => {}), 1);
});

test("jump: a press on a frame that runs steps is seen by the first step only", () => {
  const loop = createLoop();
  const r = recorder();
  const input = { jumpPressed: true };
  const n = loop.frame(2.5 * FIXED, input, r.fn); // 2 steps
  assert.equal(n, 2);
  assert.deepEqual(r.calls.map((c) => c.jumpPressed), [true, false]);
  assert.equal(input.jumpPressed, false, "flag cleared after the frame");
});

test("jump: a press on a zero-step frame is kept and fires on the first step of a later frame", () => {
  const loop = createLoop();
  const r = recorder();
  const first = { jumpPressed: true };
  assert.equal(loop.frame(0.001, first, r.fn), 0);
  assert.equal(r.calls.length, 0);
  assert.equal(first.jumpPressed, true, "press still pending on the zero-step frame");
  // The caller's next input has no press, but the loop still carries it.
  let steps = 0;
  for (let i = 0; i < 50 && steps === 0; i++) steps += loop.frame(0.001, { jumpPressed: false }, r.fn);
  assert.ok(steps >= 1, "a later frame ran a step");
  assert.equal(r.calls[0].jumpPressed, true, "the first step after the press sees it");
  assert.ok(r.calls.slice(1).every((c) => c.jumpPressed === false), "later steps do not see it");
});

// One jump per press, across frame rates where many frames run zero steps.
for (const fps of [30, 60, 120, 144, 240]) {
  test(`jump: a single press at ${fps} fps gives exactly one step with jumpPressed (zero-step frames in between)`, () => {
    const loop = createLoop();
    const r = recorder();
    const frameDt = 1 / fps;
    const frames = Math.round(fps * 0.5); // half a second of frames
    for (let f = 0; f < frames; f++) {
      loop.frame(frameDt, { jumpPressed: f === 0 }, r.fn);
    }
    assert.equal(r.calls.filter((c) => c.jumpPressed).length, 1, `${fps} fps`);
  });
}

test("jump: two presses, each followed by zero-step frames, give two jumps", () => {
  const loop = createLoop();
  const r = recorder();
  const frameDt = 1 / 240;
  for (let f = 0; f < 120; f++) {
    // Presses on frames 3 and 60, each a single frame of input.
    loop.frame(frameDt, { jumpPressed: f === 3 || f === 60 }, r.fn);
  }
  assert.equal(r.calls.filter((c) => c.jumpPressed).length, 2);
});

test("jump: a press pending on a zero-step frame is not doubled by a second press before it fires", () => {
  const loop = createLoop();
  const r = recorder();
  loop.frame(0.001, { jumpPressed: true }, r.fn); // pending, no step
  loop.frame(0.001, { jumpPressed: true }, r.fn); // a second press while still pending
  loop.frame(FIXED, { jumpPressed: false }, r.fn); // one step fires
  loop.frame(FIXED, { jumpPressed: false }, r.fn);
  assert.equal(r.calls.filter((c) => c.jumpPressed).length, 1);
});
