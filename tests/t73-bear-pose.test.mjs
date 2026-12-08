// T73: the boss bear's poses (src/actors/boss/bearPose.js). Pure Node: no Babylon, no DOM.
// Run: node --test tests/t73-bear-pose.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bearPose, bearHand, bearPoint, turnToward, yawTo, sitAmount, PARTS, PIVOTS, KEY_POSES, TURN_RATE, TURN_CLAMP,
} from "../src/actors/boss/bearPose.js";
import { buildBear } from "../src/actors/boss/bearModel.js";

const PHASES = ["idle", "fence", "open", "rebuild", "defeated"];
const finitePose = (p) => PARTS.every((n) => ["x", "y", "z"].every((a) => Number.isFinite(p[n][a]))) && Number.isFinite(p.rootDrop) && Number.isFinite(p.rootTilt);

test("pivots match the T65 mesh", () => {
  for (const p of buildBear().parts) {
    for (let a = 0; a < 3; a++) assert.ok(Math.abs(PIVOTS[p.name][a] - p.pivot[a]) < 1e-3, `${p.name} pivot ${a}`);
  }
});

test("every pose is finite (phases x times x throw / launch progress)", () => {
  for (const phase of PHASES) {
    for (const time of [0, 0.1, 0.3, 0.6, 2, 30]) {
      for (const [throwT, launchT] of [[null, null], [0, null], [0.5, null], [1, null], [null, 0], [null, 0.3], [null, 1], [1, 1]]) {
        for (const t of [0, 1.234, 100]) {
          const p = bearPose({ phase, time, throwT, launchT, t });
          assert.ok(finitePose(p), JSON.stringify({ phase, time, throwT, launchT, t }));
        }
      }
    }
  }
  for (const k of Object.keys(KEY_POSES)) assert.ok(finitePose(KEY_POSES[k]), k);
});

test("sitting (open phase) lowers the root and the seat to the ground; standing does not", () => {
  const stand = bearPose({ phase: "fence", time: 1, t: 0 });
  assert.equal(stand.rootDrop, 0);
  const sit = bearPose({ phase: "open", time: 2, t: 0 });
  assert.ok(sit.rootDrop >= 0.35, "rootDrop " + sit.rootDrop);
  const hip = bearPoint(sit, "legR", [0, 0, 0]);
  assert.ok(hip[1] < 0.75, "hip joint low when sitting: " + hip[1]);
  // legs stick out in front: the foot is in front of the hip
  const foot = bearPoint(sit, "legR", [0, -0.95, 0.2]);
  assert.ok(foot[2] > hip[2] + 0.6, `foot z ${foot[2]} in front of hip z ${hip[2]}`);
  // it sits down over ~0.4 s and stands up over ~0.6 s in rebuild
  assert.ok(sitAmount("open", 0) === 0 && sitAmount("open", 0.4) === 1);
  assert.ok(sitAmount("rebuild", 0) === 1 && sitAmount("rebuild", 0.6) === 0);
  assert.ok(bearPose({ phase: "open", time: 0.2, t: 0 }).rootDrop < sit.rootDrop);
});

test("windup raises both paws above the shoulders and over the head; launch brings them forward and down", () => {
  const w = bearPose({ phase: "fence", time: 1, throwT: 1, t: 0 });
  for (const side of ["L", "R"]) {
    const hand = bearHand(w, side), shoulder = bearPoint(w, "arm" + side, [0, 0, 0]);
    assert.ok(hand[1] > shoulder[1] + 1.0, `${side} paw y ${hand[1]} above shoulder ${shoulder[1]}`);
    assert.ok(hand[1] > 3.3, `${side} paw over the head: ${hand[1]}`);
  }
  const [r, l] = [bearHand(w, "R"), bearHand(w, "L")];
  assert.ok(Math.abs(r[0] - l[0]) < 1.2, "paws close together over the head: " + Math.abs(r[0] - l[0]));
  assert.ok(Math.abs(r[0] + l[0]) < 1e-9, "symmetric");
  const head = bearPoint(w, "head", [0, 0, 0]);
  assert.ok(r[2] < head[2] + 0.1, "paws slightly behind the head");
  assert.ok(w.body.x < 0, "leans back");
  assert.ok(w.jaw.x > 0.1, "jaw open");
  const l1 = bearPose({ phase: "fence", time: 1, launchT: 0.35, t: 0 });
  const lh = bearHand(l1, "R");
  assert.ok(lh[2] > r[2] + 1, "paws forward at launch");
  assert.ok(lh[1] < r[1] - 1, "paws down at launch");
  assert.ok(l1.body.x > 0, "leans forward at launch");
  // continuity: the end of the windup is the start of the launch
  const l0 = bearPose({ phase: "fence", time: 1, launchT: 0, t: 0 });
  for (const n of PARTS) for (const a of ["x", "y", "z"]) assert.ok(Math.abs(l0[n][a] - w[n][a]) < 1e-9, n + a);
});

test("facing: turns at most TURN_RATE, clamped to +-TURN_CLAMP from rest, back to rest with no target", () => {
  const rest = Math.PI; // facing -z
  let yaw = rest;
  const target = yawTo(0, 0, 10, -1); // nearly 90 deg to the side
  yaw = turnToward(yaw, rest, target, 0.1);
  assert.ok(Math.abs(Math.abs(yaw - rest) - TURN_RATE * 0.1) < 1e-9, "one step = rate * dt");
  for (let i = 0; i < 100; i++) yaw = turnToward(yaw, rest, target, 0.1);
  const off = Math.atan2(Math.sin(yaw - rest), Math.cos(yaw - rest));
  assert.ok(Math.abs(Math.abs(off) - TURN_CLAMP) < 1e-9, "clamped at 70 deg: " + off);
  // a target within the clamp is reached exactly
  const near = rest + 0.3;
  for (let i = 0; i < 100; i++) yaw = turnToward(yaw, rest, near, 0.1);
  assert.ok(Math.abs(Math.atan2(Math.sin(yaw - near), Math.cos(yaw - near))) < 1e-9);
  // no target: back to rest
  for (let i = 0; i < 100; i++) yaw = turnToward(yaw, rest, null, 0.1);
  assert.ok(Math.abs(Math.atan2(Math.sin(yaw - rest), Math.cos(yaw - rest))) < 1e-9);
  // across the +-pi seam: takes the short way
  const y2 = turnToward(Math.PI - 0.05, Math.PI, -Math.PI + 0.05, 1);
  assert.ok(Math.abs(Math.atan2(Math.sin(y2 - (-Math.PI + 0.05)), Math.cos(y2 - (-Math.PI + 0.05)))) < 1e-9);
});
