// Logic tests for proto/babylon/src/logic/controller.js (T01).
// Run: node --test tests/controller.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createController, step } from "../proto/babylon/src/logic/controller.js";

const spec = JSON.parse(readFileSync(new URL("../proto/spec.json", import.meta.url), "utf8"));
const DT = 1 / 60;
const EPS = 1e-6;

function inp(o = {}) {
  return { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false, ...o };
}

// Run n frames with the same input and ground flag; return the last output.
function run(state, input, n, grounded = true, dt = DT) {
  let out;
  for (let i = 0; i < n; i++) out = step(state, input, dt, grounded);
  return out;
}

test("spec.json player values match the design table", () => {
  const p = spec.player;
  assert.equal(p.walkSpeed, 4);
  assert.equal(p.sprintSpeed, 7);
  assert.equal(p.accel, 30);
  assert.equal(p.decel, 40);
  assert.equal(p.jumpHeight, 1.6);
  assert.equal(p.gravity, 25);
  assert.equal(p.fallGravityMultiplier, 1.6);
  assert.equal(p.jumpCutMultiplier, 0.5);
  assert.equal(p.coyoteTime, 0.12);
  assert.equal(p.jumpBuffer, 0.15);
});

test("createController accepts the whole spec or just spec.player", () => {
  const a = createController(spec);
  const b = createController(spec.player);
  assert.equal(a.p.walkSpeed, 4);
  assert.equal(b.p.walkSpeed, 4);
  const ra = step(a, inp({ moveY: 1 }), DT, true);
  const rb = step(b, inp({ moveY: 1 }), DT, true);
  assert.deepEqual(ra, rb);
});

// ---- Accel / decel / walk vs sprint ----

test("accel: from rest, one frame gives accel*dt of speed", () => {
  const s = createController(spec);
  const out = step(s, inp({ moveY: 1 }), DT, true);
  assert.ok(Math.abs(out.vz - 30 * DT) < EPS, `vz=${out.vz}`);
  assert.equal(out.vx, 0);
});

test("walk: reaches 4 m/s and stays there (capped, no overshoot)", () => {
  const s = createController(spec);
  const after8 = run(s, inp({ moveY: 1 }), 8);
  assert.ok(Math.abs(after8.vz - 4) < 1e-4, `after 8 frames vz=${after8.vz}`);
  const after200 = run(s, inp({ moveY: 1 }), 200);
  assert.ok(Math.abs(after200.vz - 4) < EPS, `vz=${after200.vz}`);
});

test("sprint (Shift): caps at 7 m/s, not 4", () => {
  const s = createController(spec);
  const out = run(s, inp({ moveY: 1, sprint: true }), 300);
  assert.ok(Math.abs(out.vz - 7) < EPS, `vz=${out.vz}`);
});

test("sprint reaches its cap in about 0.233 s (7 / 30)", () => {
  const s = createController(spec);
  const at = run(s, inp({ moveY: 1, sprint: true }), 13); // 0.2167 s
  assert.ok(at.vz < 7 - 0.1, `vz=${at.vz} should not be at cap yet`);
  const later = run(s, inp({ moveY: 1, sprint: true }), 2); // 0.25 s total
  assert.ok(Math.abs(later.vz - 7) < EPS, `vz=${later.vz}`);
});

test("decel: releasing stick slows at decel rate (40 m/s^2) and stops", () => {
  const s = createController(spec);
  run(s, inp({ moveY: 1 }), 200); // vz = 4
  const one = step(s, inp(), DT, true);
  assert.ok(Math.abs(one.vz - (4 - 40 * DT)) < EPS, `vz=${one.vz}`);
  const rest = run(s, inp(), 6);
  assert.ok(Math.abs(rest.vz) < EPS, `vz=${rest.vz} should be 0`);
});

test("reversing direction uses accel rate, not decel", () => {
  const s = createController(spec);
  run(s, inp({ moveY: 1 }), 200); // vz = 4
  const out = step(s, inp({ moveY: -1 }), DT, true);
  assert.ok(Math.abs(out.vz - (4 - 30 * DT)) < EPS, `vz=${out.vz}`);
});

test("walking backwards (moveY = -1) gives negative z speed of walk speed", () => {
  const s = createController(spec);
  const out = run(s, inp({ moveY: -1 }), 200);
  assert.ok(Math.abs(out.vz + 4) < EPS, `vz=${out.vz}`);
});

