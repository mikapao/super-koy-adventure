// T109: slippery ice (src/logic/ice.js + the surface hook in src/logic/controller.js).
// Run: node --test tests/ice.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createController, step } from "../src/logic/controller.js";
import { ICE, horizontalRate, createSurfaceMap } from "../src/logic/ice.js";
import { assembleStage } from "../src/world/assemble.js";
import { SETPIECES_V2 } from "../src/world/setpieces/index.js";

const spec = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const DT = 1 / 120;
const inp = (o = {}) => ({ moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false, ...o });
function run(state, input, seconds, surface, grounded = true) {
  let out;
  for (let i = 0; i < Math.round(seconds / DT); i++) out = step(state, input, DT, grounded, surface);
  return out;
}
// Release the stick at walking speed and measure the slide: { dist, time to a stop }
function glide(surface) {
  const c = createController(spec);
  run(c, inp({ moveY: 1 }), 1, surface);
  let dist = 0, t = 0;
  while (Math.hypot(c.vx, c.vz) > 0.01 && t < 10) { const o = step(c, inp(), DT, true, surface); dist += o.vz * DT; t += DT; }
  return { dist, t };
}

test("ice: acceleration is about 65 % of the normal one", () => {
  const a = createController(spec), b = createController(spec);
  run(a, inp({ moveY: 1 }), 0.05, "ice");
  run(b, inp({ moveY: 1 }), 0.05, null);
  assert.ok(Math.abs(a.vz / b.vz - ICE.accelMul) < 0.02, `ratio ${a.vz / b.vz}`);
  assert.ok(ICE.accelMul >= 0.6 && ICE.accelMul <= 0.7);
});

test("ice: she keeps gliding after the stick is released and stops in 1.5 - 2 s", () => {
  const g = glide("ice");
  assert.ok(g.t >= 1.5 && g.t <= 2, `stop time ${g.t}`);
  assert.ok(g.dist > 3 && g.dist < 4.2, `glide ${g.dist} m`);
});

test("snow (and any other surface): she stops almost at once, as before", () => {
  for (const surf of [null, undefined, "snow", "grass"]) {
    const g = glide(surf);
    assert.ok(g.t < 0.15 && g.dist < 0.5, `${surf}: ${g.t} s, ${g.dist} m`);
  }
});

test("ice: turning against the movement is slower than on snow", () => {
  const turn = (surface) => {
    const c = createController(spec);
    run(c, inp({ moveY: 1 }), 1, surface);
    let t = 0; // push sideways: how long until vx reaches the walking speed
    while (c.vx < 3.99 && t < 5) { step(c, inp({ moveX: 1 }), DT, true, surface); t += DT; }
    return t;
  };
  assert.ok(turn("ice") > turn(null) * 2, `ice ${turn("ice")} snow ${turn(null)}`);
});

test("horizontalRate: non-ice surfaces return the plain accel and decel", () => {
  const p = spec.player;
  assert.equal(horizontalRate(p, null, true, 0, 0, 0, 1), p.accel);
  assert.equal(horizontalRate(p, "snow", false, 3, 0, 0, 0), p.decel);
  assert.ok(horizontalRate(p, "ice", true, 0, 0, 0, 1) < p.accel);
  assert.equal(horizontalRate(p, "ice", false, 3, 0, 0, 0), ICE.decel);
});

test("ice: a jump is the same as on snow (height, timing)", () => {
  const jumpTop = (surface) => {
    const c = createController(spec);
    let y = 0, top = 0, grounded = true, first = true;
    for (let i = 0; i < 400; i++) {
      const o = step(c, inp({ jumpPressed: first, jumpHeld: true }), DT, grounded, surface);
      first = false;
      y += o.vy * DT;
      if (y <= 0 && o.vy < 0) { y = 0; grounded = true; } else if (o.vy > 0) grounded = false;
      top = Math.max(top, y);
    }
    return top;
  };
  assert.ok(Math.abs(jumpTop("ice") - jumpTop(null)) < 1e-9);
  assert.ok(Math.abs(jumpTop("ice") - spec.player.jumpHeight) < 0.1);
});

test("a stage ribbon built with ice: true carries surface ice; the surface map finds it, snow ribbons not", () => {
  const stage = assembleStage({ id: "t", version: 2, sections: [
    { type: "straight", length: 20, width: 10 },
    { type: "straight", length: 20, width: 10, ice: true },
    { type: "straight", length: 20, width: 10 },
  ] });
  const ribbons = stage.pieces.filter((p) => p.type === "ribbon");
  assert.ok(ribbons.some((r) => r.surface === "ice") && ribbons.some((r) => !r.surface), "ice and snow ribbons stay apart");
  const map = createSurfaceMap(stage.pieces);
  assert.equal(map.count, 1);
  assert.equal(map.at({ x: 0, y: 0, z: 30 }), "ice");
  assert.equal(map.at({ x: 0, y: 0, z: 10 }), null);
  assert.equal(map.at({ x: 0, y: 0, z: 50 }), null);
  assert.equal(map.at({ x: 30, y: 0, z: 30 }), null, "beside the ribbon");
  assert.equal(map.at({ x: 0, y: 5, z: 30 }), null, "high above it");
  assert.equal(createSurfaceMap([]).count, 0);
});

test("forest and other stages without ice: no ribbon has a surface, so nothing changes", () => {
  const forest = JSON.parse(readFileSync(new URL("../public/stages/forest.json", import.meta.url), "utf8"));
  const st = assembleStage(forest);
  assert.equal(createSurfaceMap(st.pieces).count, 0);
  assert.ok(!SETPIECES_V2.straight({ length: 10 }, { x: 0, y: 0, z: 0, yaw: 0 }).path[0].surface);
});

test("snow.json: ice in section 1 only (4 stretches incl. an open wide patch), none after the first checkpoint", () => {
  const stage = assembleStage(JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8")));
  const ice = stage.pieces.filter((p) => p.type === "ribbon" && p.surface === "ice");
  assert.equal(ice.length, 4);
  assert.ok(ice.some((r) => r.width >= 16), "an open ice patch");
  const cp1 = stage.checkpoints[0];
  const map = createSurfaceMap(stage.pieces);
  assert.equal(map.at({ x: cp1.x, y: cp1.y, z: cp1.z }), null);
});
