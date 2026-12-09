// T81: the fixed 3/4 area camera (src/logic/camera.js): spec numbers, snap on the first frame, the dead zone, exponential damping
// (frame-rate independent), a camera that never turns (stick up = north). Pure. Run: node --test tests/camera.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { areaCameraTarget, AREA_CAMERA } from "../src/logic/camera.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const P = (x, y, z) => ({ x, y, z });

test("spec numbers: yaw 0, 7.2 m behind, 5.2 m up, fov 55, dead zone 1.2 m", () => {
  assert.deepEqual({ yaw: AREA_CAMERA.yaw, d: AREA_CAMERA.distance, h: AREA_CAMERA.height, fov: AREA_CAMERA.fov, dz: AREA_CAMERA.deadzone }, { yaw: 0, d: 7.2, h: 5.2, fov: 55, dz: 1.2 });
});

test("first frame snaps: camera south of her, 5.2 m up, looking north at her", () => {
  const t = areaCameraTarget(P(3, 0, 10), null);
  near(t.position.x, 3); near(t.position.z, 10 - 7.2); near(t.position.y, 5.2);
  near(t.lookAt.x, 3); near(t.lookAt.z, 10);
  assert.ok(t.lookAt.y > 0 && t.lookAt.y < 1.5);
  // looking direction on the ground is +z: stick up = north (main.js: forward = lookAt - position)
  const fx = t.lookAt.x - t.position.x, fz = t.lookAt.z - t.position.z;
  near(fx, 0); assert.ok(fz > 0);
});

test("a yaw of 90 looks east (camera west of her)", () => {
  const t = areaCameraTarget(P(0, 0, 0), null, { yaw: 90 });
  near(t.position.x, -7.2, 1e-9); near(t.position.z, 0, 1e-9);
});

test("dead zone: moving 1.0 m does not move the camera; 3 m pulls the focus to 1.2 m from her, smoothly", () => {
  const a = areaCameraTarget(P(0, 0, 0), null);
  const small = areaCameraTarget(P(1.0, 0, 0), a.focus, {}, 1 / 60);
  near(small.focus.x, 0); near(small.position.x, 0);
  let f = a.focus, steps = 0;
  const first = areaCameraTarget(P(3, 0, 0), f, {}, 1 / 60);
  assert.ok(first.focus.x > 0 && first.focus.x < 1.8, `eases: ${first.focus.x}`); // not a jump
  for (let i = 0; i < 600; i++, steps++) f = areaCameraTarget(P(3, 0, 0), f, {}, 1 / 60).focus;
  near(f.x, 3 - 1.2, 1e-6); // rests on the rim of the dead zone
});

test("damping does not depend on the frame rate", () => {
  const start = areaCameraTarget(P(0, 0, 0), null).focus;
  let a = start; for (let i = 0; i < 6; i++) a = areaCameraTarget(P(5, 0, 0), a, {}, 1 / 60).focus;
  // the target moves with her per call only when outside the zone: compare against one 0.1 s step of the same fixed target
  const b = areaCameraTarget(P(5, 0, 0), start, {}, 0.1).focus;
  assert.ok(Math.abs(a.x - b.x) < 0.2, `${a.x} vs ${b.x}`); // 6 steps re-aim at a closer target each time, so only roughly equal
  near(areaCameraTarget(P(5, 0, 0), start, {}, 0).focus.x, 0); // dt 0: no move
});

test("the camera never turns: walking in a circle keeps it south of the focus", () => {
  let f = null;
  for (let i = 0; i < 400; i++) {
    const a = i / 20;
    const t = areaCameraTarget(P(Math.sin(a) * 8, 0, Math.cos(a) * 8), f, {}, 1 / 60);
    f = t.focus;
    near(t.position.x, t.focus.x); near(t.position.z, t.focus.z - 7.2); near(t.position.y, t.focus.y + 5.2);
  }
});

test("jumping bobs the camera gently (the focus follows her height with damping)", () => {
  const a = areaCameraTarget(P(0, 0, 0), null).focus;
  const up = areaCameraTarget(P(0, 1.6, 0), a, {}, 1 / 60).focus;
  assert.ok(up.y > 0 && up.y < 0.4);
});