test("diagonal input is normalised: speed stays 4 m/s, not 5.66", () => {
  const s = createController(spec);
  const out = run(s, inp({ moveX: 1, moveY: 1 }), 300);
  const speed = Math.hypot(out.vx, out.vz);
  assert.ok(Math.abs(speed - 4) < 1e-4, `speed=${speed}`);
  assert.ok(Math.abs(out.vx - out.vz) < 1e-6, "diagonal components equal");
});

test("partial stick (0.5) gives half walk speed (2 m/s)", () => {
  const s = createController(spec);
  const out = run(s, inp({ moveY: 0.5 }), 300);
  assert.ok(Math.abs(out.vz - 2) < EPS, `vz=${out.vz}`);
});

test("input magnitude above 1 is clamped to full stick", () => {
  const s = createController(spec);
  const out = run(s, inp({ moveY: 3 }), 300);
  assert.ok(Math.abs(out.vz - 4) < EPS, `vz=${out.vz}`);
});

test("missing moveX/moveY fields are treated as zero", () => {
  const s = createController(spec);
  const out = step(s, { jumpPressed: false, jumpHeld: false }, DT, true);
  assert.equal(out.vx, 0);
  assert.equal(out.vz, 0);
});

// ---- Jump velocity, apex, variable jump ----

test("jump: grounded + press gives vy = sqrt(2*g*h) = sqrt(80)", () => {
  const s = createController(spec);
  const out = step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, true);
  assert.equal(out.jumped, true);
  assert.ok(Math.abs(out.vy - Math.sqrt(80)) < EPS, `vy=${out.vy}`);
});

// Integrate height the way main.js does (position += vy * dt with the vy returned by step).
// Returns the highest point reached. releaseAfter = number of air frames Space is held.
function riseApex(dt, releaseAfter = Infinity) {
  const s = createController(spec);
  let y = 0;
  let out = step(s, inp({ jumpPressed: true, jumpHeld: true }), dt, true);
  y += out.vy * dt;
  let apex = y;
  for (let i = 1; i < 100000; i++) {
    out = step(s, inp({ jumpHeld: i < releaseAfter }), dt, false);
    y += out.vy * dt;
    apex = Math.max(apex, y);
    if (out.vy < 0) break;
  }
  return apex;
}

test("jump: held rise apex is 1.6 m with a fine step (1/600 s, within 0.01 m)", () => {
  const apex = riseApex(1 / 600);
  assert.ok(Math.abs(apex - 1.6) < 0.01, `apex=${apex}`);
});

test("jump: held rise apex at 60 fps is 1.675 m (recorded: semi-implicit Euler overshoot, within 0.1 m)", () => {
  // Discretisation, not a logic error: the continuous apex is exactly 1.6 m (see the fine-step test).
  const apex = riseApex(1 / 60);
  assert.ok(Math.abs(apex - 1.675) < 0.001, `apex=${apex}`);
  assert.ok(Math.abs(apex - 1.6) < 0.1, `apex=${apex}`);
});

test("variable jump: releasing Space on the first air frame halves the upward speed", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, true); // jump frame, vy = sqrt(80)
  const out = step(s, inp({ jumpHeld: false }), DT, false);
  const expected = (Math.sqrt(80) - 25 * DT) * 0.5;
  assert.ok(Math.abs(out.vy - expected) < EPS, `vy=${out.vy} expected ${expected}`);
});

test("variable jump: holding Space keeps the full upward speed (no cut)", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, true);
  const out = step(s, inp({ jumpHeld: true }), DT, false);
  const expected = Math.sqrt(80) - 25 * DT;
  assert.ok(Math.abs(out.vy - expected) < EPS, `vy=${out.vy}`);
});

test("variable jump: a 0.1 s tap (6 frames) gives a clearly lower apex than a held jump", () => {
  // Measured at 60 fps: tap 1.025 m, held 1.675 m. The jump frame itself always rises one frame at full speed.
  const tap = riseApex(1 / 60, 6);
  const full = riseApex(1 / 60);
  assert.ok(Math.abs(tap - 1.025) < 0.001, `tap apex=${tap}`);
  assert.ok(tap < full - 0.5, `tap=${tap} full=${full}`);
});

test("variable jump: releasing on the very first air frame still rises about 0.55 m (one frame at full speed first)", () => {
  // Recorded: the cut happens after the first air frame, so ~0.149 m of full-speed rise is already done.
  const apex = riseApex(1 / 60, 1);
  assert.ok(Math.abs(apex - 0.5488) < 0.001, `apex=${apex}`);
});

