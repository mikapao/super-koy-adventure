// T128: the Ice Wolf fight camera (src/logic/camera.js stepWolfCamera): behind Mikha, higher and wider than the rail camera, turning round the
// lake by itself toward the wolf (owner feedback 2026-12-12: the action behind her must come into view), smooth (eased, turn speed capped, no
// snap), the hand turning adds an offset that eases back after a pause. Pure. Run: node --test tests/t128-wolf-camera.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WOLF_CAMERA, wolfCameraInit, stepWolfCamera } from "../src/logic/camera.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DT = 1 / 60;
const run = (state, input, seconds, onStep) => { let s = state, r = null; for (let i = 0; i < Math.round(seconds / DT); i++) { r = stepWolfCamera(s, typeof input === "function" ? input(i * DT) : input, DT); if (onStep) onStep(r, s); s = r.state; } return { s, r }; };

test("higher and wider than the rail camera; behind her, looking past her along the view", () => {
  assert.ok(WOLF_CAMERA.distance > cfg.camera.distance + 2 && WOLF_CAMERA.height > cfg.camera.height + 2);
  assert.ok(WOLF_CAMERA.turnRate > 0.5 && WOLF_CAMERA.turnRate <= 1.8, "a capped turn speed (no motion sickness)");
  const p = { x: 10, y: 5, z: -3 };
  const r = stepWolfCamera(wolfCameraInit(0), { player: p, interest: [{ x: 10, z: 12 }] }, DT);
  assert.ok(Math.abs(r.position.x - 10) < 1e-9 && r.position.z < p.z - WOLF_CAMERA.distance + 1e-9, "behind her (wolf straight ahead)");
  assert.ok(r.position.y >= p.y + WOLF_CAMERA.height - 1e-9);
  assert.ok(r.lookAt.z > p.z && r.lookAt.y > p.y, "the look point is ahead of her, toward the wolf");
  // the wolf far away: the camera pulls back (keeps both in view), capped
  const far = stepWolfCamera(wolfCameraInit(0), { player: p, interest: [{ x: 10, z: 40 }] }, DT);
  assert.ok(Math.abs(far.position.z - p.z) > Math.abs(r.position.z - p.z), "wider with the wolf far away");
  assert.ok(Math.hypot(far.position.x - p.x, far.position.z - p.z) <= WOLF_CAMERA.maxDistance + 1e-9);
});

test("the wolf behind her: the camera turns round by itself, smoothly, at most turnRate per second, and ends looking at the wolf", () => {
  const p = { x: 0, y: 0, z: 0 }, wolf = { x: 0, z: -12 }; // camera looks +z, the wolf is straight behind her
  let maxRate = 0, prevYaw = 0, steps = 0;
  const { s, r } = run(wolfCameraInit(0), { player: p, interest: [wolf] }, 8, (res) => {
    maxRate = Math.max(maxRate, Math.abs(wrap(res.yaw - prevYaw)) / DT);
    prevYaw = res.yaw; steps++;
  });
  assert.ok(maxRate <= WOLF_CAMERA.turnRate + 1e-6, `turn rate ${maxRate}`);
  assert.ok(Math.abs(wrap(r.yaw - Math.PI)) < 0.05, `ends facing the wolf: ${r.yaw}`);
  assert.ok(r.position.z > 0, "the camera is now on the other side of her (behind her, the wolf ahead)");
  // it took a while (no snap): after 1 s it is still turning
  const half = run(wolfCameraInit(0), { player: p, interest: [wolf] }, 1).r;
  assert.ok(Math.abs(wrap(half.yaw)) > 0.5 && Math.abs(wrap(half.yaw - Math.PI)) > 1.0, `after 1 s: ${half.yaw}`);
  void s; void steps;
});

test("a wolf to the side gets within 15 degrees of the view in about 2 s; a wolf right next to her does not swing the camera", () => {
  const p = { x: 0, y: 0, z: 0 };
  const side = run(wolfCameraInit(0), { player: p, interest: [{ x: 15, z: 0 }] }, 2.2).r;
  assert.ok(Math.abs(wrap(side.yaw - Math.PI / 2)) < (15 * Math.PI) / 180, `yaw ${side.yaw}`);
  // the charge passes right by her (1.5 m): no turn
  const close = run(wolfCameraInit(0.3), { player: p, interest: [{ x: -1, z: -1 }] }, 1).r;
  assert.ok(Math.abs(close.yaw - 0.3) < 1e-6, `close wolf ignored: ${close.yaw}`);
});

test("lamp rounds (T130): two interest points (wolf + the lamp she is after) -> the camera aims between them, weighted", () => {
  const p = { x: 0, y: 0, z: 0 };
  const r = run(wolfCameraInit(0), { player: p, interest: [{ x: 10, z: 10, w: 1 }, { x: -10, z: 10, w: 1 }] }, 6).r;
  assert.ok(Math.abs(wrap(r.yaw)) < 0.03, `between them: ${r.yaw}`);
  const r2 = run(wolfCameraInit(0), { player: p, interest: [{ x: 10, z: 10, w: 1 }, { x: -10, z: 10, w: 0.8 }] }, 6).r;
  assert.ok(r2.yaw > 0.02 && r2.yaw < Math.PI / 4, `nearer the wolf: ${r2.yaw}`);
  assert.equal(r2.focus.z, 10);
});

test("hand turning: an offset at once, kept while turning and for manualHold s, then it eases back to the auto heading without a jump", () => {
  const p = { x: 0, y: 0, z: 0 }, wolf = { x: 0, z: 20 };
  let s = wolfCameraInit(0);
  let r = stepWolfCamera(s, { player: p, interest: [wolf], turn: 0.8 }, DT);
  assert.ok(Math.abs(r.yaw - 0.8) < 1e-9, "the hand turn shows at once");
  s = r.state;
  r = run(s, { player: p, interest: [wolf] }, WOLF_CAMERA.manualHold - 0.2).r;
  assert.ok(Math.abs(r.state.offset - 0.8) < 1e-9, "kept while the hand rests");
  let maxStep = 0, prev = r.yaw;
  r = run(r.state, { player: p, interest: [wolf] }, 6, (res) => { maxStep = Math.max(maxStep, Math.abs(wrap(res.yaw - prev))); prev = res.yaw; }).r;
  assert.ok(Math.abs(r.state.offset) < 1e-3 && Math.abs(r.yaw) < 1e-3, `back to auto: ${r.state.offset}`);
  assert.ok(maxStep <= WOLF_CAMERA.manualReturn * DT + 1e-9, `eased back, no jump (${maxStep})`);
});

test("robust: no interest / NaN input keeps the heading; dt 0 changes nothing", () => {
  const s = wolfCameraInit(1);
  const a = stepWolfCamera(s, { player: { x: 0, y: 0, z: 0 }, interest: [] }, DT);
  assert.equal(a.yaw, 1);
  const b = stepWolfCamera(s, { player: { x: 0, y: 0, z: 0 }, interest: [{ x: NaN, z: 3 }], turn: NaN }, DT);
  assert.equal(b.yaw, 1);
  const c = stepWolfCamera(s, { player: { x: 0, y: 0, z: 0 }, interest: [{ x: 0, z: -20 }] }, 0);
  assert.equal(c.yaw, 1);
  for (const v of [a.position.x, a.position.y, a.lookAt.z]) assert.ok(Number.isFinite(v));
});