test("variable jump: the cut applies only once per jump", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, true);
  const first = step(s, inp({ jumpHeld: false }), DT, false); // cut applied here
  const second = step(s, inp({ jumpHeld: false }), DT, false); // no second cut
  const expectedSecond = first.vy - 25 * DT;
  assert.ok(Math.abs(second.vy - expectedSecond) < EPS, `second=${second.vy} expected ${expectedSecond}`);
});

test("a fresh jump is not treated as landing: a stale grounded=true does not reset vy", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, true);
  // The caller still reports grounded=true on the next frame (the capsule has not left the floor yet).
  const out = step(s, inp({ jumpHeld: true }), DT, true);
  assert.ok(out.vy > 0, `vy=${out.vy} should still be rising`);
  assert.equal(out.jumped, false);
});

// ---- Gravity ----

test("fall gravity: falling uses 1.6 x gravity (40 m/s^2) once vy < 0", () => {
  const s = createController(spec);
  const f1 = step(s, inp(), DT, false); // vy 0 -> not falling yet, base gravity
  assert.ok(Math.abs(f1.vy - (-25 * DT)) < EPS, `f1=${f1.vy}`);
  const f2 = step(s, inp(), DT, false); // now falling, fall gravity
  assert.ok(Math.abs((f2.vy - f1.vy) - (-40 * DT)) < EPS, `delta=${f2.vy - f1.vy}`);
});

test("grounded on the floor with no jump keeps vy at 0", () => {
  const s = createController(spec);
  const out = run(s, inp(), 10, true);
  assert.equal(out.vy, 0);
  assert.equal(out.jumped, false);
});

test("no jump without a press, even when grounded", () => {
  const s = createController(spec);
  const out = run(s, inp({ jumpHeld: true }), 10, true);
  assert.equal(out.jumped, false);
  assert.equal(out.vy, 0);
});

// ---- Coyote time (0.12 s) ----

// Stand on the ground, then walk off (grounded=false) for `frames` frames, then press jump.
function jumpAfterLeavingLedge(frames) {
  const s = createController(spec);
  run(s, inp(), 5, true);
  run(s, inp(), frames - 1, false);
  return step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, false);
}

test("coyote: jump 7 frames (0.117 s) after leaving a ledge still works", () => {
  const out = jumpAfterLeavingLedge(7);
  assert.equal(out.jumped, true);
  assert.ok(Math.abs(out.vy - Math.sqrt(80)) < EPS, `vy=${out.vy}`);
});

test("coyote: jump 8 frames (0.133 s) after leaving a ledge does not work", () => {
  const out = jumpAfterLeavingLedge(8);
  assert.equal(out.jumped, false);
});

test("coyote: a jump is used up, so a second press in the air does not jump again", () => {
  const s = createController(spec);
  run(s, inp(), 5, true);
  run(s, inp(), 2, false);
  const first = step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, false);
  assert.equal(first.jumped, true);
  const later = run(s, inp({ jumpHeld: true }), 20, false);
  assert.equal(later.jumped, false);
  const again = step(s, inp({ jumpPressed: true, jumpHeld: true }), DT, false);
  assert.equal(again.jumped, false, "no double jump from coyote time");
});

// ---- Jump buffer (0.15 s) ----

test("buffer: a press 5 frames (0.083 s) before landing jumps on landing", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true }), DT, false); // pressed in the air, too early
  run(s, inp(), 4, false);
  const landing = step(s, inp(), DT, true); // 5th frame after press
  assert.equal(landing.jumped, true);
  assert.ok(Math.abs(landing.vy - Math.sqrt(80)) < EPS, `vy=${landing.vy}`);
});

test("buffer: a press 12 frames (0.2 s) before landing does not jump on landing", () => {
  const s = createController(spec);
  step(s, inp({ jumpPressed: true }), DT, false);
  run(s, inp(), 11, false);
  const landing = step(s, inp(), DT, true);
  assert.equal(landing.jumped, false);
});

test("buffer: a press while grounded jumps straight away", () => {
  const s = createController(spec);
  run(s, inp(), 3, true);
  const out = step(s, inp({ jumpPressed: true }), DT, true);
  assert.equal(out.jumped, true);
});

// ---- Edge input ----

test("edge: zero dt does not change velocity", () => {
  const s = createController(spec);
  const out = step(s, inp({ moveY: 1 }), 0, true);
  assert.equal(out.vz, 0);
});
